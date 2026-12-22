/**
 * Constants measured from packets captured from real bikes
 * (debug logs attached to qdomyos-zwift issues #3411 and #4405).
 *
 * Two kinds of Bluetooth board were captured:
 *  - FTMS reports speed, cadence, distance, watts and resistance.
 *  - CSC reports only wheel and crank counters. No power.
 *
 * On both, speed is a fixed multiple of cadence: 6.26 m per pedal turn. The CSC board
 * counts exactly 3 wheel turns per pedal turn, which makes the wheel 2.086 m around.
 */
export const METRES_PER_WHEEL_REV = 2.086;
export const METRES_PER_CRANK_REV = METRES_PER_WHEEL_REV * 3;

/**
 * The FTMS board computes watts as k × rpm², where k depends on resistance.
 * These are the fitted values of k at the resistance levels seen in the captures.
 */
const POWER_CURVE: ReadonlyArray<readonly [load: number, k: number]> = [
  [1, 0.00462],
  [20, 0.0075],
  [42, 0.01247],
  [59, 0.02036],
  [83, 0.04472],
];

/** Watts the bike's own formula would give, for bikes that do not report power. */
export function estimatePower(cadence: number, loadPct: number): number {
  if (!(cadence > 0)) return 0;
  const load = Math.min(100, Math.max(0, loadPct));
  let hi = POWER_CURVE.findIndex(([l]) => l >= load);
  if (hi === -1) hi = POWER_CURVE.length - 1; // above the last point: extend the last segment
  if (hi === 0) hi = 1;
  const [l0, k0] = POWER_CURVE[hi - 1]!;
  const [l1, k1] = POWER_CURVE[hi]!;
  // k grows exponentially with resistance, so interpolate its logarithm.
  const f = (load - l0) / (l1 - l0);
  return Math.exp(Math.log(k0) + f * (Math.log(k1) - Math.log(k0))) * cadence * cadence;
}

/** Nobody sustains this on a spin bike. Anything faster is a counter reset or a bad packet. */
export const MAX_SPEED_MS = 28;
/** Longer than this without data counts as a gap (dropout) instead of normal sampling. */
export const GAP_MS = 5000;
