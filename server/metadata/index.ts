// Metadata resolution (IGDB → Steam → miss) with a persistent on-disk cache.
import type { GameMetadata } from '../../src/types.ts';
import { META_HIT_TTL_MS, META_MISS_TTL_MS } from '../config.ts';
import { readJsonFile, resolveDataFile, writeJsonFileAtomic } from '../storage.ts';
import { isIgdbConfigured, queryIgdb } from './igdb.ts';
import { querySteam } from './steam.ts';

const META_CACHE_FILE = resolveDataFile('metadata-cache.json');

type CacheEntry = { data: GameMetadata; expiresAt: number };

const metadataCache = new Map<string, CacheEntry>();
const metadataInFlight = new Map<string, Promise<GameMetadata>>();
let metaPersistTimer: ReturnType<typeof setTimeout> | null = null;

export function loadMetadataCache(): void {
  const entries = readJsonFile<[string, CacheEntry][]>(META_CACHE_FILE);
  if (!Array.isArray(entries)) return;
  const now = Date.now();
  for (const [k, v] of entries) {
    if (v && v.expiresAt > now && v.data) {
      metadataCache.set(k, v);
    }
  }
}

/** Write the cache to disk immediately (used on shutdown). */
export function flushMetadataCache(): void {
  if (metaPersistTimer) {
    clearTimeout(metaPersistTimer);
    metaPersistTimer = null;
  }
  try {
    const now = Date.now();
    const valid = [...metadataCache.entries()].filter(([, v]) => v.expiresAt > now);
    writeJsonFileAtomic(META_CACHE_FILE, valid);
  } catch (err) {
    console.warn('[metadata] Could not persist metadata cache:', err);
  }
}

function schedulePersistMetadataCache(): void {
  if (metaPersistTimer) return;
  metaPersistTimer = setTimeout(() => {
    metaPersistTimer = null;
    flushMetadataCache();
  }, 2500);
}

export async function resolveMetadata(id: string, rawTitle: string): Promise<GameMetadata> {
  const cached = metadataCache.get(id);
  if (cached && Date.now() < cached.expiresAt) {
    // If IGDB just became configured and previous entry was a miss, allow re-checking
    if (!(isIgdbConfigured() && cached.data.source === 'none')) {
      return cached.data;
    }
  }

  const existing = metadataInFlight.get(id);
  if (existing) return existing;

  const task = (async (): Promise<GameMetadata> => {
    try {
      let result: GameMetadata | null = null;
      if (isIgdbConfigured()) {
        result = await queryIgdb(id, rawTitle);
      }
      if (!result) {
        result = await querySteam(id, rawTitle);
      }
      if (result) {
        metadataCache.set(id, { data: result, expiresAt: Date.now() + META_HIT_TTL_MS });
        schedulePersistMetadataCache();
        return result;
      }
    } catch {
      // Fall through to cached miss
    }
    const miss: GameMetadata = { id, source: 'none', fetchedAt: Date.now() };
    metadataCache.set(id, { data: miss, expiresAt: Date.now() + META_MISS_TTL_MS });
    schedulePersistMetadataCache();
    return miss;
  })().finally(() => {
    metadataInFlight.delete(id);
  });

  metadataInFlight.set(id, task);
  return task;
}
