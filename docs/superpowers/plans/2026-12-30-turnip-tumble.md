# Turnip Tumble Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an original two-button, wobbly hop-racing browser party game for 1-2 local players plus bots.

**Architecture:** A pure, fixed-step simulation (`src/sim/`) knows nothing about the DOM and is tested in Node. A canvas renderer reads simulation state and never changes it. `main.js` connects keyboard, simulation, renderer and menus.

**Tech Stack:** JavaScript ES modules, Canvas 2D, `node:test`. No runtime dependencies or build step.

**Spec:** No separate spec exists; the Design section below is the spec.

## Design

**Originality.** The hop-racing genre is the inspiration. Name, characters, look, levels, items and copy are all original. Do not trace, import or imitate another game's assets, maps, characters or interface.

**Premise.** Four root vegetables escape a farm kitchen. The first to touch the hot-air balloon at the end of the level wins the round. First to 3 round wins takes the match.

**Movement.** There is no walking. Holding a direction leans the body and charges a hop; releasing launches along the lean. Short holds go up, long holds go far. Landing makes the body wobble upright. Charge builds only on the ground.

**Cast.** Tilda (turnip, purple/cream), Rook (beetroot, crimson), Dill (carrot, orange), Spud (potato, tan). Each has a distinct silhouette and leaf tuft, stubby root legs and no arms. Items float beside the body.

**Look.** Cut-paper collage: slightly irregular polygon edges, a flat offset shadow under every shape, no outlines or gradients. Palette: soil `#3b2a2f`, paper `#f6ead2`, leaf `#5c9b5a`, sky `#a9d6d2`, jam `#c2374f`, mustard `#e9ac3a`.

**Levels.** Countertop Run (shelves, pans), Greenhouse Gap (planters, glass roofs), Windmill Yard (crates, moving sails).

**Items.** Pepper Jet (burst of thrust along the lean), Pea Popper (3 peas that shove and stun), Jam Jar (slippery puddle).

**Not included:** online play, touch controls, audio, level editor.

## Global Constraints

- Node >= 22; zero npm dependencies; ES modules (`"type": "module"`).
- Files in `src/sim/` never touch `window`, `document`, `Date` or `Math.random`; randomness comes from a passed `rng: () => number`.
- Units are pixels and seconds; y points down; fixed step `DT = 1/60`; tilt is radians from vertical, positive = right.
- Tuning lives only in `src/sim/constants.js`: `GRAVITY 1500`, `RADIUS 18`, `HOP_MIN 380`, `HOP_MAX 760`, `CHARGE_TIME 0.6`, `MAX_LEAN 0.9`, `STUN_TIME 0.8`, `RESPAWN_DELAY 1`, `COUNTDOWN 3`, `ROUND_LIMIT 90`, `WINS_NEEDED 3`.
- A full-power hop rises about 90 px, so levels use rises <= 60 px and gaps <= 180 px.
- View is 960x540, scaled to fit the window with its aspect ratio kept.
- Controls: P1 `A`/`D` hop, `W` item. P2 `ArrowLeft`/`ArrowRight` hop, `ArrowUp` item. `Escape` pauses.

## Review Focus

- Window loses focus while a key is held: charge is cancelled, with no stuck lean or surprise hop (Task 6).
- Both directions held: the first one held keeps control and nothing jitters (Task 1).
- Tab returns after a long pause: the simulation advances at most 5 steps, with no teleporting (Task 6).
- Two racers touch the balloon in the same step: exactly one win is awarded (Task 2).
- Racer falls while stunned or holding an item: it respawns upright, unstunned and without the item (Task 3).

## File Structure

| File | Responsibility |
|---|---|
| `src/sim/constants.js` | Tuning values |
| `src/sim/racer.js` | Racer state, lean, hop, collision |
| `src/sim/levels.js` | Data for three levels |
| `src/sim/race.js` | Round and match rules, respawn |
| `src/sim/items.js` | Crates, items, projectiles, puddles |
| `src/sim/bot.js` | Computer-controlled input |
| `src/render/{paper,cast,scene}.js` | Paper shapes; characters; world, camera and HUD |
| `src/input.js`, `src/loop.js`, `src/main.js` | Keyboard; fixed-step clock; screens and wiring |
| `index.html`, `serve.js` | Page; local static server |

---

