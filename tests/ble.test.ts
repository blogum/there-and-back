import { describe, expect, it } from 'vitest';
import { CscDecoder } from '../src/ble/csc';
import { FtmsDecoder, parseIndoorBikeData } from '../src/ble/ftms';
import { estimatePower } from '../src/ble/model';
import { RideEngine } from '../src/ride/engine';
import type { BikeDecoder, BikeSample } from '../src/ble/types';
import ftms from './fixtures/bike-ftms.json';
import csc from './fixtures/bike-csc.json';

export const view = (hex: string) => {
  const bytes = Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));
  return new DataView(bytes.buffer);
};
const replay = (d: BikeDecoder, packets: [number, string][], offset = 0): BikeSample[] =>
  packets.map(([t, h]) => d.push(view(h), t + offset)!);

describe('FTMS, packets from a real bike', () => {
  it('reads the main packet', () => {
    expect(parseIndoorBikeData(view('540b510ca8008c0000210001000000000015'+'00'))).toEqual({
      speedKmh: 31.53, cadence: 84, totalDistanceM: 140, powerW: 33,
    });
  });
  it('reads the resistance-only packet without inventing zeros', () => {
    expect(parseIndoorBikeData(view('21002a00'))).toEqual({ resistance: 42 });
    const d = new FtmsDecoder();
    d.push(view('540b510ca8008c0000210001000000000015'+'00'), 0);
    expect(d.push(view('21002a00'), 500)).toMatchObject({
      cadence: 84, speedKmh: 31.53, powerW: 33, resistance: 42, distanceM: 0,
    });
  });
  it('waits for a full packet when a resistance-only one comes first', () => {
    const d = new FtmsDecoder();
    expect(d.push(view('21002a00'), 0)).toBeNull();
    expect(d.push(view('540b510ca8008c0000210001000000000015'+'00'), 500)).toMatchObject({
      powerW: 33, resistance: 42, distanceM: 0,
    });
  });
  it('survives truncated packets', () => {
    expect(parseIndoorBikeData(view('54'))).toBeNull();
    expect(parseIndoorBikeData(view('540b51'))).toBeNull();
    expect(parseIndoorBikeData(view('540b510ca8'))).toEqual({ speedKmh: 31.53 });
  });
  it("matches the bike's own odometer over a whole ride", () => {
    const total = replay(new FtmsDecoder(), ftms as [number, string][])
      .reduce((s, x) => s + x.distanceM, 0);
    expect(Math.abs(total - 600)).toBeLessThan(20); // the bike said 600 m, in 10 m steps
  });
  it('recovers distance from the odometer after a dropout', () => {
    const d = new FtmsDecoder();
    d.push(view('540b510ca8008c0000210001000000000015'+'00'), 0);
    const s = d.push(view('540b510ca800040100210001000000000015'+'00'), 20_000)!; // 260 m
    expect(s.distanceM).toBe(120);
    // An odometer that restarted from zero is not a negative or absurd jump.
    expect(d.push(view('540b510ca800000000210001000000000015'+'00'), 60_000)!.distanceM).toBe(0);
  });
});

describe('CSC, packets from a real bike', () => {
  const samples = replay(new CscDecoder(), csc as [number, string][]);
  it('gives a steady cadence and speed while pedalling', () => {
    const riding = samples.filter((s) => s.t > 5000 && s.t < 45_000);
    for (const s of riding) {
      expect(s.cadence).toBeGreaterThan(30);
      expect(s.cadence).toBeLessThan(60);
      expect(s.speedKmh / s.cadence).toBeCloseTo(0.3755, 2); // same ratio as the FTMS board
    }
  });
  it('counts distance from wheel turns', () => {
    const first = view((csc as [number, string][])[0]![1]).getUint32(1, true);
    const last = view((csc as [number, string][]).at(-1)![1]).getUint32(1, true);
    const total = samples.reduce((s, x) => s + x.distanceM, 0);
    expect(total).toBeCloseTo((last - first) * 2.086, 3);
  });
  it('drops to zero after you stop', () => {
    expect(samples.at(-1)).toMatchObject({ cadence: 0, speedKmh: 0, powerW: null });
  });
  const pkt = (wheel: number, wt: number, crank: number, ct: number) => {
    const v = new DataView(new ArrayBuffer(11));
    v.setUint8(0, 3); v.setUint32(1, wheel, true); v.setUint16(5, wt, true);
    v.setUint16(7, crank, true); v.setUint16(9, ct, true);
    return v;
  };
  it('handles counters wrapping around', () => {
    const d = new CscDecoder();
    d.push(pkt(2 ** 32 - 1, 65_000, 65_535, 65_000), 0);
    const s = d.push(pkt(2, 65_000 + 1024 - 65_536, 0, 65_000 + 1024 - 65_536), 1000)!;
    expect(s.cadence).toBeCloseTo(60, 5);
    expect(s.distanceM).toBeCloseTo(3 * 2.086, 5);
  });
  it('ignores a counter reset', () => {
    const d = new CscDecoder();
    d.push(pkt(50_000, 100, 16_000, 100), 0);
    expect(d.push(pkt(0, 0, 0, 0), 1000)!.distanceM).toBe(0);
    expect(d.push(pkt(3, 1024, 1, 1024), 2000)!.distanceM).toBeCloseTo(6.258, 3);
  });
});

describe('power estimate', () => {
  it("agrees with the watts the FTMS bike reported", () => {
    for (const [rpm, load, watts] of [[84, 1, 33], [63, 20, 30], [50, 42, 31], [65, 59, 86], [60, 83, 161]] as const) {
      expect(Math.abs(estimatePower(rpm, load) - watts)).toBeLessThan(3);
    }
  });
  it('is zero when stopped, and rises with load', () => {
    expect(estimatePower(0, 80)).toBe(0);
    let prev = 0;
    for (let load = 0; load <= 100; load += 5) {
      const w = estimatePower(70, load);
      expect(w).toBeGreaterThan(prev);
      prev = w;
    }
  });
});

describe('whole ride through the engine', () => {
  it('FTMS capture: time, distance and power are sane', () => {
    const e = new RideEngine();
    e.routeIds = ['r'];
    for (const s of replay(new FtmsDecoder(), ftms as [number, string][])) {
      e.sample({ ...s, powerW: s.powerW ?? 0 });
    }
    expect(e.movingMs / 1000).toBeGreaterThan(98); // the bike counted 102 s of riding
    expect(e.movingMs / 1000).toBeLessThan(118);
    expect(e.averageW).toBeGreaterThan(25);
    expect(e.averageW).toBeLessThan(70);
    expect(e.peakW).toBeGreaterThan(130);
    expect(e.credits.r).toBeCloseTo(e.distanceM, 6);
    expect(e.status).toBe('waiting');
  });
});
