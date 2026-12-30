import {
  FALL_DEPTH, BOT_HOLD_MIN, BOT_HOLD_MAX, BOT_HOLD_STEP, BOT_HOLD_FLOOR,
  BOT_HOLD_CEILING, BOT_HOLD_ERROR, BOT_LOOKAHEAD, BOT_SETTLE_SPEED, BOT_STUCK_TIME,
  BOT_PROGRESS, BOT_PAUSE, BOT_PAUSE_MIN, BOT_PAUSE_VARIATION, BOT_ITEM_DELAY,
  BOT_PEA_RANGE, BOT_PEA_HEIGHT,
} from './constants.js';
import { solidsAt, EPSILON } from './geometry.js';
import { stepRacer } from './racer.js';
import { slipsOn, aimDirection } from './items.js';
import { touches } from './race.js';

const HOLDS = [];
const holdCount = Math.round((BOT_HOLD_MAX - BOT_HOLD_MIN) / BOT_HOLD_STEP);
for (let i = 0; i <= holdCount; i++) HOLDS.push(BOT_HOLD_MIN + i * BOT_HOLD_STEP);

// skill runs from 0 (sloppy holds, long waits) to 1 (exact holds, short waits).
// `pause` is the wait left before the next hop, or null when it is yet to be chosen.
export function createBot(skill) {
  return { skill, plan: null, pause: null, best: -Infinity, idleFor: 0, itemWait: 0 };
}

// The bot's input for the coming step. Reads the race but never changes it.
export function botInput(bot, racer, race, rng, dt) {
  const input = { left: false, right: false, use: false };
  if (race.phase !== 'racing') {
    Object.assign(bot, createBot(bot.skill)); // nothing carries over between rounds
    return input;
  }
  if (racer.respawn > 0) {
    bot.best = -Infinity; // ground lost in a fall is not being stuck
    bot.idleFor = 0;
  } else {
    trackProgress(bot, racer, dt);
  }
  if (bot.plan && !racer.grounded) endHop(bot); // off the ground before letting go
  if (racer.stun > 0 || racer.respawn > 0) {
    endHop(bot);
    bot.itemWait = 0;
    return input;
  }
  steer(bot, racer, race, rng, dt, input);
  input.use = wantsItem(bot, racer, race, input, dt); // aim depends on this step's hop keys
  return input;
}

function trackProgress(bot, racer, dt) {
  if (racer.x > bot.best + BOT_PROGRESS) {
    bot.best = racer.x;
    bot.idleFor = 0;
  } else if (!bot.pause) { // time spent waiting is not being stuck
    bot.idleFor += dt;
  }
}

function endHop(bot) {
  bot.plan = null;
  bot.pause = null;
}

// True for the single step that presses the item button.
function wantsItem(bot, racer, race, input, dt) {
  if (!racer.item) {
    bot.itemWait = 0;
    return false;
  }
  bot.itemWait += dt;
  if (bot.itemWait < BOT_ITEM_DELAY) return false;
  if (racer.item.kind === 'peaPopper' && !rivalAhead(racer, race, input, dt)) return false;
  bot.itemWait = 0;
  return true;
}

// A rival a pea could plausibly hit: in range on the side it would be fired, and near level.
// Items act after the racer has moved, so the shot is judged from a copy stepped with this input.
function rivalAhead(racer, race, input, dt) {
  const shooter = { ...racer };
  stepRacer(shooter, input, solidsAt(race.level, race.time + dt), dt);
  const dir = aimDirection(shooter);
  return race.racers.some(other => {
    const ahead = (other.x - shooter.x) * dir;
    return other !== racer && other.respawn === 0 && ahead > 0 && ahead <= BOT_PEA_RANGE &&
      Math.abs(other.y - shooter.y) <= BOT_PEA_HEIGHT;
  });
}

// Holds the planned direction, planning a new hop when free to start one.
function steer(bot, racer, race, rng, dt, input) {
  // A charge that was started and is gone has been cancelled: let go of the key.
  if (bot.plan && bot.plan.held > 0 && racer.chargeDir !== bot.plan.dir) {
    bot.plan = null;
    return;
  }
  if (!racer.grounded) return;
  if (!bot.plan) {
    if (racer.chargeDir !== 0) return; // not ours, so release it first
    if (isWaiting(bot, racer, race, rng, dt)) return;
    bot.plan = planHop(bot, racer, race, rng, dt);
  }
  if (bot.plan.held >= bot.plan.ticks) {
    endHop(bot); // releasing the key launches the hop
    return;
  }
  bot.plan.held += 1;
  if (bot.plan.dir === 1) input.right = true;
  else input.left = true;
}

