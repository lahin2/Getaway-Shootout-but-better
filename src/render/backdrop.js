import { VIEW, PALETTE, mix, pts, slab, blob, place, piece, drawPieces } from './paper.js';

const { soil, paper, leaf, sky, jam, mustard } = PALETTE;

// Share of the spare height shown above the level when zoomed out.
export const SKY_SHARE = 0.65;
const FLOOR = 900; // shapes that stand on the ground reach this far below the view
const START = -400;

// Each builder returns { wall, far, near }: the flat colour behind everything and two layers.
// Colours are washed out towards the wall, so the platforms in front stand out.
const BUILDERS = { countertop: kitchen, greenhouse, windmill: yard };
const DEPTHS = { far: 0.2, near: 0.45 }; // speed relative to the play layer

// Lays out a repeating motif: draw(x, i) returns [points, colour] pairs, or a third value
// to give one shape its own lift.
function repeat(end, spacing, seed, lift, draw) {
  const pieces = [];
  for (let x = START, i = 0; x < end; x += spacing, i++) {
    draw(x, i).forEach(([points, color, own = lift], k) => {
      pieces.push(piece(points, color, seed + i * 50 + k, { jitter: 2.5, lift: own }));
    });
  }
  return pieces;
}

const at = (x, y, pairs) => place(pts(pairs), { x, y });

function kitchen(end) {
  const wall = '#dfe3cf';
  const wash = (color, t) => mix(wall, color, t);
  const far = [
    ...repeat(end, 90, 1000, 0.2, (x, i) => [0, 1, 2, 3, 4].map(row =>
      [slab(x + (row % 2) * 45, 40 + row * 80, 82, 72), wash(i % 3 === row % 3 ? sky : paper, 0.22)])),
    ...repeat(end, 620, 2000, 0.6, x => [
      [slab(x + 90, 70, 240, 210), wash(paper, 0.8)],
      [slab(x + 104, 84, 212, 182), wash(sky, 0.75)],
      [at(x + 104, 266, [[0, 0], [0, -50], [50, -78], [110, -52], [160, -70], [212, -44], [212, 0]]), wash(leaf, 0.35)],
      [slab(x + 205, 84, 10, 182), wash(paper, 0.8)],
      [at(x + 82, 60, [[0, 0], [70, 0], [58, 60], [30, 120], [0, 140]]), wash(jam, 0.25)],
      [at(x + 338, 60, [[0, 0], [-70, 0], [-58, 60], [-30, 120], [0, 140]]), wash(jam, 0.25)],
    ]),
  ];
  const near = [
    ...repeat(end, 480, 3000, 0.7, x => [
      // A rail of hanging tools. Rail and shelf are faint and flat, so neither looks solid.
      [slab(x, 97, 330, 5), wash(soil, 0.1), 0],
      [slab(x + 40, 100, 7, 80), wash(soil, 0.28)],
      [blob(x + 43, 196, 22, 20), wash(soil, 0.28)],
      [slab(x + 120, 100, 8, 70), wash(mustard, 0.4)],
      [at(x + 124, 168, [[-13, 0], [13, 0], [17, 48], [-17, 48]]), wash(mustard, 0.4)],
      [slab(x + 215, 100, 9, 56), wash(soil, 0.28)],
      [blob(x + 219, 194, 40, 40, 14), wash(soil, 0.28)],
      [blob(x + 219, 194, 28, 28, 14), wash(soil, 0.2)],
      // Jars and a teapot on a back shelf.
      [slab(x + 60, 268, 44, 64), wash(jam, 0.3)],
      [slab(x + 56, 256, 52, 14), wash(mustard, 0.45)],
      [slab(x + 124, 284, 40, 48), wash(leaf, 0.35)],
      [slab(x + 120, 273, 48, 13), wash(soil, 0.25)],
      [at(x + 250, 332, [[-34, 0], [-42, -28], [-26, -52], [26, -52], [40, -30], [66, -50], [72, -44], [44, -8], [34, 0]]), wash(sky, 0.7)],
      [blob(x + 250, 276, 9, 7, 8), wash(jam, 0.35)],
      [slab(x + 40, 332, 290, 6), wash(soil, 0.08), 0],
    ]),
    // Cupboards under it.
    ...repeat(end, 200, 5000, 0.5, x => [
      [slab(x, 430, 194, FLOOR - 430), wash(soil, 0.16)],
      [slab(x + 18, 450, 158, 400), wash(soil, 0.1)],
      [blob(x + 160, 490, 7, 7, 8), wash(mustard, 0.5)],
    ]),
  ];
  return { wall, far, near };
}

