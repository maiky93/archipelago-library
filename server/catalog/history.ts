// Persistent catalog history & snapshot diffing (data/catalog-history.json).
import crypto from 'crypto';
import type { ChangeType, GameRecord, SnapshotInfo, SnapshotSummary } from '../../src/types.ts';
import { readJsonFile, resolveDataFile, writeJsonFileAtomic } from '../storage.ts';

const HISTORY_FILE = resolveDataFile('catalog-history.json');

interface StoredGameFingerprint {
  title: string;
  firstSeenAt: string;
  lastUpdatedAt: string;
  hash: string;
  fields: Record<string, string>;
  changeType: ChangeType;
  changedFields: string[];
}

export interface StoredCatalogHistory {
  baselineDate: string;
  games: Record<string, StoredGameFingerprint>;
  snapshots: SnapshotSummary[];
  lastSavedGames?: GameRecord[];
}

function computeFieldsMap(g: GameRecord): Record<string, string> {
  return {
    Stability: g.stability,
    'PR Status': g.prStatus,
    '18+ / Unrated': g.isAdult ? 'Yes' : 'No',
    'AI Disclosure': g.disclosure,
    Notes: g.notes,
    Downloads: g.downloads.map((d) => `${d.label}|${d.url}`).join(';'),
    'Setup Guides': g.setupGuides.map((d) => `${d.label}|${d.url}`).join(';'),
    Support: g.support.map((d) => `${d.label}|${d.url}`).join(';'),
  };
}

function hashFields(fields: Record<string, string>): string {
  return crypto.createHash('sha1').update(JSON.stringify(fields)).digest('hex').slice(0, 16);
}

let historyCache: StoredCatalogHistory | null = null;

export function loadHistory(): StoredCatalogHistory | null {
  if (historyCache) return historyCache;
  const parsed = readJsonFile<StoredCatalogHistory>(HISTORY_FILE);
  if (parsed && typeof parsed === 'object' && parsed.games && parsed.baselineDate) {
    historyCache = parsed;
    return parsed;
  }
  return null;
}

function saveHistory(history: StoredCatalogHistory): void {
  historyCache = history;
  try {
    writeJsonFileAtomic(HISTORY_FILE, history);
  } catch (err) {
    console.warn('[history] Could not persist catalog history:', err);
  }
}

export function applyAndRecordHistory(
  rawGames: GameRecord[],
  forceSnapshotLabel?: string
): { games: GameRecord[]; snapshotInfo: SnapshotInfo } {
  const now = new Date().toISOString();
  const existing = loadHistory();

  const isFirstBaseline = !existing || Object.keys(existing.games).length === 0;
  const baselineDate = isFirstBaseline ? now : existing.baselineDate;
  const nextGamesMap: Record<string, StoredGameFingerprint> = existing ? { ...existing.games } : {};

  let addedNow = 0;
  let updatedNow = 0;

  const enrichedGames: GameRecord[] = rawGames.map((g) => {
    const fields = computeFieldsMap(g);
    const hash = hashFields(fields);
    const prev = existing?.games[g.id];

    if (isFirstBaseline) {
      nextGamesMap[g.id] = {
        title: g.title,
        firstSeenAt: now,
        lastUpdatedAt: now,
        hash,
        fields,
        changeType: 'baseline',
        changedFields: [],
      };
      return { ...g, firstSeenAt: now, lastUpdatedAt: now, changeType: 'baseline', changedFields: [] };
    }

    if (!prev) {
      addedNow++;
      nextGamesMap[g.id] = {
        title: g.title,
        firstSeenAt: now,
        lastUpdatedAt: now,
        hash,
        fields,
        changeType: 'added',
        changedFields: [],
      };
      return { ...g, firstSeenAt: now, lastUpdatedAt: now, changeType: 'added', changedFields: [] };
    }

    if (prev.hash !== hash) {
      updatedNow++;
      const changedFields = Object.keys(fields).filter((k) => fields[k] !== prev.fields?.[k]);
      nextGamesMap[g.id] = {
        title: g.title,
        firstSeenAt: prev.firstSeenAt,
        lastUpdatedAt: now,
        hash,
        fields,
        changeType: 'updated',
        changedFields,
      };
      return {
        ...g,
        firstSeenAt: prev.firstSeenAt,
        lastUpdatedAt: now,
        changeType: 'updated',
        changedFields,
      };
    }

    // Unchanged since previous sync — retain original change metadata
    return {
      ...g,
      firstSeenAt: prev.firstSeenAt,
      lastUpdatedAt: prev.lastUpdatedAt,
      changeType: prev.changeType,
      changedFields: prev.changedFields,
    };
  });

  const shouldRecord = isFirstBaseline || addedNow > 0 || updatedNow > 0 || Boolean(forceSnapshotLabel);

  const snapshots: SnapshotSummary[] = existing?.snapshots ? [...existing.snapshots] : [];
  if (shouldRecord) {
    snapshots.unshift({
      savedAt: now,
      total: enrichedGames.length,
      added: isFirstBaseline ? 0 : addedNow,
      updated: isFirstBaseline ? 0 : updatedNow,
      label: forceSnapshotLabel || (isFirstBaseline ? 'Initial Baseline' : undefined),
    });
  }
  const cappedSnapshots = snapshots.slice(0, 50);

  if (shouldRecord) {
    saveHistory({
      baselineDate,
      games: nextGamesMap,
      snapshots: cappedSnapshots,
      lastSavedGames: enrichedGames,
    });
  }

  let addedSinceBaseline = 0;
  let updatedSinceBaseline = 0;
  for (const g of enrichedGames) {
    if (g.changeType === 'added') addedSinceBaseline++;
    else if (g.changeType === 'updated') updatedSinceBaseline++;
  }

  const snapshotInfo: SnapshotInfo = {
    baselineDate,
    lastSnapshotDate: cappedSnapshots[0]?.savedAt || now,
    snapshotCount: cappedSnapshots.length,
    addedSinceBaseline,
    updatedSinceBaseline,
    recentSnapshots: cappedSnapshots.slice(0, 10),
  };

  return { games: enrichedGames, snapshotInfo };
}
