import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, RotateCcw } from 'lucide-react';
import type {
  AppPage,
  CatalogResponse,
  CollectionFilter,
  FilterState,
  GameRecord,
  UserLibraryState,
} from './types.ts';
import {
  exportLibraryJson,
  importLibraryJson,
  loadLibraryState,
  saveLibraryState,
} from './lib/storage.ts';
import { PR_SORT_RANK, STABILITY_SORT_RANK } from './lib/faqDefaults.ts';
import { useMetadataLoader } from './lib/useMetadataLoader.ts';
import { TopBar } from './components/TopBar.tsx';
import { FilterSidebar } from './components/FilterSidebar.tsx';
import { LibraryToolbar } from './components/LibraryToolbar.tsx';
import { GameGrid } from './components/GameGrid.tsx';
import { GameList } from './components/GameList.tsx';
import { GameDetailDrawer } from './components/GameDetailDrawer.tsx';
import { CollectionsView } from './components/CollectionsView.tsx';
import { YamlEditorView } from './components/YamlEditorView.tsx';
import { FaqView } from './components/FaqView.tsx';

const INITIAL_FILTERS: FilterState = {
  query: '',
  collection: 'all',
  stability: [],
  prStatus: [],
  disclosure: [],
};

const PAGE_CHUNK = 96;

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('library');
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [library, setLibrary] = useState<UserLibraryState>(() => loadLibraryState());
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_CHUNK);
  const [pendingYamlGame, setPendingYamlGame] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const { metadataMap, requestMetadata, igdbConfigured, setIgdbConfigured } = useMetadataLoader();

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist user library changes
  useEffect(() => {
    saveLibraryState(library);
  }, [library]);

  const fetchCatalog = useCallback(
    async (refresh = false) => {
      if (refresh) setSyncing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/catalog${refresh ? '?refresh=true' : ''}`);
        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(payload.error || `Failed to load catalog (${res.status})`);
        }
        const data = (await res.json()) as CatalogResponse;
        setCatalog(data);
        setIgdbConfigured(Boolean(data.igdbConfigured));
        if (refresh) {
          showToast(
            data.stale
              ? 'Sheet unreachable; showing cached list.'
              : `Synced ${data.games.length} games from Google Sheets.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to fetch the games list.';
        setError(msg);
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [setIgdbConfigured, showToast]
  );

  useEffect(() => {
    void fetchCatalog(false);
  }, [fetchCatalog]);

  const handleSaveSnapshot = useCallback(async () => {
    setSavingSnapshot(true);
    try {
      const res = await fetch('/api/catalog/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: `Saved ${new Date().toISOString().slice(0, 10)}`,
        }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || 'Could not save snapshot.');
      }
      const data = (await res.json()) as CatalogResponse;
      setCatalog(data);
      setIgdbConfigured(Boolean(data.igdbConfigured));
      showToast(`Saved snapshot of ${data.games.length} games.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save snapshot.');
    } finally {
      setSavingSnapshot(false);
    }
  }, [setIgdbConfigured, showToast]);

  // Reset pagination chunk when filters or sort change
  useEffect(() => {
    setVisibleLimit(PAGE_CHUNK);
  }, [filters, library.preferences.showAdult, library.preferences.sortBy]);

  const allGames = useMemo(() => catalog?.games ?? [], [catalog]);
  const gamesById = useMemo(() => {
    const map = new Map<string, GameRecord>();
    for (const g of allGames) map.set(g.id, g);
    return map;
  }, [allGames]);

  const favoritesSet = useMemo(() => new Set(library.favorites), [library.favorites]);

  // Visible pool respects 18+ / After Dark setting first
  const ratingPool = useMemo(
    () => (library.preferences.showAdult ? allGames : allGames.filter((g) => !g.isAdult)),
    [allGames, library.preferences.showAdult]
  );

  const adultCount = useMemo(() => allGames.filter((g) => g.isAdult).length, [allGames]);
  const favoritesCount = useMemo(
    () => ratingPool.filter((g) => favoritesSet.has(g.id)).length,
    [ratingPool, favoritesSet]
  );
  const playedCount = useMemo(
    () => ratingPool.filter((g) => library.played[g.id]?.played).length,
    [ratingPool, library.played]
  );
  const unplayedCount = ratingPool.length - playedCount;
  const addedCount = useMemo(
    () => ratingPool.filter((g) => g.changeType === 'added').length,
    [ratingPool]
  );
  const updatedCount = useMemo(
    () => ratingPool.filter((g) => g.changeType === 'updated').length,
    [ratingPool]
  );

  const facetCounts = useMemo(() => {
    const stability: Record<string, number> = {};
    const prStatus: Record<string, number> = {};
    const disclosure: Record<string, number> = {};
    for (const g of ratingPool) {
      stability[g.stability] = (stability[g.stability] || 0) + 1;
      prStatus[g.prStatus] = (prStatus[g.prStatus] || 0) + 1;
      disclosure[g.disclosure] = (disclosure[g.disclosure] || 0) + 1;
    }
    return { stability, prStatus, disclosure };
  }, [ratingPool]);

  const filteredGames = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    const customColId = filters.collection.startsWith('custom:')
      ? filters.collection.slice('custom:'.length)
      : null;
    const customColSet = customColId
      ? new Set(library.collections.find((c) => c.id === customColId)?.gameIds || [])
      : null;

    const list = ratingPool.filter((g) => {
      if (filters.collection === 'favorites' && !favoritesSet.has(g.id)) return false;
      if (filters.collection === 'played' && !library.played[g.id]?.played) return false;
      if (filters.collection === 'unplayed' && library.played[g.id]?.played) return false;
      if (filters.collection === 'recently-added' && g.changeType !== 'added') return false;
      if (filters.collection === 'recently-updated' && g.changeType !== 'updated') return false;
      if (customColSet && !customColSet.has(g.id)) return false;

      if (filters.stability.length > 0 && !filters.stability.includes(g.stability)) return false;
      if (filters.prStatus.length > 0 && !filters.prStatus.includes(g.prStatus)) return false;
      if (filters.disclosure.length > 0 && !filters.disclosure.includes(g.disclosure)) return false;

      if (q) {
        const hay = `${g.title} ${g.notes} ${g.stability} ${g.prStatus} ${g.disclosure}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    const sortBy = library.preferences.sortBy;
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'title-desc':
          return b.title.localeCompare(a.title);
        case 'newest-added': {
          const da = a.firstSeenAt || '';
          const db = b.firstSeenAt || '';
          if (da !== db) return db.localeCompare(da);
          const ra = a.changeType === 'added' ? 0 : 1;
          const rb = b.changeType === 'added' ? 0 : 1;
          return ra !== rb ? ra - rb : a.title.localeCompare(b.title);
        }
        case 'recent-updated': {
          const da = a.lastUpdatedAt || '';
          const db = b.lastUpdatedAt || '';
          if (da !== db) return db.localeCompare(da);
          const ra = a.changeType === 'updated' ? 0 : a.changeType === 'added' ? 1 : 2;
          const rb = b.changeType === 'updated' ? 0 : b.changeType === 'added' ? 1 : 2;
          return ra !== rb ? ra - rb : a.title.localeCompare(b.title);
        }
        case 'stability': {
          const d = (STABILITY_SORT_RANK[a.stability] ?? 9) - (STABILITY_SORT_RANK[b.stability] ?? 9);
          return d !== 0 ? d : a.title.localeCompare(b.title);
        }
        case 'pr-status': {
          const d = (PR_SORT_RANK[a.prStatus] ?? 9) - (PR_SORT_RANK[b.prStatus] ?? 9);
          return d !== 0 ? d : a.title.localeCompare(b.title);
        }
        case 'year-desc': {
          const ya = metadataMap[a.id]?.releaseYear ?? -1;
          const yb = metadataMap[b.id]?.releaseYear ?? -1;
          return yb !== ya ? yb - ya : a.title.localeCompare(b.title);
        }
        case 'year-asc': {
          const ya = metadataMap[a.id]?.releaseYear ?? 9999;
          const yb = metadataMap[b.id]?.releaseYear ?? 9999;
          return ya !== yb ? ya - yb : a.title.localeCompare(b.title);
        }
        case 'favorites': {
          const fa = favoritesSet.has(a.id) ? 0 : 1;
          const fb = favoritesSet.has(b.id) ? 0 : 1;
          return fa !== fb ? fa - fb : a.title.localeCompare(b.title);
        }
        case 'recent-played': {
          const ta = library.played[a.id]?.playedAt || '';
          const tb = library.played[b.id]?.playedAt || '';
          if (ta !== tb) return tb.localeCompare(ta);
          return a.title.localeCompare(b.title);
        }
        case 'title-asc':
        default:
          return a.title.localeCompare(b.title);
      }
    });

    return sorted;
  }, [
    ratingPool,
    filters,
    favoritesSet,
    library.played,
    library.collections,
    library.preferences.sortBy,
    metadataMap,
  ]);

  const displayedGames = useMemo(
    () => filteredGames.slice(0, visibleLimit),
    [filteredGames, visibleLimit]
  );

  // Trigger metadata lookup whenever a game is selected in drawer
  const selectedGame = selectedGameId ? gamesById.get(selectedGameId) ?? null : null;
  useEffect(() => {
    if (selectedGame && !metadataMap[selectedGame.id]) {
      requestMetadata([selectedGame]);
    }
  }, [selectedGame, metadataMap, requestMetadata]);

  // User state handlers
  const handleToggleFavorite = useCallback((id: string) => {
    setLibrary((prev) => {
      const exists = prev.favorites.includes(id);
      return {
        ...prev,
        favorites: exists ? prev.favorites.filter((x) => x !== id) : [...prev.favorites, id],
      };
    });
  }, []);

  const handleTogglePlayed = useCallback((id: string) => {
    setLibrary((prev) => {
      const current = prev.played[id];
      const nextPlayed = !current?.played;
      return {
        ...prev,
        played: {
          ...prev.played,
          [id]: {
            ...current,
            played: nextPlayed,
            playedAt: nextPlayed ? new Date().toISOString() : undefined,
          },
        },
      };
    });
  }, []);

  const handleUpdateNote = useCallback((id: string, note: string) => {
    setLibrary((prev) => ({
      ...prev,
      played: {
        ...prev.played,
        [id]: {
          ...prev.played[id],
          played: Boolean(prev.played[id]?.played),
          note: note.slice(0, 2000),
        },
      },
    }));
    showToast('Saved personal note.');
  }, [showToast]);

  const handleCreateCollection = useCallback(
    (name: string, initialGameId?: string) => {
      const id = `${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'collection'}-${Date.now().toString(36).slice(-4)}`;
      setLibrary((prev) => ({
        ...prev,
        collections: [
          ...prev.collections,
          {
            id,
            name: name.slice(0, 60),
            gameIds: initialGameId ? [initialGameId] : [],
            createdAt: new Date().toISOString(),
          },
        ],
      }));
      showToast(`Created "${name}".`);
    },
    [showToast]
  );

  const handleRenameCollection = useCallback((id: string, name: string) => {
    setLibrary((prev) => ({
      ...prev,
      collections: prev.collections.map((c) => (c.id === id ? { ...c, name: name.slice(0, 60) } : c)),
    }));
  }, []);

  const handleDeleteCollection = useCallback(
    (id: string) => {
      setLibrary((prev) => ({
        ...prev,
        collections: prev.collections.filter((c) => c.id !== id),
      }));
      setFilters((prev) =>
        prev.collection === `custom:${id}` ? { ...prev, collection: 'all' } : prev
      );
      showToast('Deleted collection.');
    },
    [showToast]
  );

  const handleToggleGameInCollection = useCallback((collectionId: string, gameId: string) => {
    setLibrary((prev) => ({
      ...prev,
      collections: prev.collections.map((c) => {
        if (c.id !== collectionId) return c;
        const exists = c.gameIds.includes(gameId);
        return {
          ...c,
          gameIds: exists ? c.gameIds.filter((id) => id !== gameId) : [...c.gameIds, gameId],
        };
      }),
    }));
  }, []);

  const handleExportJson = useCallback(() => {
    const json = exportLibraryJson(library);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `archipelago-library-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported library backup.');
  }, [library, showToast]);

  const handleImportJson = useCallback(
    (text: string) => {
      try {
        setLibrary((prev) => importLibraryJson(text, prev));
        showToast('Imported library backup.');
      } catch {
        showToast('Could not import file — invalid JSON format.');
      }
    },
    [showToast]
  );

  const activeFilterCount =
    filters.stability.length +
    filters.prStatus.length +
    filters.disclosure.length +
    (filters.collection !== 'all' ? 1 : 0);

  const activeCollectionLabel = useMemo(() => {
    if (filters.collection === 'favorites') return 'Favorites';
    if (filters.collection === 'played') return 'Played';
    if (filters.collection === 'unplayed') return 'Unplayed';
    if (filters.collection === 'recently-added') return 'Newly Added';
    if (filters.collection === 'recently-updated') return 'Updated';
    if (filters.collection.startsWith('custom:')) {
      const id = filters.collection.slice('custom:'.length);
      return library.collections.find((c) => c.id === id)?.name || 'Collection';
    }
    return null;
  }, [filters.collection, library.collections]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0E1116] text-[#E6ECF5]">
      <TopBar
        activePage={activePage}
        onNavigate={setActivePage}
        onSync={() => void fetchCatalog(true)}
        syncing={syncing}
        sheetUrl={catalog?.sheetUrl}
      />

      {/* Mobile secondary nav strip */}
      <nav
        aria-label="Mobile sections"
        className="md:hidden flex items-center gap-1 px-3 py-2 bg-[#151A22] border-b border-[#252E3B] overflow-x-auto"
      >
        {(
          [
            { id: 'library', label: 'Library' },
            { id: 'collections', label: 'Collections' },
            { id: 'yaml', label: 'YAML Editor' },
            { id: 'faq', label: 'Guide & FAQ' },
          ] as { id: AppPage; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActivePage(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              activePage === tab.id
                ? 'bg-[#212A36] text-white'
                : 'text-[#8B98AB] hover:text-[#E6ECF5]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activePage === 'library' && (
        <div className="flex flex-1 min-h-0">
          <FilterSidebar
            filters={filters}
            onChangeFilters={setFilters}
            onResetFilters={() => setFilters(INITIAL_FILTERS)}
            showAdult={library.preferences.showAdult}
            onToggleAdult={() =>
              setLibrary((prev) => ({
                ...prev,
                preferences: { ...prev.preferences, showAdult: !prev.preferences.showAdult },
              }))
            }
            adultCount={adultCount}
            totalCount={ratingPool.length}
            favoritesCount={favoritesCount}
            playedCount={playedCount}
            unplayedCount={unplayedCount}
            addedCount={addedCount}
            updatedCount={updatedCount}
            snapshotInfo={catalog?.snapshotInfo}
            savingSnapshot={savingSnapshot}
            onSaveSnapshot={() => void handleSaveSnapshot()}
            collections={library.collections}
            onCreateCollection={(name) => handleCreateCollection(name)}
            facetCounts={facetCounts}
            mobileOpen={mobileFiltersOpen}
            onCloseMobile={() => setMobileFiltersOpen(false)}
          />

          <div className="flex-1 min-w-0 flex flex-col">
            <LibraryToolbar
              query={filters.query}
              onQueryChange={(query) => setFilters((prev) => ({ ...prev, query }))}
              sortBy={library.preferences.sortBy}
              onSortChange={(sortBy) =>
                setLibrary((prev) => ({ ...prev, preferences: { ...prev.preferences, sortBy } }))
              }
              viewMode={library.preferences.viewMode}
              onViewModeChange={(viewMode) =>
                setLibrary((prev) => ({ ...prev, preferences: { ...prev.preferences, viewMode } }))
              }
              cardSize={library.preferences.cardSize}
              onCardSizeChange={(cardSize) =>
                setLibrary((prev) => ({ ...prev, preferences: { ...prev.preferences, cardSize } }))
              }
              listSize={library.preferences.listSize}
              onListSizeChange={(listSize) =>
                setLibrary((prev) => ({ ...prev, preferences: { ...prev.preferences, listSize } }))
              }
              filteredCount={filteredGames.length}
              totalCount={ratingPool.length}
              activeFilterCount={activeFilterCount}
              onOpenMobileFilters={() => setMobileFiltersOpen(true)}
              syncedAt={catalog?.syncedAt}
              stale={catalog?.stale}
            />

            <main className="flex-1 px-4 md:px-6 py-5">
              {/* Active collection heading */}
              {activeCollectionLabel && (
                <div className="mb-4 flex items-center justify-between">
                  <h1 className="font-display text-lg font-semibold text-white">
                    {activeCollectionLabel}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, collection: 'all' }))}
                    className="text-xs text-[#3B9EEB] hover:text-[#54AEF3]"
                  >
                    Show all games
                  </button>
                </div>
              )}

              {/* Stale cache warning */}
              {catalog?.stale && (
                <div className="mb-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-md bg-[#2A2218] border border-[#5B4527] text-xs text-[#F5C77E]">
                  <span className="inline-flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Showing cached games list because Google Sheets could not be reached.
                  </span>
                  <button
                    type="button"
                    onClick={() => void fetchCatalog(true)}
                    className="font-semibold underline whitespace-nowrap"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Loading skeleton state */}
              {loading && (
                library.preferences.viewMode === 'grid' ? (
                  <div
                    className="grid gap-4 md:gap-5"
                    style={{
                      gridTemplateColumns: `repeat(auto-fill, minmax(${library.preferences.cardSize}px, 1fr))`,
                    }}
                    aria-busy="true"
                    aria-label="Loading games"
                  >
                    {Array.from({ length: 18 }).map((_, i) => (
                      <div key={i} className="space-y-2 animate-pulse">
                        <div className="aspect-[2/3] w-full rounded-md bg-[#151A22] border border-[#252E3B]" />
                        <div className="h-3.5 w-3/4 rounded bg-[#151A22]" />
                        <div className="h-2.5 w-1/2 rounded bg-[#151A22]" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border border-[#252E3B] rounded-md bg-[#151A22] divide-y divide-[#252E3B]/70 animate-pulse">
                    {Array.from({ length: 14 }).map((_, i) => (
                      <div
                        key={i}
                        className="px-4 flex items-center gap-4"
                        style={{ height: `${library.preferences.listSize}px` }}
                      >
                        <div className="w-7 h-9 rounded bg-[#1B222C]" />
                        <div className="h-3.5 w-48 rounded bg-[#1B222C]" />
                        <div className="h-3 w-16 rounded bg-[#1B222C] ml-auto" />
                      </div>
                    ))}
                  </div>
                )
              )}

              {/* Error state */}
              {!loading && error && (
                <div className="max-w-lg mx-auto my-16 p-6 rounded-md bg-[#151A22] border border-[#252E3B] text-center space-y-4">
                  <AlertCircle className="w-8 h-8 text-[#F87171] mx-auto" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">
                      Could not load games list
                    </h2>
                    <p className="mt-1 text-sm text-[#8B98AB]">{error}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchCatalog(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#3B9EEB] hover:bg-[#54AEF3] text-white rounded-md transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry Sync</span>
                  </button>
                </div>
              )}

              {/* Empty filtered state */}
              {!loading && !error && filteredGames.length === 0 && (
                <div className="max-w-md mx-auto my-16 p-6 rounded-md bg-[#151A22] border border-[#252E3B] text-center space-y-4">
                  <h2 className="font-display text-lg font-semibold text-white">
                    No matching games
                  </h2>
                  <p className="text-sm text-[#8B98AB]">
                    Try broadening your search, enabling 18+ / After Dark, or resetting active filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => setFilters(INITIAL_FILTERS)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#3B9EEB] hover:bg-[#54AEF3] text-white rounded-md transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Filters</span>
                  </button>
                </div>
              )}

              {/* Populated Grid or List view */}
              {!loading && !error && filteredGames.length > 0 && (
                <>
                  {library.preferences.viewMode === 'grid' ? (
                    <GameGrid
                      games={displayedGames}
                      cardSize={library.preferences.cardSize}
                      metadataMap={metadataMap}
                      favoritesSet={favoritesSet}
                      playedMap={library.played}
                      onRequestMetadata={requestMetadata}
                      onSelectGame={(g) => setSelectedGameId(g.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onTogglePlayed={handleTogglePlayed}
                    />
                  ) : (
                    <GameList
                      games={displayedGames}
                      rowHeight={library.preferences.listSize}
                      metadataMap={metadataMap}
                      favoritesSet={favoritesSet}
                      playedMap={library.played}
                      onRequestMetadata={requestMetadata}
                      onSelectGame={(g) => setSelectedGameId(g.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onTogglePlayed={handleTogglePlayed}
                    />
                  )}

                  {displayedGames.length < filteredGames.length && (
                    <div className="mt-8 flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + PAGE_CHUNK)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#151A22] hover:bg-[#212A36] border border-[#252E3B] hover:border-[#3B9EEB]/60 text-[#E6ECF5] rounded-md transition-colors"
                      >
                        <ChevronDown className="w-4 h-4" />
                        <span>
                          Show more ({filteredGames.length - displayedGames.length} remaining)
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisibleLimit(filteredGames.length)}
                        className="text-xs text-[#8B98AB] hover:text-[#E6ECF5] transition-colors"
                      >
                        Show all {filteredGames.length}
                      </button>
                    </div>
                  )}
                </>
              )}
            </main>
          </div>
        </div>
      )}

      {activePage === 'collections' && (
        <div className="flex-1">
          <CollectionsView
            collections={library.collections}
            gamesById={gamesById}
            metadataMap={metadataMap}
            favoritesCount={favoritesCount}
            playedCount={playedCount}
            onCreateCollection={(name) => handleCreateCollection(name)}
            onRenameCollection={handleRenameCollection}
            onDeleteCollection={handleDeleteCollection}
            onOpenCollection={(filter: CollectionFilter) => {
              setFilters({ ...INITIAL_FILTERS, collection: filter });
              setActivePage('library');
            }}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
          />
        </div>
      )}

      {activePage === 'yaml' && (
        <div className="flex-1 flex flex-col">
          <YamlEditorView
            pendingTemplateGame={pendingYamlGame}
            onConsumePendingTemplate={() => setPendingYamlGame(null)}
            onNotify={showToast}
          />
        </div>
      )}

      {activePage === 'faq' && (
        <div className="flex-1">
          <FaqView sheetUrl={catalog?.sheetUrl} igdbConfigured={igdbConfigured} />
        </div>
      )}

      {/* Slide-over detail drawer */}
      <GameDetailDrawer
        game={selectedGame}
        meta={selectedGame ? metadataMap[selectedGame.id] : undefined}
        isFavorite={selectedGame ? favoritesSet.has(selectedGame.id) : false}
        playedEntry={selectedGame ? library.played[selectedGame.id] : undefined}
        collections={library.collections}
        onClose={() => setSelectedGameId(null)}
        onToggleFavorite={handleToggleFavorite}
        onTogglePlayed={handleTogglePlayed}
        onUpdateNote={handleUpdateNote}
        onToggleGameInCollection={handleToggleGameInCollection}
        onCreateCollection={handleCreateCollection}
        onOpenYamlForGame={(title) => {
          setPendingYamlGame(title);
          setSelectedGameId(null);
          setActivePage('yaml');
        }}
      />

      {/* Transient toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-[#1B222C] border border-[#323E4F] text-xs font-medium text-[#E6ECF5] shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
