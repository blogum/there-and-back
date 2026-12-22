import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { TripRoute } from '../routes/types';
import type { Profile, Ride } from './types';

interface Schema extends DBSchema {
  profiles: { key: string; value: Profile };
  rides: { key: string; value: Ride };
  routes: { key: string; value: TripRoute };
}

let handle: Promise<IDBPDatabase<Schema>> | null = null;

const db = () =>
  (handle ??= openDB<Schema>('mile-marker', 1, {
    upgrade(d) {
      d.createObjectStore('profiles', { keyPath: 'id' });
      d.createObjectStore('rides', { keyPath: 'id' });
      d.createObjectStore('routes', { keyPath: 'id' });
    },
  }));

export interface Library {
  profiles: Profile[];
  rides: Ride[];
  routes: TripRoute[];
}

export async function loadAll(): Promise<Library> {
  const d = await db();
  const [profiles, rides, routes] = await Promise.all([
    d.getAll('profiles'),
    d.getAll('rides'),
    d.getAll('routes'),
  ]);
  profiles.sort((a, b) => a.createdAt - b.createdAt);
  rides.sort((a, b) => b.startedAt - a.startedAt);
  return { profiles, rides, routes };
}

export const putProfile = async (p: Profile) => void (await (await db()).put('profiles', p));
export const putRide = async (r: Ride) => void (await (await db()).put('rides', r));
export const putRoute = async (r: TripRoute) => void (await (await db()).put('routes', r));
export const deleteRide = async (id: string) => (await db()).delete('rides', id);
export const deleteRoute = async (id: string) => (await db()).delete('routes', id);

export async function deleteProfile(id: string, rideIds: string[]): Promise<void> {
  const tx = (await db()).transaction(['profiles', 'rides'], 'readwrite');
  await Promise.all([
    tx.objectStore('profiles').delete(id),
    ...rideIds.map((r) => tx.objectStore('rides').delete(r)),
    tx.done,
  ]);
}

/** Writes everything in one transaction, so a failed import changes nothing. */
export async function putAll(lib: Library): Promise<void> {
  const tx = (await db()).transaction(['profiles', 'rides', 'routes'], 'readwrite');
  await Promise.all([
    ...lib.profiles.map((p) => tx.objectStore('profiles').put(p)),
    ...lib.rides.map((r) => tx.objectStore('rides').put(r)),
    ...lib.routes.map((r) => tx.objectStore('routes').put(r)),
    tx.done,
  ]);
}
