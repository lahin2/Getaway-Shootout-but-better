import { RADIUS, CRATE_SIZE, PEA_RADIUS } from '../sim/constants.js';
import { solidsAt } from '../sim/geometry.js';
import { VIEW, PALETTE, mix, pts, slab, blob, place, piece, paperPoly, drawPaper, drawPieces } from './paper.js';
import { CAST, drawRacer } from './cast.js';
import { SKY_SHARE, buildBackdrop, drawBackdrop } from './backdrop.js';
import { drawHud, drawItem, drawMarker } from './hud.js';

const { soil, paper, leaf, sky, jam, mustard } = PALETTE;

// Camera.

const MARGIN = 80; // view px kept clear around every human
const MIN_ZOOM = 0.5;
const LOOK_AHEAD = 0.6; // share of the spare width shown ahead of the leading human

// The view's top left corner in the level, and its scale: view = (level - corner) * zoom.
// With no humans it follows the leading racer.
export function cameraFor(race, humanIds) {
  const { level, racers } = race;
  const followed = humanIds.length
    ? humanIds.map(id => racers[id])
    : [racers.reduce((best, r) => (r.x > best.x ? r : best))];
  const xs = followed.map(r => r.x);
  // Someone falling is followed only as far as the bottom of the level.
  const ys = followed.map(r => Math.min(r.y, level.height - MARGIN));
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];

  const zoom = Math.max(MIN_ZOOM, Math.min(1,
    (VIEW.w - 2 * MARGIN) / (right - left), (VIEW.h - 2 * MARGIN) / (bottom - top)));
  const w = VIEW.w / zoom;
  const h = VIEW.h / zoom;
  const margin = MARGIN / zoom;

  // Negative spare width means they no longer fit: the leader stays in view, and the
  // space ahead grows back as the others drop further behind.
  const spare = w - 2 * margin - (right - left);
  const ahead = Math.min(Math.abs(spare), w - 2 * margin) * LOOK_AHEAD;
  const x = right + margin + ahead - w;

  const y = Math.min((level.height - h) * SKY_SHARE, top - margin);
  return {
    x: Math.max(0, Math.min(x, level.width - w)),
    y: Math.max(y, bottom + margin - h),
    zoom,
  };
}

// Platforms. Each look turns a solid's rectangle into pieces; its top edge is always at y.

const DEEP = 420; // how far ground-standing shapes run on below the level

const wood = mix(mustard, soil, 0.45);
const darkWood = mix(mustard, soil, 0.65);
const clay = mix(jam, mustard, 0.45);
const TOP = { jitter: 1 }; // surfaces stay close to where feet land
const ON = { lift: 0.3 }; // glued onto the shape behind

// A post holding up something that would otherwise hang in the air.
const post = (x, y) => [slab(x - 5, y, 10, 540 + DEEP - y), mix(soil, paper, 0.45), ON];

function spaced(w, gap, draw) {
  const count = Math.max(1, Math.round(w / gap));
  return Array.from({ length: count }, (_, i) => draw(w / count * i, w / count, i)).flat();
}

