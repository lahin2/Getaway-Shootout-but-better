import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DT, RADIUS, COUNTDOWN, ROUND_LIMIT, RESPAWN_DELAY, HOP_MAX, MAX_LEAN,
} from '../src/sim/constants.js';
import { createRacer, stepRacer } from '../src/sim/racer.js';
import { LEVELS } from '../src/sim/levels.js';
import { createRace, stepRace, solidsAt, matchWinner } from '../src/sim/race.js';

const idle = { left: false, right: false, use: false };
const right = { ...idle, right: true };
const all = input => [input, input, input, input];
const run = (race, secs, inputs = all(idle)) => {
  for (let i = 0; i < Math.round(secs / DT); i++) stepRace(race, inputs, DT);
};
const racing = (level = LEVELS[0], scores) => {
  const race = createRace(level, scores);
  run(race, COUNTDOWN);
  assert.equal(race.phase, 'racing');
  return race;
};
const onBalloon = (race, r) => {
  const b = race.level.balloon;
  Object.assign(r, { x: b.x + b.w / 2, y: b.y + b.h / 2, vx: 0, vy: 0 });
};
const overlaps = (a, b) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
// A wide static solid holds a racer standing at p.
const standsOn = (level, p) => level.solids.some(s =>
  s.w >= 4 * RADIUS && p.x - RADIUS >= s.x && p.x + RADIUS <= s.x + s.w &&
  Math.abs(p.y - (s.y - RADIUS)) < 1e-9);

test('there are three levels with four spawns each', () => {
  assert.deepEqual(LEVELS.map(l => l.name), ['Countertop Run', 'Greenhouse Gap', 'Windmill Yard']);
  assert.equal(new Set(LEVELS.map(l => l.id)).size, 3);
  for (const l of LEVELS) assert.equal(l.spawns.length, 4);
});

test('levels have the required size, movers, checkpoints and crates', () => {
  assert.deepEqual(LEVELS.map(l => l.movers.length), [0, 2, 4]);
  for (const l of LEVELS) {
    assert.ok(l.width >= 3000 && l.width <= 4000, l.name);
    assert.equal(l.checkpoints.length, 3);
    assert.equal(l.crates.length, 5);
    const xs = l.checkpoints.map(p => p.x);
    assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
  }
});

test('spawns and checkpoints stand on wide static solids, spawns apart', () => {
  for (const l of LEVELS) {
    for (const p of [...l.spawns, ...l.checkpoints]) assert.ok(standsOn(l, p), `${l.name} ${p.x},${p.y}`);
    const xs = l.spawns.map(p => p.x).sort((a, b) => a - b);
    for (let i = 1; i < 4; i++) assert.ok(xs[i] - xs[i - 1] >= 2 * RADIUS, l.name);
  }
});

test('main route respects hop limits', () => {
  for (const l of LEVELS) {
    const solids = [...l.solids].sort((a, b) => a.x - b.x);
    for (let i = 1; i < solids.length; i++) {
      const a = solids[i - 1], b = solids[i];
      assert.ok(b.x - (a.x + a.w) <= 180, `${l.name} gap before x=${b.x}`);
      assert.ok(a.y - b.y <= 60, `${l.name} rise at x=${b.x}`);
    }
  }
});

// Searches real hops, over every charge length, from the first spawn.
function reachesBalloon(level) {
  const b = level.balloon;
  const touches = r => Math.hypot(
    r.x - Math.max(b.x, Math.min(r.x, b.x + b.w)),
    r.y - Math.max(b.y, Math.min(r.y, b.y + b.h))) <= RADIUS;
  const open = [level.spawns[0]];
  const seen = new Set();
  while (open.length) {
    open.sort((p, q) => p.x - q.x);
    const from = open.pop();
    for (const input of [right, { ...idle, left: true }]) {
      for (let ticks = 1; ticks <= 36; ticks++) {
        const r = createRacer(0, from.x, from.y);
        r.grounded = true;
        for (let i = 0; i < ticks; i++) stepRacer(r, input, level.solids, DT);
        let still = 0;
        for (let i = 0; i < 240 && still < 30 && r.y <= level.height + 200; i++) {
          stepRacer(r, idle, level.solids, DT);
          if (touches(r)) return true;
          still = r.grounded ? still + 1 : 0;
        }
        if (still < 30) continue;
        const key = `${Math.round(r.x / 12)},${Math.round(r.y / 12)}`;
        if (!seen.has(key)) {
          seen.add(key);
          open.push({ x: r.x, y: r.y });
        }
      }
    }
  }
  return false;
}

for (const level of LEVELS) {
  test(`${level.name} can be finished on static solids alone`, () => {
    assert.ok(reachesBalloon(level));
  });
}

test('movers never come within a standing racer of static ground', () => {
  for (const l of LEVELS) {
    const bands = l.solids.map(s => ({ x: s.x, y: s.y - 2 * RADIUS, w: s.w, h: s.h + 2 * RADIUS }));
    for (let t = 0; t < 12; t += 0.05) {
      for (const m of solidsAt(l, t).slice(l.solids.length)) {
        assert.ok(!bands.some(band => overlaps(m, band)), `${l.name} mover at ${m.x},${m.y}`);
      }
    }
  }
});

