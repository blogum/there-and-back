import { MAX_SPEED_MS, METRES_PER_CRANK_REV, METRES_PER_WHEEL_REV } from './model';
import type { BikeDecoder, BikeSample } from './types';

export interface CscMeasurement {
  wheel?: { revs: number; time: number };
  crank?: { revs: number; time: number };
}

/** CSC Measurement (0x2A5B): cumulative revolutions plus the time of the last one, in 1/1024 s. */
export function parseCscMeasurement(view: DataView): CscMeasurement | null {
  if (view.byteLength < 1) return null;
  const flags = view.getUint8(0);
  const out: CscMeasurement = {};
  let at = 1;
  if (flags & 1) {
    if (at + 6 > view.byteLength) return null;
    out.wheel = { revs: view.getUint32(at, true), time: view.getUint16(at + 4, true) };
    at += 6;
  }
  if (flags & 2) {
    if (at + 4 > view.byteLength) return null;
    out.crank = { revs: view.getUint16(at, true), time: view.getUint16(at + 2, true) };
  }
  return out;
}

/** With no new pedal turn for this long, you have stopped. */
const STOPPED_MS = 3000;
/** The 16-bit event clock wraps every 64 s, so rates across longer gaps are meaningless. */
const CLOCK_WRAP_MS = 60_000;

export class CscDecoder implements BikeDecoder {
  readonly protocol = 'csc';
  private last: number | null = null;
  private lastTurnAt = -Infinity;
  private prev: CscMeasurement | null = null;
  private cadence = 0;
  private speedKmh = 0;

  push(packet: DataView, now: number): BikeSample | null {
    const cur = parseCscMeasurement(packet);
    if (!cur || (!cur.wheel && !cur.crank)) return null;

    const gapMs = this.last === null ? 0 : now - this.last;
    const maxDistance = (gapMs / 1000 + 2) * MAX_SPEED_MS;
    let distanceM = 0;

    if (this.prev) {
      const wheel = delta(this.prev.wheel, cur.wheel, 2 ** 32);
      const crank = delta(this.prev.crank, cur.crank, 2 ** 16);
      const metres = wheel
        ? wheel.revs * METRES_PER_WHEEL_REV
        : crank
          ? crank.revs * METRES_PER_CRANK_REV
          : 0;

      if (metres > 0 && metres <= maxDistance) {
        distanceM = metres;
        this.lastTurnAt = now;
        const time = (wheel ?? crank)!.time;
        if (time > 0 && gapMs < CLOCK_WRAP_MS) {
          const speed = metres / time;
          if (speed <= MAX_SPEED_MS) {
            this.speedKmh = speed * 3.6;
            this.cadence =
              crank && crank.revs > 0 && crank.time > 0
                ? (crank.revs / crank.time) * 60
                : (speed / METRES_PER_CRANK_REV) * 60;
          }
        }
      } else if (now - this.lastTurnAt > STOPPED_MS) {
        this.speedKmh = 0;
        this.cadence = 0;
      }
    }

    this.prev = cur;
    this.last = now;
    return {
      t: now,
      gapMs,
      cadence: this.cadence,
      speedKmh: this.speedKmh,
      powerW: null,
      resistance: null,
      distanceM,
    };
  }
}

type Counter = { revs: number; time: number };

function delta(a: Counter | undefined, b: Counter | undefined, wrap: number) {
  if (!a || !b) return null;
  return {
    revs: (b.revs - a.revs + wrap) % wrap,
    time: ((b.time - a.time + 65536) % 65536) / 1024,
  };
}
