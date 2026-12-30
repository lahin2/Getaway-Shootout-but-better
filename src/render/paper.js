// Cut-paper shapes: jittered polygons with a flat shadow. Everything on screen is made of these.

export const PALETTE = {
  soil: '#3b2a2f', paper: '#f6ead2', leaf: '#5c9b5a', sky: '#a9d6d2', jam: '#c2374f', mustard: '#e9ac3a',
};

export const VIEW = { w: 960, h: 540 }; // logical pixels

const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// A colour between two hex colours; t = 0 gives a, t = 1 gives b.
export function mix(a, b, t) {
  const to = channels(b);
  const mixed = channels(a).map((v, i) => Math.round(v + (to[i] - v) * t));
  return '#' + mixed.map(v => v.toString(16).padStart(2, '0')).join('');
}

const SHADOW = `rgba(${channels(PALETTE.soil).join(', ')}, 0.25)`;
const SHADOW_X = 4;
const SHADOW_Y = 5;

// A small repeatable random source (mulberry32).
export function seeded(seed) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Moves each point by up to `jitter` px, the same way every time for one seed.
export function paperPoly(points, seed, jitter = 2) {
  const rng = seeded(seed);
  return points.map(p => {
    const angle = rng() * 2 * Math.PI;
    const reach = rng() * jitter;
    return { x: p.x + Math.cos(angle) * reach, y: p.y + Math.sin(angle) * reach };
  });
}

function fillPoly(ctx, points, color, dx, dy) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0].x + dx, points[0].y + dy);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x + dx, points[i].y + dy);
  ctx.closePath();
  ctx.fill();
}

// `lift` scales the shadow's offset: small pieces glued onto a bigger one sit closer to it,
// and at 0 have no shadow.
export function drawPaper(ctx, points, color, lift = 1) {
  if (lift > 0) fillPoly(ctx, points, SHADOW, SHADOW_X * lift, SHADOW_Y * lift);
  fillPoly(ctx, points, color, 0, 0);
}

// Turns [[x, y], ...] into points.
export const pts = pairs => pairs.map(([x, y]) => ({ x, y }));

// Scales, then rotates (clockwise, radians), then moves points.
export function place(points, { x = 0, y = 0, angle = 0, sx = 1, sy = 1 }) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map(p => ({
    x: x + p.x * sx * cos - p.y * sy * sin,
    y: y + p.x * sx * sin + p.y * sy * cos,
  }));
}

// A rectangle with extra points along its sides, so jitter gives it hand-cut edges.
export function slab(x, y, w, h, spacing = 60) {
  const across = Math.max(1, Math.round(w / spacing));
  const down = Math.max(1, Math.round(h / spacing));
  const points = [];
  for (let i = 0; i < across; i++) points.push({ x: x + w * i / across, y });
  for (let i = 0; i < down; i++) points.push({ x: x + w, y: y + h * i / down });
  for (let i = 0; i < across; i++) points.push({ x: x + w - w * i / across, y: y + h });
  for (let i = 0; i < down; i++) points.push({ x, y: y + h - h * i / down });
  return points;
}

export function blob(x, y, rx, ry = rx, count = 12) {
  return Array.from({ length: count }, (_, i) => {
    const angle = 2 * Math.PI * i / count;
    return { x: x + Math.cos(angle) * rx, y: y + Math.sin(angle) * ry };
  });
}

// A piece is a polygon cut once and kept, with its bounds for skipping it off screen.
export function piece(points, color, seed, { jitter = 2, lift = 1 } = {}) {
  const cut = paperPoly(points, seed, jitter);
  const xs = cut.map(p => p.x);
  const ys = cut.map(p => p.y);
  return {
    points: cut, color, lift,
    left: Math.min(...xs), right: Math.max(...xs) + SHADOW_X * lift,
    top: Math.min(...ys), bottom: Math.max(...ys) + SHADOW_Y * lift,
  };
}

// Draws the pieces that fall inside view ({left, right, top, bottom}), all moved by (dx, dy).
export function drawPieces(ctx, pieces, view, dx = 0, dy = 0) {
  for (const p of pieces) {
    if (p.right + dx < view.left || p.left + dx > view.right) continue;
    if (p.bottom + dy < view.top || p.top + dy > view.bottom) continue;
    const points = dx || dy ? p.points.map(q => ({ x: q.x + dx, y: q.y + dy })) : p.points;
    drawPaper(ctx, points, p.color, p.lift);
  }
}
