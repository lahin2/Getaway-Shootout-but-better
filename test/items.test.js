import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, RADIUS, COUNTDOWN, STUN_TIME, MAX_LEAN, LANDING_WOBBLE } from '../src/sim/constants.js';
import { createRacer, stepRacer } from '../src/sim/racer.js';
import { createRace, stepRace } from '../src/sim/race.js';
import { ITEMS, createItemState, stepItems } from '../src/sim/items.js';

const idle = { left: false, right: false, use: false };
const use = { ...idle, use: true };
const right = { ...idle, right: true };
const TOP = 400;
const STAND = TOP - RADIUS;

const floor = { x: -2000, y: TOP, w: 8000, h: 40 };
const flat = (extra = {}) => ({
  width: 6000, height: 540, solids: [floor], movers: [], checkpoints: [],
  spawns: [0, 400, 800, 1200].map(x => ({ x, y: STAND })),
  crates: [{ x: 200, y: TOP - 40 }],
  balloon: { x: 5000, y: 0, w: 60, h: 90 },
  ...extra,
});
const run = (race, secs, inputs = {}, rng) => {
  for (let i = 0; i < Math.round(secs / DT); i++) {
    stepRace(race, [0, 1, 2, 3].map(id => inputs[id] ?? idle), DT, rng);
  }
};
const racing = level => {
  const race = createRace(level ?? flat());
  run(race, COUNTDOWN);
  return race;
};
// One step of the item rules alone, so racer physics does not disturb the numbers.
const items = (race, inputs = {}, dt = DT) =>
  stepItems(race, [0, 1, 2, 3].map(id => inputs[id] ?? idle), () => 0.5, dt);
const give = (r, kind, uses = 1) => { r.item = { kind, uses }; };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test('there are three items and fresh item state', () => {
  assert.deepEqual(ITEMS, ['pepperJet', 'peaPopper', 'jamJar']);
  assert.deepEqual(createItemState(flat()), { crates: [{ x: 200, y: 360, timer: 0 }], peas: [], puddles: [] });
  assert.deepEqual(createRace(flat()).items, createItemState(flat()));
});

test('crate gives one item and returns after 8 seconds', () => {
  const race = racing();
  const [a, b] = race.racers;
  a.x = 200; b.x = 200;
  run(race, DT);
  assert.deepEqual(a.item, { kind: 'peaPopper', uses: 3 });
  assert.equal(b.item, null, 'one crate, one item');
  b.x = 400;
  a.x = 0;
  run(race, 7.9);
  b.x = 200;
  run(race, DT);
  assert.equal(b.item, null);
  run(race, 0.1);
  assert.ok(b.item);
});

test('rng picks the item and its uses', () => {
  for (const [roll, item] of [
    [0, { kind: 'pepperJet', uses: 1 }],
    [0.5, { kind: 'peaPopper', uses: 3 }],
    [0.99, { kind: 'jamJar', uses: 1 }],
  ]) {
    const race = racing();
    race.racers[0].x = 200;
    run(race, DT, {}, () => roll);
    assert.deepEqual(race.racers[0].item, item);
  }
});

test('a racer holding an item leaves the crate alone', () => {
  const race = racing();
  const r = race.racers[0];
  give(r, 'jamJar');
  r.x = 200;
  run(race, DT);
  assert.deepEqual(r.item, { kind: 'jamJar', uses: 1 });
  assert.equal(race.items.crates[0].timer, 0);
});

test('crates are not collected during countdown or while waiting to respawn', () => {
  const early = createRace(flat());
  early.racers[0].x = 200;
  run(early, 1);
  assert.equal(early.racers[0].item, null);

  const race = racing();
  Object.assign(race.racers[0], { x: 200, respawn: 0.5 });
  run(race, DT);
  assert.equal(race.racers[0].item, null);
  assert.equal(race.items.crates[0].timer, 0);
});

test('holding use fires once per press', () => {
  const race = racing();
  const r = race.racers[0];
  give(r, 'peaPopper', 3);
  run(race, 0.5, { 0: use });
  assert.equal(r.item.uses, 2);
  run(race, DT);
  run(race, DT, { 0: use });
  assert.equal(r.item.uses, 1);
});

test('items cannot be used while stunned or waiting, and that press is spent', () => {
  for (const block of [{ stun: 0.1 }, { respawn: 0.5 }]) {
    const race = racing();
    const r = race.racers[0];
    give(r, 'peaPopper', 3);
    Object.assign(r, block);
    items(race, { 0: use });
    assert.equal(r.item.uses, 3);
    assert.equal(race.items.peas.length, 0);
    Object.assign(r, { stun: 0, respawn: 0 });
    items(race, { 0: use });
    assert.equal(r.item.uses, 3, 'still the same press');
  }
});

