import {
  RADIUS, STUN_TIME, GROUND_NORMAL, SURFACE_TOLERANCE, CRATE_SIZE, CRATE_RESPAWN,
  PEPPER_THRUST, PEA_USES, PEA_SPEED, PEA_RADIUS, PEA_LIFE, PEA_PUSH, PEA_POP, AIM_DEADZONE,
  PUDDLE_WIDTH, PUDDLE_LIFE,
} from './constants.js';
import { closestPoint, solidsAt, EPSILON } from './geometry.js';
import { cancelCharge } from './racer.js';

export const ITEMS = ['pepperJet', 'peaPopper', 'jamJar'];

// Crates: timer is the seconds until it returns, 0 while it can be taken.
// Peas: {x, y, vx, owner, life}. Puddles: {x, y, w, time, mover, dx}, where x is
// the left end, y the surface, and mover the index of the mover it rides (or null).
export function createItemState(level) {
  return { crates: level.crates.map(({ x, y }) => ({ x, y, timer: 0 })), peas: [], puddles: [] };
}

export function stepItems(race, inputs, rng, dt) {
  const { level, racers, items } = race;
  const solids = solidsAt(level, race.time);
  stepPuddles(items, solids.slice(level.solids.length), dt);
  for (const crate of items.crates) crate.timer = countDown(crate.timer, dt);

  for (const r of racers) {
    const use = inputs[r.id].use;
    const pressed = use && !r.useHeld;
    r.useHeld = use; // tracked even when blocked, so a held button never fires later
    if (r.respawn > 0) continue;
    collect(items, r, rng);
    if (pressed && r.stun === 0 && r.item) useItem(race, r, solids);
  }

  items.peas = items.peas.filter(pea => flies(pea, racers, solids, dt));
  for (const r of racers) r.slippery = items.puddles.some(puddle => slipsOn(r, puddle));
}

function countDown(time, dt) {
  return time - dt > EPSILON ? time - dt : 0;
}

function stepPuddles(items, movers, dt) {
  for (const p of items.puddles) {
    p.time = countDown(p.time, dt);
    if (p.mover === null) continue;
    p.x = movers[p.mover].x + p.dx;
    p.y = movers[p.mover].y;
  }
  items.puddles = items.puddles.filter(p => p.time > 0);
}

function collect(items, r, rng) {
  if (r.item) return;
  const half = CRATE_SIZE / 2;
  const crate = items.crates.find(c => c.timer === 0 &&
    distance(r, { x: c.x - half, y: c.y - half, w: CRATE_SIZE, h: CRATE_SIZE }) <= RADIUS);
  if (!crate) return;
  crate.timer = CRATE_RESPAWN;
  const kind = ITEMS[Math.floor(rng() * ITEMS.length)];
  r.item = { kind, uses: kind === 'peaPopper' ? PEA_USES : 1 };
}

function distance(point, rect) {
  const p = closestPoint(point.x, point.y, rect);
  return Math.hypot(point.x - p.x, point.y - p.y);
}

function useItem(race, r, solids) {
  if (r.item.kind === 'pepperJet') pepperJet(r);
  else if (r.item.kind === 'peaPopper') shootPea(race.items, r);
  else if (!dropJam(race, r, solids)) return; // nowhere to put it, so keep it
  r.item.uses -= 1;
  if (r.item.uses === 0) r.item = null;
}

function pepperJet(r) {
  r.vx += PEPPER_THRUST * Math.sin(r.tilt);
  r.vy -= PEPPER_THRUST * Math.cos(r.tilt);
  r.grounded = false; // so friction does not eat the thrust
  cancelCharge(r);
}

function shootPea(items, r) {
  items.peas.push({ x: r.x, y: r.y, vx: aimDirection(r) * PEA_SPEED, owner: r.id, life: PEA_LIFE });
}

// The side a pea would leave on. A nearly upright body is only wobbling, so it
// aims where the last hop was aimed.
export function aimDirection(r) {
  return Math.abs(r.tilt) > AIM_DEADZONE ? Math.sign(r.tilt) : r.lastDir;
}

// Moves a pea in short substeps. Returns false once it is spent.
function flies(pea, racers, solids, dt) {
  const time = Math.min(dt, pea.life);
  const steps = Math.ceil(Math.abs(pea.vx) * time / PEA_RADIUS);
  for (let i = 0; i < steps; i++) {
    pea.x += pea.vx * time / steps;
    if (solids.some(s => distance(pea, s) < PEA_RADIUS)) return false;
    const hit = racers.find(r => r.id !== pea.owner && r.respawn === 0 &&
      Math.hypot(r.x - pea.x, r.y - pea.y) <= RADIUS + PEA_RADIUS);
    if (hit) {
      hit.vx += Math.sign(pea.vx) * PEA_PUSH;
      if (hit.grounded) {
        hit.vy = -PEA_POP;
        hit.grounded = false;
      }
      hit.stun = STUN_TIME;
      cancelCharge(hit);
      return false;
    }
  }
  pea.life = countDown(pea.life, dt);
  return pea.life > 0;
}

// The solid holding up a grounded racer, which may be under its edge only.
function supportOf(r, solids) {
  return solids.find(s => {
    const p = closestPoint(r.x, r.y, s);
    return distance(r, s) <= RADIUS + SURFACE_TOLERANCE && p.y - r.y > RADIUS * GROUND_NORMAL;
  });
}

function staticBelow(r, solids) {
  const below = solids.filter(s => r.x >= s.x && r.x <= s.x + s.w && s.y >= r.y);
  return below.sort((a, b) => a.y - b.y)[0];
}

function dropJam(race, r, solids) {
  const { level, items } = race;
  const ground = (r.grounded && supportOf(r, solids)) || staticBelow(r, level.solids);
  if (!ground) return false;
  const w = Math.min(PUDDLE_WIDTH, ground.w);
  const x = Math.max(ground.x, Math.min(r.x - w / 2, ground.x + ground.w - w));
  const index = solids.indexOf(ground) - level.solids.length;
  const mover = index >= 0 ? index : null;
  items.puddles.push({ x, y: ground.y, w, time: PUDDLE_LIFE, mover, dx: x - ground.x });
  return true;
}

export function slipsOn(r, puddle) {
  return r.respawn === 0 && r.grounded && r.x >= puddle.x && r.x <= puddle.x + puddle.w &&
    Math.abs(r.y + RADIUS - puddle.y) <= SURFACE_TOLERANCE;
}