### Task 1: Lean-and-hop movement

**Files:** Create `package.json`, `src/sim/constants.js`, `src/sim/racer.js`; Test `test/racer.test.js`

**Interfaces:**
- Produces: `Input = {left: boolean, right: boolean, use: boolean}`; `Solid = {x, y, w, h, vx?, vy?}` (top-left origin)
- Produces: `createRacer(id: number, x: number, y: number) -> Racer`, with `{id, x, y, vx, vy, tilt, tiltVel, charge, chargeDir, grounded, stun, item, respawn}`; `chargeDir` is -1, 0 or 1
- Produces: `stepRacer(r: Racer, input: Input, solids: Solid[], dt: number) -> void`; `cancelCharge(r: Racer) -> void`

- [ ] **Step 1:** Create `package.json` with `"type": "module"` and scripts `test: "node --test"`, `start: "node serve.js"`. Create `constants.js` with the values above plus `DT`.
- [ ] **Step 2: Write failing tests**

```js
const floor = [{ x: -1000, y: 100, w: 2000, h: 40 }];
const idle = { left: false, right: false, use: false };
const right = { ...idle, right: true };
const run = (r, input, secs) => {
  for (let i = 0; i < Math.round(secs / DT); i++) stepRacer(r, input, floor, DT);
};
const settled = () => { const r = createRacer(0, 0, 82); run(r, idle, 0.5); return r; };

test('settles on the floor', () => {
  const r = settled();
  assert.ok(r.grounded); assert.ok(Math.abs(r.y - 82) < 0.5);
});
test('holding leans without travelling; release launches', () => {
  const r = settled(); run(r, right, 0.6);
  assert.ok(Math.abs(r.x) < 1); assert.ok(Math.abs(r.tilt - 0.9) < 0.02);
  stepRacer(r, idle, floor, DT);
  assert.ok(r.vx > 550 && r.vy < -400);
});
test('a longer hold travels farther', () => {
  const dist = s => { const r = settled(); run(r, right, s); run(r, idle, 1.5); return r.x; };
  assert.ok(dist(0.6) > dist(0.2) + 100);
});
test('left mirrors right', () => {
  const a = settled(), b = settled();
  run(a, right, 0.4); run(b, { ...idle, left: true }, 0.4);
  run(a, idle, 1); run(b, idle, 1);
  assert.ok(Math.abs(a.x + b.x) < 0.01);
});
test('airborne release does not hop', () => {
  const r = createRacer(0, 0, -400); run(r, right, 0.1);
  const vy = r.vy; stepRacer(r, idle, floor, DT); assert.ok(r.vy > vy);
});
test('first direction held keeps control', () => {
  const r = settled(); run(r, right, 0.2); run(r, { ...right, left: true }, 0.2);
  assert.equal(r.chargeDir, 1); assert.ok(r.tilt > 0);
});
test('cancelCharge prevents the hop', () => {
  const r = settled(); run(r, right, 0.4); cancelCharge(r);
  stepRacer(r, idle, floor, DT); assert.ok(Math.abs(r.vx) < 1);
});
test('wobble settles upright', () => {
  const r = settled(); run(r, right, 0.6); run(r, idle, 3);
  assert.ok(Math.abs(r.tilt) < 0.02);
});
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, `racer.js` not found.
- [ ] **Step 4:** Implement `racer.js`. While charging, `charge = min(1, charge + dt / CHARGE_TIME)` and `tilt = chargeDir * MAX_LEAN * charge`. On release, `speed = HOP_MIN + (HOP_MAX - HOP_MIN) * charge`, `vx = speed * sin(tilt)`, `vy = -speed * cos(tilt)`. Otherwise tilt follows a damped spring (`tiltVel += (-120 * tilt - 9 * tiltVel) * dt`). Collide as a circle against rectangles by pushing out along the shortest axis. When grounded, multiply `vx` by `exp(-10 * dt)` and carry the racer by the solid's `vx`/`vy`. Stun blocks charging and counts down.
- [ ] **Step 5:** Run `npm test`. Expected: 8 passing.
- [ ] **Step 6:** Commit: `feat: add lean-and-hop movement`

### Task 2: Levels, rounds and match

**Files:** Create `src/sim/levels.js`, `src/sim/race.js`; Test `test/race.test.js`

**Interfaces:**
- Consumes: `createRacer`, `stepRacer`
- Produces: `LEVELS: Level[]`; `Level = {id, name, width, height, solids, movers, spawns: Point[4], checkpoints: Point[], crates: Point[], balloon: {x, y, w, h}}`; mover = `Solid & {dx, dy, period}`, offset by `(dx, dy) * (1 - cos(2πt / period)) / 2`
- Produces: `createRace(level, scores = [0,0,0,0]) -> Race`, with `{level, racers, phase, time, scores, winner}`; phase is `'countdown' | 'racing' | 'roundOver'`
- Produces: `stepRace(race, inputs: Input[4], dt) -> void`; `solidsAt(level, time) -> Solid[]`; `matchWinner(scores) -> number | null`

- [ ] **Step 1: Write failing tests** in `race.test.js`:
  - `there are three levels with four spawns each`
  - `main route respects hop limits`: sort `solids` by x; each consecutive pair has gap `<= 180` and rise `<= 60`
  - `racers cannot move during countdown`: hold right for 2.9 s; `x` is unchanged and phase is `'countdown'`
  - `touching the balloon wins`: `winner === 2`, `scores` is `[0,0,1,0]`, phase is `'roundOver'`
  - `simultaneous touch awards one win`: racers 1 and 3 on the balloon; the scores sum to 1 and `winner === 1` (lowest id)
  - `falling respawns at last checkpoint`: set `y = level.height + 201`; after 1.1 s the racer is within 40 px of the last checkpoint passed, or its spawn if none
  - `time limit picks the racer with greatest x`: at 90 s of racing, the farthest racer wins and ties go to the lowest id
  - `matchWinner needs three`: `[2,0,0,0]` gives `null`; `[1,3,0,0]` gives `1`
- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Write the three levels, each running left to right, 3000-4000 px wide, with 3 checkpoints and 5 crates. Countertop Run has no movers, Greenhouse Gap has 2, Windmill Yard has 4.
- [ ] **Step 4:** Implement `race.js`. `time` resets to 0 when racing begins. A checkpoint counts once `racer.x` passes it. Racers pass through each other.
- [ ] **Step 5:** Run `npm test`. Expected: all pass.
- [ ] **Step 6:** Commit: `feat: add levels and race rules`

### Task 3: Items

**Files:** Create `src/sim/items.js`; Modify `src/sim/race.js`, `src/sim/racer.js`; Test `test/items.test.js`

**Interfaces:**
- Consumes: `Race`, `Racer`, `Input.use`
- Produces: `ITEMS = ['pepperJet', 'peaPopper', 'jamJar']`; `Racer.item: {kind, uses} | null`
- Produces: `createItemState(level) -> {crates, peas, puddles}`, stored as `race.items`; `stepItems(race, inputs, rng, dt) -> void`
- Changes: `stepRace(race, inputs, dt, rng = () => 0.5)`

- [ ] **Step 1: Write failing tests**:
  - `crate gives one item and returns after 8 seconds`
  - `a racer holding an item leaves the crate alone`
  - `holding use fires once per press`
  - `pepperJet adds 700 px/s along the lean and is consumed`: with tilt 0, `vy` drops by 700
  - `peaPopper has 3 uses; a hit adds 350 px/s and 0.8 s stun`: a pea never hits its shooter
  - `peas travel 900 px/s toward the lean and expire after 1 second`: with tilt 0, use the sign of the last `chargeDir`, defaulting to right
  - `jamJar puddle lasts 6 seconds and lowers ground friction from 10 to 1`
  - `falling while stunned with an item respawns clean`: `stun === 0`, `item === null`, `tilt === 0`
- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Choose items with `ITEMS[Math.floor(rng() * 3)]`. Add `lastDir`, `useHeld` and `slippery` to `Racer`. Solids stop peas.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat: add crates and three items`

