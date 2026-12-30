import { RADIUS, RESPAWN_DELAY, COUNTDOWN, ROUND_LIMIT, WINS_NEEDED } from './constants.js';
import { createRacer, stepRacer, cancelCharge } from './racer.js';

const IDLE = { left: false, right: false, use: false };
const FALL_DEPTH = 200; // below the level before a racer is out
const EPSILON = 1e-9; // absorbs rounding in summed time steps

export function createRace(level, scores = [0, 0, 0, 0]) {
  const racers = level.spawns.map((p, id) => ({ ...createRacer(id, p.x, p.y), checkpoint: -1 }));
  return { level, racers, phase: 'countdown', time: 0, scores: [...scores], winner: null };
}

// Static solids, then movers placed at `time` with their current velocity.
export function solidsAt(level, time) {
  return [...level.solids, ...level.movers.map(m => {
    const angle = 2 * Math.PI * time / m.period;
    const offset = (1 - Math.cos(angle)) / 2;
    const speed = Math.PI / m.period * Math.sin(angle);
    return {
      x: m.x + m.dx * offset, y: m.y + m.dy * offset, w: m.w, h: m.h,
      vx: m.dx * speed, vy: m.dy * speed,
    };
  })];
}

export function matchWinner(scores) {
  const id = scores.findIndex(score => score >= WINS_NEEDED);
  return id === -1 ? null : id;
}

export function stepRace(race, inputs, dt) {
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
  if (race.phase === 'racing') judge(race);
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
  if (!winner && race.time >= ROUND_LIMIT - EPSILON) {
    // A racer waiting to respawn competes from where it will return.
    const progress = r => (r.respawn > 0 ? respawnPoint(race.level, r).x : r.x);
    winner = race.racers.reduce((best, r) => (progress(r) > progress(best) ? r : best));
  }
  if (!winner) return;
  race.phase = 'roundOver';
  race.winner = winner.id;
  race.scores[winner.id] += 1;
  race.racers.forEach(cancelCharge); // or the idle input would release them as hops
}

function touches(r, box) {
  const dx = r.x - Math.max(box.x, Math.min(r.x, box.x + box.w));
  const dy = r.y - Math.max(box.y, Math.min(r.y, box.y + box.h));
  return Math.hypot(dx, dy) <= RADIUS;
}