test('pepperJet adds 700 px/s along the lean and is consumed', () => {
  const race = racing();
  const r = race.racers[0];
  give(r, 'pepperJet');
  Object.assign(r, { tilt: 0, vx: 10, vy: 0, charge: 0.5, chargeDir: 1 });
  items(race, { 0: use });
  near(r.vy, -700); near(r.vx, 10);
  assert.deepEqual([r.item, r.grounded, r.charge, r.chargeDir], [null, false, 0, 0]);

  give(r, 'pepperJet');
  Object.assign(r, { tilt: -0.5, vx: 0, vy: 0, useHeld: false });
  items(race, { 0: use });
  near(r.vx, 700 * Math.sin(-0.5)); near(r.vy, -700 * Math.cos(-0.5));
});

test('a grounded pepperJet keeps its speed through the next racer step', () => {
  const race = racing();
  const r = race.racers[0];
  give(r, 'pepperJet');
  r.tilt = MAX_LEAN;
  items(race, { 0: use });
  const vx = r.vx;
  stepRacer(r, idle, race.level.solids, DT);
  near(r.vx, vx);
});

test('peaPopper has 3 uses; a hit adds 350 px/s and 0.8 s stun', () => {
  const race = racing();
  const [a, b] = race.racers;
  give(a, 'peaPopper', 3);
  b.x = 100;
  Object.assign(b, { charge: 0.4, chargeDir: -1 });
  items(race, { 0: use });
  assert.equal(a.item.uses, 2);
  for (let i = 0; i < 20 && b.stun === 0; i++) items(race);
  near(b.vx, 350);
  assert.equal(b.stun, STUN_TIME);
  assert.deepEqual([b.charge, b.chargeDir], [0, 0]);
  assert.equal(race.items.peas.length, 0, 'the pea is used up');
  assert.deepEqual([a.stun, a.vx], [0, 0], 'never hits its shooter');
  for (let n = 0; n < 2; n++) { items(race); items(race, { 0: use }); }
  assert.equal(a.item, null);
});

for (const grounded of [true, false]) {
  test(`a pea hit ${grounded ? 'pops a grounded racer up' : 'only shoves an airborne racer sideways'}`, () => {
    const race = racing();
    const [a, b] = race.racers;
    give(a, 'peaPopper', 3);
    Object.assign(b, { x: 100, vy: 40, grounded });
    items(race, { 0: use });
    for (let i = 0; i < 20 && b.stun === 0; i++) items(race);
    near(b.vx, 350);
    assert.equal(b.vy, grounded ? -200 : 40);
    assert.equal(b.grounded, false);
  });
}

test('the pop carries a shoved racer past what friction would allow', () => {
  const race = racing();
  const [a, b] = race.racers;
  give(a, 'peaPopper', 3);
  b.x = 100;
  run(race, DT, { 0: use });
  run(race, 1);
  assert.ok(b.x - 100 > 80, `slid ${b.x - 100}`);
});

test('peas ignore racers waiting to respawn', () => {
  const race = racing();
  const [a, b] = race.racers;
  give(a, 'peaPopper', 3);
  Object.assign(b, { x: 100, respawn: 0.5 });
  items(race, { 0: use });
  for (let i = 0; i < 20; i++) items(race);
  assert.deepEqual([b.stun, b.vx], [0, 0]);
});

test('peas travel 900 px/s toward the lean and expire after 1 second', () => {
  for (const [state, dir] of [
    [{ tilt: 0 }, 1],
    [{ tilt: 0, lastDir: -1 }, -1],
    [{ tilt: 0.001, lastDir: -1 }, -1], // leftover wobble is not a lean
    [{ tilt: -0.4, lastDir: 1 }, -1],
    [{ tilt: 0.4, lastDir: -1 }, 1],
  ]) {
    const race = racing(flat({ crates: [] }));
    const r = race.racers[0];
    race.racers.slice(1).forEach(other => { other.respawn = 99; });
    give(r, 'peaPopper', 3);
    Object.assign(r, state);
    items(race, { 0: use });
    const [pea] = race.items.peas;
    assert.deepEqual([pea.vx, pea.owner], [900 * dir, 0]);
    const x = pea.x;
    for (let i = 0; i < 30; i++) items(race);
    near(pea.x - x, 450 * dir);
    for (let i = 0; i < 28; i++) items(race);
    assert.equal(race.items.peas.length, 1);
    items(race);
    assert.equal(race.items.peas.length, 0);
  }
});

test('charging a hop remembers its direction for later shots', () => {
  const r = createRacer(0, 0, STAND);
  assert.equal(r.lastDir, 1);
  r.grounded = true;
  stepRacer(r, { ...idle, left: true }, [floor], DT);
  assert.equal(r.lastDir, -1);
});

for (const [name, level] of [
  ['a thin solid', flat({ solids: [floor, { x: 60, y: 300, w: 2, h: 100 }] })],
  ['a mover', flat({ movers: [{ x: 60, y: 300, w: 2, h: 100, dx: 0, dy: 0, period: 3 }] })],
]) {
  test(`peas stop at ${name}, even in a long step`, () => {
    const race = racing(level);
    const [a, b] = race.racers;
    give(a, 'peaPopper', 3);
    b.x = 100;
    items(race, { 0: use }, 0.2);
    assert.equal(race.items.peas.length, 0);
    assert.equal(b.stun, 0);
  });
}

