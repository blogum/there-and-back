import type { Protocol } from '../ble/types';

/** Named after the road-sign colours they are based on. */
export const SIGN_COLORS = ['green', 'blue', 'brown', 'orange', 'purple', 'red'] as const;
export type SignColor = (typeof SIGN_COLORS)[number];

export interface Profile {
  id: string;
  name: string;
  color: SignColor;
  createdAt: number;
  updatedAt: number;
  /** Routes that collect this rider's miles. */
  activeRoutes: string[];
  /** Route id → time it was restarted. Earlier rides no longer count towards it. */
  resets: Record<string, number>;
  /** Route id → time its previous rides were included. All rides up to then count in full. */
  included?: Record<string, number>;
  /** Resistance set on screen, for bikes that do not report power. */
  loadPct: number;
}

export interface Ride {
  id: string;
  profileId: string;
  startedAt: number;
  endedAt: number;
  movingMs: number;
  distanceM: number;
  averageW: number;
  peakW: number;
  averageRpm: number;
  source: Exclude<Protocol, 'demo'> | 'manual';
  powerEstimated: boolean;
  /** Metres credited to each route selected at the time. */
  credits: Record<string, number>;
  /** Average watts for every 5 s of riding. Empty for rides typed in by hand. */
  power: number[];
}

export interface Settings {
  units: 'mi' | 'km';
  /** Multipliers to match the bike's console, or a power meter. */
  powerScale: number;
  distanceScale: number;
  /** Routes as wide cards, or as a grid of small tiles. */
  routeView: 'cards' | 'grid';
}
