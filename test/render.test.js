import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paperPoly, drawPaper } from '../src/render/paper.js';
import { CAST, drawRacer } from '../src/render/cast.js';
import { cameraFor, drawScene, DRESSING, LOOKS } from '../src/render/scene.js';
import { choicesFor, drawScreen } from '../src/screens.js';
import { createMatch } from '../src/match.js';
import { drawText } from '../src/render/lettering.js';
import { createRace, stepRace } from '../src/sim/race.js';
import { createRacer } from '../src/sim/racer.js';
import { LEVELS } from '../src/sim/levels.js';
import { DT, RADIUS, ROUND_LIMIT } from '../src/sim/constants.js';

const VIEW_W = 960;
const VIEW_H = 540;
const MARGIN = 80;
const JAM = '#c2374f';
const PAPER = '#f6ead2';
const LEAF = '#5c9b5a';
const MUSTARD = '#e9ac3a';
const SKY = '#a9d6d2';
const SOIL = '#3b2a2f';

// A context that records every filled polygon in the coordinates of the view.
function stubContext() {
  let at = { x: 0, y: 0, sx: 1, sy: 1 };
  let path = [];
  const stack = [];
  const shapes = [];
  const add = (x, y) => path.push({ x: at.x + x * at.sx, y: at.y + y * at.sy });
  return {
    shapes, fillStyle: '', globalAlpha: 1,
    save() { stack.push({ ...at }); },
    restore() { at = stack.pop(); },
    translate(x, y) { at.x += x * at.sx; at.y += y * at.sy; },
    scale(x, y) { at.sx *= x; at.sy *= y; },
    beginPath() { path = []; },
    moveTo: add,
    lineTo: add,
    closePath() {},
    fill() { shapes.push({ color: this.fillStyle, points: path }); },
    fillRect(x, y, w, h) {
      this.beginPath();
      add(x, y); add(x + w, y); add(x + w, y + h); add(x, y + h);
      this.fill();
    },
    depth: () => stack.length,
  };
}

const draw = (race, humans = [0], cast) => {
  const ctx = stubContext();
  drawScene(ctx, race, cameraFor(race, humans), humans, cast);
  return ctx.shapes;
};
const raceWith = (places, level = LEVELS[0]) => {
  const race = createRace(level);
  places.forEach((p, i) => Object.assign(race.racers[i], p));
  return race;
};
const onScreen = (camera, r) => ({
  x: (r.x - camera.x) * camera.zoom, y: (r.y - camera.y) * camera.zoom,
});

test('paperPoly is stable for a seed and stays within jitter', () => {
  const square = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 0, y: 50 }];
  const before = structuredClone(square);
  assert.deepEqual(paperPoly(square, 7), paperPoly(square, 7));
  assert.notDeepEqual(paperPoly(square, 7), paperPoly(square, 8));
  assert.deepEqual(square, before);
  for (const jitter of [undefined, 0.5, 6]) {
    for (let seed = 0; seed < 200; seed++) {
      const cut = paperPoly(square, seed, jitter);
      assert.equal(cut.length, square.length);
      cut.forEach((p, i) => {
        const moved = Math.hypot(p.x - square[i].x, p.y - square[i].y);
        assert.ok(moved <= (jitter ?? 2) + 1e-9, `moved ${moved}`);
      });
    }
  }
});

test('drawPaper lays a soil shadow at (4, 5), then the colour', () => {
  const ctx = stubContext();
  const points = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
  drawPaper(ctx, points, '#c2374f');
  assert.deepEqual(ctx.shapes, [
    { color: 'rgba(59, 42, 47, 0.25)', points: points.map(p => ({ x: p.x + 4, y: p.y + 5 })) },
    { color: '#c2374f', points },
  ]);
});

test('cast has four distinct names, shapes and body colours', () => {
  assert.deepEqual(CAST.map(c => c.name), ['Tilda', 'Rook', 'Dill', 'Spud']);
  for (const key of ['shape', 'body']) {
    assert.equal(new Set(CAST.map(c => JSON.stringify(c[key]))).size, 4, key);
  }
  assert.ok(CAST.every(c => c.leaf));
});

