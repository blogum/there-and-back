import { useSyncExternalStore } from 'react';
import { BikeConnection, BikeError, type BikeStatus } from './ble/connection';
import { startDemoBike } from './ble/demo';
import { estimatePower } from './ble/model';
import type { BikeSample, Protocol } from './ble/types';
import { exportBackup, mergeBackup, parseBackup } from './data/backup';
import * as db from './data/db';
import { readLocal, writeLocal } from './data/local';
import type { Profile, Ride, Settings, SignColor } from './data/types';
import { RideEngine, type RideSnapshot } from './ride/engine';
import { CATALOG } from './routes/catalog';
import { eventsBetween, routeProgress, type RouteEvent, type RouteStart } from './routes/progress';
import type { TripRoute } from './routes/types';

export type Tab = 'ride' | 'routes' | 'history';
export type Sheet =
  | { kind: 'riders' }
  | { kind: 'rider'; id: string | null }
  | { kind: 'settings' }
  | { kind: 'bike' }
  | { kind: 'route'; id: string }
  | { kind: 'route-edit'; id: string | null }
  | { kind: 'route-start'; id: string }
  | { kind: 'ride'; id: string }
  | { kind: 'summary'; ride: Ride; demo: boolean; events: RouteEvent[] }
  | { kind: 'add-ride' };

export interface LiveRide {
  profileId: string;
  startedAt: number;
  demo: boolean;
  status: RideEngine['status'];
  movingMs: number;
  distanceM: number;
  averageW: number;
  watts: number;
  kmh: number;
  rpm: number;
  credits: Record<string, number>;
}

interface ActiveRide {
  profileId: string;
  startedAt: number;
  savedAt: number;
  source: Ride['source'];
  powerEstimated: boolean;
  events: RouteEvent[];
  engine: RideSnapshot;
}

export interface AppState {
  phase: 'loading' | 'ready' | 'broken';
  profiles: Profile[];
  profileId: string | null;
  rides: Ride[];
  customRoutes: TripRoute[];
  settings: Settings;
  bike: { status: BikeStatus; name: string | null; protocol: Protocol | null; error: string | null };
  sample: BikeSample | null;
  /** The bike does not send watts, so they are worked out from cadence and resistance. */
  wattsEstimated: boolean;
  live: LiveRide | null;
  /** A ride that was cut short by a crash or a closed tab. */
  interrupted: ActiveRide | null;
  banner: RouteEvent | null;
  notice: string | null;
  tab: Tab;
  sheets: Sheet[];
}

let state: AppState = {
  phase: 'loading',
  profiles: [],
  profileId: null,
  rides: [],
  customRoutes: [],
  settings: { units: 'mi', powerScale: 1, distanceScale: 1, routeView: 'cards', ...readLocal('settings', {}) },
  bike: { status: 'off', name: null, protocol: null, error: null },
  sample: null,
  wattsEstimated: false,
  live: null,
  interrupted: null,
  banner: null,
  notice: null,
  tab: 'ride',
  sheets: [],
};

