import { useEffect, useRef } from 'react';
import { LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react';
import type { SortOption, ViewMode } from '../types.ts';

interface LibraryToolbarProps {
  query: string;
  onQueryChange: (q: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  cardSize: number;
  onCardSizeChange: (size: number) => void;
  listSize: number;
  onListSizeChange: (size: number) => void;
  filteredCount: number;
  totalCount: number;
  activeFilterCount: number;
  onOpenMobileFilters: () => void;
  syncedAt?: string;
  stale?: boolean;
}

export function LibraryToolbar({
  query,
  onQueryChange,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  cardSize,
  onCardSizeChange,
  listSize,
  onListSizeChange,
  filteredCount,
  totalCount,
  activeFilterCount,
  onOpenMobileFilters,
  syncedAt,
  stale,
}: LibraryToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const formattedSync = syncedAt
    ? new Date(syncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="sticky top-14 z-20 bg-[#0E1116]/95 backdrop-blur-sm border-b border-[#252E3B] px-4 md:px-6 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Search + Mobile filter trigger */}
        <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-md">
          <button
            type="button"
            onClick={onOpenMobileFilters}
            className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151A22] border border-[#252E3B] text-[#E6ECF5] rounded-md whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#8B98AB] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search games or notes (press /)"
              aria-label="Search games"
              className="w-full h-9 pl-9 pr-8 bg-[#151A22] border border-[#252E3B] focus:border-[#3B9EEB] rounded-md text-sm text-[#E6ECF5] placeholder-[#8B98AB] focus:outline-none transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8B98AB] hover:text-[#E6ECF5]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Count, Sort, Size Slider, View Switcher */}
        <div className="flex flex-wrap items-center gap-3 md:gap-4">
          <span className="hidden lg:inline-block text-xs text-[#8B98AB] font-mono tabular-nums whitespace-nowrap">
            {filteredCount} / {totalCount} games
            {formattedSync ? ` · synced ${formattedSync}${stale ? ' (cached)' : ''}` : ''}
          </span>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="sr-only">
              Sort games
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="h-9 px-3 bg-[#151A22] border border-[#252E3B] focus:border-[#3B9EEB] rounded-md text-xs font-medium text-[#E6ECF5] focus:outline-none cursor-pointer"
            >
              <option value="title-asc">Title (A–Z)</option>
              <option value="title-desc">Title (Z–A)</option>
              <option value="newest-added">Recently Added</option>
              <option value="recent-updated">Recently Updated</option>
              <option value="stability">Stability</option>
              <option value="pr-status">PR Status</option>
              <option value="year-desc">Release Year (Newest)</option>
              <option value="year-asc">Release Year (Oldest)</option>
              <option value="favorites">Favorites First</option>
              <option value="recent-played">Recently Played</option>
            </select>
          </div>

          {/* Size slider */}
          <div className="hidden sm:flex items-center gap-2.5">
            <label
              htmlFor="size-slider"
              className="text-xs text-[#8B98AB] whitespace-nowrap shrink-0"
            >
              {viewMode === 'grid' ? 'Card size' : 'Row height'}
            </label>
            <input
              id="size-slider"
              type="range"
              min={viewMode === 'grid' ? 135 : 36}
              max={viewMode === 'grid' ? 280 : 68}
              step={viewMode === 'grid' ? 5 : 2}
              value={viewMode === 'grid' ? cardSize : listSize}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (viewMode === 'grid') onCardSizeChange(val);
                else onListSizeChange(val);
              }}
              className="launcher-slider w-24 md:w-28"
            />
            <span className="font-mono text-[11px] tabular-nums text-[#8B98AB] w-9 text-right">
              {viewMode === 'grid' ? `${cardSize}px` : `${listSize}px`}
            </span>
          </div>

          {/* Grid | List segmented switch */}
          <div
            role="group"
            aria-label="View mode"
            className="inline-flex items-center p-0.5 bg-[#151A22] border border-[#252E3B] rounded-md shrink-0"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              aria-pressed={viewMode === 'grid'}
              title="Grid view"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] ${
                viewMode === 'grid'
                  ? 'bg-[#212A36] text-white'
                  : 'text-[#8B98AB] hover:text-[#E6ECF5]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Grid</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              aria-pressed={viewMode === 'list'}
              title="List view"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] ${
                viewMode === 'list'
                  ? 'bg-[#212A36] text-white'
                  : 'text-[#8B98AB] hover:text-[#E6ECF5]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">List</span>
            </button>
          </div>
        </div>
      </div>

      {/* Compact mobile count row */}
      <div className="lg:hidden mt-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#8B98AB]">
        <span>
          {filteredCount} / {totalCount} games
        </span>
        {formattedSync && (
          <span>
            synced {formattedSync}
            {stale ? ' (cached)' : ''}
          </span>
        )}
      </div>
    </div>
  );
}
