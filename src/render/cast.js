import { RADIUS } from '../sim/constants.js';
import { PALETTE, mix, pts, blob, place, paperPoly, drawPaper } from './paper.js';

const { soil, paper, leaf, jam, mustard } = PALETTE;

// Local coordinates: the feet are at (0, 0), up is negative y, the body faces right.
// Each entry of `details` and `leaves` is one piece of paper: [points, colour].
// Leaves hinge at `crown`. Eyes are [x, y, rx, ry].
export const CAST = [
  {
    name: 'Tilda', body: '#8a5299', leaf, root: '#c9a674', height: 80,
    // A squat, broad-shouldered top that tapers to a point.
    shape: pts([
      [-9, -47], [9, -47], [20, -42], [25, -33], [22, -22], [12, -12], [2, -4],
      [-3, -5], [-13, -13], [-22, -23], [-25, -33], [-20, -42],
    ]),
    details: [[pts([
      [-21.5, -26], [-15, -21], [-8, -24], [0, -20], [8, -24], [15, -21], [21.5, -26],
      [23.5, -22], [13.5, -11], [2, -2.5], [-4, -3.5], [-14.5, -12], [-23.5, -23],
    ]), mix(paper, mustard, 0.22)]],
    crown: { x: 0, y: -45 },
    leaves: [
      [pts([[-3, 2], [-14, -5], [-27, -8], [-34, -19], [-27, -26], [-14, -21], [-4, -9]]), mix(leaf, soil, 0.2)],
      [pts([[3, 2], [4, -9], [14, -21], [27, -26], [34, -19], [27, -8], [14, -5]]), mix(leaf, soil, 0.2)],
      [pts([[-3, 2], [-9, -13], [-10, -26], [0, -35], [10, -26], [9, -13], [3, 2]]), leaf],
    ],
    eyes: [[-7, -33, 6.5, 7], [9, -33, 6.5, 7]],
  },
  {
    name: 'Rook', body: '#8f1f3d', leaf: '#3f7a4f', root: '#6b1a30', height: 92,
    // A round ball with a thin root tail trailing behind it.
    shape: pts([
      [-4, -47], [5, -47], [14, -43], [20, -35], [21, -26], [17, -15], [9, -8], [0, -6],
      [-9, -8], [-14, -10], [-22, -6], [-31, -7], [-39, -12], [-31, -9.5], [-22, -9], [-17, -15],
      [-20, -20], [-21, -28], [-19, -37], [-13, -44],
    ]),
    details: [[pts([[-15, -19], [-8, -14], [2, -12], [11, -15], [4, -9], [-6, -9]]), '#a93a55']],
    crown: { x: 0, y: -45 },
    leaves: [
      [pts([[-3, 2], [-9, -9], [-18, -20], [-20, -34], [-10, -26], [-5, -12], [0, 0]]), '#3f7a4f'],
      [pts([[3, 2], [9, -9], [18, -20], [20, -34], [10, -26], [5, -12], [0, 0]]), '#3f7a4f'],
      [pts([[-2, 2], [-3, -14], [-8, -24], [-7, -38], [0, -47], [7, -38], [8, -24], [3, -14], [2, 2]]), '#4b8c5b'],
      [pts([[-1.5, 2], [-1, -36], [1, -36], [1.5, 2]]), jam],
    ],
    eyes: [[-5, -30, 6, 6], [9, -30, 6, 6]],
    lid: '#a93a55', // heavy-lidded
  },
  {
    name: 'Dill', body: '#ea7a2c', leaf: '#7fb04a', root: '#c8611f', height: 92,
    // A tall, narrow wedge.
    shape: pts([
      [-8, -58], [8, -58], [15, -53], [15, -44], [11, -28], [7, -13], [3, -5],
      [-3, -5], [-7, -13], [-11, -28], [-15, -44], [-15, -53],
    ]),
    details: [
      [pts([[-10, -30], [-1, -28], [-1, -25], [-9, -27]]), '#c8611f'],
      [pts([[9, -23], [1, -21], [1, -18], [8, -20]]), '#c8611f'],
      [pts([[-6, -16], [1, -14], [1, -11], [-5, -13]]), '#c8611f'],
    ],
    crown: { x: 0, y: -56 },
    // Feathery fronds: notched strips.
    leaves: [-0.75, 0.75, 0].map((angle, i) => [place(pts([
      [-1.5, 2], [-1.5, -8], [-8, -12], [-2, -14], [-9, -20], [-2, -21], [-7, -28], [-1, -28], [0, -37],
      [1, -28], [7, -28], [2, -21], [9, -20], [2, -14], [8, -12], [1.5, -8], [1.5, 2],
    ]), { angle }), i === 2 ? '#7fb04a' : '#648f3b']),
    eyes: [[-4, -45, 4.5, 7], [6, -45, 4.5, 7]],
  },
  {
    name: 'Spud', body: '#c79a63', leaf: '#93b84f', root: '#a67c4a', height: 68,
    // Wide, low and lopsided.
    shape: pts([
      [-16, -38], [-4, -36], [6, -41], [18, -40], [27, -32], [29, -20], [23, -9], [10, -5],
      [-4, -7], [-18, -5], [-27, -12], [-29, -23], [-25, -33],
    ]),
    details: [
      [blob(-19, -15, 3.5, 2.5, 7), '#a67c4a'],
      [blob(21, -14, 3, 2.5, 7), '#a67c4a'],
      [blob(-1, -12, 3, 2, 7), '#a67c4a'],
    ],
    crown: { x: 11, y: -39 },
    // One sprout with a pair of round leaves.
    leaves: [
      [pts([[-2, 2], [-1.5, -13], [1.5, -13], [2, 2]]), '#7a9a40'],
      [place(blob(-9, 0, 9, 5.5, 9), { y: -13, angle: 0.45 }), '#93b84f'],
      [place(blob(9, 0, 9, 5.5, 9), { y: -13, angle: -0.45 }), '#93b84f'],
    ],
    eyes: [[-9, -25, 5, 5], [12, -25, 5, 5]],
  },
];

