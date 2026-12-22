import { routeShape } from './geometry';
import { METRES_PER_MILE, type TripRoute } from './types';

export interface RideCredit {
  endedAt: number;
  distanceM: number;
  credits: Record<string, number>;
}

export interface RouteProgress {
  /** Everything ever ridden on this route, across all laps. */
  totalM: number;
  /** Metres into the current lap. */
  lapM: number;
  lengthM: number;
  /** Finished laps: the number on the badge. */
  laps: number;
  /** When each lap was finished, oldest first. */
  finishedAt: number[];
  next: { name: string; toGoM: number } | null;
  lastStop: string;
}

/** Forgive rounding, so a lap that is one millimetre short still counts. */
const EPS = 1e-3;

/** Two moments that decide which rides count towards a route. The later one wins. */
export interface RouteStart {
  /** Restarted from zero: rides before this do not count. */
  resetAt?: number;
  /** Previous rides were included: rides up to this count in full, selected or not. */
  includedAt?: number;
}

/** What one saved ride adds to a route. */
export function creditOf(routeId: string, ride: RideCredit, { resetAt = 0, includedAt = 0 }: RouteStart): number {
  const included = includedAt > 0 && includedAt >= resetAt;
  if (included && ride.endedAt <= includedAt) return ride.distanceM;
  if (!included && ride.endedAt <= resetAt) return 0;
  return ride.credits[routeId] ?? 0;
}

/**
 * Progress is always added up from the saved rides, never stored. Deleting or importing a
 * ride therefore corrects every route by itself.
 */
export function routeProgress(
  route: TripRoute,
  rides: readonly RideCredit[],
  start: RouteStart = {},
  liveM = 0,
): RouteProgress {
  const lengthM = route.miles * METRES_PER_MILE;
  const finishedAt: number[] = [];
  let totalM = 0;
  const counted = rides
    .map((r) => ({ endedAt: r.endedAt, metres: creditOf(route.id, r, start) }))
    .filter((r) => r.metres > 0)
    .sort((a, b) => a.endedAt - b.endedAt);
  for (const { endedAt, metres } of counted) {
    const before = lapsIn(totalM, lengthM);
    totalM += metres;
    for (let n = before; n < lapsIn(totalM, lengthM); n++) finishedAt.push(endedAt);
  }
  totalM += liveM;

  const laps = lapsIn(totalM, lengthM);
  const lapM = Math.max(0, totalM - laps * lengthM);
  const { stops } = routeShape(route);
  const nextStop = stops.find((s) => s.metres > lapM + EPS);
  const lastStop = stops.findLast((s) => s.metres <= lapM + EPS) ?? stops[0]!;
  return {
    totalM,
    lapM,
    lengthM,
    laps,
    finishedAt,
    next: nextStop ? { name: nextStop.name, toGoM: nextStop.metres - lapM } : null,
    lastStop: lastStop.name,
  };
}

function lapsIn(metres: number, lengthM: number): number {
  return Math.floor((metres + EPS) / lengthM);
}

export interface RouteEvent {
  routeId: string;
  routeName: string;
  kind: 'stop' | 'finish';
  name: string;
  /** For 'finish': how many times the route is now complete. */
  laps: number;
}

/** Stops and finish lines passed while the total on a route went from one value to another. */
export function eventsBetween(route: TripRoute, fromM: number, toM: number): RouteEvent[] {
  const lengthM = route.miles * METRES_PER_MILE;
  const { stops } = routeShape(route);
  const out: RouteEvent[] = [];
  for (let lap = lapsIn(fromM, lengthM); lap <= lapsIn(toM, lengthM); lap++) {
    for (const [i, stop] of stops.entries()) {
      if (i === 0) continue;
      const at = lap * lengthM + stop.metres;
      if (at > fromM + EPS && at <= toM + EPS) {
        const finish = i === stops.length - 1;
        out.push({
          routeId: route.id,
          routeName: route.name,
          kind: finish ? 'finish' : 'stop',
          name: stop.name,
          laps: finish ? lap + 1 : lap,
        });
      }
    }
  }
  return out;
}
