import { METRES_PER_MILE, type TripRoute, type Waypoint } from './types';

export type Point = readonly [x: number, y: number];

export interface RouteShape {
  /** Waypoints with every mile mark filled in, first at 0 and last at the route length. */
  stops: Array<{ name: string; miles: number; metres: number; point: Point }>;
  /** Dense line through all stops, with the mile mark of each vertex. */
  line: Array<{ miles: number; point: Point }>;
  /** Bounding size after normalising to start at 0,0. */
  width: number;
  height: number;
}

const EARTH_RADIUS_MI = 3958.8;

export function haversineMiles(a: readonly [number, number], b: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.min(1, Math.sqrt(h)));
}

const SIZE = 100;
const STEPS = 14;

const cache = new WeakMap<TripRoute, RouteShape>();

export function routeShape(route: TripRoute): RouteShape {
  let shape = cache.get(route);
  if (!shape) cache.set(route, (shape = build(route)));
  return shape;
}

function build(route: TripRoute): RouteShape {
  const mapped = route.map !== undefined && route.waypoints.every((w) => w.at);
  const { miles, raw } = mapped ? fromMap(route) : fromList(route);

  // Fit into a SIZE-wide (or tall) box, keeping proportions.
  const curve = smooth(raw);
  const xs = curve.map((c) => c.point[0]);
  const ys = curve.map((c) => c.point[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = SIZE / Math.max(x1 - x0, y1 - y0, 1e-9);
  const fit = ([x, y]: Point): Point => [(x - x0) * scale, (y - y0) * scale];

  return {
    stops: route.waypoints.map((w, i) => ({
      name: w.name,
      miles: miles[i]!,
      metres: miles[i]! * METRES_PER_MILE,
      point: fit(raw[i]!),
    })),
    line: curve.map(({ leg, t, point }) => ({
      miles: miles[leg]! + (miles[leg + 1]! - miles[leg]!) * t,
      point: fit(point),
    })),
    width: (x1 - x0) * scale,
    height: (y1 - y0) * scale,
  };
}

function fromMap(route: TripRoute): { miles: number[]; raw: Point[] } {
  const at = route.waypoints.map((w) => w.at!);
  const earth = route.map === 'earth';
  const legs = at.slice(1).map((b, i) => {
    const a = at[i]!;
    return earth ? haversineMiles(a, b) : Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
  let raw: Point[] = at;
  if (earth) {
    const mid = (Math.min(...at.map((p) => p[0])) + Math.max(...at.map((p) => p[0]))) / 2;
    const squash = Math.cos((mid * Math.PI) / 180);
    raw = at.map(([lat, lon]) => [lon * squash, -lat]);
  }
  return { miles: fillMiles(route.waypoints, route.miles, legs), raw };
}

/** Custom routes have no coordinates: draw a winding road, the same one every time. */
function fromList(route: TripRoute): { miles: number[]; raw: Point[] } {
  const miles = fillMiles(
    route.waypoints,
    route.miles,
    route.waypoints.slice(1).map(() => 1),
  );
  let seed = 7;
  for (const ch of route.id) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  const raw = miles.map((m): Point => {
    const f = m / route.miles;
    return [f * 100, 14 * Math.sin(f * 7 + seed) + 6 * Math.sin(f * 17 + seed * 2)];
  });
  return { miles, raw };
}

/** Spread unknown mile marks between the known ones, in proportion to leg length on the map. */
function fillMiles(waypoints: readonly Waypoint[], total: number, legs: number[]): number[] {
  const out = waypoints.map((w) => w.mi);
  out[0] = 0;
  out[out.length - 1] = total;
  let from = 0;
  for (let i = 1; i < out.length; i++) {
    if (out[i] === undefined) continue;
    const span = legs.slice(from, i).reduce((a, b) => a + b, 0) || 1;
    let run = 0;
    for (let j = from + 1; j < i; j++) {
      run += legs[j - 1]!;
      out[j] = out[from]! + ((out[i]! - out[from]!) * run) / span;
    }
    from = i;
  }
  return out as number[];
}

/** Cardinal spline, tight enough that sharp corners do not loop. */
function smooth(p: readonly Point[]): Array<{ leg: number; t: number; point: Point }> {
  const out: Array<{ leg: number; t: number; point: Point }> = [];
  for (let i = 0; i < p.length - 1; i++) {
    const b = p[i]!;
    const c = p[i + 1]!;
    const a = p[i - 1] ?? b;
    const d = p[i + 2] ?? c;
    const len = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const tangent = (from: Point, to: Point): Point => {
      const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      return [((to[0] - from[0]) / l) * len * 0.55, ((to[1] - from[1]) / l) * len * 0.55];
    };
    const m0 = tangent(a, c);
    const m1 = tangent(b, d);
    for (let s = i === 0 ? 0 : 1; s <= STEPS; s++) {
      const t = s / STEPS;
      const t2 = t * t;
      const t3 = t2 * t;
      const mix = (k: 0 | 1) =>
        (2 * t3 - 3 * t2 + 1) * b[k] +
        (t3 - 2 * t2 + t) * m0[k] +
        (-2 * t3 + 3 * t2) * c[k] +
        (t3 - t2) * m1[k];
      out.push({ leg: i, t, point: [mix(0), mix(1)] });
    }
  }
  return out;
}

/** Splits the line at a mile mark, for drawing the part already ridden. */
export function splitAt(shape: RouteShape, miles: number): { done: Point[]; here: Point } {
  const { line } = shape;
  const done: Point[] = [line[0]!.point];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    if (b.miles >= miles) {
      const f = b.miles > a.miles ? Math.max(0, (miles - a.miles) / (b.miles - a.miles)) : 0;
      const here: Point = [
        a.point[0] + (b.point[0] - a.point[0]) * f,
        a.point[1] + (b.point[1] - a.point[1]) * f,
      ];
      done.push(here);
      return { done, here };
    }
    done.push(b.point);
  }
  return { done, here: line[line.length - 1]!.point };
}
