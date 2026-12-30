import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, RADIUS, STUN_TIME } from '../src/sim/constants.js';
import { createRacer, stepRacer, cancelCharge } from '../src/sim/racer.js';

const floor = [{ x: -1000, y: 100, w: 2000, h: 40 }];
const idle = { left: false, right: false, use: false };
const right = { ...idle, right: true };
const left = { ...idle, left: true };
const run = (r, input, secs, solids = floor) => {
  for (let i = 0; i < Math.round(secs / DT); i++) stepRacer(r, input, solids, DT);
};
const settled = () => { const r = createRacer(0, 0, 82); run(r, idle, 0.5); return r; };

test('settles on the floor', () => {
  const r = settled();
  assert.ok(r.grounded); assert.ok(Math.abs(r.y - 82) < 0.5);
});
test('holding leans without travelling; release launches', () => {
  const r = settled(); run(r, right, 0.6);
  assert.ok(Math.abs(r.x) < 1); assert.ok(Math.abs(r.tilt - 0.9) < 0.02);
  stepRacer(r, idle, floor, DT);
  assert.ok(r.vx > 550 && r.vy < -400);
});
test('a longer hold travels farther', () => {
  const dist = s => { const r = settled(); run(r, right, s); run(r, idle, 1.5); return r.x; };
  assert.ok(dist(0.6) > dist(0.2) + 100);
});
test('left mirrors right', () => {
  const a = settled(), b = settled();
  run(a, right, 0.4); run(b, left, 0.4);
  run(a, idle, 1); run(b, idle, 1);
  assert.ok(Math.abs(a.x + b.x) < 0.01);
});
test('airborne release does not hop', () => {
  const r = createRacer(0, 0, -400); run(r, right, 0.1);
  const vy = r.vy; stepRacer(r, idle, floor, DT); assert.ok(r.vy > vy);
});
test('first direction held keeps control', () => {
  const r = settled(); run(r, right, 0.2); run(r, { ...right, left: true }, 0.2);
  assert.equal(r.chargeDir, 1); assert.ok(r.tilt > 0);
});
test('cancelCharge prevents the hop', () => {
  const r = settled(); run(r, right, 0.4); cancelCharge(r);
  stepRacer(r, idle, floor, DT); assert.ok(Math.abs(r.vx) < 1);
});
test('wobble settles upright', () => {
  const r = settled(); run(r, right, 0.6); run(r, idle, 3);
  assert.ok(Math.abs(r.tilt) < 0.02);
});

test('holding past full charge stays full and does not hop', () => {
  const r = settled(); run(r, right, 2);
  assert.equal(r.charge, 1); assert.ok(r.grounded); assert.ok(Math.abs(r.x) < 1);
});
test('stun blocks charging, drops a held charge and wears off', () => {
  const r = settled(); run(r, right, 0.3); r.stun = STUN_TIME;
  run(r, right, 0.3);
  assert.equal(r.chargeDir, 0); assert.equal(r.charge, 0);
  stepRacer(r, idle, floor, DT); assert.ok(r.grounded);
  run(r, idle, STUN_TIME);
  assert.equal(r.stun, 0);
  run(r, right, 0.1); assert.equal(r.chargeDir, 1);
});
test('sliding off a ledge drops the charge', () => {
  const ledge = [{ x: -100, y: 100, w: 110, h: 40 }];
  const r = createRacer(0, 0, 82); run(r, idle, 0.2, ledge);
  r.vx = 400; run(r, right, 0.3, ledge);
  assert.ok(!r.grounded); assert.equal(r.chargeDir, 0); assert.equal(r.charge, 0);
});
test('a wall stops sideways motion', () => {
  const solids = [...floor, { x: 100, y: -200, w: 20, h: 300 }];
  const r = settled(); run(r, right, 0.6, solids); run(r, idle, 1.5, solids);
  assert.ok(r.x <= 100 - RADIUS + 0.01); assert.ok(r.x > 40);
});
test('a ceiling stops upward motion', () => {
  const solids = [...floor, { x: -200, y: 20, w: 400, h: 10 }];
  const r = settled(); run(r, right, 0.2, solids);
  let top = r.y;
  for (let i = 0; i < 60; i++) { stepRacer(r, idle, solids, DT); top = Math.min(top, r.y); }
  assert.ok(Math.abs(top - (30 + RADIUS)) < 0.01); assert.ok(r.grounded);
});
for (const speed of [760, 3000]) {
  test(`falling at ${speed} px/s does not tunnel through a thin platform`, () => {
    const solids = [{ x: -100, y: 100, w: 200, h: 4 }];
    for (let offset = 0; offset < 50; offset += 1) {
      const r = createRacer(0, 0, offset); r.vy = speed;
      run(r, idle, 0.5, solids);
      assert.ok(r.grounded && Math.abs(r.y - (100 - RADIUS)) < 0.5, `offset ${offset}: y=${r.y}`);
    }
  });
}
test('rising at full hop speed does not pass through a thin platform', () => {
  const solids = [{ x: -100, y: 0, w: 200, h: 4 }];
  const r = createRacer(0, 0, 40); r.vy = -760;
  for (let i = 0; i < 30; i++) { stepRacer(r, idle, solids, DT); assert.ok(r.y >= 4 + RADIUS - 0.01); }
});
for (const [name, vx, vy] of [['sideways', 90, 0], ['down', 0, 120], ['up', 0, -120]]) {
  test(`rides a platform moving ${name}, even straddling two`, () => {
    const solids = [
      { x: -200, y: 100, w: 200, h: 20, vx, vy },
      { x: 0, y: 100, w: 200, h: 20, vx, vy },
    ];
    const r = createRacer(0, 0, 82);
    for (let i = 0; i < 60; i++) {
      stepRacer(r, idle, solids, DT);
      assert.ok(r.grounded, `left the platform at step ${i}`);
      for (const s of solids) { s.x += vx * DT; s.y += vy * DT; }
    }
    assert.ok(Math.abs(r.x - vx) < 1, `x=${r.x}`);
    assert.ok(Math.abs(r.y - (82 + vy)) < 1, `y=${r.y}`);
  });
}
test('both directions pressed together charges nothing', () => {
  const r = settled(); run(r, { ...left, right: true }, 0.3);
  assert.equal(r.chargeDir, 0); assert.ok(Math.abs(r.tilt) < 0.01);
});

for (const [name, input, dir] of [['right', right, 1], ['left', left, -1]]) {
  test(`a full hop ${name} lands with a wobble toward travel that settles`, () => {
    const r = settled(); run(r, input, 0.6);
    stepRacer(r, idle, floor, DT);
    for (let i = 0; i < 120 && !r.grounded; i++) stepRacer(r, idle, floor, DT);
    assert.ok(r.grounded);
    let peak = 0;
    for (let i = 0; i < 60; i++) { stepRacer(r, idle, floor, DT); peak = Math.max(peak, r.tilt * dir); }
    assert.ok(peak >= 0.3 && peak <= 0.5, `peak=${peak}`);
    run(r, idle, 2);
    assert.ok(Math.abs(r.tilt) < 0.02, `tilt=${r.tilt}`);
  });
}
test('a racer already on the ground gets no landing kick', () => {
  const r = settled(); r.vx = 400;
  for (let i = 0; i < 60; i++) {
    stepRacer(r, idle, floor, DT);
    assert.ok(r.grounded); assert.ok(Math.abs(r.tilt) < 0.001, `tilt=${r.tilt}`);
  }
});