const listeners = new Set<() => void>();
function set(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const getState = () => state;
/** `select` must return a value that is stable while the state is unchanged. */
export function useApp<T>(select: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}

export const currentProfile = (s: AppState): Profile | null =>
  s.profiles.find((p) => p.id === s.profileId) ?? null;

export const findRoute = (s: AppState, id: string): TripRoute | null =>
  CATALOG.find((r) => r.id === id) ?? s.customRoutes.find((r) => r.id === id) ?? null;

// ---------------------------------------------------------------- startup

export async function start(): Promise<void> {
  try {
    const lib = await db.loadAll();
    const last = readLocal<string | null>('profile', null);
    const profileId = lib.profiles.some((p) => p.id === last) ? last : null;
    const interrupted = readLocal<ActiveRide | null>('active-ride', null);
    set({
      phase: 'ready',
      profiles: lib.profiles,
      rides: lib.rides,
      customRoutes: lib.routes,
      profileId,
      interrupted: lib.profiles.some((p) => p.id === interrupted?.profileId) ? interrupted : null,
    });
  } catch {
    set({ phase: 'broken' });
  }
  addEventListener('popstate', () => {
    if (state.sheets.length > 0) set({ sheets: state.sheets.slice(0, -1) });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void keepAwake();
    else saveActive();
  });
  addEventListener('pagehide', saveActive);
}

/** Runs a storage write and tells the rider if it fails, instead of losing data quietly. */
async function store(work: Promise<unknown>): Promise<boolean> {
  try {
    await work;
    return true;
  } catch {
    notify('Could not save. This device may be out of storage.');
    return false;
  }
}

let noticeTimer = 0;
export function notify(notice: string): void {
  clearTimeout(noticeTimer);
  set({ notice });
  noticeTimer = window.setTimeout(() => set({ notice: null }), 5000);
}

// ---------------------------------------------------------------- navigation

export const goTo = (tab: Tab) => set({ tab });

/** Each sheet is a history entry, so the phone's Back button closes it. */
export function openSheet(sheet: Sheet): void {
  history.pushState({ sheet: sheet.kind }, '');
  set({ sheets: [...state.sheets, sheet] });
}
export const closeSheet = () => history.back();
/** Swap the open sheet for another without adding to Back. */
export const replaceSheet = (sheet: Sheet) => set({ sheets: [...state.sheets.slice(0, -1), sheet] });

// ---------------------------------------------------------------- riders

export function selectProfile(id: string): void {
  if (state.live) return;
  writeLocal('profile', id);
  set({ profileId: id });
}

export async function saveProfile(
  id: string | null,
  fields: { name: string; color: SignColor },
): Promise<void> {
  const now = Date.now();
  const old = state.profiles.find((p) => p.id === id);
  const profile: Profile = old
    ? { ...old, ...fields, updatedAt: now }
    : {
        id: crypto.randomUUID(),
        ...fields,
        createdAt: now,
        updatedAt: now,
        activeRoutes: [],
        resets: {},
        loadPct: 30,
      };
  if (!(await store(db.putProfile(profile)))) return;
  set({
    profiles: old
      ? state.profiles.map((p) => (p.id === id ? profile : p))
      : [...state.profiles, profile],
  });
  if (!old) {
    selectProfile(profile.id);
    void navigator.storage?.persist?.();
  }
}

export async function removeProfile(id: string): Promise<void> {
  const rideIds = state.rides.filter((r) => r.profileId === id).map((r) => r.id);
  if (!(await store(db.deleteProfile(id, rideIds)))) return;
  set({
    profiles: state.profiles.filter((p) => p.id !== id),
    rides: state.rides.filter((r) => r.profileId !== id),
    profileId: state.profileId === id ? null : state.profileId,
  });
}

function updateCurrent(patch: Partial<Profile>): void {
  const old = currentProfile(state);
  if (!old) return;
  const next = { ...old, ...patch, updatedAt: Date.now() };
  set({ profiles: state.profiles.map((p) => (p.id === next.id ? next : p)) });
  void store(db.putProfile(next));
}

export function toggleRoute(id: string): void {
  const p = currentProfile(state);
  if (!p) return;
  const activeRoutes = p.activeRoutes.includes(id)
    ? p.activeRoutes.filter((r) => r !== id)
    : [...p.activeRoutes, id];
  updateCurrent({ activeRoutes });
  if (session) session.engine.routeIds = activeRoutes;
}

/** Puts the shown routes in a new order. The first one sets the scenery. */
export function reorderRoutes(ids: string[]): void {
  const p = currentProfile(state);
  if (!p) return;
  const known = ids.filter((id) => p.activeRoutes.includes(id));
  // Routes that could not be shown keep their place in the list, at the end.
  updateCurrent({ activeRoutes: [...known, ...p.activeRoutes.filter((id) => !known.includes(id))] });
}

export const routeStart = (p: Profile | null | undefined, id: string): RouteStart => ({
  resetAt: p?.resets[id],
  includedAt: p?.included?.[id],
});

/** Selects a route. Asks where to start if there are earlier rides that could count. */
export function addRoute(id: string): void {
  if (ridesOf(state, state.profileId).length > 0) openSheet({ kind: 'route-start', id });
  else toggleRoute(id);
}

/** Starts a route from zero, or with every previous ride, or as it was; and selects it. */
export function startRoute(id: string, from: 'zero' | 'previous' | 'as-is'): void {
  const p = currentProfile(state);
  if (!p) return;
  const { resetAt = 0, includedAt = 0 } = routeStart(p, id);
  // Always later than the choice it replaces, even if the clock was changed.
  const now = Math.max(Date.now(), resetAt + 1, includedAt + 1);
  if (from === 'zero') updateCurrent({ resets: { ...p.resets, [id]: now } });
  if (from === 'previous') updateCurrent({ included: { ...p.included, [id]: now } });
  if (!p.activeRoutes.includes(id)) toggleRoute(id);
  if (session && from !== 'as-is') {
    // The ride under way follows the same choice, without announcing stops it skips over.
    const metres = from === 'previous' ? session.engine.distanceM : 0;
    session.engine.credits[id] = metres;
    session.seen[id] = metres;
    session.base.delete(id);
    publish();
  }
}

export const setLoad = (loadPct: number) =>
  updateCurrent({ loadPct: Math.min(100, Math.max(0, Math.round(loadPct))) });

export function setSettings(patch: Partial<Settings>): void {
  const settings = { ...state.settings, ...patch };
  writeLocal('settings', settings);
  set({ settings });
}

// ---------------------------------------------------------------- custom routes

export async function saveRoute(route: TripRoute): Promise<boolean> {
  if (!(await store(db.putRoute(route)))) return false;
  const exists = state.customRoutes.some((r) => r.id === route.id);
  set({
    customRoutes: exists
      ? state.customRoutes.map((r) => (r.id === route.id ? route : r))
      : [...state.customRoutes, route],
  });
  if (!exists && !currentProfile(state)?.activeRoutes.includes(route.id)) toggleRoute(route.id);
  return true;
}

export async function removeRoute(id: string): Promise<void> {
  if (!(await store(db.deleteRoute(id)))) return;
  const holders = state.profiles.filter((p) => p.activeRoutes.includes(id));
  const profiles = state.profiles.map((p) =>
    holders.includes(p) ? { ...p, activeRoutes: p.activeRoutes.filter((r) => r !== id) } : p,
  );
  set({ customRoutes: state.customRoutes.filter((r) => r.id !== id), profiles });
  if (session) session.engine.routeIds = currentProfile(state)?.activeRoutes ?? [];
  for (const p of profiles) if (holders.some((h) => h.id === p.id)) void store(db.putProfile(p));
}

// ---------------------------------------------------------------- bike

const bike = new BikeConnection({
  onStatus(status, info) {
    set({
      bike: { status, ...info, error: null },
      ...(status === 'connected' ? {} : { sample: null }),
    });
  },
  onSample,
});
export const recentPackets = () => bike.packets;

export async function connectBike(showAll = false): Promise<boolean> {
  try {
    return await bike.choose(showAll);
  } catch (e) {
    const error = e instanceof BikeError ? e.message : 'Something went wrong with Bluetooth.';
    set({ bike: { ...state.bike, error } });
    return false;
  }
}
export const disconnectBike = () => bike.disconnect();

function onSample(raw: BikeSample): void {
  const { powerScale, distanceScale } = state.settings;
  const wattsEstimated = raw.powerW === null;
  if (wattsEstimated !== state.wattsEstimated) set({ wattsEstimated });
  const watts = raw.powerW ?? estimatePower(raw.cadence, currentProfile(state)?.loadPct ?? 30);
  const sample = {
    ...raw,
    powerW: watts * powerScale,
    speedKmh: raw.speedKmh * distanceScale,
    distanceM: raw.distanceM * distanceScale,
  };
  if (!session) {
    set({ sample });
    return;
  }
  if (wattsEstimated) session.powerEstimated = true;
  if (session.demo) session.source = 'ftms';
  else if (state.bike.protocol && state.bike.protocol !== 'demo') session.source = state.bike.protocol;
  session.engine.sample(sample);
  publish(sample);
}

// ---------------------------------------------------------------- riding

interface Session {
  engine: RideEngine;
  profileId: string;
  startedAt: number;
  demo: boolean;
  source: Ride['source'];
  powerEstimated: boolean;
  events: RouteEvent[];
  /** Credits already checked for passed stops. */
  seen: Record<string, number>;
  /** Route totals from saved rides, before this one. */
  base: Map<string, number>;
  timer: number;
  savedAt: number;
  stopDemo: (() => void) | null;
}
let session: Session | null = null;
let wakeLock: WakeLockSentinel | null = null;

async function keepAwake(): Promise<void> {
  if (!session || (wakeLock && !wakeLock.released)) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    if (!session) void wakeLock.release();
  } catch {
    // Not supported, or low battery. The ride still records while the screen is on.
  }
}

