import { minutesPerSecond } from './world.ts';

// Allow for rounding at a whole-minute threshold. This is less than a
// microsecond of wall time, even at the slowest playback speed.
const boundaryTolerance = 1e-9;

export function createSessionClock(now: number) {
  let previous = now;
  let fraction = 0;
  return {
    get fraction() { return fraction; },
    rebase(now: number) { previous = now; },
    reset(now: number) {
      previous = now;
      fraction = 0;
    },
    advance(now: number, speed: number, running: boolean) {
      if (!Number.isFinite(now) || now < previous) return 0;
      const elapsed = now - previous;
      previous = now;
      if (!running) return 0;
      fraction += elapsed * speed * minutesPerSecond / 1000;
      const minutes = Math.floor(fraction + boundaryTolerance);
      fraction = Math.max(0, fraction - minutes);
      return minutes;
    },
  };
}
