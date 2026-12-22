export type RouteCategory = 'fiction' | 'history' | 'globe' | 'custom';

export interface Waypoint {
  name: string;
  /** Miles from the start. Left out when unknown; then it is interpolated from the map. */
  mi?: number;
  /** [latitude, longitude] on real maps, [x, y] with y downwards on fictional ones. */
  at?: readonly [number, number];
}

export interface TripRoute {
  id: string;
  name: string;
  category: RouteCategory;
  miles: number;
  blurb: string;
  /** Where the distance comes from, shown to the rider. */
  source: string;
  /** How to read Waypoint.at. Missing for custom routes, which get a drawn squiggle. */
  map?: 'earth' | 'flat';
  waypoints: Waypoint[];
  /** Scenery picked for a custom route. Unknown values fall back to countryside. */
  scene?: string;
}

export const METRES_PER_MILE = 1609.344;
