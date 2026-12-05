/**
 * Speicher-Attrappe für Node-Tests.
 *
 * Die Anwendung spricht ausschließlich über die Storage-API mit `localStorage`.
 * Diese Attrappe erlaubt es, Quota-Fehler, gesperrtes Storage und bytegenaue
 * Vergleiche zu prüfen — ohne Browser und ohne echte Persistenz.
 */
export interface MemoryStorageHandle {
  readonly map: Map<string, string>;
  /** `true` → jedes `setItem` wirft QuotaExceededError. */
  setQuotaError(on: boolean): void;
  /** `true` → jeder Lesezugriff wirft SecurityError (privater Modus/Policy). */
  setReadError(on: boolean): void;
  snapshot(): Readonly<Record<string, string>>;
}

export function installMemoryStorage(initial: Readonly<Record<string, string>> = {}): MemoryStorageHandle {
  const map = new Map<string, string>(Object.entries(initial));
  let quota = false;
  let readError = false;
  const storage = {
    getItem(key: string): string | null {
      if (readError) throw new DOMException('blocked', 'SecurityError');
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      if (quota) throw new DOMException('QuotaExceeded', 'QuotaExceededError');
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    clear(): void {
      map.clear();
    },
    get length(): number {
      return map.size;
    },
    key(index: number): string | null {
      return [...map.keys()][index] ?? null;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  return {
    map,
    setQuotaError: (on) => {
      quota = on;
    },
    setReadError: (on) => {
      readError = on;
    },
    snapshot: () => Object.fromEntries(map.entries()),
  };
}

/** Alle `os.*`-Schlüssel einer Storage-Attrappe (für bytegenaue Vergleiche). */
export function appStorageSnapshot(map: ReadonlyMap<string, string>): Record<string, string> {
  return Object.fromEntries([...map.entries()].filter(([k]) => k.startsWith('os.')).sort(([a], [b]) => a.localeCompare(b)));
}
