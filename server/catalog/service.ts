// Catalog caching, forced refresh / snapshot handling and offline fallback.
import type { CatalogResponse } from '../../src/types.ts';
import { CATALOG_TTL_MS, DEFAULT_PLAYABLE_GID, FORCED_REFRESH_COOLDOWN_MS } from '../config.ts';
import { isIgdbConfigured } from '../metadata/igdb.ts';
import { loadHistory } from './history.ts';
import { fetchCatalogLive, sheetEditUrl } from './sheet.ts';

let catalogCache: { data: CatalogResponse; expiresAt: number } | null = null;
let catalogInFlight: Promise<CatalogResponse> | null = null;
let lastForcedFetchAt = 0;

/**
 * Forced refreshes hit Google Sheets twice and may write to disk. Until user accounts
 * exist (Phase 1) these endpoints are public, so throttle them globally.
 */
function forcedRefreshAllowed(): boolean {
  return Date.now() - lastForcedFetchAt >= FORCED_REFRESH_COOLDOWN_MS;
}

function fetchShared(): Promise<CatalogResponse> {
  if (!catalogInFlight) {
    catalogInFlight = fetchCatalogLive().finally(() => {
      catalogInFlight = null;
    });
  }
  return catalogInFlight;
}

/** Build a stale catalog response from the last persisted snapshot, if any. */
function catalogFromHistory(): CatalogResponse | null {
  const history = loadHistory();
  if (!history?.lastSavedGames?.length) return null;
  const games = history.lastSavedGames;
  return {
    games,
    tabs: [{ name: 'Playable Worlds', gid: DEFAULT_PLAYABLE_GID }],
    sheetUrl: sheetEditUrl(DEFAULT_PLAYABLE_GID),
    syncedAt: history.snapshots[0]?.savedAt || history.baselineDate,
    stale: true,
    igdbConfigured: isIgdbConfigured(),
    snapshotInfo: {
      baselineDate: history.baselineDate,
      lastSnapshotDate: history.snapshots[0]?.savedAt || history.baselineDate,
      snapshotCount: history.snapshots.length,
      addedSinceBaseline: games.filter((g) => g.changeType === 'added').length,
      updatedSinceBaseline: games.filter((g) => g.changeType === 'updated').length,
      recentSnapshots: history.snapshots.slice(0, 10),
    },
    counts: {
      total: games.length,
      adult: games.filter((g) => g.isAdult).length,
      stability: {},
      prStatus: {},
      disclosure: {},
    },
  };
}

export async function getCatalog(forceRefresh: boolean): Promise<CatalogResponse> {
  const fresh = catalogCache && Date.now() < catalogCache.expiresAt;
  const force = forceRefresh && forcedRefreshAllowed();

  if (fresh && !force) return catalogCache!.data;

  try {
    if (force) lastForcedFetchAt = Date.now();
    const data = await fetchShared();
    catalogCache = { data, expiresAt: Date.now() + CATALOG_TTL_MS };
    return data;
  } catch (err) {
    if (catalogCache) return { ...catalogCache.data, stale: true };
    const fallback = catalogFromHistory();
    if (fallback) return fallback;
    throw err;
  }
}

export class CooldownError extends Error {
  retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super(`Please wait ${retryAfterSeconds}s before saving another snapshot.`);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function saveSnapshot(label: string): Promise<CatalogResponse> {
  if (!forcedRefreshAllowed()) {
    const remaining = FORCED_REFRESH_COOLDOWN_MS - (Date.now() - lastForcedFetchAt);
    throw new CooldownError(Math.ceil(remaining / 1000));
  }
  lastForcedFetchAt = Date.now();
  const data = await fetchCatalogLive(label);
  catalogCache = { data, expiresAt: Date.now() + CATALOG_TTL_MS };
  return data;
}