test('solidsAt moves movers along their path with matching velocity', () => {
  const level = { solids: [{ x: 0, y: 0, w: 1, h: 1 }], movers: [{ x: 10, y: 20, w: 5, h: 6, dx: 40, dy: -80, period: 4 }] };
  assert.deepEqual(solidsAt(level, 0)[0], level.solids[0]);
  const half = solidsAt(level, 2)[1];
  assert.ok(Math.abs(half.x - 50) < 1e-9 && Math.abs(half.y + 60) < 1e-9);
  const e = 1e-6;
  const [a, m, b] = [1 - e, 1, 1 + e].map(t => solidsAt(level, t)[1]);
  assert.ok(Math.abs(m.vx - (b.x - a.x) / (2 * e)) < 1e-4);
  assert.ok(Math.abs(m.vy - (b.y - a.y) / (2 * e)) < 1e-4);
  assert.equal(m.w, 5);
});

test('a racer standing on a level mover stays on it for a full period', () => {
  for (const level of LEVELS) {
    level.movers.forEach((mover, n) => {
      const race = racing(level);
      const r = race.racers[0];
      Object.assign(r, { x: mover.x + mover.w / 2, y: mover.y - RADIUS, vx: 0, vy: 0 });
      for (let i = 0; i < Math.round(mover.period / DT); i++) {
        run(race, DT);
        const m = solidsAt(level, race.time)[level.solids.length + n];
        assert.ok(r.grounded, `${level.name} mover ${n} lost at step ${i}`);
        assert.ok(Math.abs(r.x - (m.x + m.w / 2)) < 3, `${level.name} mover ${n} x drift`);
        assert.ok(Math.abs(r.y - (m.y - RADIUS)) < 3, `${level.name} mover ${n} y drift`);
      }
    });
  }
});

test('movers do not jump when the countdown ends', () => {
  for (const level of LEVELS) {
    const before = solidsAt(level, COUNTDOWN), after = solidsAt(level, 0);
    before.forEach((s, i) => {
      assert.ok(Math.abs(s.x - after[i].x) < 1e-6 && Math.abs(s.y - after[i].y) < 1e-6, level.name);
    });
  }
});

test('racers cannot move during countdown', () => {
  const race = createRace(LEVELS[0]);
  const xs = race.racers.map(r => r.x);
  run(race, 2.9, all(right));
  assert.equal(race.phase, 'countdown');
  assert.deepEqual(race.racers.map(r => r.x), xs);
  assert.ok(race.racers.every(r => r.grounded && r.charge === 0));
});

test('time resets when racing begins', () => {
  const race = racing();
  assert.equal(race.time, 0);
  assert.equal(race.winner, null);
});

test('createRace copies the scores', () => {
  const scores = [0, 1, 0, 0];
  const race = racing(LEVELS[0], scores);
  onBalloon(race, race.racers[1]);
  run(race, DT);
  assert.deepEqual(race.scores, [0, 2, 0, 0]);
  assert.deepEqual(scores, [0, 1, 0, 0]);
});

test('touching the balloon wins', () => {
  const race = racing();
  onBalloon(race, race.racers[2]);
  run(race, DT);
  assert.equal(race.winner, 2);
  assert.deepEqual(race.scores, [0, 0, 1, 0]);
  assert.equal(race.phase, 'roundOver');
});

test('simultaneous touch awards one win', () => {
  const race = racing();
  onBalloon(race, race.racers[3]);
  onBalloon(race, race.racers[1]);
  run(race, DT);
  assert.equal(race.winner, 1);
  assert.equal(race.scores.reduce((a, b) => a + b), 1);
});

test('after the round is over input is ignored and the result is fixed', () => {
  const race = racing();
  onBalloon(race, race.racers[2]);
  run(race, DT);
  const x = race.racers[0].x;
  run(race, 1, all(right));
  assert.equal(race.racers[0].x, x);
  assert.equal(race.racers[0].charge, 0);
  onBalloon(race, race.racers[0]);
  run(race, ROUND_LIMIT + 1);
  assert.equal(race.winner, 2);
  assert.deepEqual(race.scores, [0, 0, 1, 0]);
});

test('falling respawns at the spawn before any checkpoint', () => {
  const race = racing();
  const r = race.racers[1];
  Object.assign(r, { y: race.level.height + 201, vx: 300, tilt: 1, stun: 0.5, item: 'jam' });
  run(race, DT);
  assert.equal(r.respawn, RESPAWN_DELAY);
  run(race, 0.5);
  assert.ok(r.respawn > 0 && r.y > race.level.height, 'out of play while waiting');
  run(race, 0.6);
  const spawn = race.level.spawns[1];
  assert.ok(Math.hypot(r.x - spawn.x, r.y - spawn.y) < 40);
  assert.deepEqual([r.respawn, r.vx, r.tilt, r.stun, r.item], [0, 0, 0, 0, null]);
});

