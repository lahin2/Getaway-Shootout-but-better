import { COUNTDOWN, WINS_NEEDED, PEA_USES } from '../sim/constants.js';
import { createRacer } from '../sim/racer.js';
import { VIEW, PALETTE, mix, pts, slab, blob, place, paperPoly, drawPaper } from './paper.js';
import { drawRacer } from './cast.js';

const { soil, paper, leaf, sky, jam, mustard } = PALETTE;

// The first and second human players' colours, on tags, arrows and score cards.
const PLAYER_COLORS = [mustard, sky];

// Letters cut from paper on a 10 x 14 grid. A hole is laid on top in the card's colour.
const GLYPHS = {
  1: { cut: [pts([[1, 4], [5, 0], [8, 0], [8, 14], [4, 14], [4, 5], [2, 7]])] },
  2: { cut: [pts([[0, 4], [2, 1], [5, 0], [8, 1], [10, 4], [9, 7], [5, 10.7], [10, 10.7], [10, 14],
    [0, 14], [0, 11], [6, 5.6], [6.4, 4.2], [5, 3.2], [3.7, 4], [3.4, 5.4]])] },
  3: { cut: [pts([[0, 0], [10, 0], [10, 3], [6.8, 5.4], [10, 8], [10, 11], [7, 14], [2, 14], [0, 11.6],
    [2.6, 9.7], [4, 11], [6, 11], [6.8, 9.6], [5.8, 8.2], [3, 8.2], [3, 5.6], [5.6, 3.2], [0, 3.2]])] },
  G: { cut: [pts([[10, 3.6], [7.5, 0], [3, 0], [0, 3.5], [0, 10.5], [3, 14], [10, 14], [10, 6.4], [5.4, 6.4],
    [5.4, 9], [7, 9], [7, 11], [4.4, 11], [3.3, 9.5], [3.3, 4.8], [4.5, 3.2], [6.2, 3.2], [7.4, 5]])] },
  O: {
    cut: [pts([[3, 0], [7, 0], [10, 3.5], [10, 10.5], [7, 14], [3, 14], [0, 10.5], [0, 3.5]])],
    hole: pts([[4.3, 3.2], [5.7, 3.2], [6.8, 4.8], [6.8, 9.2], [5.7, 10.8], [4.3, 10.8], [3.2, 9.2], [3.2, 4.8]]),
  },
  P: {
    cut: [pts([[0, 0], [7, 0], [10, 2.6], [10, 6.8], [7, 9.4], [3.5, 9.4], [3.5, 14], [0, 14]])],
    hole: pts([[3.4, 3], [6, 3], [6.8, 4], [6.8, 5.6], [6, 6.5], [3.4, 6.5]]),
  },
  '!': { cut: [pts([[3, 0], [7, 0], [6.2, 9], [3.8, 9]]), pts([[3.3, 10.8], [6.7, 10.8], [6.7, 14], [3.3, 14]])] },
};

// Writes text centred on (x, y); size is the height of a letter.
function drawText(ctx, text, x, y, size, color, holeColor, lift = 0) {
  const unit = size / 14;
  const step = 12 * unit;
  [...text].forEach((letter, i) => {
    const { cut, hole } = GLYPHS[letter];
    const at = {
      x: x - (step * text.length - 2 * unit) / 2 + i * step, y: y - size / 2, sx: unit, sy: unit,
    };
    for (const points of cut) drawPaper(ctx, place(points, at), color, lift);
    if (hole) drawPaper(ctx, place(hole, at), holeColor, 0);
  });
}

const PEPPER = [
  [paperPoly(pts([[-9, -6], [-1, -8], [7, -4], [10, 3], [15, 9], [6, 8], [-3, 6], [-9, 1]]), 1, 0.5), jam],
  [paperPoly(pts([[-14, -8], [-9, -7], [-6, -9], [-4, -4], [-7, 2], [-11, 0], [-10, -4], [-15, -5]]), 2, 0.5), leaf],
];
const POD = paperPoly(pts([
  [-17, -5], [-9, -8], [8, -8], [16, -4], [19, -6], [18, 1], [10, 7], [-8, 7], [-15, 3],
]), 3, 0.5);
const JAR = [
  [paperPoly(pts([[-9, -6], [9, -6], [11, -2], [11, 10], [8, 13], [-8, 13], [-11, 10], [-11, -2]]), 4, 0.5), jam],
  [paperPoly(slab(-7, 1, 14, 7), 5, 0.5), paper],
  [paperPoly(slab(-10, -13, 20, 7), 6, 0.5), mustard],
];

// A held item centred on (x, y), about 34 px wide. The pea pod shows a pea for every use left.
export function drawItem(ctx, item, x, y) {
  const put = (points, color, lift) => drawPaper(ctx, place(points, { x, y }), color, lift);
  if (item.kind === 'peaPopper') {
    put(POD, leaf, 0.6);
    for (let i = 0; i < PEA_USES; i++) {
      const left = i < item.uses;
      put(blob((i - 1) * 9, 0, left ? 4.2 : 3, undefined, 8), left ? '#cfe48c' : mix(leaf, soil, 0.45), 0);
    }
    return;
  }
  const art = item.kind === 'pepperJet' ? PEPPER : JAR;
  art.forEach(([points, color], i) => put(points, color, i === 0 ? 0.6 : 0.2));
}