export const LOOKS = {
  counter: (x, y, w, h) => [
    [slab(x + 6, y + 10, w - 12, h - 10), wood],
    ...spaced(w - 12, 130, (dx, step) => [
      [slab(x + 16 + dx, y + 34, step - 20, 58), darkWood, ON],
      [blob(x + 6 + dx + step / 2, y + 62, 7, 7, 8), mustard, ON],
      [slab(x + 16 + dx, y + 104, step - 20, 300), darkWood, ON],
    ]),
    [slab(x, y, w, 20), mustard, TOP],
  ],
  shelf: (x, y, w, h) => [
    ...[x + 26, x + w - 26].map(px => [pts([[px - 6, y + h - 4], [px + 6, y + h - 4], [px + 4, y + h + 34], [px - 4, y + h + 34]]), darkWood]),
    [slab(x, y, w, h), wood, TOP],
    [slab(x, y, w, 9), mustard, { ...TOP, ...ON }],
  ],
  block: (x, y, w, h) => [
    [slab(x, y, w, h), wood, TOP],
    ...spaced(w, 45, (dx, step, i) => (i % 2 ? [[slab(x + dx, y + 8, step, h - 8), darkWood, { lift: 0 }]] : [])),
    [slab(x, y, w, 12), mustard, { ...TOP, ...ON }],
  ],
  pan: (x, y, w, h) => [
    post(x + w / 2, y + h),
    [pts([[x + w - 14, y + 6], [x + w + 4, y + 10], [x + w + 14, y + 52], [x + w + 4, y + 54]]), jam],
    [pts([[x, y], [x + w / 2, y], [x + w, y], [x + w - 8, y + h + 6], [x + 8, y + h + 6]]), mix(soil, sky, 0.12), TOP],
    [slab(x - 2, y, w + 4, 7), mix(soil, sky, 0.5), { ...TOP, ...ON }],
  ],
  bench: (x, y, w, h) => [
    [slab(x + 8, y + 10, w - 16, h - 10), darkWood],
    ...spaced(w - 16, 74, (dx, step) => [[slab(x + 12 + dx, y + 30, step - 8, h), wood, ON]]),
    [slab(x, y, w, 20), leaf, TOP],
  ],
  planter: (x, y, w, h) => [
    [slab(x + 8, y + 18, w - 16, h - 18), clay],
    ...spaced(w - 16, 40, (dx, step, i) => [
      [blob(x + 8 + dx + step / 2, y + 28, 10, 13 + (i % 2) * 7, 8), mix(leaf, soil, 0.15), ON],
    ]),
    [slab(x, y, w, 24), mix(clay, soil, 0.2), TOP],
    [slab(x, y, w, 7), leaf, { ...TOP, ...ON }],
  ],
  glass: (x, y, w, h) => [
    post(x + 24, y + h), post(x + w - 24, y + h),
    [slab(x, y, w, h), mix(leaf, soil, 0.55), TOP],
    ...spaced(w - 6, 52, (dx, step) => [[slab(x + 6 + dx, y + 8, step - 6, h - 12), mix(sky, '#ffffff', 0.3), { ...TOP, lift: 0 }]]),
  ],
  crates: (x, y, w, h) => [
    [slab(x, y, w, h), wood, TOP],
    ...Array.from({ length: Math.ceil(h / 100) }, (_, i) => y + i * 100).flatMap(top => [
      [slab(x + 12, top + 14, w - 24, 76), darkWood, { lift: 0 }],
      [pts([[x + 12, top + 14], [x + 28, top + 14], [x + w - 12, top + 90], [x + w - 28, top + 90]]), wood, ON],
    ]),
    [slab(x, y, w, 9), mustard, { ...TOP, ...ON }],
  ],
  dock: (x, y, w, h) => [
    ...spaced(w - 12, 58, (dx, step, i) => [[slab(x + 6 + dx, y + 10, step, h - 10), i % 2 ? wood : darkWood, { lift: 0.5 }]]),
    [slab(x, y, w, 18), mustard, TOP],
  ],
  hay: (x, y, w, h) => [
    [slab(x, y, w, h), mix(mustard, soil, 0.18), TOP],
    ...spaced(w - 20, 44, (dx, step, i) => [
      [slab(x + 12 + dx, y + 30 + (i % 3) * 14, 26, 4), mix(mustard, paper, 0.4), { lift: 0 }],
      [slab(x + 18 + dx, y + 92 + (i % 2) * 16, 26, 4), mix(mustard, soil, 0.4), { lift: 0 }],
    ]),
    [slab(x, y + 70, w, 8), jam, ON],
    [slab(x, y, w, 9), mix(mustard, paper, 0.35), { ...TOP, ...ON }],
  ],
  meadow: (x, y, w, h) => [
    [slab(x + 4, y + 8, w - 8, h - 8), mix(soil, mustard, 0.2)],
    ...spaced(w - 8, 90, (dx, step, i) => [
      [blob(x + 4 + dx + step / 2, y + 62 + (i % 2) * 22, 13, 9, 8), mix(soil, mustard, 0.38), { lift: 0 }],
    ]),
    [[...slab(x, y, w, 0, 30).slice(0, Math.round(w / 30) + 1),
      ...spaced(w, 26, (dx, step) => [{ x: x + w - dx, y: y + 16 }, { x: x + w - dx - step / 2, y: y + 30 }]),
      { x, y: y + 16 }], leaf, TOP],
  ],
  // Movers. A jam-red edge marks everything that moves.
  pane: (x, y, w, h) => [
    [slab(x, y, w, h), jam, TOP],
    [slab(x + 5, y + 6, w - 10, h - 12), mix(sky, '#ffffff', 0.3), { ...TOP, lift: 0 }],
  ],
  tray: (x, y, w, h) => [
    [slab(x, y, w, h), soil, TOP],
    ...spaced(w, 16, (dx, step) => [[blob(x + dx + step / 2, y + 12, 6, 5, 7), leaf, { lift: 0 }]]),
    [slab(x, y, w, 6), jam, { ...TOP, ...ON }],
  ],
  sail: (x, y, w, h) => [
    [slab(x, y, w, h), darkWood, TOP],
    ...(w > h
      ? spaced(w - 4, 20, (dx, step) => [[slab(x + 4 + dx, y + 7, step - 4, h - 10), paper, { ...TOP, lift: 0 }]])
      : spaced(h - 4, 20, (dy, step) => [[slab(x + 5, y + 4 + dy, w - 10, step - 4), paper, { ...TOP, lift: 0 }]])),
    [slab(x, y, w, 6), jam, { ...TOP, ...ON }],
  ],
};