### Task 4: Bots

**Files:** Create `src/sim/bot.js`; Test `test/bot.test.js`

**Interfaces:**
- Consumes: `Race`, `stepRace`, `solidsAt`, constants
- Produces: `createBot(skill: number) -> Bot` (skill 0-1); `botInput(bot, racer, race, rng, dt) -> Input`

- [ ] **Step 1: Write failing tests**:
  - `a skilled bot finishes every level in 90 seconds`: for each level, one bot with skill 1 and three idle racers; the bot touches the balloon before `ROUND_LIMIT`. This also proves each level can be completed.
  - `same seed gives the same race`: two runs with the same seeded rng end with equal racer positions
  - `bots release within 0.7 seconds`: no direction is held longer
- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. When grounded and idle, try holds of 0.10-0.60 s in steps of 0.05 in both directions. Predict each arc against `solidsAt` at the predicted time, then choose the landing with greatest x that is on a solid. If none lands, use the shortest right hop. Add hold error `(rng() - 0.5) * 0.2 * (1 - skill)`. Use an item within 0.5 s of getting it, with peas saved until a rival is within 400 px in the facing direction.
- [ ] **Step 4:** Run `npm test`. Expected: all pass. If a bot cannot finish, fix that level's geometry, not the time limit.
- [ ] **Step 5:** Commit: `feat: add bots`

