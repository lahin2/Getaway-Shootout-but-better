import { RADIUS } from './sim/constants.js';
import { LEVELS } from './sim/levels.js';
import { createRace } from './sim/race.js';
import { VIEW, PALETTE, mix, pts, slab, place, paperPoly, drawPaper } from './render/paper.js';
import { CAST } from './render/cast.js';
import { drawLetter, drawText, textWidth } from './render/lettering.js';
import { PLAYER_COLORS, drawMarker, drawPortrait } from './render/hud.js';
import { drawScene, drawWorld } from './render/scene.js';

const { soil, paper, leaf, jam, mustard } = PALETTE;
const TINTED = mix(paper, soil, 0.12); // a paper that shows up on paper
const MIDDLE = VIEW.w / 2;

// What can be chosen on each screen, in keyboard order. Each entry is a rectangle in view
// pixels with an id for main.js to act on.

const button = (id, label, x, y, w) => ({ id, label, x, y, w, h: 50 });
const PACKET = { w: 176, h: 250, gap: 28, y: 178 };
const packets = CAST.map((_, i) => ({
  id: 'pick', cast: i,
  x: MIDDLE + (i - 2) * (PACKET.w + PACKET.gap) + PACKET.gap / 2, y: PACKET.y, w: PACKET.w, h: PACKET.h,
}));
const CHOICES = {
  title: [button('one', 'ONE PLAYER', 66, 330, 210), button('two', 'TWO PLAYERS', 304, 330, 210)],
  pick: packets,
  race: [],
  pause: [button('resume', 'KEEP HOPPING', MIDDLE - 125, 262, 250), button('title', 'BACK TO TITLE', MIDDLE - 125, 328, 250)],
  roundResult: [button('nextRound', 'NEXT ROUND', MIDDLE - 115, 400, 230)],
  matchResult: [button('rematch', 'REMATCH', 80, 330, 210), button('title', 'BACK TO TITLE', 80, 396, 210)],
};

// `taken` marks a character that player 1 already has.
export function choicesFor({ screen, picks }) {
  return CHOICES[screen].map(c => ({ ...c, taken: c.id === 'pick' && picks.includes(c.cast) }));
}

// state: { screen, age (seconds it has been up), selected, players, picks, match, race, camera, winner }
export function drawScreen(ctx, state) {
  DRAW[state.screen](ctx, state);
  choicesFor(state).forEach((choice, i) => {
    const draw = choice.id === 'pick' ? drawPacket : drawButton;
    draw(ctx, choice, i === state.selected, state);
  });
}

const DRAW = {
  title: drawTitle,
  pick: drawPick,
  race: drawRace,
  pause: drawPause,
  roundResult: drawRoundResult,
  matchResult: drawMatchResult,
};

// Pieces shared by the screens.

const cards = new Map();

// A paper card centred on (x, y). The same size is always cut the same way.
function drawCard(ctx, x, y, w, h, color, angle = 0, lift = 1) {
  const key = `${w} ${h}`;
  if (!cards.has(key)) cards.set(key, paperPoly(slab(-w / 2, -h / 2, w, h, 90), w * 7 + h, 2.5));
  drawPaper(ctx, place(cards.get(key), { x, y, angle }), color, lift);
}

function drawButton(ctx, { label, x, y, w, h }, selected) {
  const color = selected ? mustard : TINTED;
  const middle = { x: x + w / 2, y: y + h / 2 };
  drawCard(ctx, middle.x, middle.y, w, h, color, selected ? -0.025 : 0, selected ? 1.4 : 0.8);
  drawText(ctx, label, middle.x, middle.y, 17, soil, color);
  if (selected) drawLetter(ctx, '>', { x: x - 10, y: middle.y, size: 24 }, jam, jam, 0.6);
}

// Writes text starting at x, and returns where it ends.
function write(ctx, text, x, y, size, color, holeColor) {
  const width = textWidth(text, size);
  drawText(ctx, text, x + width / 2, y, size, color, holeColor);
  return x + width;
}

