import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DT, RADIUS, COUNTDOWN, ROUND_LIMIT, BOT_ITEM_DELAY, BOT_STUCK_TIME,
  BOT_SETTLE_SPEED, BOT_PAUSE, BOT_PAUSE_VARIATION,
} from '../src/sim/constants.js';
import { LEVELS } from '../src/sim/levels.js';
import { createRace, stepRace } from '../src/sim/race.js';
import { createBot, botInput } from '../src/sim/bot.js';

const idle = { left: false, right: false, use: false };
const TOP = 400;
const floor = { x: -2000, y: TOP, w: 8000, h: 40 };
const flat = (extra = {}) => ({
  width: 6000, height: 540, solids: [floor], movers: [], checkpoints: [], crates: [],
  spawns: [0, 400, 800, 1200].map(x => ({ x, y: TOP - RADIUS })),
  balloon: { x: 5000, y: 0, w: 60, h: 90 },
  ...extra,
});

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Runs a race with one bot per entry of `skills` (null is an idle racer).
function play(level, skills, seed, seconds, watch = () => {}) {
  const rng = seeded(seed);
  const race = createRace(level);
  const bots = skills.map(skill => (skill === null ? null : createBot(skill)));
  for (let i = 0; i < Math.round((COUNTDOWN + seconds) / DT) && race.phase !== 'roundOver'; i++) {
    const inputs = race.racers.map((r, id) => (bots[id] ? botInput(bots[id], r, race, rng, DT) : idle));
    stepRace(race, inputs, DT, rng);
    watch(race, inputs);
  }
  return race;
}

const racing = (level = flat()) => {
  const race = createRace(level);
  for (let i = 0; i < Math.round(COUNTDOWN / DT); i++) stepRace(race, [idle, idle, idle, idle], DT);
  return race;
};
// Steps a race in which only racer 0 is a bot; returns its input.
const drive = (race, bot, rng = () => 0.5) => {
  const input = botInput(bot, race.racers[0], race, rng, DT);
  stepRace(race, [input, idle, idle, idle], DT, rng);
  return input;
};
const driveUntil = (race, bot, done, seconds = 3) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const input = drive(race, bot);
    if (done(input)) return input;
  }
  assert.fail('condition never reached');
};

// The bot must reach the balloon itself; winning on progress at the time limit does not count.
const finishes = (level, skill, seed) => {
  const race = play(level, [skill, null, null, null], seed, ROUND_LIMIT + 1);
  assert.equal(race.phase, 'roundOver');
  assert.equal(race.winner, 0);
  assert.ok(race.time < ROUND_LIMIT - DT, `${level.name} seed ${seed} took ${race.time}`);
};

test('a skilled bot finishes every level in 90 seconds', () => {
  for (const level of LEVELS) finishes(level, 1, 1);
});

for (const level of LEVELS) {
  test(`a skill 0.5 bot finishes ${level.name} in 90 seconds for several seeds`, () => {
    for (let seed = 1; seed <= 10; seed++) finishes(level, 0.5, seed);
  });
}

test('same seed gives the same race', () => {
  for (const level of LEVELS) {
    const runs = [0, 1].map(() => play(level, [0.5, 0.6, 0.7, 0.9], 7, 20));
    assert.ok(runs[0].racers[0].x > level.spawns[0].x);
    assert.deepEqual(runs[0].racers, runs[1].racers);
  }
});

test('bots release within 0.7 seconds', () => {
  for (const level of LEVELS) {
    for (const rng of [() => 0, () => 0.999999]) {
      const race = createRace(level);
      const bot = createBot(0);
      let held = 0, longest = 0;
      for (let i = 0; i < Math.round((COUNTDOWN + 30) / DT); i++) {
        const input = botInput(bot, race.racers[0], race, rng, DT);
        stepRace(race, [input, idle, idle, idle], DT, rng);
        assert.ok(!(input.left && input.right));
        held = input.left || input.right ? held + 1 : 0;
        longest = Math.max(longest, held);
      }
      assert.ok(longest > 0 && longest * DT <= 0.68, `held ${longest * DT}`);
    }
  }
});

