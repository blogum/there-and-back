import { METRES_PER_MILE } from '../routes/types';
import type { Settings } from '../data/types';

export type Units = Settings['units'];

export const perUnit = (u: Units) => (u === 'mi' ? METRES_PER_MILE : 1000);
export const unitName = (u: Units) => (u === 'mi' ? 'miles' : 'kilometers');

/** Rounds down, so you are never told you have arrived before you have. */
export function dist(metres: number, u: Units, digits?: number): string {
  const v = metres / perUnit(u);
  const d = digits ?? (v < 100 ? 1 : 0);
  const f = 10 ** d;
  return (Math.floor(v * f + 1e-6) / f).toLocaleString('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
}

/** Remaining distance rounds up, for the same reason. */
export function toGo(metres: number, u: Units): string {
  const v = metres / perUnit(u);
  const d = v < 100 ? 1 : 0;
  const f = 10 ** d;
  return (Math.ceil(v * f - 1e-6) / f).toLocaleString('en-US', { maximumFractionDigits: d });
}

export const length = (miles: number, u: Units) =>
  ((miles * METRES_PER_MILE) / perUnit(u)).toLocaleString('en-US', {
    maximumFractionDigits: miles < 100 ? 1 : 0,
  });

export function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

export function duration(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 === 0 ? `${h} h` : `${h} h ${min % 60} min`;
}

export const speed = (kmh: number, u: Units) => (kmh / (perUnit(u) / 1000)).toFixed(1);
export const speedUnit = (u: Units) => (u === 'mi' ? 'mph' : 'km/h');

export const day = (t: number) =>
  new Date(t).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(new Date(t).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  });
export const timeOfDay = (t: number) =>
  new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
