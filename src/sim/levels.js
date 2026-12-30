import { RADIUS, COUNTDOWN } from './constants.js';

const solid = (x, y, w, h) => ({ x, y, w, h });
const mover = (x, y, w, h, dx, dy) => ({ x, y, w, h, dx, dy, period: PERIOD });
// Where a racer's centre rests on a surface whose top is at y.
const on = (x, y) => ({ x, y: y - RADIUS });
const spawns = y => [60, 120, 180, 240].map(x => on(x, y));
const crate = (x, y) => ({ x, y: y - 40 }); // y is the surface below

// Every mover shares the countdown's length, so none jumps when time resets at GO.
const PERIOD = COUNTDOWN;

// The static solids of each level are its whole route, listed left to right.
export const LEVELS = [
  {
    id: 'countertop',
    name: 'Countertop Run',
    width: 3400,
    height: 540,
    solids: [
      solid(0, 440, 520, 100), // counter
      solid(600, 400, 200, 24), // shelves
      solid(860, 350, 180, 24),
      solid(1100, 410, 360, 130), // butcher block
      solid(1580, 430, 120, 20), // pans
      solid(1800, 400, 120, 20),
      solid(2020, 440, 340, 100), // sink side
      solid(2440, 390, 160, 24), // spice rack
      solid(2660, 340, 220, 24),
      solid(2960, 420, 110, 20), // last pan
      solid(3150, 440, 250, 100), // windowsill
    ],
    movers: [],
    spawns: spawns(440),
    checkpoints: [on(1180, 410), on(2100, 440), on(2720, 340)],
    crates: [crate(700, 400), crate(1330, 410), crate(1860, 400), crate(2520, 390), crate(3015, 420)],
    balloon: { x: 3310, y: 350, w: 60, h: 90 },
  },
  {
    id: 'greenhouse',
    name: 'Greenhouse Gap',
    width: 3600,
    height: 540,
    solids: [
      solid(0, 420, 480, 120), // potting bench
      solid(560, 450, 140, 90), // planters
      solid(780, 400, 140, 140),
      solid(1000, 350, 260, 20), // glass roof
      solid(1320, 390, 300, 20),
      solid(1780, 440, 200, 100),
      solid(2040, 390, 130, 150),
      solid(2230, 340, 260, 20), // high glass roof
      solid(2660, 420, 140, 120),
      solid(2860, 370, 140, 20),
      solid(3080, 420, 520, 120), // far bench
    ],
    movers: [
      mover(1460, 180, 20, 80, 0, 80), // swinging vent pane
      mover(2500, 430, 80, 16, 70, 0), // sliding seed tray
    ],
    spawns: spawns(420),
    checkpoints: [on(1360, 390), on(2290, 340), on(3140, 420)],
    crates: [crate(630, 450), crate(1130, 350), crate(1880, 440), crate(2400, 340), crate(2930, 370)],
    balloon: { x: 3500, y: 330, w: 60, h: 90 },
  },
  {
    id: 'windmill',
    name: 'Windmill Yard',
    width: 3800,
    height: 540,
    solids: [
      solid(0, 430, 460, 110), // loading dock
      solid(540, 390, 120, 150), // crate stairs
      solid(720, 340, 120, 200),
      solid(900, 390, 300, 150),
      solid(1360, 440, 160, 100),
      solid(1640, 390, 120, 150),
      solid(1840, 440, 380, 100), // under the sail
      solid(2360, 400, 120, 140),
      solid(2560, 350, 300, 190), // grain stack
      solid(3020, 420, 160, 120),
      solid(3300, 380, 140, 160),
      solid(3520, 420, 280, 120), // meadow
    ],
    movers: [
      mover(1210, 450, 80, 16, 60, 0), // ferry sail over the first ditch
      mover(2000, 180, 24, 100, 0, 100), // dipping sail
      mover(2240, 450, 100, 16, 0, -150), // lift sail
      mover(2880, 300, 90, 16, 60, 0), // high sweeping sail
    ],
    spawns: spawns(430),
    checkpoints: [on(960, 390), on(2620, 350), on(3560, 420)],
    crates: [crate(600, 390), crate(1440, 440), crate(2100, 440), crate(2760, 350), crate(3370, 380)],
    balloon: { x: 3710, y: 330, w: 60, h: 90 },
  },
];
