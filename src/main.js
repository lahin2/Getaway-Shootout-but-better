import { cancelCharge } from './sim/racer.js';
import { stepRace } from './sim/race.js';
import { createBot, botInput } from './sim/bot.js';
import { VIEW } from './render/paper.js';
import { cameraFor } from './render/scene.js';
import { canvasSize } from './canvas.js';
import { createKeyboard, hasModifier } from './input.js';
import { createClock } from './loop.js';
import { createMatch, startRound, finishRound } from './match.js';
import { choicesFor, drawScreen } from './screens.js';

const CAMERA_SPEED = 7; // how quickly the view catches up, per second

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
const keyboard = createKeyboard(
  window,
  () => { if (state.screen === 'race') pause(); },
  () => { if (state.screen === 'race') cancelCharges(); },
);

const state = {
  screen: 'title', age: 0, selected: 0,
  players: 1, picks: [], match: null, race: null, camera: null, winner: null,
};
let bots = [];

// Moving between screens. Held keys never carry over.

function show(screen) {
  keyboard.clear();
  state.screen = screen;
  state.age = 0;
  state.selected = Math.max(0, choicesFor(state).findIndex(choice => !choice.taken));
}

// Without this, a key that is no longer held would launch its hop.
function cancelCharges() {
  for (const id of state.match.humans) cancelCharge(state.race.racers[id]);
}

function pause() {
  cancelCharges();
  show('pause');
}

function pick(cast) {
  state.picks.push(cast);
  if (state.picks.length < state.players) show('pick');
  else beginMatch(0);
}

function beginMatch(round) {
  state.match = createMatch(state.picks, Math.random, round);
  beginRound();
}

function beginRound() {
  const { match } = state;
  state.race = startRound(match);
  state.camera = cameraFor(state.race, match.humans);
  bots = match.skills.map(createBot);
  show('race');
}

function endRound() {
  const champion = finishRound(state.match, state.race);
  state.winner = state.race.winner;
  show(champion === null ? 'roundResult' : 'matchResult');
}

function choose({ id, cast, taken }) {
  if (taken) return;
  if (id === 'one' || id === 'two') {
    state.players = id === 'one' ? 1 : 2;
    state.picks = [];
    show('pick');
  } else if (id === 'pick') pick(cast);
  else if (id === 'resume') show('race');
  else if (id === 'nextRound') beginRound();
  else if (id === 'rematch') beginMatch(state.match.round);
  else show('title');
}

function goBack() {
  if (state.screen === 'race') pause();
  else if (state.screen === 'pause') show('race');
  else if (state.screen === 'pick') {
    if (state.picks.length === 0) show('title');
    else {
      state.picks.pop();
      show('pick');
    }
  }
}

// Menu keys and mouse.

const NEXT = new Set(['ArrowRight', 'ArrowDown', 'KeyD', 'KeyS']);
const PREVIOUS = new Set(['ArrowLeft', 'ArrowUp', 'KeyA', 'KeyW']);
const CONFIRM = new Set(['Enter', 'NumpadEnter', 'Space']);

window.addEventListener('keydown', event => {
  if (event.repeat || hasModifier(event)) return;
  if (event.code === 'Escape') {
    goBack();
    return;
  }
  const choices = choicesFor(state);
  if (choices.length === 0) return;
  if (NEXT.has(event.code)) select(choices, 1);
  else if (PREVIOUS.has(event.code)) select(choices, -1);
  else if (CONFIRM.has(event.code)) {
    event.preventDefault();
    choose(choices[state.selected]);
  }
});

function select(choices, step) {
  do {
    state.selected = (state.selected + step + choices.length) % choices.length;
  } while (choices[state.selected].taken);
}

// The index of the choice under the pointer, or -1.
function choiceAt(event) {
  const box = canvas.getBoundingClientRect();
  const x = (event.clientX - box.left) * VIEW.w / box.width;
  const y = (event.clientY - box.top) * VIEW.h / box.height;
  return choicesFor(state).findIndex(c =>
    !c.taken && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
}

canvas.addEventListener('mousemove', event => {
  const index = choiceAt(event);
  canvas.style.cursor = index === -1 ? 'default' : 'pointer';
  if (index !== -1) state.selected = index;
});

canvas.addEventListener('click', event => {
  const index = choiceAt(event);
  if (index !== -1) choose(choicesFor(state)[index]);
});

// The race.

const tick = createClock(dt => {
  const { race, match } = state;
  const inputs = race.racers.map((racer, id) => (match.humans.includes(id)
    ? keyboard.inputFor(id)
    : botInput(bots[id - match.humans.length], racer, race, Math.random, dt)));
  stepRace(race, inputs, dt, Math.random);
  if (state.screen === 'race' && race.phase === 'roundOver') endRound();
});

function followRacers(elapsed) {
  const { camera, race, match } = state;
  const target = cameraFor(race, match.humans);
  const t = 1 - Math.exp(-CAMERA_SPEED * elapsed);
  camera.x += (target.x - camera.x) * t;
  camera.y += (target.y - camera.y) * t;
  // The view's width is eased, not the zoom, so the view stays inside the level.
  camera.zoom = 1 / (1 / camera.zoom + (1 / target.zoom - 1 / camera.zoom) * t);
}

function fitCanvas() {
  const size = canvasSize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
  // Browser zoom can change the size on the page alone, so this does not depend on the pixels.
  canvas.style.width = `${size.cssWidth}px`;
  canvas.style.height = `${size.cssHeight}px`;
  if (canvas.width === size.width && canvas.height === size.height) return; // setting them clears it
  canvas.width = size.width;
  canvas.height = size.height;
}

let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame); // first, so an error costs one frame and not the game
  const elapsed = Math.max(0, now - last) / 1000;
  last = now;
  state.age += elapsed;
  if (state.screen === 'race' || state.screen === 'roundResult') {
    tick(elapsed);
    followRacers(elapsed);
  }
  fitCanvas();
  ctx.setTransform(canvas.width / VIEW.w, 0, 0, canvas.height / VIEW.h, 0, 0);
  drawScreen(ctx, state);
}

requestAnimationFrame(frame);