test('planning does not change the race', () => {
  for (const level of LEVELS) {
    const race = racing(level);
    Object.assign(race.racers[0], { item: { kind: 'jamJar', uses: 1 } });
    const before = structuredClone(race);
    const input = botInput(createBot(1), race.racers[0], race, () => 0.5, DT);
    assert.ok(input.left || input.right);
    assert.deepEqual(race, before);
  }
});

for (const [name, spoil] of [
  ['countdown', race => { race.phase = 'countdown'; }],
  ['a finished round', race => { race.phase = 'roundOver'; }],
  ['stun', race => { race.racers[0].stun = 0.5; }],
  ['respawn', race => { race.racers[0].respawn = 0.5; }],
]) {
  test(`a bot is idle during ${name}`, () => {
    const race = racing();
    const bot = createBot(1);
    driveUntil(race, bot, input => input.right);
    race.racers[0].item = { kind: 'jamJar', uses: 1 };
    spoil(race);
    for (let i = 0; i < 60; i++) {
      assert.deepEqual(botInput(bot, race.racers[0], race, () => 0.5, DT), idle);
    }
  });
}

test('a cancelled charge drops the plan and releases the key', () => {
  const race = racing();
  const bot = createBot(1);
  driveUntil(race, bot, () => race.racers[0].charge > 0.3);
  Object.assign(race.racers[0], { charge: 0, chargeDir: 0 });
  assert.deepEqual(drive(race, bot), idle);
  driveUntil(race, bot, input => input.right);
});

const holding = (kind, uses = 1) => {
  const race = racing();
  race.racers[0].item = { kind, uses };
  return race;
};
const pressTimes = (race, seconds) => {
  const bot = createBot(1);
  const presses = [];
  let last = false;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const { use } = drive(race, bot);
    assert.ok(!(use && last), 'use was not released');
    if (use) presses.push((i + 1) * DT);
    last = use;
  }
  return presses;
};

for (const kind of ['pepperJet', 'jamJar']) {
  test(`a bot uses a ${kind} within half a second`, () => {
    const race = holding(kind);
    const [first] = pressTimes(race, 1);
    assert.ok(first <= 0.5, `${first}`);
    assert.equal(race.racers[0].item, null);
  });
}

for (const [where, dx, dy, tilt, fires] of [
  ['ahead and in range', 390, 0, 0, true],
  ['ahead but out of range', 410, 0, 0, false],
  ['behind', -100, 0, 0, false],
  ['on the side it leans to', -100, 0, -0.4, true],
  ['slightly above', 200, -40, 0, true],
  ['slightly below', 200, 40, 0, true],
  ['too far above', 200, -41, 0, false],
  ['too far below', 200, 41, 0, false],
]) {
  test(`peas ${fires ? 'are fired at' : 'are saved from'} a rival ${where}`, () => {
    const race = holding('peaPopper', 3);
    const [r, ...rivals] = race.racers;
    rivals.forEach(o => { o.x = r.x + 3000; });
    Object.assign(rivals[0], { x: r.x + dx, y: r.y + dy });
    const bot = createBot(1);
    let fired = false;
    for (let i = 0; i < 60; i++) {
      r.tilt = tilt;
      if (tilt) r.grounded = false; // no charge starts, so the lean aims the shot
      fired ||= botInput(bot, r, race, () => 0.5, DT).use;
    }
    assert.equal(fired, fires);
  });
}

test('peas are saved from a rival waiting to respawn', () => {
  const race = holding('peaPopper', 3);
  const [r, ...rivals] = race.racers;
  rivals.forEach(o => { o.x = r.x + 3000; });
  Object.assign(rivals[0], { x: r.x + 200, respawn: 0.5 });
  const bot = createBot(1);
  for (let i = 0; i < 60; i++) assert.equal(botInput(bot, r, race, () => 0.5, DT).use, false);
});

