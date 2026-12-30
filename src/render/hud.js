import { COUNTDOWN, WINS_NEEDED, PEA_USES, ROUND_LIMIT } from '../sim/constants.js';
import { createRacer } from '../sim/racer.js';
import { VIEW, PALETTE, mix, pts, slab, blob, place, paperPoly, drawPaper } from './paper.js';
import { drawRacer } from './cast.js';
import { drawText } from './lettering.js';

const { soil, paper, leaf, sky, jam, mustard } = PALETTE;

// The first and second human players' colours, on tags, arrows and score cards.
export const PLAYER_COLORS = [mustard, sky];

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
export function drawPortrait(ctx, castIndex, x, y, scale) {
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

const NAME_CARD = paperPoly(slab(-140, -18, 280, 36), 83, 1.5);

function drawCountdown(ctx, race) {
  const middle = { x: VIEW.w / 2, y: 190 };
  if (race.phase === 'countdown') {
    drawPaper(ctx, place(NAME_CARD, { x: middle.x, y: 86 }), paper);
    drawText(ctx, race.level.name.toUpperCase(), middle.x, 86, 20, soil, paper);
    const number = Math.max(1, Math.min(COUNTDOWN, Math.ceil(COUNTDOWN - race.time)));
    drawPaper(ctx, place(DISC, middle), jam);
    drawText(ctx, String(number), middle.x, middle.y, 88, paper, jam, 0.8);
  } else if (race.phase === 'racing' && race.time < GO_TIME) {
    drawPaper(ctx, place(GO_CARD, { ...middle, angle: -0.06 }), leaf);
    drawText(ctx, 'GO!', middle.x, middle.y, 70, paper, leaf, 0.8);
  }
}

const CLOCK_CARD = paperPoly(slab(-34, -19, 68, 38), 82, 1.5);
const CLOCK_FROM = 15; // seconds left when the clock appears

function drawClock(ctx, race) {
  const left = ROUND_LIMIT - race.time;
  if (race.phase !== 'racing' || left > CLOCK_FROM) return;
  drawPaper(ctx, place(CLOCK_CARD, { x: VIEW.w / 2, y: 88 }), mustard);
  drawText(ctx, String(Math.ceil(left)), VIEW.w / 2, 88, 24, soil, mustard);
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
  drawClock(ctx, race);
}