test('falling respawns at last checkpoint', () => {
  const race = racing();
  const r = race.racers[0];
  const [, second] = race.level.checkpoints;
  Object.assign(r, { x: second.x + 5, y: second.y, vx: 0, vy: 0 });
  run(race, DT);
  Object.assign(r, { x: 100, y: race.level.height + 201 });
  run(race, 1.1);
  assert.ok(Math.hypot(r.x - second.x, r.y - second.y) < 40, `${r.x},${r.y}`);
});

test('a racer waiting to respawn cannot win by touch', () => {
  const race = racing();
  const r = race.racers[0];
  onBalloon(race, r);
  r.respawn = RESPAWN_DELAY;
  run(race, DT);
  assert.equal(race.winner, null);
  assert.equal(race.phase, 'racing');
});

test('time limit picks the racer with greatest x', () => {
  const race = racing();
  run(race, ROUND_LIMIT - 0.1);
  assert.equal(race.phase, 'racing');
  race.racers[2].x = race.racers[3].x + 30;
  run(race, 0.1);
  assert.equal(race.phase, 'roundOver');
  assert.equal(race.winner, 2);
});

test('time limit ties go to the lowest id', () => {
  const race = racing();
  run(race, ROUND_LIMIT - 0.1);
  race.racers[2].x = race.racers[1].x = 400;
  run(race, 0.1);
  assert.equal(race.winner, 1);
});

test('matchWinner needs three', () => {
  assert.equal(matchWinner([2, 0, 0, 0]), null);
  assert.equal(matchWinner([1, 3, 0, 0]), 1);
});

for (const [how, end] of [
  ['a touch', race => onBalloon(race, race.racers[2])],
  ['the time limit', race => { race.time = ROUND_LIMIT - DT; }],
]) {
  test(`a round ended by ${how} drops held charges without hopping`, () => {
    const race = racing();
    run(race, 0.3, all(right));
    assert.ok(race.racers[0].charge > 0);
    end(race);
    run(race, DT, all(right));
    assert.equal(race.phase, 'roundOver');
    assert.ok(race.racers.every(r => r.charge === 0 && r.chargeDir === 0));
    const { x, y } = race.racers[0];
    run(race, 0.5);
    assert.ok(race.racers[0].grounded);
    assert.ok(Math.abs(race.racers[0].x - x) < 1 && Math.abs(race.racers[0].y - y) < 1);
  });
}

for (const [name, checkpoint] of [['spawn', -1], ['checkpoint', 1]]) {
  test(`at the time limit a waiting racer competes from its ${name}`, () => {
    const race = racing();
    const r = race.racers[0];
    const point = checkpoint < 0 ? race.level.spawns[0] : race.level.checkpoints[checkpoint];
    Object.assign(r, { checkpoint, x: race.level.width, y: race.level.height + 300, respawn: RESPAWN_DELAY });
    race.racers[1].x = point.x - 1;
    race.racers[2].x = point.x - 2;
    race.racers[3].x = point.x - 3;
    race.time = ROUND_LIMIT - DT;
    run(race, DT);
    assert.equal(race.winner, 0, 'respawn point is ahead');

    const other = racing();
    Object.assign(other.racers[0], { checkpoint, x: other.level.width, y: other.level.height + 300, respawn: RESPAWN_DELAY });
    other.racers[1].x = point.x - 1;
    other.racers[2].x = point.x - 2;
    other.racers[3].x = point.x + 1;
    other.time = ROUND_LIMIT - DT;
    run(other, DT);
    assert.equal(other.winner, 3, 'fall position does not count');
  });
}

for (const [name, item] of [['at full hop speed', null], ['on a Pepper Jet', { kind: 'pepperJet', uses: 1 }]]) {
  test(`a winner arriving ${name} stays by the balloon on every level`, () => {
    for (const level of LEVELS) {
      const { balloon } = level;
      for (const climbing of [-1, 1]) { // on the way up, and on the way down
        for (const y of [balloon.y + 10, balloon.y + 40, balloon.y + 70]) {
          const race = racing(level);
          const [r] = race.racers;
          Object.assign(r, {
            x: balloon.x - RADIUS - 5, y, grounded: false, tilt: MAX_LEAN, item: item && { ...item },
            vx: HOP_MAX * Math.sin(MAX_LEAN), vy: climbing * HOP_MAX * Math.cos(MAX_LEAN),
          });
          const inputs = [{ ...idle, use: item !== null }, idle, idle, idle];
          // The jet fires on the first step, before the touch.
          for (let i = 0; i < 10 && race.phase === 'racing'; i++) stepRace(race, inputs, DT);
          const where = `${level.name}, y ${y}, vy ${climbing}`;
          assert.equal(race.winner, 0, where);
          assert.equal(r.item, null, where);
          for (let i = 0; i < Math.round(2 / DT); i++) {
            stepRace(race, all(idle), DT);
            assert.equal(r.respawn, 0, where);
          }
          assert.ok(r.x > balloon.x - 2 * RADIUS && r.x < level.width - RADIUS, `${where}: x ${r.x}`);
          assert.ok(r.grounded && r.y < level.height, `${where}: y ${r.y}`);
        }
      }
    }
  });
}
