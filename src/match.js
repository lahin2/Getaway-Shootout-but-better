import { SKILL_MIN, SKILL_MAX } from './sim/constants.js';
import { LEVELS } from './sim/levels.js';
import { createRace, matchWinner } from './sim/race.js';
import { CAST } from './render/cast.js';

// Every level with its spawn points rotated by 0 to 3 places. Made once, because
// the renderer keeps the artwork it cuts for each level object.
const ROTATIONS = LEVELS.map(level => level.spawns.map((_, shift) => ({
  ...level, spawns: [...level.spawns.slice(shift), ...level.spawns.slice(0, shift)],
})));

// Racers 0 and up are the humans, in the order of their picks (indexes into CAST); the
// rest are bots. `round` counts the rounds started, and carries on through a rematch.
export function createMatch(picks, rng, round = 0) {
  const others = CAST.map((_, i) => i).filter(i => !picks.includes(i));
  const spread = (SKILL_MAX - SKILL_MIN) / (others.length - 1);
  return {
    humans: picks.map((_, id) => id),
    cast: [...picks, ...others],
    skills: shuffle(others.map((_, i) => SKILL_MIN + i * spread), rng), // one per bot
    scores: [0, 0, 0, 0],
    round,
  };
}

// Nobody keeps the front spawn point, and no level always has the same order.
export function startRound(match) {
  const turns = ROTATIONS[match.round % ROTATIONS.length];
  const race = createRace(turns[match.round % turns.length], match.scores);
  match.round += 1;
  return race;
}

// Records a finished race. Returns the id of the match winner, or null if it goes on.
export function finishRound(match, race) {
  match.scores = race.scores;
  return matchWinner(match.scores);
}

function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
