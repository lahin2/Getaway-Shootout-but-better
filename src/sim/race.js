import {
  RADIUS, RESPAWN_DELAY, COUNTDOWN, ROUND_LIMIT, WINS_NEEDED, FALL_DEPTH,
} from './constants.js';
import { closestPoint, solidsAt, EPSILON } from './geometry.js';
import { createRacer, stepRacer, cancelCharge } from './racer.js';
import { createItemState, stepItems } from './items.js';

const IDLE = { left: false, right: false, use: false };

export { solidsAt };

export function createRace(level, scores = [0, 0, 0, 0]) {
  const racers = level.spawns.map((p, id) => ({ ...createRacer(id, p.x, p.y), checkpoint: -1 }));
  return {
    level, racers, items: createItemState(level),
    phase: 'countdown', time: 0, scores: [...scores], winner: null,
    timedOut: false, // whether the time limit decided the round
  };
}

export function matchWinner(scores) {
  const id = scores.findIndex(score => score >= WINS_NEEDED);
  return id === -1 ? null : id;
}

export function stepRace(race, inputs, dt, rng = () => 0.5) {
  race.time += dt;
  if (race.phase === 'countdown' && race.time >= COUNTDOWN - EPSILON) {
    race.phase = 'racing';
    race.time = 0;
  }
  const solids = solidsAt(race.level, race.time);
  for (const r of race.racers) {
    if (r.respawn > 0) waitToRespawn(race.level, r, dt);
    else advance(race.level, r, race.phase === 'racing' ? inputs[r.id] : IDLE, solids, dt);
  }
  if (race.phase !== 'racing') return;
  stepItems(race, inputs, rng, dt);
  judge(race);
}

function advance(level, r, input, solids, dt) {
  stepRacer(r, input, solids, dt);
  if (r.y > level.height + FALL_DEPTH) {
    r.respawn = RESPAWN_DELAY;
    return;
  }
  level.checkpoints.forEach((p, i) => {
    if (r.x > p.x && i > r.checkpoint) r.checkpoint = i;
  });
}

function waitToRespawn(level, r, dt) {
  r.respawn -= dt;
  if (r.respawn > EPSILON) return;
  const point = respawnPoint(level, r);
  Object.assign(r, createRacer(r.id, point.x, point.y));
}

function respawnPoint(level, r) {
  return r.checkpoint < 0 ? level.spawns[r.id] : level.checkpoints[r.checkpoint];
}

// Ends the round on a balloon touch or at the time limit. Ties go to the lowest id.
function judge(race) {
  const { balloon } = race.level;
  let winner = race.racers.find(r => r.respawn === 0 && touches(r, balloon));
  if (winner) winner.vx = 0; // or they would fly on past it and off the level
  if (!winner && race.time >= ROUND_LIMIT - EPSILON) {
    // A racer waiting to respawn competes from where it will return.
    const progress = r => (r.respawn > 0 ? respawnPoint(race.level, r).x : r.x);
    winner = race.racers.reduce((best, r) => (progress(r) > progress(best) ? r : best));
    race.timedOut = true;
  }
  if (!winner) return;
  race.phase = 'roundOver';
  race.winner = winner.id;
  race.scores[winner.id] += 1;
  race.racers.forEach(cancelCharge); // or the idle input would release them as hops
}

export function touches(r, box) {
  const p = closestPoint(r.x, r.y, box);
  return Math.hypot(r.x - p.x, r.y - p.y) <= RADIUS;
}
