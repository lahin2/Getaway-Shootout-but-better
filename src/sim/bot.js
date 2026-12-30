import {
  AIM_DEADZONE, FALL_DEPTH, BOT_HOLD_MIN, BOT_HOLD_MAX, BOT_HOLD_STEP, BOT_HOLD_FLOOR,
  BOT_HOLD_CEILING, BOT_HOLD_ERROR, BOT_LOOKAHEAD, BOT_SETTLE_SPEED, BOT_STUCK_TIME,
  BOT_PROGRESS, BOT_ITEM_DELAY, BOT_PEA_RANGE, BOT_PEA_HEIGHT,
} from './constants.js';
import { solidsAt, EPSILON } from './geometry.js';
import { stepRacer } from './racer.js';
import { slipsOn } from './items.js';
import { touches } from './race.js';

const HOLDS = [];
const holdCount = Math.round((BOT_HOLD_MAX - BOT_HOLD_MIN) / BOT_HOLD_STEP);
for (let i = 0; i <= holdCount; i++) HOLDS.push(BOT_HOLD_MIN + i * BOT_HOLD_STEP);

// skill runs from 0 (sloppy holds) to 1 (exact).
export function createBot(skill) {
  return { skill, plan: null, best: -Infinity, idleFor: 0, itemWait: 0 };
}

// The bot's input for the coming step. Reads the race but never changes it.
export function botInput(bot, racer, race, rng, dt) {
  const input = { left: false, right: false, use: false };
  if (race.phase !== 'racing') {
    Object.assign(bot, createBot(bot.skill)); // nothing carries over between rounds
    return input;
  }
  trackProgress(bot, racer, dt);
  if (racer.stun > 0 || racer.respawn > 0) {
    bot.plan = null;
    bot.itemWait = 0;
    return input;
  }
  input.use = wantsItem(bot, racer, race, dt);
  steer(bot, racer, race, rng, dt, input);
  return input;
}

function trackProgress(bot, racer, dt) {
  if (racer.x > bot.best + BOT_PROGRESS) {
    bot.best = racer.x;
    bot.idleFor = 0;
  } else {
    bot.idleFor += dt;
  }
}

// True for the single step that presses the item button.
function wantsItem(bot, racer, race, dt) {
  if (!racer.item) {
    bot.itemWait = 0;
    return false;
  }
  bot.itemWait += dt;
  if (bot.itemWait < BOT_ITEM_DELAY) return false;
  if (racer.item.kind === 'peaPopper' && !rivalAhead(racer, race.racers)) return false;
  bot.itemWait = 0;
  return true;
}

// A rival a pea could plausibly hit: in range on the side it would be fired, and near level.
function rivalAhead(racer, racers) {
  const dir = Math.abs(racer.tilt) > AIM_DEADZONE ? Math.sign(racer.tilt) : racer.lastDir;
  return racers.some(other => {
    const ahead = (other.x - racer.x) * dir;
    return other !== racer && other.respawn === 0 && ahead > 0 && ahead <= BOT_PEA_RANGE &&
      Math.abs(other.y - racer.y) <= BOT_PEA_HEIGHT;
  });
}

// Holds the planned direction, planning a new hop when free to start one.
function steer(bot, racer, race, rng, dt, input) {
  // A charge that was started and is gone has been cancelled: let go of the key.
  if (bot.plan && bot.plan.held > 0 && racer.chargeDir !== bot.plan.dir) {
    bot.plan = null;
    return;
  }
  if (!racer.grounded) {
    bot.plan = null;
    return;
  }
  if (!bot.plan) {
    if (racer.chargeDir !== 0) return; // not ours, so release it first
    bot.plan = planHop(bot, racer, race, rng, dt);
  }
  if (bot.plan.held >= bot.plan.ticks) {
    bot.plan = null; // releasing the key launches the hop
    return;
  }
  bot.plan.held += 1;
  if (bot.plan.dir === 1) input.right = true;
  else input.left = true;
}

const ticksFor = (hold, dt) => Math.ceil(hold / dt - EPSILON);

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

  let choice;
  if (bot.idleFor >= BOT_STUCK_TIME) {
    const pool = landings.length ? landings : hops;
    choice = pool[Math.floor(rng() * pool.length)];
    bot.best = racer.x;
    bot.idleFor = 0;
  } else if (landings.length) {
    choice = landings.reduce((best, hop) => (hop.score > best.score ? hop : best));
  } else {
    choice = hops[0]; // the shortest right hop
  }

  const error = (rng() - 0.5) * BOT_HOLD_ERROR * (1 - bot.skill);
  const hold = Math.max(BOT_HOLD_FLOOR, Math.min(choice.hold + error, BOT_HOLD_CEILING));
  return { dir: choice.dir, ticks: ticksFor(hold, dt), held: 0 };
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