function begin(fields: Partial<Session> & Pick<Session, 'engine' | 'profileId'>): void {
  session = {
    startedAt: Date.now(),
    demo: false,
    source: 'ftms',
    powerEstimated: false,
    events: [],
    seen: { ...fields.engine.credits },
    base: new Map(),
    savedAt: Date.now(),
    stopDemo: null,
    timer: window.setInterval(() => {
      session?.engine.tick(Date.now());
      publish();
    }, 250),
    ...fields,
  };
  session.engine.routeIds = state.profiles.find((p) => p.id === fields.profileId)?.activeRoutes ?? [];
  set({ tab: 'ride' });
  publish();
  void keepAwake();
}

export function startRide(): void {
  if (session || !state.profileId) return;
  begin({ engine: new RideEngine(), profileId: state.profileId });
}

/** Hidden from riders: add ?demo to the address to get a demo ride in Settings. */
export const demoAllowed = new URLSearchParams(location.search).has('demo');

export function startDemo(): void {
  if (session || !state.profileId) return;
  bike.disconnect();
  begin({ engine: new RideEngine(), profileId: state.profileId, demo: true });
  session!.stopDemo = startDemoBike(Date.now, onSample);
}

export const togglePause = () => {
  if (!session) return;
  if (session.engine.status === 'paused') session.engine.resume();
  else session.engine.pause(Date.now());
  publish();
};

