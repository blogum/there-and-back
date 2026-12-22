import { describe, expect, it } from 'vitest';
import { exportBackup, mergeBackup, parseBackup } from '../src/data/backup';
import type { Library } from '../src/data/db';

const rider = { id: 'p', name: 'Alex', color: 'green' as const, createdAt: 1, updatedAt: 1, activeRoutes: [], resets: {}, loadPct: 30 };
const route = {
  id: 'custom-1', name: 'Loop', category: 'custom' as const, miles: 10, blurb: '', source: '', scene: 'coast',
  waypoints: [{ name: 'Start', mi: 0 }, { name: 'Finish', mi: 10 }],
};
const lib: Library = { profiles: [rider], rides: [], routes: [route] };
const withRoute = (patch: object) => exportBackup({ ...lib, routes: [{ ...route, ...patch } as never] });

describe('backup', () => {
  it('comes back as it was saved', () => expect(parseBackup(exportBackup(lib))).toEqual(lib));

  it('drops anything a custom route cannot have', () => {
    const [r] = parseBackup(withRoute({ blurb: { evil: 1 }, source: [1], map: 'earth', category: 'nope', extra: 1, scene: {} })).routes;
    const { scene: _, ...plain } = route;
    expect(r).toEqual(plain);
  });

  it('refuses stops outside the route', () => {
    for (const mi of [-1, 11, 'x']) {
      expect(() => parseBackup(withRoute({ waypoints: [{ name: 'a', mi: 0 }, { name: 'b', mi }] }))).toThrow('damaged');
    }
  });

  it('keeps the later choice of where a route starts', () => {
    const other: Library = { ...lib, profiles: [{ ...rider, id: 'q', resets: { x: 5 }, included: { x: 9 } }] };
    const mine: Library = { ...lib, profiles: [{ ...rider, resets: { x: 7 } }] };
    expect(mergeBackup(mine, other).profiles).toMatchObject([{ id: 'p', resets: { x: 7 }, included: { x: 9 } }]);
  });
});