test('grounded racers stand on the surface at any lean and charge', () => {
  CAST.forEach((_, i) => {
    for (const tilt of [-0.9, -0.4, 0, 0.4, 0.9]) {
      const ctx = stubContext();
      const racer = { ...createRacer(0, 100, 200), grounded: true, tilt, charge: Math.abs(tilt) / 0.9 };
      drawRacer(ctx, racer, i);
      const lowest = Math.max(...ctx.shapes
        .filter(s => !s.color.startsWith('rgba')).flatMap(s => s.points.map(p => p.y)));
      assert.ok(Math.abs(lowest - (200 + RADIUS)) <= 2, `${CAST[i].name} at ${tilt}: ${lowest}`);
    }
  });
});

test('camera keeps both humans in view with 80 px margins', () => {
  const pairs = [
    [{ x: 900, y: 380 }, { x: 1000, y: 330 }],
    [{ x: 700, y: 380 }, { x: 1650, y: 400 }],
    [{ x: 1650, y: 400 }, { x: 700, y: 100 }],
    [{ x: 800, y: 380 }, { x: 2399, y: 300 }], // just inside the minimum zoom
    [{ x: 1200, y: -300 }, { x: 1300, y: 420 }], // far apart in height
  ];
  for (const pair of pairs) {
    const race = raceWith(pair);
    const camera = cameraFor(race, [0, 1]);
    assert.ok(camera.zoom >= 0.5 && camera.zoom <= 1);
    for (const r of race.racers.slice(0, 2)) {
      const p = onScreen(camera, r);
      assert.ok(p.x >= MARGIN - 1e-6 && p.x <= VIEW_W - MARGIN + 1e-6, `x ${p.x}`);
      assert.ok(p.y >= MARGIN - 1e-6 && p.y <= VIEW_H - MARGIN + 1e-6, `y ${p.y}`);
    }
  }
});

test('camera follows the leader at minimum zoom, without a jump', () => {
  const at = gap => cameraFor(raceWith([{ x: 600, y: 380 }, { x: 600 + gap, y: 380 }]), [0, 1]);
  const far = at(2300);
  assert.equal(far.zoom, 0.5);
  const leader = onScreen(far, { x: 2900, y: 380 });
  assert.ok(leader.x >= MARGIN && leader.x <= VIEW_W - MARGIN);
  for (let gap = 0; gap < 2300; gap += 5) {
    assert.ok(Math.abs(at(gap + 5).x - at(gap).x) < 20, `jump at a gap of ${gap}`);
  }
});

test("camera never shows past the level's left or right edge", () => {
  for (const level of LEVELS) {
    for (let a = 0; a <= level.width; a += 100) {
      for (let b = 0; b <= level.width; b += 100) {
        const race = raceWith([{ x: a }, { x: b }], level);
        for (const humans of [[0], [0, 1]]) {
          const { x, zoom } = cameraFor(race, humans);
          assert.ok(x >= -1e-6 && x + VIEW_W / zoom <= level.width + 1e-6, `${a}, ${b}: ${x}`);
        }
      }
    }
  }
});

// A race with something of every kind in it.
function busyRace(level) {
  const race = createRace(level);
  race.phase = 'racing';
  race.time = 1.3;
  race.scores = [2, 1, 0, 3];
  race.racers[0].item = { kind: 'peaPopper', uses: 2 };
  race.racers[1].item = { kind: 'jamJar', uses: 1 };
  race.racers[2].item = { kind: 'pepperJet', uses: 1 };
  race.racers[2].stun = 0.5;
  race.racers[3].respawn = 0.4;
  race.items.crates[0].timer = 3;
  race.items.peas.push({ x: 300, y: 380, vx: 900, owner: 0, life: 0.5 });
  race.items.puddles.push({ x: 200, y: 440, w: 60, time: 5, mover: null, dx: 0 });
  if (level.movers.length) {
    race.items.puddles.push({ x: 0, y: 0, w: 60, time: 5, mover: 0, dx: 10 });
  }
  return race;
}

test('drawScene leaves race unchanged', () => {
  for (const level of LEVELS) {
    for (const phase of ['countdown', 'racing', 'roundOver']) {
      const race = Object.assign(busyRace(level), { phase });
      const before = structuredClone(race);
      const ctx = stubContext();
      drawScene(ctx, race, cameraFor(race, [0, 1]), [0, 1]);
      assert.deepEqual(race, before);
      assert.equal(ctx.depth(), 0, 'every save is restored');
      const numbers = ctx.shapes.flatMap(s => s.points.flatMap(p => [p.x, p.y]));
      assert.ok(numbers.every(Number.isFinite));
    }
  }
});