// Rests a landed bot before its next hop. The wait runs once it has settled, or while it
// slides on jam, which could take seconds. It is cut short when standing still is unsafe.
function isWaiting(bot, racer, race, rng, dt) {
  if (bot.pause === null) {
    const typical = BOT_PAUSE_MIN + BOT_PAUSE * (1 - bot.skill);
    bot.pause = typical * (1 + (2 * rng() - 1) * BOT_PAUSE_VARIATION);
  }
  if (bot.pause <= EPSILON || losesFooting(racer, race, dt)) {
    bot.pause = 0;
    return false;
  }
  if (racer.slippery || Math.abs(racer.vx) < BOT_SETTLE_SPEED) bot.pause -= dt;
  return true;
}

// Whether a racer that stays put will be off the ground by the time it could charge a full hop.
function losesFooting(racer, race, dt) {
  const ghost = { ...racer };
  let time = race.time;
  for (let tick = 0; tick < ticksFor(BOT_HOLD_MAX, dt); tick++) {
    time += dt;
    stepRacer(ghost, { left: false, right: false }, solidsAt(race.level, time), dt);
  }
  return !ghost.grounded;
}

const ticksFor = (hold, dt) => Math.ceil(hold / dt - EPSILON);
// Scores above this are hops that reach the balloon.
const BALLOON_SCORE = Number.MAX_SAFE_INTEGER / 2;

// Takes the hop that lands furthest right, or another one after too long without progress.
function planHop(bot, racer, race, rng, dt) {
  const solidsAtTick = predictedSolids(race, dt);
  const hops = [];
  for (const dir of [1, -1]) {
    for (const hold of HOLDS) {
      const score = predict(racer, race, dir, ticksFor(hold, dt), solidsAtTick, dt);
      hops.push({ dir, hold, score });
    }
  }
  const landings = hops.filter(hop => hop.score !== null);

  const furthest = landings.length
    ? landings.reduce((best, hop) => (hop.score > best.score ? hop : best))
    : null;

  let choice;
  if (bot.idleFor >= BOT_STUCK_TIME && !(furthest?.score > BALLOON_SCORE)) {
    const pool = landings.length ? landings : hops;
    choice = pool[Math.floor(rng() * pool.length)];
    bot.best = racer.x;
    bot.idleFor = 0;
  } else {
    choice = furthest ?? hops[0]; // hops[0] is the shortest right hop
  }

  const error = (rng() - 0.5) * BOT_HOLD_ERROR * (1 - bot.skill);
  const hold = Math.max(BOT_HOLD_FLOOR, Math.min(choice.hold + error, BOT_HOLD_CEILING));
  const ceiling = Math.floor(BOT_HOLD_CEILING / dt + EPSILON); // whole steps, never over
  return { dir: choice.dir, ticks: Math.min(ticksFor(hold, dt), ceiling), held: 0 };
}

// The solids as they will be `tick` steps from now, computed once per plan.
function predictedSolids(race, dt) {
  const cache = [];
  let time = race.time;
  return tick => {
    while (cache.length <= tick) {
      time += dt; // accumulated as stepRace does it
      cache.push(solidsAt(race.level, time));
    }
    return cache[tick];
  };
}

// Plays a hop out on a copy of the racer. Returns the x where it comes to rest,
// a huge score (higher when sooner) if it reaches the balloon, or null if it never lands.
function predict(racer, race, dir, ticks, solidsAtTick, dt) {
  const { level, items } = race;
  const ghost = { ...racer };
  const held = { left: dir === -1, right: dir === 1 };
  const released = { left: false, right: false };
  const limit = ticks + Math.ceil(BOT_LOOKAHEAD / dt);
  for (let tick = 0; tick < limit; tick++) {
    stepRacer(ghost, tick < ticks ? held : released, solidsAtTick(tick), dt);
    if (ghost.y > level.height + FALL_DEPTH) return null;
    if (touches(ghost, level.balloon)) return Number.MAX_SAFE_INTEGER - tick;
    ghost.slippery = items.puddles.some(puddle => slipsOn(ghost, puddle));
    if (tick > ticks && ghost.grounded && Math.abs(ghost.vx) < BOT_SETTLE_SPEED) return ghost.x;
  }
  return null;
}