// The look of every solid, then every mover, in the order the level lists them.
export const DRESSING = {
  countertop: {
    solids: ['counter', 'shelf', 'shelf', 'block', 'pan', 'pan', 'counter', 'shelf', 'shelf', 'pan', 'counter'],
    movers: [],
  },
  greenhouse: {
    solids: ['bench', 'planter', 'planter', 'glass', 'glass', 'planter', 'planter', 'glass', 'planter', 'glass', 'bench'],
    movers: ['pane', 'tray'],
  },
  windmill: {
    solids: ['dock', 'crates', 'crates', 'dock', 'meadow', 'crates', 'meadow', 'crates', 'hay', 'crates', 'crates', 'meadow'],
    movers: ['sail', 'sail', 'sail', 'sail'],
  },
};

const dress = (look, { x, y, w, h }, seed) =>
  LOOKS[look](x, y, w, h).map(([points, color, options], i) => piece(points, color, seed + i, options));

// Everything about a level that keeps its shape is cut once and kept.
const cutLevels = new WeakMap();

function artFor(level) {
  let art = cutLevels.get(level);
  if (!art) {
    const { solids, movers } = DRESSING[level.id];
    art = {
      backdrop: buildBackdrop(level),
      solids: level.solids.flatMap((s, i) => {
        const grounded = s.y + s.h >= level.height;
        return dress(solids[i], grounded ? { ...s, h: s.h + DEEP } : s, 100 * i);
      }),
      movers: level.movers.map((m, i) => dress(movers[i], { x: 0, y: 0, w: m.w, h: m.h }, 5000 + 100 * i)),
    };
    cutLevels.set(level, art);
  }
  return art;
}

// Things in the level.

const cutAll = (shapes, seed) =>
  shapes.map(([points, color, options], i) => piece(points, color, seed + i, options));

// Drawn from the middle of the balloon's touch box. It leans left, clear of the level's edge.
const BALLOON = cutAll([
  [pts([[-24, 6], [-20, 6], [-54, -66], [-60, -66]]), soil, ON],
  [pts([[20, 6], [24, 6], [16, -66], [10, -66]]), soil, ON],
  [pts([[-46, -58], [2, -58], [36, -98], [56, -140], [52, -186], [22, -220], [-22, -232], [-66, -220], [-96, -186], [-100, -140], [-80, -98]]), jam],
  [pts([[-34, -58], [-10, -58], [12, -98], [22, -140], [18, -190], [-22, -232], [-62, -190], [-66, -140], [-56, -98]]), paper, ON],
  [pts([[-26, -58], [-18, -58], [-10, -98], [-6, -140], [-8, -190], [-22, -232], [-36, -190], [-38, -140], [-34, -98]]), mustard, ON],
  [slab(-48, -62, 52, 10), soil, ON],
  [pts([[-28, 4], [28, 4], [24, 44], [-24, 44]]), wood],
  [slab(-24, 18, 48, 6), darkWood, { lift: 0 }],
  [slab(-23, 30, 46, 6), darkWood, { lift: 0 }],
  [slab(-30, -2, 60, 10), mustard, ON],
], 8000);

// Drawn from the foot of the pole.
const POLE = cutAll([[slab(-3, -74, 6, 74), soil, ON]], 8100);
const FLAG = pts([[3, -72], [40, -64], [30, -55], [40, -46], [3, -42]]);
const FLAGS = { ahead: cutAll([[FLAG, jam, ON]], 8110), passed: cutAll([[FLAG, leaf, ON]], 8110) };

// A paper parcel, unlike the wooden crates that can be stood on.
const half = CRATE_SIZE / 2;
const PARCEL = cutAll([
  [slab(-half, -half, CRATE_SIZE, CRATE_SIZE), paper, { jitter: 1 }],
  [slab(-3.5, -half, 7, CRATE_SIZE), jam, { jitter: 0.5, lift: 0 }],
  [slab(-half, -3.5, CRATE_SIZE, 7), jam, { jitter: 0.5, lift: 0 }],
  [pts([[0, -half], [-13, -half - 10], [-15, -half - 1]]), jam, { jitter: 0.5, lift: 0.3 }],
  [pts([[0, -half], [13, -half - 10], [15, -half - 1]]), jam, { jitter: 0.5, lift: 0.3 }],
], 8200);