test('drawing the same race twice gives the same shapes', () => {
  const race = busyRace(LEVELS[2]);
  assert.deepEqual(draw(race), draw(race));
});

test('drawScene uses the chosen cast and skips racers waiting to respawn', () => {
  const race = createRace(LEVELS[0]);
  // The HUD shows every racer once, so a racer in the world is a second body.
  const bodies = (shapes, i) => shapes.filter(s => s.color === CAST[i].body).length;
  const chosen = draw(race, [0], [3, 1, 2, 0]);
  race.racers[0].respawn = 0.5;
  const waiting = draw(race, [0], [3, 1, 2, 0]);
  assert.ok(bodies(waiting, 3) < bodies(chosen, 3));
  assert.equal(bodies(waiting, 0), bodies(chosen, 0));
});

test('drawScene hides crates that are waiting to return', () => {
  const race = raceWith([{ x: 700, y: 382 }]);
  race.phase = 'racing';
  race.time = 5;
  const full = draw(race).length;
  race.items.crates[0].timer = 2;
  assert.ok(draw(race).length < full);
});

test('drawScene skips world objects outside the camera', () => {
  const race = createRace(LEVELS[0]);
  const near = draw(race).length;
  race.items.puddles.push({ x: 3000, y: 420, w: 60, time: 5, mover: null, dx: 0 });
  race.items.peas.push({ x: 3000, y: 300, vx: 900, owner: 0, life: 0.5 });
  assert.equal(draw(race).length, near);
});

test('a human left behind gets an edge arrow in their colour', () => {
  const together = [{ x: 2500, y: 370 }, { x: 2450, y: 370 }];
  const ahead = { x: 2900, y: 370 };
  const behind = { x: 100, y: 420 };
  // The arrow is the only small polygon that points off the left side, below the score cards.
  const arrows = places => draw(raceWith(places), [0, 1])
    .filter(s => [MUSTARD, SKY].includes(s.color) && s.points.length < 8 &&
      s.points.some(p => p.x < 20 && p.y > 100))
    .map(s => s.color);
  assert.deepEqual(arrows(together), []);
  assert.deepEqual(arrows([ahead, behind]), [SKY]);
  assert.deepEqual(arrows([behind, ahead]), [MUSTARD]);
});

const bounds = ({ points }) => {
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};
const inside = (shape, { left, right, top, bottom }) => {
  const b = bounds(shape);
  return b.left >= left && b.right <= right && b.top >= top && b.bottom <= bottom;
};

test('the countdown shows 3, 2, 1, then GO! for a moment', () => {
  const race = createRace(LEVELS[0]);
  const middle = { left: 330, right: 630, top: 100, bottom: 280 };
  const sign = (phase, time) => {
    const shapes = draw(Object.assign(race, { phase, time })).filter(s => inside(s, middle));
    const card = shapes.findIndex(s => [JAM, LEAF].includes(s.color) && bounds(s).right - bounds(s).left > 130);
    if (card === -1) return null;
    return { color: shapes[card].color, letters: shapes.slice(card).filter(s => s.color === PAPER).map(s => s.points) };
  };
  const [three, two, one] = [0.5, 1.5, 2.5].map(time => sign('countdown', time));
  for (const { color, letters } of [three, two, one]) {
    assert.equal(color, JAM);
    assert.equal(letters.length, 1);
  }
  assert.notDeepEqual(three, two);
  assert.notDeepEqual(two, one);
  assert.equal(sign('racing', 0.1).color, LEAF);
  assert.ok(sign('racing', 0.1).letters.length >= 3);
  assert.equal(sign('racing', 2), null);
});

test('a clock counts down the last 15 seconds of a round', () => {
  const race = createRace(LEVELS[0]);
  const digits = (left, phase = 'racing') => {
    Object.assign(race, { phase, time: ROUND_LIMIT - left });
    const area = { left: 420, right: 540, top: 62, bottom: 130 };
    return draw(race).filter(s => s.color === SOIL && inside(s, area)).map(s => s.points);
  };
  assert.equal(digits(15.1).length, 0);
  assert.equal(digits(14.9).length, 2);
  assert.equal(digits(0.4).length, 1);
  assert.notDeepEqual(digits(7.5), digits(6.5));
  assert.equal(digits(5, 'roundOver').length, 0);
});