// "DILL WINS THE ROUND", with the player's tag when a human won.
function drawWinner(ctx, { match, winner }, text, x, y, portraitY) {
  const character = match.cast[winner];
  drawPortrait(ctx, character, x, portraitY, 1.25);
  const player = match.humans.indexOf(winner);
  if (player !== -1) drawMarker(ctx, player, x, portraitY - 1.25 * CAST[character].height - 4, 1);
  drawText(ctx, `${CAST[character].name.toUpperCase()} ${text}`, x, y, 26, soil, paper);
}

// A corner of Windmill Yard, set as a stage behind the title and the match result.

const YARD = LEVELS[2];
const stage = createRace({ ...YARD, movers: [], crates: [], checkpoints: [], balloon: { ...YARD.balloon } });
stage.phase = 'roundOver'; // no countdown
const STAGE_VIEW = { x: YARD.width - VIEW.w, y: 0, zoom: 1 };
const CREW = [0, 1, 2, 3];

// Puts a racer on the stage at a view x, standing on the ground.
function stand(id, x, ground, more) {
  Object.assign(stage.racers[id], {
    x: STAGE_VIEW.x + x, y: ground - RADIUS, vy: 0, grounded: true, charge: 0, stun: 0, lastDir: 1, ...more,
  });
}

// The same, but hopping in its own rhythm.
function hop(id, x, ground, age) {
  const beat = (age + id * 0.62) % 2.4;
  const flight = beat < 0.5 ? beat / 0.5 : 0;
  const charge = Math.max(0, beat - 1.9);
  stand(id, x, ground - 42 * Math.sin(Math.PI * flight), {
    vy: -300 * Math.cos(Math.PI * flight) * (flight > 0), grounded: flight === 0, charge,
  });
}

function drawStage(ctx, age, cast, balloonX, balloonRise) {
  stage.time = age;
  stage.level.balloon.x = YARD.balloon.x + balloonX;
  stage.level.balloon.y = YARD.balloon.y - balloonRise;
  drawWorld(ctx, stage, STAGE_VIEW, [], cast);
}

// Title. The letters start upright and lose their footing towards the end.

const LETTERS = [
  ['T', 96, 92, -0.05, jam], ['U', 176, 84, 0.04, leaf], ['R', 256, 92, -0.03, soil],
  ['N', 336, 84, 0.05, jam], ['I', 398, 90, -0.06, leaf], ['P', 458, 86, 0.08, soil],
  ['T', 100, 204, 0.06, leaf], ['U', 180, 210, -0.08, soil], ['M', 270, 202, 0.12, jam],
  ['B', 361, 211, 0.22, leaf], ['L', 432, 226, 0.42, soil], ['E', 497, 252, 0.72, jam],
];

function drawTitle(ctx, { age }) {
  hop(0, 566, 380, age);
  hop(1, 712, 420, age);
  hop(2, 768, 420, age);
  hop(3, 826, 420, age);
  drawStage(ctx, age, CREW, 0, 0);
  for (const [letter, x, y, angle, color] of LETTERS) {
    drawLetter(ctx, letter, { x, y, size: 92, angle }, color, mix('#f3dfc0', soil, 0.04), 1.2);
  }
  drawControls(ctx);
}

const KEYS = [['A', 'D', 'W'], ['<', '>', '^']];

function drawControls(ctx) {
  drawCard(ctx, MIDDLE, 481, 900, 92, paper);
  write(ctx, 'HOLD TO LEAN, LET GO TO HOP.', 56, 459, 13, soil, paper);
  write(ctx, 'HOLD LONGER TO HOP FURTHER.', 56, 481, 13, soil, paper);
  write(ctx, 'REACH THE BALLOON FIRST, 3 TIMES.', 56, 503, 13, soil, paper);
  KEYS.forEach(([left, right, use], player) => {
    const y = 463 + player * 36;
    const color = PLAYER_COLORS[player];
    const key = (label, x) => {
      drawCard(ctx, x, y, 28, 28, color, 0, 0.6);
      drawText(ctx, label, x, y, 13, soil, color);
    };
    write(ctx, `P${player + 1}`, 420, y, 15, soil, paper);
    key(left, 474);
    key(right, 508);
    write(ctx, 'HOP', 532, y, 13, soil, paper);
    key(use, 602);
    write(ctx, 'USE ITEM', 626, y, 13, soil, paper);
  });
  for (const [label, does, y] of [['ENTER', 'CHOOSE', 463], ['ESC', 'PAUSE', 499]]) {
    drawCard(ctx, 772, y, 72, 28, TINTED, 0, 0.6);
    drawText(ctx, label, 772, y, 13, soil, TINTED);
    write(ctx, does, 820, y, 13, soil, paper);
  }
}

