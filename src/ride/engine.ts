import { GAP_MS } from '../ble/model';
import type { BikeSample } from '../ble/types';

/**
 * waiting: started, but you are not pedalling. The clock is stopped and restarts by itself.
 * paused:  you pressed Pause. Pedalling is ignored until you resume.
 */
export type RideStatus = 'waiting' | 'riding' | 'paused';

/** Pedalling counts as continuing for this long after the last sign of movement. */
const GRACE_MS = 3000;
/** Power and speed history is stored in steps of this much riding time. */
export const BUCKET_MS = 5000;

export interface RideSnapshot {
  status: RideStatus;
  movingMs: number;
  distanceM: number;
  joules: number;
  crankTurns: number;
  peakW: number;
  /** Metres credited to each route that was selected while they were ridden. */
  credits: Record<string, number>;
  /** Average watts per 5 s of riding. */
  power: number[];
}

/** Turns bike samples into ride totals. Holds no clock of its own, so it is easy to test. */
export class RideEngine {
  status: RideStatus = 'waiting';
  movingMs = 0;
  distanceM = 0;
  joules = 0;
  crankTurns = 0;
  peakW = 0;
  credits: Record<string, number> = {};
  power: number[] = [];
  /** Routes that receive the distance ridden from now on. */
  routeIds: readonly string[] = [];

  liveW = 0;
  liveKmh = 0;
  liveRpm = 0;

  private cursor = 0;
  private lastMoveAt = -Infinity;
  private bucketMs = 0;
  private bucketJ = 0;

  static restore(s: RideSnapshot): RideEngine {
    const e = new RideEngine();
    e.status = s.status === 'paused' ? 'paused' : 'waiting';
    e.movingMs = s.movingMs;
    e.distanceM = s.distanceM;
    e.joules = s.joules;
    e.crankTurns = s.crankTurns;
    e.peakW = s.peakW;
    e.credits = { ...s.credits };
    e.power = [...s.power];
    return e;
  }

  snapshot(): RideSnapshot {
    return {
      status: this.status,
      movingMs: this.movingMs,
      distanceM: this.distanceM,
      joules: this.joules,
      crankTurns: this.crankTurns,
      peakW: this.peakW,
      credits: { ...this.credits },
      power: [...this.power],
    };
  }

  get averageW(): number {
    return this.movingMs > 0 ? this.joules / (this.movingMs / 1000) : 0;
  }

  get averageRpm(): number {
    return this.movingMs > 0 ? this.crankTurns / (this.movingMs / 60_000) : 0;
  }

  sample(s: BikeSample & { powerW: number }): void {
    this.tick(s.t);
    const moving = s.cadence > 0 || s.speedKmh > 0 || s.distanceM > 0;

    if (this.status !== 'paused') {
      if (moving) {
        if (this.status === 'waiting') {
          this.status = 'riding';
          this.cursor = s.t;
        }
        this.lastMoveAt = s.t;
      }
      if (s.distanceM > 0) {
        if (s.gapMs > GAP_MS) this.creditGap(s.distanceM, s.gapMs);
        this.addDistance(s.distanceM);
      }
    }

    this.liveW = s.powerW;
    this.liveKmh = s.speedKmh;
    this.liveRpm = s.cadence;
  }

  /** Advance the clock. Call this regularly, including when no samples arrive. */
  tick(now: number): void {
    if (this.status !== 'riding') return;
    const end = Math.min(now, this.lastMoveAt + GRACE_MS);
    if (end > this.cursor) {
      this.addTime(end - this.cursor, this.liveW, this.liveRpm);
      this.cursor = end;
    }
    if (now >= this.lastMoveAt + GRACE_MS) {
      this.status = 'waiting';
      this.liveW = this.liveKmh = this.liveRpm = 0;
    }
  }

  pause(now: number): void {
    this.tick(now);
    this.status = 'paused';
  }

  resume(): void {
    if (this.status === 'paused') this.status = 'waiting';
  }

  /** The bike dropped out but kept counting. Time is not reported, so infer it from your pace. */
  private creditGap(metres: number, gapMs: number): void {
    const pace = this.movingMs > 0 ? this.distanceM / this.movingMs : 0;
    if (pace <= 0) return;
    const ms = Math.min(Math.max(0, gapMs - GRACE_MS), metres / pace);
    this.addTime(ms, this.averageW, this.averageRpm);
  }

  private addDistance(metres: number): void {
    this.distanceM += metres;
    for (const id of this.routeIds) this.credits[id] = (this.credits[id] ?? 0) + metres;
  }

  private addTime(ms: number, watts: number, rpm: number): void {
    this.movingMs += ms;
    this.joules += (watts * ms) / 1000;
    this.crankTurns += (rpm * ms) / 60_000;
    let left = ms;
    while (left > 0) {
      const step = Math.min(left, BUCKET_MS - this.bucketMs);
      this.bucketMs += step;
      this.bucketJ += (watts * step) / 1000;
      left -= step;
      if (this.bucketMs >= BUCKET_MS) {
        const avg = this.bucketJ / (BUCKET_MS / 1000);
        this.power.push(Math.round(avg));
        this.peakW = Math.max(this.peakW, avg);
        this.bucketMs = 0;
        this.bucketJ = 0;
      }
    }
  }
}
