import type { PlayedEntry, UserCollection, UserLibraryState, UserPreferences } from '../types.ts';

const STORAGE_KEY = 'archipelago_library_state_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  viewMode: 'grid',
  cardSize: 185,
  listSize: 48,
  showAdult: false,
  sortBy: 'title-asc',
};

export const DEFAULT_LIBRARY_STATE: UserLibraryState = {
  favorites: [],
  played: {},
  collections: [
    {
      id: 'next-multiworld',
      name: 'Next Multiworld',
      gameIds: [],
      createdAt: new Date().toISOString(),
    },
  ],
  preferences: DEFAULT_PREFERENCES,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeLibraryState(raw: unknown): UserLibraryState {
  if (!isRecord(raw)) return DEFAULT_LIBRARY_STATE;

  const favorites = Array.isArray(raw.favorites)
    ? Array.from(new Set(raw.favorites.filter((id): id is string => typeof id === 'string')))
    : [];

  const played: Record<string, PlayedEntry> = {};
  if (isRecord(raw.played)) {
    for (const [key, val] of Object.entries(raw.played)) {
      if (!isRecord(val)) continue;
      played[key] = {
        played: Boolean(val.played),
        playedAt: typeof val.playedAt === 'string' ? val.playedAt : undefined,
        note: typeof val.note === 'string' ? val.note.slice(0, 2000) : undefined,
      };
    }
  }

  const collections: UserCollection[] = Array.isArray(raw.collections)
    ? raw.collections
        .filter((c): c is Record<string, unknown> => isRecord(c))
        .map((c) => ({
          id: typeof c.id === 'string' && c.id.trim() ? c.id.trim().slice(0, 64) : crypto.randomUUID(),
          name: typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 60) : 'Collection',
          gameIds: Array.isArray(c.gameIds)
            ? Array.from(new Set(c.gameIds.filter((id): id is string => typeof id === 'string')))
            : [],
          createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
        }))
    : DEFAULT_LIBRARY_STATE.collections;

  const rawPrefs = isRecord(raw.preferences) ? raw.preferences : {};
  const viewMode = rawPrefs.viewMode === 'list' ? 'list' : 'grid';
  const cardSize =
    typeof rawPrefs.cardSize === 'number' && Number.isFinite(rawPrefs.cardSize)
      ? Math.min(280, Math.max(135, Math.round(rawPrefs.cardSize)))
      : DEFAULT_PREFERENCES.cardSize;
  const listSize =
    typeof rawPrefs.listSize === 'number' && Number.isFinite(rawPrefs.listSize)
      ? Math.min(68, Math.max(36, Math.round(rawPrefs.listSize)))
      : DEFAULT_PREFERENCES.listSize;
  const showAdult = Boolean(rawPrefs.showAdult);
  const validSorts = [
    'title-asc',
    'title-desc',
    'newest-added',
    'recent-updated',
    'stability',
    'pr-status',
    'year-desc',
    'year-asc',
    'favorites',
    'recent-played',
  ] as const;
  const sortBy = validSorts.includes(rawPrefs.sortBy as (typeof validSorts)[number])
    ? (rawPrefs.sortBy as UserPreferences['sortBy'])
    : DEFAULT_PREFERENCES.sortBy;

  return {
    favorites,
    played,
    collections,
    preferences: { viewMode, cardSize, listSize, showAdult, sortBy },
  };
}

export function loadLibraryState(): UserLibraryState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LIBRARY_STATE;
    return sanitizeLibraryState(JSON.parse(raw));
  } catch {
    return DEFAULT_LIBRARY_STATE;
  }
}

export function saveLibraryState(state: UserLibraryState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function exportLibraryJson(state: UserLibraryState): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      favorites: state.favorites,
      played: state.played,
      collections: state.collections,
    },
    null,
    2
  );
}

export function importLibraryJson(text: string, current: UserLibraryState): UserLibraryState {
  const parsed = JSON.parse(text) as unknown;
  if (!isRecord(parsed)) {
    throw new Error('Invalid backup file format.');
  }
  return sanitizeLibraryState({
    favorites: parsed.favorites ?? current.favorites,
    played: parsed.played ?? current.played,
    collections: parsed.collections ?? current.collections,
    preferences: current.preferences,
  });
}