test('peas do not skip over a racer in a long step', () => {
  const race = racing();
  const [a, b] = race.racers;
  give(a, 'peaPopper', 3);
  b.x = 100;
  items(race, { 0: use }, 0.5);
  assert.equal(b.stun, STUN_TIME);
});

test('jamJar puddle lasts 6 seconds and lowers ground friction from 10 to 1', () => {
  const race = racing();
  const r = race.racers[0];
  give(r, 'jamJar');
  run(race, DT, { 0: use });
  assert.equal(r.item, null);
  const [puddle] = race.items.puddles;
  near(puddle.y, TOP); near(puddle.x + puddle.w / 2, r.x);
  assert.ok(r.slippery, 'the owner slips too');

  r.vx = 100;
  run(race, DT);
  near(r.vx, 100 * Math.exp(-1 * DT));
  r.x = 100;
  r.vx = 100;
  run(race, DT); // notices it left the puddle
  r.vx = 100;
  run(race, DT);
  near(r.vx, 100 * Math.exp(-10 * DT));

  run(race, 6 - 5 * DT);
  assert.equal(race.items.puddles.length, 1);
  run(race, 2 * DT);
  assert.equal(race.items.puddles.length, 0);
});

test('airborne and waiting racers do not slip', () => {
  const race = racing();
  const [a, b] = race.racers;
  race.items.puddles.push({ x: -30, y: TOP, w: 500, time: 6, mover: null, dx: 0 });
  Object.assign(a, { y: STAND - 100, grounded: false });
  b.respawn = 0.5;
  items(race);
  assert.deepEqual([a.slippery, b.slippery], [false, false]);
});

test('jam dropped in the air lands on the nearest static solid below', () => {
  const ledge = { x: -50, y: 300, w: 100, h: 20 };
  const race = racing(flat({ solids: [floor, ledge, { x: -50, y: 0, w: 100, h: 20 }] }));
  const r = race.racers[0];
  give(r, 'jamJar');
  Object.assign(r, { x: 45, y: 200, grounded: false });
  items(race, { 0: use });
  const [puddle] = race.items.puddles;
  assert.equal(puddle.y, 300);
  assert.equal(puddle.x + puddle.w, 50, 'kept on the solid');
  assert.equal(r.item, null);
});

test('jam with nothing below is kept', () => {
  const race = racing();
  const r = race.racers[0];
  give(r, 'jamJar');
  Object.assign(r, { x: -5000, grounded: false });
  items(race, { 0: use });
  assert.deepEqual(r.item, { kind: 'jamJar', uses: 1 });
  assert.equal(race.items.puddles.length, 0);
});

test('jam dropped from a ledge corner lands on that ledge', () => {
  const ledge = { x: -100, y: 200, w: 100, h: 20 };
  const race = racing(flat({ solids: [floor, ledge] }));
  const r = race.racers[0];
  give(r, 'jamJar');
  Object.assign(r, { x: 8, y: 200 - Math.sqrt(RADIUS ** 2 - 64), grounded: true });
  items(race, { 0: use });
  assert.equal(race.items.puddles[0].y, 200);
});

test('jam dropped on a mover rides along with it', () => {
  const mover = { x: 1000, y: 200, w: 100, h: 16, dx: 0, dy: -100, period: 3 };
  const race = racing(flat({ movers: [mover] }));
  const r = race.racers[0];
  Object.assign(r, { x: 1050, y: 200 - RADIUS, vx: 0, vy: 0 });
  run(race, DT);
  give(r, 'jamJar');
  run(race, DT, { 0: use });
  for (let i = 0; i < 90; i++) {
    run(race, DT);
    assert.ok(r.grounded && r.slippery, `step ${i}`);
    assert.ok(Math.abs(race.items.puddles[0].y - (r.y + RADIUS)) < 3, `step ${i}`);
  }
  assert.ok(race.items.puddles[0].y < 150);
});

test('falling while stunned with an item respawns clean', () => {
  const race = racing();
  const r = race.racers[0];
  give(r, 'peaPopper', 2);
  Object.assign(r, { y: race.level.height + 201, stun: 5, tilt: 1, slippery: true });
  run(race, 1.1);
  assert.deepEqual([r.respawn, r.stun, r.item, r.tilt, r.slippery], [0, 0, null, 0, false]);
});

for (const vx of [2000, -2000, 200, 595]) { // 595: about a full hop
  test(`a landing at ${vx} px/s kicks tilt by at most 8 rad/s`, () => {
    const r = createRacer(0, 0, STAND - 1);
    Object.assign(r, { vx, vy: 200 });
    stepRacer(r, idle, [floor], DT);
    assert.ok(r.grounded);
    near(r.tiltVel, Math.max(-8, Math.min(8, LANDING_WOBBLE * vx)));
  });
}