test('each pea is a separate press', () => {
  const race = holding('peaPopper', 3);
  const [r, rival] = race.racers;
  const bot = createBot(1);
  let presses = 0, last = false;
  for (let i = 0; i < 120; i++) {
    rival.x = r.x + 300;
    const { use } = drive(race, bot);
    assert.ok(!(use && last), 'use was not released');
    presses += use;
    last = use;
  }
  assert.equal(presses, 3);
  assert.equal(r.item, null);
});

test('a bot making no progress tries a different hop', () => {
  // A wall far too tall to climb: the furthest landing is always against it.
  const wall = { x: 300, y: TOP - 400, w: 40, h: 400 };
  let furthest = 0, retreat = 0;
  play(flat({ solids: [floor, wall] }), [1, null, null, null], 3, 20, race => {
    furthest = Math.max(furthest, race.racers[0].x);
    retreat = Math.max(retreat, furthest - race.racers[0].x);
  });
  assert.ok(furthest > 300 - RADIUS - 5, `${furthest}`);
  assert.ok(retreat > 40, `only fell back ${retreat}`);
});

test('a bot allows for sliding through a puddle after landing', () => {
  const race = racing(flat({ solids: [{ x: 0, y: TOP, w: 700, h: 40 }], spawns: flat().spawns.map(p => ({ ...p, x: 60 })) }));
  const [r] = race.racers;
  race.items.puddles.push({ x: 150, y: TOP, w: 550, time: 60, mover: null, dx: 0 });
  const bot = createBot(1);
  driveUntil(race, bot, () => !r.grounded);
  for (let i = 0; i < Math.round(1.5 / DT); i++) stepRace(race, [idle, idle, idle, idle], DT);
  assert.equal(r.respawn, 0, 'slid off the end');
  assert.ok(r.grounded && r.x > 100, `${r.x}`);
});

// The press lands on the same step that starts a rightward charge, which turns the racer.
for (const [side, dx, shots] of [['left', -200, []], ['right', 200, [1]]]) {
  test(`a shot taken as a charge starts goes the new way, with a rival on the ${side}`, () => {
    const race = holding('peaPopper', 3);
    const [r, rival, ...others] = race.racers;
    others.forEach(o => { o.x = r.x + 3000; });
    rival.x = r.x + dx;
    r.lastDir = -1;
    const bot = createBot(1);
    bot.itemWait = BOT_ITEM_DELAY;
    assert.ok(drive(race, bot).right);
    assert.deepEqual(race.items.peas.map(pea => Math.sign(pea.vx)), shots);
  });
}

test('falling does not make a bot think it is stuck', () => {
  const race = racing(flat());
  const [r] = race.racers;
  const bot = createBot(1);
  const rng = () => 0.999; // a random pick would be the longest hop left
  for (let i = 0; i < Math.round(5 / DT); i++) drive(race, bot, rng);
  const reached = r.x;
  r.y = race.level.height + 1000;
  let wentLeft = false;
  for (let i = 0; i < Math.round(8 / DT); i++) wentLeft ||= drive(race, bot, rng).left;
  assert.ok(reached > 1000 && r.x > reached - 500, `${reached} then ${r.x}`);
  assert.ok(!wentLeft);
});

test('a stuck bot still takes a hop that reaches the balloon', () => {
  const spawns = [0, -300, -600, -900].map(x => ({ x, y: TOP - RADIUS })); // clear of the balloon
  const race = racing(flat({ spawns, balloon: { x: 400, y: TOP - 90, w: 60, h: 90 } }));
  const bot = createBot(1);
  Object.assign(bot, { best: 1e9, idleFor: BOT_STUCK_TIME });
  for (let i = 0; i < Math.round(2 / DT) && race.phase === 'racing'; i++) drive(race, bot, () => 0.999);
  assert.equal(race.winner, 0);
});

