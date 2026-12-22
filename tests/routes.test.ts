import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/routes/catalog';
import { haversineMiles, routeShape, splitAt } from '../src/routes/geometry';
import { creditOf, eventsBetween, routeProgress } from '../src/routes/progress';
import { METRES_PER_MILE as MI, type TripRoute } from '../src/routes/types';

const mordor = CATALOG.find((r) => r.id === 'shire-mordor')!;
const short: TripRoute = {
  id: 'x', name: 'Loop', category: 'custom', miles: 10, blurb: '', source: '',
  waypoints: [{ name: 'Start' }, { name: 'Café', mi: 4 }, { name: 'Finish' }],
};
const ride = (id: string, miles: number, endedAt: number) => ({ endedAt, distanceM: miles * MI, credits: { [id]: miles * MI } });

describe('catalog', () => {
  it('has unique ids', () => expect(new Set(CATALOG.map((r) => r.id)).size).toBe(CATALOG.length));
  it.each(CATALOG.map((r) => [r.id, r] as const))('%s is consistent', (_id, r) => {
    const { stops, line, width, height } = routeShape(r);
    expect(stops[0]!.miles).toBe(0);
    expect(stops.at(-1)!.miles).toBe(r.miles);
    for (let i = 1; i < stops.length; i++) expect(stops[i]!.miles).toBeGreaterThan(stops[i - 1]!.miles);
    for (const { point } of line) expect(point.every(Number.isFinite)).toBe(true);
    expect(Math.max(width, height)).toBeCloseTo(100);
    if (r.map === 'earth') {
      const at = r.waypoints.map((w) => w.at!);
      const crow = at.slice(1).reduce((s, b, i) => s + haversineMiles(at[i]!, b), 0);
      // A road cannot be shorter than the straight lines between its stops.
      expect(r.miles / crow).toBeGreaterThan(0.99);
      expect(r.miles / crow).toBeLessThan(2.6);
      // Same for every leg with a known mileage at both ends.
      r.waypoints.slice(1).forEach((w, i) => {
        const p = r.waypoints[i]!;
        if (w.mi !== undefined && p.mi !== undefined && w.mi > 30)
          expect((w.mi - p.mi) / haversineMiles(p.at!, w.at!), `${p.name}→${w.name}`).toBeGreaterThan(0.9);
      });
    }
  });
});

describe('progress', () => {
  it('finds the last and next stop', () => {
    const p = routeProgress(mordor, [ride('shire-mordor', 200, 1)]);
    expect(p).toMatchObject({ laps: 0, lastStop: 'Bree' });
    expect(p.next!.name).toBe('Weathertop');
    expect(p.next!.toGoM / MI).toBeCloseTo(40);
  });
  it('starts over and counts completions', () => {
    const p = routeProgress(short, [ride('x', 6, 1), ride('x', 6, 2), ride('x', 21, 3)]);
    expect(p.laps).toBe(3);
    expect(p.finishedAt).toEqual([2, 3, 3]);
    expect(p.lapM / MI).toBeCloseTo(3);
    expect(p.next!.name).toBe('Café');
  });
  it('counts a lap that lands exactly on the line', () => {
    const p = routeProgress(short, Array.from({ length: 10 }, (_, i) => ride('x', 1, i + 1)));
    expect(p.laps).toBe(1);
    expect(p.lapM / MI).toBeCloseTo(0);
  });
  it('ignores rides from before a restart, and rides on other routes', () => {
    const rides = [ride('x', 6, 1), ride('x', 2, 10), ride('y', 9, 11)];
    expect(routeProgress(short, rides, { resetAt: 5 }).totalM / MI).toBeCloseTo(2);
  });
  it('counts previous rides in full once they are included', () => {
    const rides = [ride('y', 6, 1), ride('x', 2, 2), ride('y', 9, 11), ride('x', 1, 12)];
    const p = routeProgress(short, rides, { includedAt: 10 });
    expect(p.totalM / MI).toBeCloseTo(9); // 6 + 2 before, then only the ride on this route
    expect(routeProgress(short, [...rides, ride('y', 5, 3)], { includedAt: 10 }).finishedAt).toEqual([3]);
  });
  it('follows the later of a restart and an include', () => {
    const old = ride('y', 6, 1);
    expect(creditOf('x', old, { resetAt: 5, includedAt: 8 }) / MI).toBeCloseTo(6);
    expect(creditOf('x', old, { resetAt: 9, includedAt: 8 })).toBe(0);
    expect(creditOf('x', ride('x', 3, 7), { resetAt: 9, includedAt: 8 })).toBe(0);
    expect(creditOf('x', old, {})).toBe(0);
  });
  it('includes the ride in progress', () => {
    expect(routeProgress(short, [ride('x', 6, 1)], {}, 5 * MI).laps).toBe(1);
  });
  it('reports stops and finishes as they are passed, once', () => {
    expect(eventsBetween(short, 3 * MI, 5 * MI).map((e) => e.name)).toEqual(['Café']);
    expect(eventsBetween(short, 5 * MI, 5.1 * MI)).toEqual([]);
    const ev = eventsBetween(short, 9 * MI, 15 * MI);
    expect(ev.map((e) => [e.kind, e.name, e.laps])).toEqual([['finish', 'Finish', 1], ['stop', 'Café', 1]]);
    expect(eventsBetween(short, 4 * MI, 4.5 * MI)).toEqual([]);
  });
});

it('splits the line where you are', () => {
  const shape = routeShape(short);
  const { here } = splitAt(shape, 5);
  expect(here[0]).toBeGreaterThan(35);
  expect(here[0]).toBeLessThan(65);
  expect(splitAt(shape, 10).here).toEqual(shape.line.at(-1)!.point);
});
