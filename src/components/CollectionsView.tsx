import { useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  FolderPlus,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CollectionFilter, GameMetadata, GameRecord, UserCollection } from '../types.ts';
import { GameCover } from './GameCover.tsx';

interface CollectionsViewProps {
  collections: UserCollection[];
  gamesById: Map<string, GameRecord>;
  metadataMap: Record<string, GameMetadata>;
  favoritesCount: number;
  playedCount: number;
  onCreateCollection: (name: string) => void;
  onRenameCollection: (id: string, name: string) => void;
  onDeleteCollection: (id: string) => void;
  onOpenCollection: (filter: CollectionFilter) => void;
  onExportJson: () => void;
  onImportJson: (text: string) => void;
}

export function CollectionsView({
  collections,
  gamesById,
  metadataMap,
  favoritesCount,
  playedCount,
  onCreateCollection,
  onRenameCollection,
  onDeleteCollection,
  onOpenCollection,
  onExportJson,
  onImportJson,
}: CollectionsViewProps) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateCollection(trimmed);
    setNewName('');
  };

  const handleStartRename = (col: UserCollection) => {
    setEditingId(col.id);
    setEditingName(col.name);
    setConfirmDeleteId(null);
  };

  const handleCommitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) onRenameCollection(id, trimmed);
    setEditingId(null);
    setEditingName('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportJson(text);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 md:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#252E3B] pb-6">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white tracking-tight">
            Collections & Backup
          </h1>
          <p className="mt-1.5 text-sm text-[#8B98AB]">
            Organize custom multiworld lists, favorites, and played history saved in your browser.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#151A22] hover:bg-[#212A36] border border-[#252E3B] text-[#E6ECF5] rounded-md transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#151A22] hover:bg-[#212A36] border border-[#252E3B] text-[#E6ECF5] rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* Quick built-in shelves */}
      <section className="grid sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onOpenCollection('favorites')}
          className="text-left p-5 rounded-md bg-[#151A22] border border-[#252E3B] hover:border-[#3B9EEB]/60 transition-colors flex items-center justify-between group"
        >
          <div>
            <p className="font-display text-lg font-semibold text-[#E6ECF5] group-hover:text-white">
              Favorites
            </p>
            <p className="text-xs text-[#8B98AB] font-mono tabular-nums mt-0.5">
              {favoritesCount} {favoritesCount === 1 ? 'game' : 'games'}
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#8B98AB] group-hover:text-[#3B9EEB] transition-colors" />
        </button>

        <button
          type="button"
          onClick={() => onOpenCollection('played')}
          className="text-left p-5 rounded-md bg-[#151A22] border border-[#252E3B] hover:border-[#34D399]/60 transition-colors flex items-center justify-between group"
        >
          <div>
            <p className="font-display text-lg font-semibold text-[#E6ECF5] group-hover:text-white">
              Played
            </p>
            <p className="text-xs text-[#8B98AB] font-mono tabular-nums mt-0.5">
              {playedCount} {playedCount === 1 ? 'game' : 'games'}
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#8B98AB] group-hover:text-[#34D399] transition-colors" />
        </button>
      </section>

      {/* Create collection form */}
      <section className="space-y-4">
        <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New collection name (e.g., Co-op Night, Short Syncs)"
            maxLength={60}
            className="flex-1 min-w-[220px] h-10 px-3.5 bg-[#151A22] border border-[#252E3B] focus:border-[#3B9EEB] rounded-md text-sm text-[#E6ECF5] placeholder-[#8B98AB] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold bg-[#3B9EEB] hover:bg-[#54AEF3] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-md transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Create Collection</span>
          </button>
        </form>

        {/* Custom collection grid */}
        {collections.length === 0 ? (
          <div className="p-10 text-center border border-dashed border-[#252E3B] rounded-md text-sm text-[#8B98AB]">
            No custom collections yet. Create one above to start grouping games for your next multiworld.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {collections.map((col) => {
              const previewGames = col.gameIds
                .map((id) => gamesById.get(id))
                .filter((g): g is GameRecord => Boolean(g))
                .slice(0, 4);

              return (
                <div
                  key={col.id}
                  className="flex flex-col rounded-md bg-[#151A22] border border-[#252E3B] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => onOpenCollection(`custom:${col.id}`)}
                    className="grid grid-cols-4 h-28 bg-[#0E1116] border-b border-[#252E3B] overflow-hidden text-left group"
                    aria-label={`Open ${col.name} collection`}
                  >
                    {previewGames.length > 0 ? (
                      [0, 1, 2, 3].map((slot) => {
                        const g = previewGames[slot];
                        if (!g) {
                          return <div key={slot} className="bg-[#12161D] border-r border-[#252E3B]/40 last:border-r-0" />;
                        }
                        const meta = metadataMap[g.id];
                        return (
                          <div key={g.id} className="relative h-full border-r border-[#252E3B]/40 last:border-r-0">
                            <GameCover
                              title={g.title}
                              coverUrl={meta?.coverUrl}
                              coverFallbackUrl={meta?.coverFallbackUrl}
                              compact
                              className="w-full h-full group-hover:scale-105 transition-transform duration-200"
                            />
                          </div>
                        );
                      })
                    ) : (
                      <div className="col-span-4 flex items-center justify-center text-xs text-[#8B98AB]">
                        Empty collection
                      </div>
                    )}
                  </button>

                  <div className="p-4 flex items-center justify-between gap-2">
                    {editingId === col.id ? (
                      <form
                        className="flex items-center gap-1.5 flex-1 min-w-0"
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitRename(col.id);
                        }}
                      >
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          maxLength={60}
                          autoFocus
                          className="flex-1 min-w-0 bg-[#0E1116] border border-[#3B9EEB] rounded px-2 py-1 text-sm text-[#E6ECF5] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1 text-xs font-semibold bg-[#3B9EEB] text-white rounded"
                        >
                          Save
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenCollection(`custom:${col.id}`)}
                          className="text-left min-w-0 flex-1"
                        >
                          <p className="font-display font-semibold text-sm text-[#E6ECF5] hover:text-white truncate">
                            {col.name}
                          </p>
                          <p className="text-xs font-mono tabular-nums text-[#8B98AB] mt-0.5">
                            {col.gameIds.length} {col.gameIds.length === 1 ? 'game' : 'games'}
                          </p>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {confirmDeleteId === col.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCollection(col.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-[11px] font-semibold bg-[#F87171]/20 border border-[#F87171]/60 text-[#F87171] rounded"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] text-[#8B98AB] hover:text-white"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartRename(col)}
                                aria-label={`Rename ${col.name}`}
                                className="p-1.5 text-[#8B98AB] hover:text-[#E6ECF5] hover:bg-[#212A36] rounded transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(col.id)}
                                aria-label={`Delete ${col.name}`}
                                className="p-1.5 text-[#8B98AB] hover:text-[#F87171] hover:bg-[#212A36] rounded transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
