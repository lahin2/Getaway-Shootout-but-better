import {
  GRAVITY, RADIUS, HOP_MIN, HOP_MAX, CHARGE_TIME, MAX_LEAN,
  SPRING_STIFFNESS, SPRING_DAMPING, GROUND_FRICTION, MAX_SUBSTEP, GROUND_NORMAL,
  LANDING_WOBBLE, MAX_LANDING_KICK, SLIPPERY_FRICTION,
} from './constants.js';
import { closestPoint } from './geometry.js';

export function createRacer(id, x, y) {
  return {
    id, x, y, vx: 0, vy: 0, tilt: 0, tiltVel: 0,
    charge: 0, chargeDir: 0, grounded: false, stun: 0, item: null, respawn: 0,
    lastDir: 1, useHeld: false, slippery: false,
  };
}

export function cancelCharge(r) {
  r.charge = 0;
  r.chargeDir = 0;
}

// Advances one racer by dt. Moving solids carry whoever stands on them.
export function stepRacer(r, input, solids, dt) {
  r.stun = Math.max(0, r.stun - dt);
  updateCharge(r, input, dt);

  if (r.chargeDir === 0) {
    r.tiltVel += (-SPRING_STIFFNESS * r.tilt - SPRING_DAMPING * r.tiltVel) * dt;
    r.tilt += r.tiltVel * dt;
  }

  if (r.grounded) {
    r.vx *= Math.exp(-(r.slippery ? SLIPPERY_FRICTION : GROUND_FRICTION) * dt);
  }
  r.vy += GRAVITY * dt;
  const wasAirborne = !r.grounded;
  const impactVx = r.vx; // collision may change vx
  const ground = move(r, solids, dt);
  r.grounded = ground !== null;
  if (wasAirborne && r.grounded) {
    const kick = LANDING_WOBBLE * impactVx;
    r.tiltVel += Math.max(-MAX_LANDING_KICK, Math.min(kick, MAX_LANDING_KICK));
  }
  if (ground) {
    r.x += (ground.vx ?? 0) * dt;
    r.y += (ground.vy ?? 0) * dt;
  }
}

function updateCharge(r, input, dt) {
  if (!r.grounded || r.stun > 0) {
    cancelCharge(r);
    return;
  }
  // Only a lone direction starts a charge; it then keeps control until released.
  if (r.chargeDir === 0 && input.left !== input.right) {
    r.chargeDir = input.right ? 1 : -1;
    r.lastDir = r.chargeDir;
  }
  if (r.chargeDir === 0) return;

  const held = r.chargeDir === 1 ? input.right : input.left;
  if (held) {
    r.charge = Math.min(1, r.charge + dt / CHARGE_TIME);
    r.tilt = r.chargeDir * MAX_LEAN * r.charge;
    r.tiltVel = 0;
  } else {
    hop(r);
  }
}

function hop(r) {
  const speed = HOP_MIN + (HOP_MAX - HOP_MIN) * r.charge;
  r.vx = speed * Math.sin(r.tilt);
  r.vy = -speed * Math.cos(r.tilt);
  r.grounded = false; // so friction does not damp the launch
  cancelCharge(r);
}

// Moves in short substeps so nothing is skipped over. Returns the solid stood on, or null.
function move(r, solids, dt) {
  const distance = Math.max(Math.abs(r.vx), Math.abs(r.vy)) * dt;
  const steps = Math.max(1, Math.ceil(distance / MAX_SUBSTEP));
  let ground = null;
  for (let i = 0; i < steps; i++) {
    r.x += r.vx * dt / steps;
    r.y += r.vy * dt / steps;
    for (const solid of solids) {
      const normal = pushOut(r, solid);
      if (normal && normal.y < -GROUND_NORMAL) ground = solid;
    }
  }
  return ground;
}

// Separates the racer's circle from a rectangle and removes the velocity heading
// into it. Returns the contact normal, or null when they do not touch.
function pushOut(r, s) {
  const p = closestPoint(r.x, r.y, s);
  const dx = r.x - p.x;
  const dy = r.y - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= RADIUS) return null;

  let normal, depth;
  if (dist > 0) {
    normal = { x: dx / dist, y: dy / dist };
    depth = RADIUS - dist;
  } else {
    // Centre is inside the rectangle: leave by the nearest side.
    const sides = [
      { x: -1, y: 0, gap: r.x - s.x },
      { x: 1, y: 0, gap: s.x + s.w - r.x },
      { x: 0, y: -1, gap: r.y - s.y },
      { x: 0, y: 1, gap: s.y + s.h - r.y },
    ];
    normal = sides.reduce((best, side) => (side.gap < best.gap ? side : best));
    depth = normal.gap + RADIUS;
  }
  r.x += normal.x * depth;
  r.y += normal.y * depth;
  const into = r.vx * normal.x + r.vy * normal.y;
  if (into < 0) {
    r.vx -= into * normal.x;
    r.vy -= into * normal.y;
  }
  return normal;
}
