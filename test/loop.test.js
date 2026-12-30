import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../src/loop.js';
import { DT } from '../src/sim/constants.js';

function countSteps(maxSteps) {
  const steps = [];
  const tick = createClock(dt => steps.push(dt), maxSteps);
  return elapsed => {
    steps.length = 0;
    tick(elapsed);
    assert.ok(steps.every(dt => dt === DT));
    return steps.length;
  };
}

test('clock runs 6 steps for 0.1 s with maxSteps 10', () => {
  assert.equal(countSteps(10)(0.1), 6);
});

test('clock runs at most 5 steps after a 60 s gap and drops the backlog', () => {
  const tick = countSteps();
  assert.equal(tick(60), 5);
  assert.equal(tick(0), 0);
  assert.equal(tick(DT), 1);
});

test('clock carries time shorter than a step over to the next frame', () => {
  const tick = countSteps();
  const total = Array.from({ length: 144 }, () => tick(1 / 144)).reduce((a, b) => a + b);
  assert.equal(total, 60);
});