function publish(sample: BikeSample | null = state.sample): void {
  if (!session) return;
  const { engine: e } = session;
  detectEvents(session);
  set({
    sample,
    live: {
      profileId: session.profileId,
      startedAt: session.startedAt,
      demo: session.demo,
      status: e.status,
      movingMs: e.movingMs,
      distanceM: e.distanceM,
      averageW: e.averageW,
      watts: e.liveW,
      kmh: e.liveKmh,
      rpm: e.liveRpm,
      credits: { ...e.credits },
    },
  });
  if (Date.now() - session.savedAt > 3000) saveActive();
}

function detectEvents(s: Session): void {
  for (const [id, metres] of Object.entries(s.engine.credits)) {
    const seen = s.seen[id] ?? 0;
    if (metres === seen) continue;
    s.seen[id] = metres;
    const route = findRoute(state, id);
    if (!route) continue;
    let base = s.base.get(id);
    if (base === undefined) {
      const p = state.profiles.find((x) => x.id === s.profileId);
      base = routeProgress(route, ridesOf(state, s.profileId), routeStart(p, id)).totalM;
      s.base.set(id, base);
    }
    const events = eventsBetween(route, base + seen, base + metres);
    if (events.length === 0) continue;
    s.events.push(...events);
    showBanner(events.findLast((e) => e.kind === 'finish') ?? events.at(-1)!);
  }
}

let bannerTimer = 0;
function showBanner(banner: RouteEvent): void {
  clearTimeout(bannerTimer);
  set({ banner });
  bannerTimer = window.setTimeout(
    () => set({ banner: null }),
    banner.kind === 'finish' ? 12_000 : 7000,
  );
}

function saveActive(): void {
  if (!session || session.demo) return;
  session.savedAt = Date.now();
  const active: ActiveRide = {
    profileId: session.profileId,
    startedAt: session.startedAt,
    savedAt: session.savedAt,
    source: session.source,
    powerEstimated: session.powerEstimated,
    events: session.events,
    engine: session.engine.snapshot(),
  };
  writeLocal('active-ride', active);
}

function endSession(): Session | null {
  const s = session;
  if (!s) return null;
  clearInterval(s.timer);
  s.stopDemo?.();
  session = null;
  void wakeLock?.release();
  wakeLock = null;
  return s;
}

const worthSaving = (e: { distanceM: number; movingMs: number }) =>
  e.distanceM >= 50 || e.movingMs >= 60_000;