const pressed = input => input.left || input.right;
// Seconds from now until the bot presses a hop key, the racer standing still meanwhile.
const waitOf = (race, bot, value = 0.5) => {
  for (let i = 0; i < Math.round(10 / DT); i++) if (pressed(drive(race, bot, () => value))) return i * DT;
  return assert.fail('never hopped');
};
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) <= 2 * DT, `${actual}, not ${expected}`);

test('a skill 1 bot plans at once, at the start and after landing', () => {
  const race = racing();
  const bot = createBot(1);
  assert.ok(pressed(drive(race, bot)));
  driveUntil(race, bot, () => !race.racers[0].grounded);
  driveUntil(race, bot, () => race.racers[0].grounded);
  assert.ok(pressed(drive(race, bot)));
});

test('a less skilled bot waits once it has landed and settled, for longer the lower its skill', () => {
  for (const skill of [0, 0.5, 0.9]) {
    const race = racing();
    const [r] = race.racers;
    const bot = createBot(skill);
    waitOf(race, bot);
    driveUntil(race, bot, () => !r.grounded);
    driveUntil(race, bot, () => r.grounded && Math.abs(r.vx) < BOT_SETTLE_SPEED);
    near(waitOf(race, bot), BOT_PAUSE * (1 - skill));
  }
});

test('the wait varies with the rng', () => {
  near(waitOf(racing(), createBot(0.5), 0), BOT_PAUSE / 2 * (1 - BOT_PAUSE_VARIATION));
  near(waitOf(racing(), createBot(0.5), 0.999999), BOT_PAUSE / 2 * (1 + BOT_PAUSE_VARIATION));
});

for (const [name, spoil, restore] of [
  ['stun', race => { race.racers[0].stun = 0.5; }, race => { race.racers[0].stun = 0; }],
  ['a respawn', race => { race.racers[0].respawn = 0.5; }, race => { race.racers[0].respawn = 0; }],
  ['a round change', race => { race.phase = 'countdown'; }, race => { race.phase = 'racing'; }],
]) {
  test(`the wait starts again after ${name}`, () => {
    const race = racing();
    const bot = createBot(0);
    for (let i = 0; i < Math.round(BOT_PAUSE * 0.8 / DT); i++) assert.ok(!pressed(drive(race, bot)));
    spoil(race);
    botInput(bot, race.racers[0], race, () => 0.5, DT);
    restore(race);
    near(waitOf(race, bot), BOT_PAUSE);
  });
}

test('waiting does not count towards being stuck', () => {
  const race = racing();
  const bot = createBot(0);
  drive(race, bot);
  const before = bot.idleFor;
  for (let i = 0; i < Math.round(BOT_PAUSE * 0.8 / DT); i++) assert.ok(!pressed(drive(race, bot)));
  assert.equal(bot.idleFor, before);
});

// A wall sweeps riders off the back of a mover that slides on underneath it.
const conveyor = flat({
  solids: [{ x: 700, y: 0, w: 40, h: TOP - 5 }, { x: 900, y: TOP, w: 3000, h: 40 }],
  movers: [{ x: 300, y: TOP, w: 200, h: 16, dx: 700, dy: 0, period: 6 }],
  spawns: [400, 1200, 1400, 1600].map(x => ({ x, y: TOP - RADIUS })),
});

test('a waiting bot acts before a mover carries it off a ledge', () => {
  const race = createRace(conveyor);
  race.phase = 'racing'; // no countdown, during which the ride would start without the bot
  const [r] = race.racers;
  r.grounded = true;
  const still = structuredClone(race);
  let fell = 0;
  while (still.racers[0].grounded) { stepRace(still, [idle, idle, idle, idle], DT); fell += DT; }
  const bot = createBot(-1); // a wait far longer than the ride
  const acted = waitOf(race, bot);
  assert.ok(acted < fell - 0.3, `acted at ${acted}, off at ${fell}`);
  assert.ok(acted > 0.3, `did not wait at all: ${acted}`);
  assert.ok(r.grounded && r.y < TOP);
});
