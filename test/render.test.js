import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paperPoly, drawPaper } from '../src/render/paper.js';
import { CAST, drawRacer } from '../src/render/cast.js';
import { cameraFor, drawScene } from '../src/render/scene.js';
import { createRace } from '../src/sim/race.js';
import { createRacer } from '../src/sim/racer.js';
import { LEVELS } from '../src/sim/levels.js';
import { RADIUS } from '../src/sim/constants.js';

const VIEW_W = 960;
const VIEW_H = 540;
const MARGIN = 80;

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
const colours = shapes => new Set(shapes.map(s => s.color));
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
  const together = raceWith([{ x: 2500, y: 370 }, { x: 2450, y: 370 }]);
  const apart = raceWith([{ x: 2900, y: 370 }, { x: 100, y: 420 }]);
  const atEdge = race => draw(race, [0, 1]).filter(s =>
    s.color === '#a9d6d2' && s.points.length < 8 && s.points.some(p => p.x < 20 && p.y > 100));
  assert.equal(atEdge(together).length, 0);
  assert.equal(atEdge(apart).length, 1);
  assert.ok(colours(draw(apart, [0, 1])).has('#a9d6d2'));
});