function toRide(s: Omit<ActiveRide, 'savedAt' | 'engine'>, e: RideEngine, endedAt: number): Ride {
  return {
    id: crypto.randomUUID(),
    profileId: s.profileId,
    startedAt: s.startedAt,
    endedAt,
    movingMs: Math.round(e.movingMs),
    distanceM: e.distanceM,
    averageW: e.averageW,
    peakW: e.peakW,
    averageRpm: e.averageRpm,
    source: s.source,
    powerEstimated: s.powerEstimated,
    credits: { ...e.credits },
    power: [...e.power],
  };
}

export async function finishRide(): Promise<void> {
  if (!session) return;
  session.engine.pause(Date.now());
  detectEvents(session);
  saveActive();
  const s = endSession()!;
  const ride = toRide(s, s.engine, Date.now());
  set({ live: null, banner: null, sample: s.demo ? null : state.sample });
  if (s.demo) {
    openSheet({ kind: 'summary', ride, demo: true, events: s.events });
  } else if (!worthSaving(ride)) {
    writeLocal('active-ride', null);
    notify('That ride was too short to save.');
  } else if (await addRide(ride)) {
    writeLocal('active-ride', null);
    openSheet({ kind: 'summary', ride, demo: false, events: s.events });
  } else {
    // Keep it recoverable: it is still in the active-ride slot.
    set({ interrupted: readLocal<ActiveRide | null>('active-ride', null) });
  }
}

export function resumeInterrupted(): void {
  const a = state.interrupted;
  if (!a || session) return;
  selectProfile(a.profileId);
  set({ interrupted: null });
  begin({
    engine: RideEngine.restore(a.engine),
    profileId: a.profileId,
    startedAt: a.startedAt,
    source: a.source,
    powerEstimated: a.powerEstimated,
    events: a.events,
  });
}

export async function saveInterrupted(): Promise<void> {
  const a = state.interrupted;
  if (!a) return;
  const engine = RideEngine.restore(a.engine);
  if (worthSaving(engine) && !(await addRide(toRide(a, engine, a.savedAt)))) return;
  writeLocal('active-ride', null);
  set({ interrupted: null });
  notify(worthSaving(engine) ? 'Ride saved.' : 'That ride was too short to save.');
}

export function discardInterrupted(): void {
  writeLocal('active-ride', null);
  set({ interrupted: null });
}

// ---------------------------------------------------------------- saved rides

let ridesMemo: { rides: Ride[]; id: string | null; out: Ride[] } | null = null;
/** One rider's rides, newest first. Same array until something changes. */
export function ridesOf(s: AppState, id: string | null): Ride[] {
  if (ridesMemo?.rides !== s.rides || ridesMemo.id !== id) {
    ridesMemo = { rides: s.rides, id, out: s.rides.filter((r) => r.profileId === id) };
  }
  return ridesMemo.out;
}

export async function addRide(ride: Ride): Promise<boolean> {
  if (!(await store(db.putRide(ride)))) return false;
  set({ rides: [ride, ...state.rides].sort((a, b) => b.startedAt - a.startedAt) });
  return true;
}

export async function removeRide(id: string): Promise<void> {
  if (await store(db.deleteRide(id))) set({ rides: state.rides.filter((r) => r.id !== id) });
}

// ---------------------------------------------------------------- backup

const library = (): db.Library => ({
  profiles: state.profiles,
  rides: state.rides,
  routes: state.customRoutes,
});

export async function shareBackup(): Promise<void> {
  const name = `there-and-back-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([exportBackup(library())], name, { type: 'application/json' });
  // Touch devices get the share sheet, which can save to Files or Drive.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function importBackup(file: File): Promise<void> {
  try {
    const before = state.rides.length;
    const merged = mergeBackup(library(), parseBackup(await file.text()));
    await db.putAll(merged);
    const lib = await db.loadAll();
    set({ profiles: lib.profiles, rides: lib.rides, customRoutes: lib.routes });
    const added = lib.rides.length - before;
    notify(`Backup imported. ${added} new ${added === 1 ? 'ride' : 'rides'}.`);
  } catch (e) {
    notify(e instanceof Error && e.name !== 'DataError' ? e.message : 'Could not import that file.');
  }
}