test('score cards show a pip for every round won', () => {
  const cards = { left: 0, right: VIEW_W, top: 20, bottom: 48 };
  const won = scores => draw(createRace(LEVELS[0], scores), [])
    .filter(s => s.color === MUSTARD && s.points.length === 9 && inside(s, cards)).length;
  assert.equal(won([0, 0, 0, 0]), 0);
  assert.equal(won([0, 1, 0, 0]), 1);
  assert.equal(won([2, 1, 0, 3]), 6);
});

test('a pea popper shows the peas it has left, on the card and beside the racer', () => {
  for (const uses of [3, 2, 1]) {
    const race = createRace(LEVELS[0]);
    race.racers[0].item = { kind: 'peaPopper', uses };
    assert.equal(draw(race).filter(s => s.color === '#cfe48c').length, 2 * uses);
  }
});

test('every human has a marker over their head, and bots have none', () => {
  const race = raceWith([{ x: 700, y: 382 }, { x: 900, y: 332 }, { x: 500, y: 422 }, { x: 300, y: 422 }]);
  const markers = humans => {
    const camera = cameraFor(race, humans);
    return draw(race, humans)
      .filter(s => [MUSTARD, SKY].includes(s.color) && s.points.length === 7)
      .map(s => ({
        color: s.color,
        over: race.racers.findIndex(r => {
          const p = onScreen(camera, r);
          return bounds(s).left < p.x && bounds(s).right > p.x && bounds(s).bottom < p.y;
        }),
      }));
  };
  assert.deepEqual(markers([]), []);
  assert.deepEqual(markers([2]), [{ color: MUSTARD, over: 2 }]);
  assert.deepEqual(markers([1, 0]), [{ color: MUSTARD, over: 1 }, { color: SKY, over: 0 }]);
});

test('a stunned racer has spirals for eyes', () => {
  const spirals = stun => {
    const ctx = stubContext();
    drawRacer(ctx, { ...createRacer(0, 100, 200), stun }, 0);
    return ctx.shapes.filter(s => s.color === SOIL && s.points.length > 30).length;
  };
  assert.equal(spirals(0), 0);
  assert.equal(spirals(0.5), 2);
});

test('puddles are drawn behind racers', () => {
  const race = raceWith([{ x: 200, y: 422 }]);
  race.phase = 'racing';
  race.time = 5;
  race.items.puddles.push({ x: 170, y: 440, w: 60, time: 5, mover: null, dx: 0 });
  const shapes = draw(race, []);
  const puddle = shapes.findIndex(s => s.color === JAM && s.points.length === 14);
  const body = shapes.findIndex(s => s.color === CAST[0].body);
  assert.ok(puddle !== -1 && body !== -1);
  assert.ok(puddle < body);
});

test('every solid and mover of every level has a look', () => {
  for (const level of LEVELS) {
    for (const kind of ['solids', 'movers']) {
      const looks = DRESSING[level.id][kind];
      assert.equal(looks.length, level[kind].length, `${level.id} ${kind}`);
      for (const look of looks) assert.equal(typeof LOOKS[look], 'function', look);
    }
  }
});

// Whether `text` was written anywhere in the shapes, at this size.
function shows(shapes, text, size) {
  const ctx = stubContext();
  drawText(ctx, text, 0, 0, size, SOIL, PAPER);
  const letters = ctx.shapes;
  return shapes.some((_, start) => {
    const dx = shapes[start].points[0].x - letters[0].points[0].x;
    const dy = shapes[start].points[0].y - letters[0].points[0].y;
    return letters.every((letter, i) => {
      const shape = shapes[start + i];
      return shape?.color === letter.color && shape.points.length === letter.points.length &&
        letter.points.every((p, k) =>
          Math.abs(p.x + dx - shape.points[k].x) < 1e-6 && Math.abs(p.y + dy - shape.points[k].y) < 1e-6);
    });
  });
}

const OUT_OF_TIME = 'OUT OF TIME, SO THE LEADER TAKES IT';
const NAMES = ['TILDA', 'ROOK', 'DILL', 'SPUD'];

// Draws a screen as main.js would, for players who picked Rook and Spud.
function drawnScreen(screen, race, more = {}) {
  const state = {
    screen, age: 1, selected: 0, players: 2, picks: [1], winner: race.winner,
    match: createMatch([1, 3], () => 0.5), race, camera: cameraFor(race, [0, 1]), ...more,
  };
  const ctx = stubContext();
  drawScreen(ctx, state); // throws on a letter with no shape
  assert.equal(ctx.depth(), 0);
  return { state, shapes: ctx.shapes };
}

