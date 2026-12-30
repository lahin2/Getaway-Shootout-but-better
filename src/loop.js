import { DT } from './sim/constants.js';
import { EPSILON } from './sim/geometry.js';

// Turns uneven frame times into fixed steps. After a long gap it runs at most
// maxSteps and forgets the rest, so nothing races to catch up.
export function createClock(step, maxSteps = 5) {
  let owed = 0;
  return elapsedSeconds => {
    owed += elapsedSeconds;
    let steps = 0;
    while (owed >= DT - EPSILON && steps < maxSteps) {
      step(DT);
      owed -= DT;
      steps += 1;
    }
    if (owed >= DT - EPSILON) owed = 0;
  };
}
