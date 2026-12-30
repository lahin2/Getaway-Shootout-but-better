export const DT = 1 / 60;

export const GRAVITY = 1500;
export const RADIUS = 18;
export const HOP_MIN = 380;
export const HOP_MAX = 760;
export const CHARGE_TIME = 0.6;
export const MAX_LEAN = 0.9;

export const STUN_TIME = 0.8;
export const RESPAWN_DELAY = 1;
export const COUNTDOWN = 3;
export const ROUND_LIMIT = 90;
export const WINS_NEEDED = 3;
export const FALL_DEPTH = 200; // below the level before a racer is out

// Damped spring that wobbles the body upright.
export const SPRING_STIFFNESS = 120;
export const SPRING_DAMPING = 9;
// Tilt velocity (rad/s) added on landing, per px/s of horizontal speed.
export const LANDING_WOBBLE = 0.012;
export const MAX_LANDING_KICK = 8; // rad/s, however fast the landing
// Exponential decay rate of horizontal speed while grounded.
export const GROUND_FRICTION = 10;

// Collision: longest move between contact checks, and how far up a contact
// normal must point (0..1) for the surface to count as ground.
export const MAX_SUBSTEP = RADIUS / 4;
export const GROUND_NORMAL = 0.7;

// Items.
export const CRATE_SIZE = 28;
export const CRATE_RESPAWN = 8;
export const PEPPER_THRUST = 700;
export const PEA_USES = 3;
export const PEA_SPEED = 900;
export const PEA_RADIUS = 5;
export const PEA_LIFE = 1;
export const PEA_PUSH = 350;
export const PEA_POP = 200; // lifts a grounded target, so friction cannot kill the shove
// A lean smaller than this (rad) is leftover wobble and does not aim a shot.
export const AIM_DEADZONE = 0.05;
export const PUDDLE_WIDTH = 60;
export const PUDDLE_LIFE = 6;
export const SLIPPERY_FRICTION = 1; // replaces GROUND_FRICTION in a puddle
// How far (px) a racer's feet may sit from a surface and still count as on it.
export const SURFACE_TOLERANCE = 4;