// Character choice: four seed packets.

function drawPick(ctx, { picks, players }) {
  stage.racers.forEach(r => { r.respawn = 1; }); // off stage
  drawStage(ctx, 0, CREW, 2000, 0);
  stage.racers.forEach(r => { r.respawn = 0; });
  const player = picks.length;
  drawCard(ctx, MIDDLE, 76, 520, 62, paper, -0.01);
  drawText(ctx, players === 1 ? 'PICK YOUR ROOT' : `P${player + 1}, PICK YOUR ROOT`, MIDDLE, 76, 26, soil, paper);
}

const CRIMP = pts([[-88, -125], [-66, -116], [-44, -125], [-22, -116], [0, -125], [22, -116], [44, -125],
  [66, -116], [88, -125], [88, -100], [-88, -100]]);

function drawPacket(ctx, { cast, taken, x, y, w, h }, selected, { picks }) {
  const { name, body, height } = CAST[cast];
  const at = { x: x + w / 2, y: y + h / 2 - (selected ? 12 : 0), angle: selected ? -0.03 : 0 };
  const packet = taken ? mix(paper, soil, 0.35) : paper;
  const band = taken ? mix(body, soil, 0.4) : body;
  drawCard(ctx, at.x, at.y, w, h, packet, at.angle, selected ? 1.8 : 0.8);
  drawPaper(ctx, place(CRIMP, at), band, 0);
  drawPortrait(ctx, cast, at.x, at.y + 58, 1.6);
  drawPaper(ctx, place(slab(-w / 2, 74, w, 40), at), band, 0);
  drawText(ctx, name.toUpperCase(), at.x, at.y + 94, 20, paper, band);
  const owner = taken ? picks.indexOf(cast) : picks.length;
  if (taken || selected) drawMarker(ctx, owner, at.x, at.y + 50 - 1.6 * height, 1.3);
}

// Screens on top of the race.

const VEIL = 'rgba(59, 42, 47, 0.45)';

function drawRace(ctx, { race, camera, match }) {
  drawScene(ctx, race, camera, match.humans, match.cast);
}

function drawPause(ctx, state) {
  drawRace(ctx, state);
  ctx.fillStyle = VEIL;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawCard(ctx, MIDDLE, 290, 340, 236, paper, 0.01);
  drawText(ctx, 'PAUSED', MIDDLE, 218, 36, jam, paper);
}

function drawRoundResult(ctx, state) {
  drawRace(ctx, state);
  drawCard(ctx, MIDDLE, 310, 500, 300, paper, -0.01);
  drawWinner(ctx, state, 'WINS THE ROUND', MIDDLE, 338, 306);
  if (state.race.timedOut) {
    drawText(ctx, 'OUT OF TIME, SO THE LEADER TAKES IT', MIDDLE, 372, 13, soil, paper);
  }
}

// The winner flies off; the others watch, dizzy.
function drawMatchResult(ctx, state) {
  const { age, match, winner } = state;
  const rise = 150 * (1 - Math.exp(-age / 2));
  let spot = 0;
  for (const { id } of stage.racers) {
    if (id === winner) continue;
    stand(id, [566, 716, 790][spot], spot === 0 ? 380 : 420, { stun: 1 });
    spot += 1;
  }
  const { balloon } = YARD;
  stand(winner, balloon.x + balloon.w / 2 - STAGE_VIEW.x, balloon.y - rise + balloon.h / 2 - 4, { lastDir: -1 });
  drawStage(ctx, age, match.cast, 0, rise);
  drawCard(ctx, 270, 176, 460, 212, paper, -0.02);
  drawWinner(ctx, state, 'WINS THE MATCH!', 270, 248, 212);
}
