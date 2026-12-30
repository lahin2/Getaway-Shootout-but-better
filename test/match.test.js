import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, startRound, finishRound } from '../src/match.js';
import { LEVELS } from '../src/sim/levels.js';

const rounds = (match, count) => Array.from({ length: count }, () => startRound(match));

test('a match gives humans their picks and bots the rest of the cast', () => {
  assert.deepEqual(createMatch([2], Math.random).cast, [2, 0, 1, 3]);
  assert.deepEqual(createMatch([3, 1], Math.random).cast, [3, 1, 0, 2]);
  assert.deepEqual(createMatch([3, 1], Math.random).humans, [0, 1]);
});

test('bot skills run from 0.5 to 0.9 and their order depends on the rng', () => {
  for (const [picks, skills] of [[[0], [0.5, 0.7, 0.9]], [[0, 1], [0.5, 0.9]]]) {
    const seen = [0, 0.4, 0.99].map(value => createMatch(picks, () => value).skills);
    for (const s of seen) assert.deepEqual([...s].sort(), skills);
    assert.ok(new Set(seen.map(String)).size > 1);
  }
});

test('levels rotate each round, and so does the spawn point of every racer', () => {
  const races = rounds(createMatch([0], Math.random), 4);
  assert.deepEqual(races.map(r => r.level.id), ['countertop', 'greenhouse', 'windmill', 'countertop']);
  for (let id = 0; id < 4; id++) {
    const slots = races.map(race => LEVELS.find(l => l.id === race.level.id)
      .spawns.findIndex(p => p.x === race.racers[id].x));
    assert.deepEqual([...slots].sort(), [0, 1, 2, 3]);
  }
});

test('level copies are reused, so the renderer can keep their artwork', () => {
  const races = rounds(createMatch([0], Math.random), 24);
  assert.equal(new Set(races.map(r => r.level)).size, 12);
  assert.equal(races[0].level, races[12].level);
});

test('scores carry over, and the match ends at three wins', () => {
  const match = createMatch([0], Math.random);
  const win = id => {
    const race = startRound(match);
    race.scores[id] += 1;
    return finishRound(match, race);
  };
  assert.equal(win(2), null);
  assert.equal(win(1), null);
  assert.equal(win(2), null);
  assert.deepEqual(startRound(match).scores, [0, 1, 2, 0]);
  assert.equal(win(2), 2);
});
