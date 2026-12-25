import { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  FileCode2,
  FolderPlus,
  Heart,
  Info,
  MessageSquare,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { GameLink, GameMetadata, GameRecord, PlayedEntry, UserCollection } from '../types.ts';
import { GameCover } from './GameCover.tsx';
import {
  getDisclosureTextClass,
  getPrStatusTextClass,
  getStabilityTextClass,
  safeExternalHref,
} from '../lib/coverStyle.ts';
import {
  ARCHIPELAGO_LINKS,
  getDisclosureDescription,
  getPrStatusDescription,
  getStabilityDescription,
  INSTALL_SAFETY_NOTICE,
} from '../lib/faqDefaults.ts';

interface GameDetailDrawerProps {
  game: GameRecord | null;
  meta?: GameMetadata;
  isFavorite: boolean;
  playedEntry?: PlayedEntry;
  collections: UserCollection[];
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onTogglePlayed: (id: string) => void;
  onUpdateNote: (id: string, note: string) => void;
  onToggleGameInCollection: (collectionId: string, gameId: string) => void;
  onCreateCollection: (name: string, initialGameId?: string) => void;
  onOpenYamlForGame: (gameTitle: string) => void;
}

function LinkList({
  title,
  links,
  fallbackText,
}: {
  title: string;
  links: GameLink[];
  fallbackText: string;
}) {
  const validLinks = links
    .map((l) => ({ ...l, safeUrl: safeExternalHref(l.url) }))
    .filter((l): l is GameLink & { safeUrl: string } => Boolean(l.safeUrl));

  return (
    <div>
      <h3 className="text-xs font-semibold text-[#8B98AB] mb-2">{title}</h3>
      {validLinks.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {validLinks.map((link) => (
            <a
              key={link.safeUrl}
              href={link.safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E6ECF5] bg-[#151A22] hover:bg-[#212A36] border border-[#252E3B] hover:border-[#3B9EEB]/60 rounded-md transition-colors whitespace-nowrap"
            >
              <span>{link.label}</span>
              <ExternalLink className="w-3 h-3 text-[#8B98AB]" />
            </a>
          ))}
        </div>
      ) : (
        <p className="text-xs text-[#8B98AB]">
          {fallbackText || 'None listed on the sheet.'}
        </p>
      )}
    </div>
  );
}

export function GameDetailDrawer({
  game,
  meta,
  isFavorite,
  playedEntry,
  collections,
  onClose,
  onToggleFavorite,
  onTogglePlayed,
  onUpdateNote,
  onToggleGameInCollection,
  onCreateCollection,
  onOpenYamlForGame,
}: GameDetailDrawerProps) {
  const [noteDraft, setNoteDraft] = useState(playedEntry?.note || '');
  const [showNewCol, setShowNewCol] = useState(false);
  const [newColName, setNewColName] = useState('');

  useEffect(() => {
    setNoteDraft(playedEntry?.note || '');
    setShowNewCol(false);
    setNewColName('');
  }, [game?.id, playedEntry?.note]);

  useEffect(() => {
    if (!game) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, onClose]);

  if (!game) return null;

  const isPlayed = Boolean(playedEntry?.played);
  const safeExternalMeta = meta?.externalUrl ? safeExternalHref(meta.externalUrl) : undefined;
  const hasDiscordLink = [...game.support, ...game.setupGuides, ...game.downloads].some((l) =>
    l.url.includes('discord.com')
  );

  const handleSaveNote = () => {
    if (noteDraft !== (playedEntry?.note || '')) {
      onUpdateNote(game.id, noteDraft);
    }
  };

  const handleAddCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;
    onCreateCollection(trimmed, game.id);
    setNewColName('');
    setShowNewCol(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={game.title}>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 animate-backdrop-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div className="relative z-10 w-full max-w-xl h-full bg-[#151A22] border-l border-[#252E3B] overflow-y-auto shadow-2xl animate-drawer-in flex flex-col">
        {/* Hero header */}
        <div className="relative min-h-[196px] bg-[#0E1116] overflow-hidden shrink-0 border-b border-[#252E3B]">
          {meta?.bannerUrl && (
            <img
              src={meta.bannerUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-35"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#151A22] via-[#151A22]/75 to-[#0E1116]/60" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail drawer"
            className="absolute top-4 right-4 z-10 p-2 rounded-md bg-[#0E1116]/75 border border-[#252E3B] text-[#B4C0D2] hover:text-white hover:border-[#3B9EEB] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative z-10 p-6 flex items-end gap-5 pt-10">
            <div className="w-24 sm:w-28 aspect-[2/3] rounded-md overflow-hidden border border-[#323E4F] shrink-0 shadow-lg">
              <GameCover
                title={game.title}
                coverUrl={meta?.coverUrl}
                coverFallbackUrl={meta?.coverFallbackUrl}
                className="w-full h-full"
              />
            </div>

            <div className="min-w-0 flex-1 pb-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight [text-wrap:balance]">
                {game.title}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#B4C0D2]">
                <span className={`font-semibold ${getStabilityTextClass(game.stability)}`}>
                  {game.stability}
                </span>
                {game.prStatus !== '--' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={getPrStatusTextClass(game.prStatus)}>{game.prStatus}</span>
                  </>
                )}
                {meta?.releaseYear && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{meta.releaseYear}</span>
                  </>
                )}
                {game.isAdult && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#F87171] font-medium">18+ / After Dark</span>
                  </>
                )}
              </div>
              {meta?.genres && meta.genres.length > 0 && (
                <p className="mt-1.5 text-xs text-[#8B98AB] truncate">
                  {meta.genres.join(' · ')}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Main drawer body */}
        <div className="p-6 space-y-6 flex-1">
          {/* Primary personal actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(game.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border transition-colors ${
                isFavorite
                  ? 'bg-[#3B9EEB] border-[#3B9EEB] text-white'
                  : 'bg-[#1B222C] border-[#323E4F] text-[#E6ECF5] hover:border-[#3B9EEB]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? 'Favorited' : 'Favorite'}</span>
            </button>

            <button
              type="button"
              onClick={() => onTogglePlayed(game.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border transition-colors ${
                isPlayed
                  ? 'bg-[#34D399]/20 border-[#34D399]/60 text-[#34D399]'
                  : 'bg-[#1B222C] border-[#323E4F] text-[#E6ECF5] hover:border-[#34D399]/60'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isPlayed ? 'Played' : 'Mark Played'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenYamlForGame(game.title)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#E6ECF5] bg-[#1B222C] hover:bg-[#252E3B] border border-[#323E4F] rounded-md transition-colors"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#3B9EEB]" />
              <span>YAML Template</span>
            </button>

            {safeExternalMeta && (
              <a
                href={safeExternalMeta}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B4C0D2] hover:text-white bg-[#0E1116] border border-[#252E3B] hover:border-[#323E4F] rounded-md transition-colors ml-auto"
              >
                <span>{meta?.source === 'igdb' ? 'View on IGDB' : 'View on Steam'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {/* Snapshot tracking note when available */}
          {(game.firstSeenAt || game.lastUpdatedAt) && (
            <p className="text-[11px] font-mono tabular-nums text-[#8B98AB]">
              {game.firstSeenAt ? `First seen ${game.firstSeenAt.slice(0, 10)}` : ''}
              {game.lastUpdatedAt && game.changeType === 'updated'
                ? ` · Updated ${game.lastUpdatedAt.slice(0, 10)}${
                    game.changedFields?.length ? ` (${game.changedFields.join(', ')})` : ''
                  }`
                : game.changeType === 'added'
                  ? ' · Newly added since baseline'
                  : ''}
            </p>
          )}

          {/* Description / Summary */}
          {(meta?.summary || game.notes) && (
            <section className="space-y-3">
              {meta?.summary && (
                <div>
                  <h3 className="text-xs font-semibold text-[#8B98AB] mb-1.5">About</h3>
                  <p className="text-sm text-[#D6DFEC] leading-relaxed">{meta.summary}</p>
                </div>
              )}
              {game.notes && (
                <div>
                  <h3 className="text-xs font-semibold text-[#8B98AB] mb-1.5">Sheet Notes</h3>
                  <p className="text-sm text-[#B4C0D2] leading-relaxed whitespace-pre-line">
                    {game.notes}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Downloads, Setup & Support links */}
          <section className="space-y-4 pt-4 border-t border-[#252E3B]">
            <LinkList
              title="Links & Downloads"
              links={game.downloads}
              fallbackText={game.rawDownloadsText}
            />
            <LinkList
              title="Setup Guides"
              links={game.setupGuides}
              fallbackText={game.rawGuidesText}
            />
            <LinkList
              title="Support"
              links={game.support}
              fallbackText={game.rawSupportText}
            />

            {hasDiscordLink && (
              <div className="flex items-start gap-2.5 p-3 rounded-md bg-[#0E1116] border border-[#252E3B] text-xs text-[#8B98AB]">
                <MessageSquare className="w-4 h-4 text-[#3B9EEB] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p>
                    Discord thread links require membership in the{' '}
                    <a
                      href={ARCHIPELAGO_LINKS.mainDiscord}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#3B9EEB] hover:underline"
                    >
                      Archipelago Discord
                    </a>
                    {game.isAdult && (
                      <>
                        {' '}or the separate{' '}
                        <a
                          href={ARCHIPELAGO_LINKS.afterDarkDiscord}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#F87171] hover:underline"
                        >
                          After Dark server
                        </a>
                      </>
                    )}
                    .
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Collections assignment */}
          <section className="pt-4 border-t border-[#252E3B] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#8B98AB]">Collections</h3>
              <button
                type="button"
                onClick={() => setShowNewCol((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs text-[#3B9EEB] hover:text-[#54AEF3]"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>New Collection</span>
              </button>
            </div>

            {showNewCol && (
              <form onSubmit={handleAddCollection} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="Collection name"
                  maxLength={60}
                  autoFocus
                  className="flex-1 bg-[#0E1116] border border-[#323E4F] focus:border-[#3B9EEB] rounded px-3 py-1.5 text-xs text-[#E6ECF5] placeholder-[#8B98AB] focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold bg-[#3B9EEB] hover:bg-[#54AEF3] text-white rounded"
                >
                  Create
                </button>
              </form>
            )}

            <div className="flex flex-wrap gap-2">
              {collections.length === 0 ? (
                <p className="text-xs text-[#8B98AB]">Create a collection to organize games.</p>
              ) : (
                collections.map((col) => {
                  const included = col.gameIds.includes(game.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => onToggleGameInCollection(col.id, game.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border transition-colors ${
                        included
                          ? 'bg-[#1F2C3D] border-[#3B9EEB] text-white'
                          : 'bg-[#0E1116] border-[#252E3B] text-[#B4C0D2] hover:border-[#323E4F]'
                      }`}
                    >
                      <Check className={`w-3 h-3 ${included ? 'text-[#3B9EEB]' : 'opacity-30'}`} />
                      <span>{col.name}</span>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Personal note */}
          <section className="pt-4 border-t border-[#252E3B] space-y-2">
            <label htmlFor="personal-note" className="block text-xs font-semibold text-[#8B98AB]">
              Personal Notes (saved locally)
            </label>
            <textarea
              id="personal-note"
              rows={3}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={handleSaveNote}
              placeholder="Track YAML presets, player count notes, or sync impressions..."
              maxLength={2000}
              className="w-full bg-[#0E1116] border border-[#252E3B] focus:border-[#3B9EEB] rounded-md px-3 py-2 text-sm text-[#E6ECF5] placeholder-[#8B98AB] focus:outline-none resize-y"
            />
          </section>

          {/* Tag Definitions */}
          <section className="pt-4 border-t border-[#252E3B] space-y-3">
            <h3 className="text-xs font-semibold text-[#8B98AB]">Sheet Tag Definitions</h3>
            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className={`font-semibold ${getStabilityTextClass(game.stability)}`}>
                  Stability: {game.stability}
                </dt>
                <dd className="text-[#8B98AB] mt-0.5 leading-relaxed">
                  {getStabilityDescription(game.stability)}
                </dd>
              </div>
              <div>
                <dt className={`font-semibold ${getPrStatusTextClass(game.prStatus)}`}>
                  PR Status: {game.prStatus === '--' ? 'Unlisted (--)' : game.prStatus}
                </dt>
                <dd className="text-[#8B98AB] mt-0.5 leading-relaxed">
                  {getPrStatusDescription(game.prStatus)}
                </dd>
              </div>
              <div>
                <dt className={`font-semibold ${getDisclosureTextClass(game.disclosure)}`}>
                  AI Disclosure: {game.disclosure}
                </dt>
                <dd className="text-[#8B98AB] mt-0.5 leading-relaxed">
                  {getDisclosureDescription(game.disclosure)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Safety notice */}
          <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-[#0E1116] border border-[#252E3B] text-xs text-[#8B98AB]">
            {game.isAdult ? (
              <ShieldAlert className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-[#8B98AB] shrink-0 mt-0.5" />
            )}
            <p className="leading-relaxed">{INSTALL_SAFETY_NOTICE}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
