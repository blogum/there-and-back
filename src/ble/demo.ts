import type { BikeSample } from './types';
import { METRES_PER_CRANK_REV, estimatePower } from './model';

/** Demo rides cover ground this much faster, so you can watch the routes move. */
export const DEMO_DISTANCE_FACTOR = 60;

/** A pretend rider: steady effort with a few climbs, twice a second. */
export function startDemoBike(now: () => number, onSample: (s: BikeSample) => void): () => void {
  const start = now();
  let last = start;
  const id = setInterval(() => {
    const t = now();
    const s = (t - start) / 1000;
    const warmup = Math.min(1, s / 6);
    const cadence = warmup * (78 + 7 * Math.sin(s / 11) + 2 * Math.sin(s / 1.7));
    const load = 34 + 14 * Math.sin(s / 23);
    const metres = (cadence / 60) * METRES_PER_CRANK_REV * ((t - last) / 1000);
    onSample({
      t,
      gapMs: t - last,
      cadence,
      speedKmh: ((cadence * METRES_PER_CRANK_REV) / 1000) * 60,
      powerW: estimatePower(cadence, load),
      resistance: Math.round(load),
      distanceM: metres * DEMO_DISTANCE_FACTOR,
    });
    last = t;
  }, 500);
  return () => clearInterval(id);
}