const PEA = cutAll([[blob(0, 0, PEA_RADIUS + 1, PEA_RADIUS + 1, 9), '#a9d05a', { jitter: 0.5, lift: 0.6 }]], 8300);

// Jam for a puddle 1 px wide, stretched to fit: flat on top with drips down the front.
const JAM = paperPoly(pts([
  [0, 0], [0.1, -4], [0.35, -6], [0.7, -5], [0.92, -4], [1, 0], [0.94, 6], [0.84, 5], [0.76, 15],
  [0.68, 5], [0.45, 7], [0.36, 19], [0.26, 6], [0.08, 6],
]), 8400, 0.015);

function drawPuddle(ctx, puddle, movers) {
  const base = puddle.mover === null ? puddle : movers[puddle.mover];
  const x = puddle.mover === null ? puddle.x : base.x + puddle.dx;
  const dry = Math.min(1, puddle.time); // it shrinks away in its last second
  const at = { x: x + puddle.w * (1 - dry) / 2, y: base.y, sx: puddle.w * dry, sy: 1 };
  drawPaper(ctx, place(JAM, at), jam, 0.3);
}

// castByRacer gives each racer's character as an index into CAST.
export function drawScene(ctx, race, camera, humanIds, castByRacer = [0, 1, 2, 3]) {
  drawWorld(ctx, race, camera, humanIds, castByRacer);
  drawHud(ctx, race, camera, humanIds, castByRacer);
}

// The level and everything in it, without the score cards.
export function drawWorld(ctx, race, camera, humanIds, castByRacer) {
  const { level, items } = race;
  const art = artFor(level);
  const movers = solidsAt(level, race.time).slice(level.solids.length);
  const humans = humanIds.map(id => race.racers[id]);
  const view = {
    left: camera.x, top: camera.y,
    right: camera.x + VIEW.w / camera.zoom, bottom: camera.y + VIEW.h / camera.zoom,
  };
  // Loose objects are all smaller than 130 px across.
  const seen = p => p.x > view.left - 130 && p.x < view.right + 130;

  drawBackdrop(ctx, level, art.backdrop, camera);
  ctx.save();
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  const { balloon } = level;
  drawPieces(ctx, BALLOON, view,
    balloon.x + balloon.w / 2, balloon.y + balloon.h / 2 + 2 * Math.sin(race.time * 1.6) - 1);
  level.checkpoints.forEach((p, i) => {
    const flag = humans.some(r => r.checkpoint >= i) ? FLAGS.passed : FLAGS.ahead;
    drawPieces(ctx, POLE, view, p.x, p.y + RADIUS);
    drawPieces(ctx, flag, view, p.x, p.y + RADIUS);
  });
  drawPieces(ctx, art.solids, view);
  movers.forEach((m, i) => drawPieces(ctx, art.movers[i], view, m.x, m.y));

  for (const crate of items.crates) {
    if (crate.timer === 0) drawPieces(ctx, PARCEL, view, crate.x, crate.y);
  }
  for (const puddle of items.puddles) {
    if (seen(puddle)) drawPuddle(ctx, puddle, movers);
  }
  // Humans go in front, so a bot never hides one.
  const racing = race.racers.filter(r => r.respawn === 0 && seen(r))
    .sort((a, b) => humanIds.includes(a.id) - humanIds.includes(b.id));
  for (const r of racing) drawRacer(ctx, r, castByRacer[r.id]);
  for (const r of racing) {
    if (!r.item) continue;
    const bob = 3 * Math.sin(race.time * 4 + r.id);
    drawItem(ctx, r.item, r.x - r.lastDir * 44, r.y - 22 + bob);
  }
  // Items stop when a round ends, so peas would hang in the air.
  if (race.phase !== 'roundOver') {
    for (const pea of items.peas) drawPieces(ctx, PEA, view, pea.x, pea.y);
  }
  humans.forEach((r, player) => {
    if (!racing.includes(r)) return;
    // Tags keep their size when the view zooms out.
    drawMarker(ctx, player, r.x, r.y + RADIUS - CAST[castByRacer[r.id]].height - 8, 1 / camera.zoom);
  });
  ctx.restore();
}
