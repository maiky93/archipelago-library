import { useState } from 'react';
import {
  Check,
  Clock,
  FolderPlus,
  Heart,
  Layers,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { CollectionFilter, FilterState, SnapshotInfo, UserCollection } from '../types.ts';
import {
  DISCLOSURE_OPTIONS,
  PR_STATUS_OPTIONS,
  STABILITY_OPTIONS,
} from '../lib/faqDefaults.ts';

interface FilterSidebarProps {
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  showAdult: boolean;
  onToggleAdult: () => void;
  adultCount: number;
  totalCount: number;
  favoritesCount: number;
  playedCount: number;
  unplayedCount: number;
  addedCount: number;
  updatedCount: number;
  snapshotInfo?: SnapshotInfo;
  savingSnapshot: boolean;
  onSaveSnapshot: () => void;
  collections: UserCollection[];
  onCreateCollection: (name: string) => void;
  facetCounts: {
    stability: Record<string, number>;
    prStatus: Record<string, number>;
    disclosure: Record<string, number>;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function FilterSidebar({
  filters,
  onChangeFilters,
  onResetFilters,
  showAdult,
  onToggleAdult,
  adultCount,
  totalCount,
  favoritesCount,
  playedCount,
  unplayedCount,
  addedCount,
  updatedCount,
  snapshotInfo,
  savingSnapshot,
  onSaveSnapshot,
  collections,
  onCreateCollection,
  facetCounts,
  mobileOpen,
  onCloseMobile,
}: FilterSidebarProps) {
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');

  const hasActiveFilters =
    filters.query.trim().length > 0 ||
    filters.collection !== 'all' ||
    filters.stability.length > 0 ||
    filters.prStatus.length > 0 ||
    filters.disclosure.length > 0;

  const setCollection = (collection: CollectionFilter) => {
    onChangeFilters({ ...filters, collection });
  };

  const handleSubmitNewCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    onCreateCollection(trimmed);
    setNewCollectionName('');
    setCreatingCollection(false);
  };

  const sidebarBody = (
    <div className="flex flex-col h-full overflow-y-auto px-4 py-5 space-y-6">
      {/* Header on mobile */}
      <div className="flex items-center justify-between md:hidden pb-2 border-b border-[#252E3B]">
        <span className="font-display text-sm font-semibold text-[#E6ECF5]">Filters</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close filters"
          className="p-1.5 text-[#8B98AB] hover:text-[#E6ECF5] rounded-md"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Collections Section */}
      <section aria-label="Collections">
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="text-xs font-semibold text-[#8B98AB]">Library</h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 text-xs text-[#3B9EEB] hover:text-[#54AEF3] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
        <div className="space-y-0.5">
          {[
            { id: 'all' as CollectionFilter, label: 'All Games', count: totalCount, icon: Layers },
            { id: 'favorites' as CollectionFilter, label: 'Favorites', count: favoritesCount, icon: Heart },
            { id: 'played' as CollectionFilter, label: 'Played', count: playedCount, icon: Check },
            { id: 'unplayed' as CollectionFilter, label: 'Unplayed', count: unplayedCount, icon: null },
            { id: 'recently-added' as CollectionFilter, label: 'Newly Added', count: addedCount, icon: Sparkles },
            { id: 'recently-updated' as CollectionFilter, label: 'Updated', count: updatedCount, icon: Clock },
          ].map((item) => {
            const active = filters.collection === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCollection(item.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-sm rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] ${
                  active
                    ? 'bg-[#1F2C3D] text-white font-medium'
                    : 'text-[#B4C0D2] hover:bg-[#1B222C] hover:text-[#E6ECF5]'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  {Icon ? (
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#3B9EEB]' : 'text-[#8B98AB]'}`} />
                  ) : (
                    <span className="w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-[#8B98AB] shrink-0 ml-2">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Custom Collections */}
        <div className="mt-4 pt-3 border-t border-[#252E3B]">
          <div className="flex items-center justify-between mb-2 px-1">
            <h2 className="text-xs font-semibold text-[#8B98AB]">Custom Collections</h2>
            <button
              type="button"
              onClick={() => setCreatingCollection((prev) => !prev)}
              aria-label="New collection"
              className="inline-flex items-center gap-1 text-xs text-[#3B9EEB] hover:text-[#54AEF3] transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          {creatingCollection && (
            <form onSubmit={handleSubmitNewCollection} className="mb-2 flex items-center gap-1.5 px-1">
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="Collection name"
                maxLength={60}
                autoFocus
                className="flex-1 min-w-0 bg-[#0E1116] border border-[#323E4F] focus:border-[#3B9EEB] rounded px-2.5 py-1.5 text-xs text-[#E6ECF5] placeholder-[#8B98AB] focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 text-xs font-medium bg-[#3B9EEB] hover:bg-[#54AEF3] text-white rounded shrink-0"
              >
                Add
              </button>
            </form>
          )}

          <div className="space-y-0.5">
            {collections.length === 0 ? (
              <p className="px-2.5 py-1.5 text-xs text-[#8B98AB]">No custom collections yet.</p>
            ) : (
              collections.map((col) => {
                const target = `custom:${col.id}` as CollectionFilter;
                const active = filters.collection === target;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setCollection(target)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 text-sm rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] ${
                      active
                        ? 'bg-[#1F2C3D] text-white font-medium'
                        : 'text-[#B4C0D2] hover:bg-[#1B222C] hover:text-[#E6ECF5]'
                    }`}
                  >
                    <span className="truncate">{col.name}</span>
                    <span className="font-mono text-xs tabular-nums text-[#8B98AB] shrink-0 ml-2">
                      {col.gameIds.length}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Stability Filter */}
      <section aria-label="Stability" className="pt-4 border-t border-[#252E3B]">
        <h2 className="text-xs font-semibold text-[#8B98AB] mb-2 px-1">Stability</h2>
        <div className="space-y-0.5">
          {STABILITY_OPTIONS.map((opt) => {
            const active = filters.stability.includes(opt);
            const count = facetCounts.stability[opt] || 0;
            return (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  onChangeFilters({ ...filters, stability: toggleValue(filters.stability, opt) })
                }
                aria-pressed={active}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-sm rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] ${
                  active
                    ? 'bg-[#1F2C3D] text-white font-medium'
                    : 'text-[#B4C0D2] hover:bg-[#1B222C] hover:text-[#E6ECF5]'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <span
                    className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      active ? 'bg-[#3B9EEB] border-[#3B9EEB]' : 'border-[#323E4F]'
                    }`}
                  >
                    {active && <Check className="w-2.5 h-2.5 text-white" />}
                  </span>
                  <span className="truncate">{opt}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-[#8B98AB] shrink-0 ml-2">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* PR Status Filter */}
      <section aria-label="PR Status" className="pt-4 border-t border-[#252E3B]">
        <h2 className="text-xs font-semibold text-[#8B98AB] mb-2 px-1">PR Status</h2>
        <div className="space-y-0.5">
          {PR_STATUS_OPTIONS.map((opt) => {
            const active = filters.prStatus.includes(opt);
            const count = facetCounts.prStatus[opt] || 0;
            if (opt === 'Merged' && count === 0 && !active) return null;
            return (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  onChangeFilters({ ...filters, prStatus: toggleValue(filters.prStatus, opt) })
                }
                aria-pressed={active}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-sm rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] ${
                  active
                    ? 'bg-[#1F2C3D] text-white font-medium'
                    : 'text-[#B4C0D2] hover:bg-[#1B222C] hover:text-[#E6ECF5]'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <span
                    className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      active ? 'bg-[#3B9EEB] border-[#3B9EEB]' : 'border-[#323E4F]'
                    }`}
                  >
                    {active && <Check className="w-2.5 h-2.5 text-white" />}
                  </span>
                  <span className="truncate">{opt === '--' ? 'Unlisted (--)' : opt}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-[#8B98AB] shrink-0 ml-2">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* AI Disclosure Filter */}
      <section aria-label="AI Disclosure" className="pt-4 border-t border-[#252E3B]">
        <h2 className="text-xs font-semibold text-[#8B98AB] mb-2 px-1">AI Disclosure</h2>
        <div className="space-y-0.5">
          {DISCLOSURE_OPTIONS.map((opt) => {
            const active = filters.disclosure.includes(opt);
            const count = facetCounts.disclosure[opt] || 0;
            return (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  onChangeFilters({ ...filters, disclosure: toggleValue(filters.disclosure, opt) })
                }
                aria-pressed={active}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-sm rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] ${
                  active
                    ? 'bg-[#1F2C3D] text-white font-medium'
                    : 'text-[#B4C0D2] hover:bg-[#1B222C] hover:text-[#E6ECF5]'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <span
                    className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      active ? 'bg-[#3B9EEB] border-[#3B9EEB]' : 'border-[#323E4F]'
                    }`}
                  >
                    {active && <Check className="w-2.5 h-2.5 text-white" />}
                  </span>
                  <span className="truncate">{opt}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-[#8B98AB] shrink-0 ml-2">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 18+ / After Dark Safety Toggle */}
      <section aria-label="Content Rating" className="pt-4 border-t border-[#252E3B]">
        <button
          type="button"
          onClick={onToggleAdult}
          aria-pressed={showAdult}
          className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-md border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] ${
            showAdult
              ? 'bg-[#2A1D22] border-[#5D333C] text-[#F5C6CD]'
              : 'bg-[#0E1116] border-[#252E3B] text-[#B4C0D2] hover:border-[#323E4F]'
          }`}
        >
          <div className="min-w-0 pr-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <ShieldAlert className={`w-3.5 h-3.5 shrink-0 ${showAdult ? 'text-[#F87171]' : 'text-[#8B98AB]'}`} />
              <span>18+ / After Dark</span>
            </div>
            <p className="text-[11px] text-[#8B98AB] mt-0.5 tabular-nums">
              {showAdult ? 'Shown' : 'Hidden'} ({adultCount} titles)
            </p>
          </div>
          <span
            className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
              showAdult ? 'bg-[#F87171]' : 'bg-[#252E3B]'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                showAdult ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </span>
        </button>
      </section>

      {/* Saved Server Snapshot */}
      <section aria-label="Saved Snapshot" className="pt-4 border-t border-[#252E3B] space-y-2.5">
        <div className="px-1 space-y-0.5">
          <h2 className="text-xs font-semibold text-[#8B98AB]">Local Snapshot</h2>
          {snapshotInfo && (
            <p className="text-[11px] text-[#8B98AB] font-mono tabular-nums">
              Baseline: {snapshotInfo.baselineDate.slice(0, 10)} · {snapshotInfo.snapshotCount}{' '}
              {snapshotInfo.snapshotCount === 1 ? 'save' : 'saves'}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onSaveSnapshot}
          disabled={savingSnapshot}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-[#0E1116] hover:bg-[#1B222C] border border-[#252E3B] hover:border-[#3B9EEB]/60 disabled:opacity-60 text-[#E6ECF5] rounded-md transition-colors"
        >
          <Save className="w-3.5 h-3.5 text-[#3B9EEB]" />
          <span>{savingSnapshot ? 'Saving...' : 'Save Snapshot Now'}</span>
        </button>
      </section>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden md:block w-64 shrink-0 bg-[#151A22] border-r border-[#252E3B] sticky top-14 h-[calc(100vh-3.5rem)]">
        {sidebarBody}
      </aside>

      {/* Mobile slide-over filter drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 animate-backdrop-in"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-[#151A22] border-r border-[#252E3B] shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
