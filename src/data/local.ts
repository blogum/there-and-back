/** Small values in localStorage. Every access can fail (private mode, full disk). */
export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`mile-marker.${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeLocal(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) localStorage.removeItem(`mile-marker.${key}`);
    else localStorage.setItem(`mile-marker.${key}`, JSON.stringify(value));
  } catch {
    // Nothing useful to do: the app works without it until reload.
  }
}
