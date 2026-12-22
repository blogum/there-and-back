import { currentProfile, findRoute, ridesOf, routeStart, useApp, type AppState } from '../app';
import { routeProgress, type RouteProgress } from '../routes/progress';
import type { TripRoute } from '../routes/types';

export function progressOf(s: AppState, route: TripRoute): RouteProgress {
  return routeProgress(
    route,
    ridesOf(s, s.profileId),
    routeStart(currentProfile(s), route.id),
    s.live?.credits[route.id] ?? 0,
  );
}

/** Current rider's progress on a route, including the ride in progress. */
export function useProgress(route: TripRoute): RouteProgress {
  return progressOf(
    useApp((s) => s),
    route,
  );
}

export function useActiveRoutes(): TripRoute[] {
  const s = useApp((x) => x);
  return (currentProfile(s)?.activeRoutes ?? [])
    .map((id) => findRoute(s, id))
    .filter((r) => r !== null);
}