function greenhouse(end) {
  const wall = '#d5e8df';
  const wash = (color, t) => mix(wall, color, t);
  const far = [
    ...repeat(end, 900, 1000, 0.5, x => [[blob(x + 620, 150, 48, 48, 14), wash(mustard, 0.35)]]),
    ...repeat(end, 420, 2000, 0.5, (x, i) => [
      [blob(x + 200, 560, 310, i % 2 ? 230 : 180, 18), wash(leaf, 0.2)],
    ]),
    ...repeat(end, 300, 3000, 0.5, x => [
      // Glazing bars, rising to a ridge.
      [slab(x, 60, 10, FLOOR - 60), wash('#ffffff', 0.75)],
      [at(x, 60, [[0, 0], [150, -64], [310, 0], [310, 12], [150, -52], [0, 12]]), wash('#ffffff', 0.75)],
      [slab(x, 270, 300, 8), wash('#ffffff', 0.75)],
    ]),
  ];
  const near = [
    ...repeat(end, 380, 5000, 0.7, (x, i) => [
      // Hanging baskets.
      [slab(x + 80, -200, 4, 310), wash(soil, 0.25)],
      [at(x + 82, 108, [[-40, 0], [40, 0], [28, 32], [-28, 32]]), wash(soil, 0.3)],
      ...[-34, -12, 12, 34].map((dx, k) =>
        [blob(x + 82 + dx, 90 + (k % 3) * 7, 19, 24 + k * 3, 9), wash(leaf, 0.36 + 0.05 * (k % 2))]),
      ...(i % 2 ? [[blob(x + 62, 102, 7, 7, 8), wash(jam, 0.45)], [blob(x + 98, 97, 7, 7, 8), wash(jam, 0.45)]] : []),
    ]),
    ...repeat(end, 170, 8000, 0.6, (x, i) => {
      // Tomato plants climbing canes.
      const top = 250 + (i % 3) * 36;
      const leaves = [];
      for (let y = top + 14, k = 0; y < 470; y += 40, k++) {
        const side = k % 2 ? 1 : -1;
        leaves.push([
          at(x + 62, y, [[0, 0], [16 * side, -20], [44 * side, -18], [56 * side, 2], [34 * side, 14]]),
          wash(leaf, 0.42),
        ]);
        if (k % 2 === i % 2) leaves.push([blob(x + 62 - side * 12, y + 10, 10, 10, 9), wash(jam, 0.4)]);
      }
      return [[slab(x + 59, top, 6, 480 - top), wash(soil, 0.35)], ...leaves];
    }),
    // Pale, rounded beds: a level edge here would look like ground.
    ...repeat(end, 170, 12000, 0, (x, i) => [
      [blob(x + 62, 700, 170, i % 2 ? 232 : 246, 18), wash(leaf, 0.26)],
    ]),
  ];
  return { wall, far, near };
}

function yard(end) {
  const wall = '#f3dfc0';
  const wash = (color, t) => mix(wall, color, t);
  const cloud = (x, y, size, t) =>
    [at(x, y, [[-60, 10], [-52, -8], [-30, -12], [-16, -30], [12, -32], [26, -14], [50, -12], [62, 10]]
      .map(([a, b]) => [a * size, b * size])), wash('#ffffff', t)];
  const far = [
    ...repeat(end, 1000, 1000, 0.5, x => [[blob(x + 700, 160, 54, 54, 14), wash(mustard, 0.5)]]),
    ...repeat(end, 430, 2000, 0.5, (x, i) => [
      cloud(x + 120, 130 + (i % 2) * 40, 1.1, 0.7), cloud(x + 330, 210 - (i % 2) * 60, 0.75, 0.6),
    ]),
    ...repeat(end, 460, 3000, 0.5, (x, i) => [
      [blob(x + 230, 640, 340, i % 2 ? 300 : 250, 18), wash(sky, 0.5)],
    ]),
  ];
  const near = [
    ...repeat(end, 380, 4000, 0.6, (x, i) => [
      [blob(x + 190, 700, 330, i % 2 ? 300 : 270, 18), wash(leaf, 0.3)],
    ]),
    ...repeat(end, 640, 5000, 0.7, (x, i) => {
      // A windmill with four lattice sails.
      const hub = { x: x + 330, y: 190 };
      const sail = quarter => place(pts([[-3, 0], [3, 0], [5, -130], [30, -126], [26, -34], [3, -30]]),
        { ...hub, angle: quarter * Math.PI / 2 + 0.35 + i * 0.5 });
      return [
        [at(hub.x, hub.y, [[-28, 0], [28, 0], [50, 290], [-50, 290]]), wash(jam, 0.24)],
        [at(hub.x, hub.y, [[-36, 4], [-20, -34], [20, -34], [36, 4]]), wash(soil, 0.32)],
        [slab(hub.x - 11, 330, 22, 34), wash(soil, 0.28)],
        ...[0, 1, 2, 3].map(q => [sail(q), wash(soil, 0.22)]),
        [blob(hub.x, hub.y, 9, 9, 8), wash(soil, 0.4)],
      ];
    }),
    ...repeat(end, 64, 9000, 0.4, x => [
      [slab(x - 2, 452, 68, 8), wash(soil, 0.24)],
      [at(x, 520, [[0, 0], [0, -86], [9, -96], [18, -86], [18, 0]]), wash(soil, 0.28)],
    ]),
    ...repeat(end, 300, 11000, 0.4, x => [[slab(x - 2, 508, 304, FLOOR - 508), wash(leaf, 0.42)]]),
  ];
  return { wall, far, near };
}

export function buildBackdrop(level) {
  const { wall, ...layers } = BUILDERS[level.id](level.width * DEPTHS.near + 600);
  return { wall, ...layers };
}

export function drawBackdrop(ctx, level, backdrop, camera) {
  ctx.fillStyle = backdrop.wall;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const middle = camera.x + VIEW.w / camera.zoom / 2;
  const raised = Math.max(0, -camera.y - (VIEW.h / camera.zoom - VIEW.h) * SKY_SHARE);
  for (const name of ['far', 'near']) {
    const depth = DEPTHS[name];
    const scale = 1 - (1 - camera.zoom) * depth;
    const left = middle * depth + VIEW.w / 2 * (1 - depth) - VIEW.w / 2 / scale;
    const top = VIEW.h - VIEW.h / scale - raised * depth;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-left, -top);
    drawPieces(ctx, backdrop[name],
      { left, top, right: left + VIEW.w / scale, bottom: top + VIEW.h / scale });
    ctx.restore();
  }
}
