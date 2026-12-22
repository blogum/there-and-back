import { GAP_MS, MAX_SPEED_MS } from './model';
import type { BikeDecoder, BikeSample } from './types';

export interface IndoorBikeData {
  speedKmh?: number;
  cadence?: number;
  totalDistanceM?: number;
  resistance?: number;
  powerW?: number;
}

/**
 * Indoor Bike Data (0x2AD2). Fields follow the 16-bit flags in a fixed order, each present
 * only when its flag is set, except speed, which is present when bit 0 ("more data") is clear.
 */
export function parseIndoorBikeData(view: DataView): IndoorBikeData | null {
  if (view.byteLength < 2) return null;
  const flags = view.getUint16(0, true);
  const has = (bit: number) => (flags & (1 << bit)) !== 0;
  const out: IndoorBikeData = {};
  let at = 2;
  const take = (size: number): number | null => {
    if (at + size > view.byteLength) return null;
    const start = at;
    at += size;
    return start;
  };

  if (!has(0)) {
    const p = take(2);
    if (p === null) return null;
    out.speedKmh = view.getUint16(p, true) / 100;
  }
  if (has(1) && take(2) === null) return out; // average speed
  if (has(2)) {
    const p = take(2);
    if (p === null) return out;
    out.cadence = view.getUint16(p, true) / 2;
  }
  if (has(3) && take(2) === null) return out; // average cadence
  if (has(4)) {
    const p = take(3);
    if (p === null) return out;
    out.totalDistanceM = view.getUint16(p, true) + view.getUint8(p + 2) * 65536;
  }
  if (has(5)) {
    const p = take(2);
    if (p === null) return out;
    out.resistance = view.getInt16(p, true);
  }
  if (has(6)) {
    const p = take(2);
    if (p === null) return out;
    out.powerW = view.getInt16(p, true);
  }
  return out; // average power, energy, heart rate and timers are not used
}

/** The odometer is rounded to 10 m, so smaller differences mean nothing. */
const ODOMETER_SLACK_M = 15;

/**
 * Some bikes split their data: a long packet with speed, cadence, distance and power, then a
 * 4-byte one with only resistance. A field missing from a packet keeps its last value.
 */
export class FtmsDecoder implements BikeDecoder {
  readonly protocol = 'ftms';
  private lastSpeedAt: number | null = null;
  private odometer: { startM: number; at: number; lastM: number; countedM: number } | null = null;
  private speedKmh = 0;
  private cadence = 0;
  private powerW: number | null = null;
  private resistance: number | null = null;

  push(packet: DataView, now: number): BikeSample | null {
    const data = parseIndoorBikeData(packet);
    if (!data) return null;

    if (data.cadence !== undefined) this.cadence = data.cadence;
    if (data.powerW !== undefined) this.powerW = Math.max(0, data.powerW);
    if (data.resistance !== undefined) this.resistance = data.resistance;

    // A resistance-only packet can arrive first. Until there is a speed, there is nothing to report.
    if (data.speedKmh === undefined && this.lastSpeedAt === null) return null;

    let distanceM = 0;
    let gapMs = 0;
    if (data.speedKmh !== undefined) {
      this.speedKmh = data.speedKmh;
      // The bike's own odometer moves in 10 m steps, so integrate speed for a smooth count...
      const dt = this.lastSpeedAt === null ? 0 : now - this.lastSpeedAt;
      gapMs = dt;
      if (dt <= GAP_MS) distanceM = ((this.speedKmh / 3.6) * dt) / 1000;
      this.lastSpeedAt = now;
    }
    if (data.totalDistanceM !== undefined) {
      distanceM += this.catchUp(data.totalDistanceM, distanceM, now);
    }

    return {
      t: now,
      gapMs,
      cadence: this.cadence,
      speedKmh: this.speedKmh,
      powerW: this.powerW,
      resistance: this.resistance,
      distanceM,
    };
  }
  /**
   * ...and trust the odometer when it pulls ahead. That happens after a dropout, or when the
   * phone stalls and then receives a burst of old packets.
   */
  private catchUp(totalM: number, addedM: number, now: number): number {
    const o = this.odometer;
    if (!o || totalM < o.lastM) {
      this.odometer = { startM: totalM, at: now, lastM: totalM, countedM: 0 };
      return 0;
    }
    o.lastM = totalM;
    o.countedM += addedM;
    const missed = totalM - o.startM - o.countedM;
    if (missed <= ODOMETER_SLACK_M) return 0;
    if (totalM - o.startM > ((now - o.at) / 1000) * MAX_SPEED_MS) {
      this.odometer = { startM: totalM, at: now, lastM: totalM, countedM: 0 };
      return 0; // impossible jump
    }
    o.countedM += missed;
    return missed;
  }
}
