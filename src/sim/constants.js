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

// Bots. Holds and times are in seconds.
export const SKILL_MIN = 0.5; // the bots in a match are spread over this range
export const SKILL_MAX = 0.9;
export const BOT_HOLD_MIN = 0.1; // holds tried when planning a hop
export const BOT_HOLD_MAX = 0.6;
export const BOT_HOLD_STEP = 0.05;
export const BOT_HOLD_FLOOR = 0.05; // limits on a hold once skill error is added
export const BOT_HOLD_CEILING = 0.68;
export const BOT_HOLD_ERROR = 0.2; // spread of the hold error at skill 0
export const BOT_LOOKAHEAD = 4; // how long a hop is predicted for
export const BOT_SETTLE_SPEED = 5; // px/s; slower than this on the ground is landed
export const BOT_STUCK_TIME = 3; // without progress before trying another hop
export const BOT_PROGRESS = 20; // px of new ground that counts as progress
export const BOT_ITEM_DELAY = 0.3; // wait before using an item, and between uses
export const BOT_PEA_RANGE = 400; // furthest ahead a rival is shot at
export const BOT_PEA_HEIGHT = 40; // furthest above or below
export const BOT_PAUSE_MIN = 0.95; // wait before a hop at skill 1
export const BOT_PAUSE = 0.5; // added to it at skill 0, shrinking to nothing at skill 1
export const BOT_PAUSE_VARIATION = 0.25; // share of the wait that chance adds or takes away