### Task 5: Cut-paper renderer

**Files:** Create `src/render/paper.js`, `src/render/cast.js`, `src/render/scene.js`; Test `test/render.test.js`

**Interfaces:**
- Consumes: `Race`, `Racer`, `solidsAt`
- Produces: `paperPoly(points, seed, jitter = 2) -> Point[]`; `drawPaper(ctx, points, color) -> void`
- Produces: `CAST: {name, body, leaf, shape}[4]`; `drawRacer(ctx, racer, castIndex) -> void`
- Produces: `cameraFor(race, humanIds: number[]) -> {x, y, zoom}`; `drawScene(ctx, race, camera, humanIds) -> void`

- [ ] **Step 1: Write failing tests**:
  - `paperPoly is stable for a seed and stays within jitter`
  - `cast has four distinct names, shapes and body colours`
  - `camera keeps both humans in view with 80 px margins`, down to its minimum zoom of 0.5
  - `camera never shows past the level's left or right edge`
  - `drawScene leaves race unchanged`: use a stub context and compare `structuredClone` before and after
- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. `drawPaper` fills the polygon in soil at 25% opacity offset by (4, 5), then in its colour. Bodies rotate by `tilt` about the feet and squash up to 20% with `charge`. Leaves lag behind using `tiltVel`. Legs dangle in the air. Stunned eyes become spirals. Each level gets two parallax layers matching its setting. The HUD shows score pips, held item and countdown. If humans are too far apart at minimum zoom, follow the leader and show an edge arrow for the other.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat: add cut-paper renderer`

### Task 6: Playable game

**Files:** Create `src/input.js`, `src/loop.js`, `src/main.js`, `index.html`, `serve.js`; Modify `README.md`; Test `test/loop.test.js`, `test/input.test.js`

**Interfaces:**
- Consumes: everything above
- Produces: `createKeyboard(target: EventTarget, onBlur: () => void) -> {inputFor(player: 0 | 1): Input}`; `createClock(step: (dt) => void, maxSteps = 5) -> (elapsedSeconds: number) => void`

- [ ] **Step 1: Write failing tests**:
  - `clock runs 6 steps for 0.1 s with maxSteps 10`
  - `clock runs at most 5 steps after a 60 s gap and drops the backlog`
  - `keyboard maps both players` using the codes `KeyA`, `KeyD`, `KeyW` and the arrow keys
  - `blur clears held keys and calls onBlur`
- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement both modules. `main.js` passes an `onBlur` that calls `cancelCharge` on every human racer and pauses.
- [ ] **Step 4:** Build the screens: title (1 or 2 players, character choice; both players cannot pick the same one), race, pause, round result, match result with rematch. Bots of skill 0.5-0.9 fill empty slots. Levels rotate each round. Prevent arrow-key page scrolling. Show the controls on the title screen.
- [ ] **Step 5:** Write `serve.js` using `node:http` on `127.0.0.1:8080`. It serves only `index.html` and files in `src/`, and returns 404 for everything else, including paths that escape the folder.
- [ ] **Step 6:** Run `npm test`. Expected: all pass.
- [ ] **Step 7:** Play in Chromium with Playwright: start a one-player game, hold and release `D`, confirm the racer moved right and the console has no errors. Screenshot the title and each level; check them against the Look section.
- [ ] **Step 8:** Update the README with premise, controls, `npm start` and `npm test`.
- [ ] **Step 9:** Commit: `feat: add playable Turnip Tumble`
