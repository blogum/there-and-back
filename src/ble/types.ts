export interface BikeSample {
  /** Milliseconds, from the same clock the ride engine uses. */
  t: number;
  /** Milliseconds since the previous speed reading (0 for the first, and for packets without one). */
  gapMs: number;
  cadence: number;
  speedKmh: number;
  /** Watts reported by the bike, or null when the bike does not report power. */
  powerW: number | null;
  /** Resistance reported by the bike (0–100), or null. */
  resistance: number | null;
  /** Metres covered since the previous sample. */
  distanceM: number;
}

export interface BikeDecoder {
  readonly protocol: Protocol;
  /** Returns null when the packet is unusable. */
  push(packet: DataView, now: number): BikeSample | null;
}

export type Protocol = 'ftms' | 'csc' | 'demo';

export const PROTOCOL_NAMES: Record<Protocol, string> = {
  ftms: 'Fitness machine (FTMS)',
  csc: 'Speed and cadence (CSC)',
  demo: 'Demo bike',
};
