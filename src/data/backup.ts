import type { TripRoute } from '../routes/types';
import type { Library } from './db';
import { SIGN_COLORS, type Profile, type Ride } from './types';

// The app's first name. Kept here and in the storage keys, so older rides and backups still open.
const FORMAT = 'mile-marker-backup';

export function exportBackup(lib: Library, now = Date.now()): string {
  return JSON.stringify({ format: FORMAT, version: 1, exportedAt: now, ...lib });
}

export class BackupError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isAmount = (v: unknown): v is number => isNum(v) && v >= 0;
const isAmounts = (v: unknown): v is Record<string, number> =>
  isObj(v) && Object.values(v).every(isAmount);

const isProfile = (v: unknown): v is Profile =>
  isObj(v) &&
  isStr(v.id) &&
  isStr(v.name) &&
  SIGN_COLORS.includes(v.color as never) &&
  isNum(v.createdAt) &&
  isNum(v.updatedAt) &&
  Array.isArray(v.activeRoutes) &&
  v.activeRoutes.every(isStr) &&
  isAmounts(v.resets) &&
  (v.included === undefined || isAmounts(v.included)) &&
  isAmount(v.loadPct);

const isRide = (v: unknown): v is Ride =>
  isObj(v) &&
  isStr(v.id) &&
  isStr(v.profileId) &&
  [v.startedAt, v.endedAt, v.movingMs, v.distanceM, v.averageW, v.peakW, v.averageRpm].every(
    isAmount,
  ) &&
  isAmounts(v.credits) &&
  Array.isArray(v.power) &&
  v.power.every(isAmount);

const isRoute = (v: unknown): v is TripRoute =>
  isObj(v) &&
  isStr(v.id) &&
  isStr(v.name) &&
  isNum(v.miles) &&
  v.miles > 0 &&
  Array.isArray(v.waypoints) &&
  v.waypoints.length >= 2 &&
  v.waypoints.every(
    (w) => isObj(w) && typeof w.name === 'string' && (w.mi === undefined || (isAmount(w.mi) && w.mi <= (v.miles as number))),
  );

/** Keeps only what a custom route can have, so a bad file cannot put anything else on screen. */
const cleanRoute = ({ id, name, miles, waypoints, scene }: TripRoute): TripRoute => ({
  id,
  name,
  category: 'custom',
  miles,
  blurb: '',
  source: '',
  waypoints: waypoints.map((w) => (w.mi === undefined ? { name: w.name } : { name: w.name, mi: w.mi })),
  ...(typeof scene === 'string' && { scene }),
});

export function parseBackup(text: string): Library {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('That file is not a There and Back backup.');
  }
  if (!isObj(data) || data.format !== FORMAT) {
    throw new BackupError('That file is not a There and Back backup.');
  }
  if (data.version !== 1) {
    throw new BackupError('That backup is from a newer version of the app. Update, then try again.');
  }
  const { profiles, rides, routes } = data;
  if (
    !Array.isArray(profiles) || !profiles.every(isProfile) ||
    !Array.isArray(rides) || !rides.every(isRide) ||
    !Array.isArray(routes) || !routes.every(isRoute)
  ) {
    throw new BackupError('That backup is damaged, so nothing was imported.');
  }
  return { profiles, rides, routes: routes.map(cleanRoute) };
}

/** Per route, the more recent of two times. */
function latest(a: Record<string, number> = {}, b: Record<string, number> = {}): Record<string, number> {
  const out = { ...a };
  for (const [route, at] of Object.entries(b)) out[route] = Math.max(out[route] ?? 0, at);
  return out;
}

/**
 * Combines a backup with what is on this device. Nothing here is removed. Riders match by id,
 * or by name when each device created its own, so a phone and a tablet can be brought together.
 */
export function mergeBackup(mine: Library, theirs: Library): Library {
  const profiles = new Map(mine.profiles.map((p) => [p.id, p]));
  const renamed = new Map<string, string>();
  for (const p of theirs.profiles) {
    const same =
      profiles.get(p.id) ??
      mine.profiles.find((m) => m.name.trim().toLowerCase() === p.name.trim().toLowerCase());
    if (!same) {
      profiles.set(p.id, p);
      continue;
    }
    renamed.set(p.id, same.id);
    const newer = p.updatedAt > same.updatedAt ? p : same;
    profiles.set(same.id, {
      ...newer,
      id: same.id,
      createdAt: Math.min(p.createdAt, same.createdAt),
      activeRoutes: [...new Set([...newer.activeRoutes, ...same.activeRoutes, ...p.activeRoutes])],
      resets: latest(same.resets, p.resets),
      included: latest(same.included, p.included),
    });
  }

  const rides = new Map(mine.rides.map((r) => [r.id, r]));
  for (const r of theirs.rides) {
    const profileId = renamed.get(r.profileId) ?? r.profileId;
    if (!rides.has(r.id) && profiles.has(profileId)) rides.set(r.id, { ...r, profileId });
  }
  const routes = new Map([...theirs.routes, ...mine.routes].map((r) => [r.id, r]));
  return { profiles: [...profiles.values()], rides: [...rides.values()], routes: [...routes.values()] };
}