const SQUASH = 0.2; // at full charge
const LEAF_LAG = 0.09; // radians per rad/s of tilt velocity
const MAX_LEAF_LAG = 0.6;
const HIP = { x: 8, y: -11 };
const LEG_LENGTH = 12; // when dangling
const MAX_LEG = 17; // a hip raised higher than this lifts its foot onto tiptoe

// Two turns of a paper ribbon, about 5 px across.
const SPIRAL = (() => {
  const edge = width => Array.from({ length: 19 }, (_, i) => {
    const angle = i / 18 * 4 * Math.PI;
    const reach = 0.4 + i / 18 * 4.4 + width;
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
  });
  return [...edge(0.7), ...edge(-0.4).reverse()];
})();

const cut = (pieces, seed) => pieces.map(([points, color], i) => ({
  points: paperPoly(points, seed + i, 0.8), color,
}));

// Every polygon is cut once, here, so nothing shimmers.
const PAPER = CAST.map((c, i) => ({
  shape: paperPoly(c.shape, 100 * i, 1),
  details: cut(c.details, 100 * i + 10),
  leaves: cut(c.leaves, 100 * i + 20),
  eyes: c.eyes.map(([x, y, rx, ry], k) => ({
    x, y, ry,
    white: paperPoly(blob(0, 0, rx, ry, 10), 100 * i + 30 + k, 0.5),
    pupil: paperPoly(blob(0, 0, 2.7, 3.2, 7), 100 * i + 40 + k, 0.3),
    lid: pts([[-rx - 1, 0], [-rx, -ry * 0.8], [0, -ry - 1.5], [rx, -ry * 0.8], [rx + 1, 0]]),
  })),
}));

const clamp = (v, limit) => Math.max(-limit, Math.min(v, limit));

export function drawRacer(ctx, racer, castIndex) {
  const { root, crown, lid } = CAST[castIndex];
  const art = PAPER[castIndex];
  const ground = { x: racer.x, y: racer.y + RADIUS };
  const body = {
    ...ground, angle: racer.tilt,
    sx: racer.lastDir * (1 + SQUASH * racer.charge), sy: 1 - SQUASH * racer.charge,
  };
  // A wide body leaning over its feet is lifted just enough to stay above the ground.
  const lowest = Math.max(...place(art.shape, body).map(p => p.y));
  body.y -= Math.max(0, lowest - ground.y + 2);

  const lag = clamp(-LEAF_LAG * racer.tiltVel * racer.lastDir, MAX_LEAF_LAG);
  for (const { points, color } of art.leaves) {
    drawPaper(ctx, place(place(points, { ...crown, angle: lag }), body), color, 0.5);
  }
  for (const side of [-1, 1]) drawPaper(ctx, leg(racer, body, ground, side), root, 0.5);
  drawPaper(ctx, place(art.shape, body), CAST[castIndex].body);
  for (const { points, color } of art.details) drawPaper(ctx, place(points, body), color, 0);

  for (const eye of art.eyes) {
    const on = (points, dx = 0, dy = 0) =>
      place(place(points, { x: eye.x + dx, y: eye.y + dy }), body);
    drawPaper(ctx, on(eye.white), '#fffaf0', 0.3);
    if (racer.stun > 0) {
      drawPaper(ctx, on(SPIRAL), soil, 0);
      continue;
    }
    drawPaper(ctx, on(eye.pupil, 1.8, clamp(racer.vy / 200, 2)), soil, 0);
    if (lid) drawPaper(ctx, on(eye.lid, 0, -eye.ry * 0.15), lid, 0);
  }
}

// A tapering root from the hip to the foot: planted on the ground, or dangling in the air.
function leg(racer, body, ground, side) {
  const [hip] = place([{ x: side * racer.lastDir * HIP.x, y: HIP.y }], body);
  const foot = racer.grounded
    ? planted(hip, { x: ground.x + side * (HIP.x + 1), y: ground.y })
    : {
      x: hip.x + side * 2 - clamp(racer.vx / 70, 7),
      y: hip.y + LEG_LENGTH + side * racer.lastDir * 2 - clamp(racer.vy / 200, 3),
    };
  return [
    { x: hip.x - 5, y: hip.y }, { x: hip.x + 5, y: hip.y },
    { x: foot.x + 3.5, y: foot.y - 3 }, { x: foot.x + 2, y: foot.y },
    { x: foot.x - 2, y: foot.y }, { x: foot.x - 3.5, y: foot.y - 4 },
  ];
}

function planted(hip, foot) {
  const reach = Math.min(1, MAX_LEG / Math.hypot(foot.x - hip.x, foot.y - hip.y));
  return { x: hip.x + (foot.x - hip.x) * reach, y: hip.y + (foot.y - hip.y) * reach };
}
