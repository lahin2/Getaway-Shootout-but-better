// The point of a rectangle nearest to (x, y); (x, y) itself when inside it.
export function closestPoint(x, y, rect) {
  return {
    x: Math.max(rect.x, Math.min(x, rect.x + rect.w)),
    y: Math.max(rect.y, Math.min(y, rect.y + rect.h)),
  };
}

export const EPSILON = 1e-9; // absorbs rounding in summed time steps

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