const TAG = pts([[-17, -26], [17, -26], [17, -7], [7, -7], [0, 1], [-7, -7], [-17, -7]]);

// A numbered tag whose tip points down at (x, y). `player` is 0 or 1.
export function drawMarker(ctx, player, x, y, scale) {
  drawPaper(ctx, place(TAG, { x, y, sx: scale, sy: scale }), PLAYER_COLORS[player], 0.6);
  drawText(ctx, `P${player + 1}`, x, y - 16.5 * scale, 12 * scale, soil, PLAYER_COLORS[player]);
}

const ARROW = pts([[-46, 0], [-26, -24], [30, -24], [30, 24], [-26, 24]]);

// Points off the side of the view at a human the camera has left behind.
function drawEdgeArrow(ctx, player, onRight, y, castIndex) {
  const x = onRight ? VIEW.w - 54 : 54;
  drawPaper(ctx, place(ARROW, { x, y, sx: onRight ? -1 : 1 }), PLAYER_COLORS[player]);
  const inward = onRight ? -1 : 1;
  drawPortrait(ctx, castIndex, x + 14 * inward, y + 19, 0.5);
  drawText(ctx, `P${player + 1}`, x - 13 * inward, y, 12, soil, PLAYER_COLORS[player]);
}

const POSED = { ...createRacer(0, 0, 0), grounded: true };

// A character standing with its feet at (x, y).
function drawPortrait(ctx, castIndex, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  drawRacer(ctx, { ...POSED, y: -18 }, castIndex);
  ctx.restore();
}

const CARD = { w: 176, h: 48, gap: 14, y: 10 };
const CARDS = [0, 1, 2, 3].map(i => paperPoly(slab(0, 0, CARD.w, CARD.h), 50 + i, 1.5));
const TABS = [0, 1].map(i => paperPoly(slab(0, 0, 30, CARD.h), 60 + i, 1.5));
const PIPS = Array.from({ length: WINS_NEEDED }, (_, i) => paperPoly(blob(0, 0, 7, 7, 9), 70 + i, 0.8));

// One card per racer: player tag, portrait, a pip per round won, and the held item.
function drawCard(ctx, racer, score, castIndex, player) {
  const left = (VIEW.w - 4 * CARD.w - 3 * CARD.gap) / 2 + racer.id * (CARD.w + CARD.gap);
  drawPaper(ctx, place(CARDS[racer.id], { x: left, y: CARD.y }), paper);
  const middle = CARD.y + CARD.h / 2;
  if (player !== -1) {
    drawPaper(ctx, place(TABS[player], { x: left, y: CARD.y }), PLAYER_COLORS[player], 0.3);
    drawText(ctx, `P${player + 1}`, left + 15, middle, 13, soil, PLAYER_COLORS[player]);
  }
  drawPortrait(ctx, castIndex, left + 50, CARD.y + CARD.h - 4, 0.5);
  PIPS.forEach((points, i) => {
    const won = i < score;
    drawPaper(ctx, place(points, { x: left + 82 + i * 18, y: middle }),
      won ? mustard : mix(paper, soil, 0.18), won ? 0.4 : 0);
  });
  if (racer.item) drawItem(ctx, racer.item, left + 152, middle);
}

const DISC = paperPoly(blob(0, 0, 74, 74, 14), 80, 4);
const GO_CARD = paperPoly(slab(-120, -56, 240, 112), 81, 4);
const GO_TIME = 0.7; // seconds GO! stays up

function drawCountdown(ctx, race) {
  const middle = { x: VIEW.w / 2, y: 190 };
  if (race.phase === 'countdown') {
    const number = Math.max(1, Math.min(COUNTDOWN, Math.ceil(COUNTDOWN - race.time)));
    drawPaper(ctx, place(DISC, middle), jam);
    drawText(ctx, String(number), middle.x, middle.y, 88, paper, jam, 0.8);
  } else if (race.phase === 'racing' && race.time < GO_TIME) {
    drawPaper(ctx, place(GO_CARD, { ...middle, angle: -0.06 }), leaf);
    drawText(ctx, 'GO!', middle.x, middle.y, 70, paper, leaf, 0.8);
  }
}

export function drawHud(ctx, race, camera, humanIds, castByRacer) {
  humanIds.forEach((id, player) => {
    const r = race.racers[id];
    const x = (r.x - camera.x) * camera.zoom;
    if (r.respawn > 0 || (x >= 0 && x <= VIEW.w)) return;
    const y = Math.max(110, Math.min((r.y - camera.y) * camera.zoom, VIEW.h - 50));
    drawEdgeArrow(ctx, player, x > VIEW.w, y, castByRacer[id]);
  });
  for (const r of race.racers) {
    drawCard(ctx, r, race.scores[r.id], castByRacer[r.id], humanIds.indexOf(r.id));
  }
  drawCountdown(ctx, race);
}
