import { describe, expect, it } from 'vitest';
import { RideEngine } from '../src/ride/engine';

const s = (t: number, over = {}) => ({
  t, gapMs: 1000, cadence: 80, speedKmh: 30, powerW: 100, resistance: null, distanceM: 8, ...over,
});
const ride = (e: RideEngine, from: number, to: number) => {
  for (let t = from; t <= to; t += 1000) e.sample(s(t));
};

describe('RideEngine', () => {
  it('does not count time before the first pedal stroke', () => {
    const e = new RideEngine();
    e.sample(s(0, { cadence: 0, speedKmh: 0, distanceM: 0, powerW: 0 }));
    e.tick(60_000);
    expect(e.movingMs).toBe(0);
    ride(e, 60_000, 70_000);
    expect(e.movingMs).toBe(10_000);
    expect(e.averageW).toBeCloseTo(100);
    expect(e.averageRpm).toBeCloseTo(80);
  });
  it('stops the clock when you stop, and restarts it by itself', () => {
    const e = new RideEngine();
    ride(e, 0, 10_000);
    e.tick(500_000); // phone slept
    expect(e.status).toBe('waiting');
    expect(e.movingMs).toBe(13_000);
    expect(e.liveW).toBe(0);
    ride(e, 500_000, 505_000);
    expect(e.movingMs).toBe(18_000);
  });
  it('ignores pedalling while paused', () => {
    const e = new RideEngine();
    e.routeIds = ['a'];
    ride(e, 0, 10_000);
    e.pause(10_000);
    const before = e.distanceM;
    ride(e, 11_000, 20_000);
    expect(e.distanceM).toBe(before);
    expect(e.movingMs).toBe(10_000);
    e.resume();
    ride(e, 21_000, 22_000);
    expect(e.distanceM).toBe(before + 16);
    expect(e.movingMs).toBe(11_000);
  });
  it('credits distance only to routes selected at the time', () => {
    const e = new RideEngine();
    e.routeIds = ['a'];
    ride(e, 0, 4000);
    e.routeIds = ['a', 'b'];
    ride(e, 5000, 9000);
    expect(e.credits).toEqual({ a: 80, b: 40 });
  });
  it('fills in time as well as distance after a dropout', () => {
    const e = new RideEngine();
    ride(e, 0, 100_000);
    const ms = e.movingMs;
    e.sample(s(160_000, { gapMs: 60_000, distanceM: 480 }));
    expect(e.distanceM).toBe(808 + 480);
    expect(e.movingMs - ms).toBeGreaterThan(55_000);
    expect(e.movingMs - ms).toBeLessThanOrEqual(60_000);
  });
  it('survives a reload through a snapshot', () => {
    const e = new RideEngine();
    ride(e, 0, 60_000);
    const r = RideEngine.restore(JSON.parse(JSON.stringify(e.snapshot())));
    expect(r.movingMs).toBe(e.movingMs);
    expect(r.status).toBe('waiting');
    ride(r, 5, 5005); // new page, new clock
    expect(r.movingMs).toBe(65_000);
    expect(r.power.length).toBeGreaterThanOrEqual(12);
  });
});