test('every screen draws, and the results name the winner and a time-limit win', () => {
  for (const screen of ['title', 'pick', 'race', 'pause', 'roundResult', 'matchResult']) {
    for (let winner = 0; winner < 4; winner++) {
      for (const timedOut of [false, true]) {
        const race = Object.assign(createRace(LEVELS[0]), { phase: 'roundOver', time: 20, winner, timedOut });
        const { state, shapes } = drawnScreen(screen, race);
        for (const c of choicesFor(state)) {
          assert.ok(c.x >= 0 && c.x + c.w <= VIEW_W && c.y >= 0 && c.y + c.h <= VIEW_H);
          assert.equal(c.taken, c.id === 'pick' && c.cast === 1);
        }
        const named = ending => NAMES.filter(name => shows(shapes, `${name} ${ending}`, 26));
        const champion = [NAMES[state.match.cast[winner]]];
        assert.deepEqual(named('WINS THE ROUND'), screen === 'roundResult' ? champion : []);
        assert.deepEqual(named('WINS THE MATCH!'), screen === 'matchResult' ? champion : []);
        assert.equal(shows(shapes, OUT_OF_TIME, 13), screen === 'roundResult' && timedOut, screen);
      }
    }
  }
});

// Steps a race to its end, then for a long stay on the result screen.
function playedOut(race) {
  const inputs = race.racers.map(() => ({ left: false, right: false, use: false }));
  while (race.phase !== 'roundOver') stepRace(race, inputs, DT);
  for (let i = 0; i < (ROUND_LIMIT + 5) / DT; i++) stepRace(race, inputs, DT);
  assert.ok(race.time > ROUND_LIMIT);
  return drawnScreen('roundResult', race).shapes;
}

test('a balloon win is never put down to time, however long the result stays up', () => {
  const race = createRace(LEVELS[0]);
  const { x, y } = race.level.balloon;
  Object.assign(race.racers[2], { x, y });
  const shapes = playedOut(race);
  assert.equal(race.winner, 2);
  assert.ok(!shows(shapes, OUT_OF_TIME, 13));
});

test('a win at the time limit says so', () => {
  assert.ok(shows(playedOut(createRace(LEVELS[0])), OUT_OF_TIME, 13));
});

test('the losers stand on the ground on the match result', () => {
  for (let winner = 0; winner < 4; winner++) {
    for (const age of [0, 0.3, 1, 4]) {
      const race = Object.assign(createRace(LEVELS[0]), { phase: 'roundOver', winner });
      const { state, shapes } = drawnScreen('matchResult', race, { age });
      const losers = state.match.cast.filter((_, id) => id !== winner);
      losers.forEach((cast, spot) => {
        const feet = Math.max(...shapes.filter(s => s.color === CAST[cast].root).map(s => bounds(s).bottom));
        const ground = spot === 0 ? 380 : 420; // the first is on the crate, the rest on the grass
        assert.ok(Math.abs(feet - ground) <= 1, `${CAST[cast].name}: ${feet}`);
      });
    }
  }
});

test('the countdown names the level, clear of the number and the racers', () => {
  for (const level of LEVELS) {
    const race = createRace(level);
    const named = (phase, time) =>
      shows(draw(Object.assign(race, { phase, time }), [0, 1]), level.name.toUpperCase(), 20);
    assert.ok(!named('racing', 0.1));
    assert.ok(!named('racing', 5));
    assert.ok(!named('roundOver', 5));
    assert.ok(named('countdown', 1), level.name);

    const shapes = draw(race, [0, 1]);
    const width = s => bounds(s).right - bounds(s).left;
    const disc = bounds(shapes.find(s => s.color === JAM && s.points.length === 14 && width(s) > 130));
    const sign = bounds(shapes.find(s =>
      s.color === PAPER && width(s) > 200 && width(s) < 400 && bounds(s).left < 480 && bounds(s).right > 480));
    const scoreCards = 60;
    const heads = Math.min(...race.racers.map(r => onScreen(cameraFor(race, [0, 1]), r).y)) + RADIUS - 92 - 34;
    assert.ok(sign.top > scoreCards && sign.bottom + 5 < disc.top, `${sign.top} to ${sign.bottom}`);
    assert.ok(disc.top < heads && sign.bottom + 5 < heads);
  }
});
