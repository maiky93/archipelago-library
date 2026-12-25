import { useCallback, useEffect, useRef } from 'react';
import { Check, Heart } from 'lucide-react';
import type { GameMetadata, GameRecord, PlayedEntry } from '../types.ts';
import { GameCover } from './GameCover.tsx';
import {
  getDisclosureTextClass,
  getPrStatusTextClass,
  getStabilityTextClass,
} from '../lib/coverStyle.ts';

interface GameListProps {
  games: GameRecord[];
  rowHeight: number;
  metadataMap: Record<string, GameMetadata>;
  favoritesSet: Set<string>;
  playedMap: Record<string, PlayedEntry>;
  onRequestMetadata: (games: GameRecord[]) => void;
  onSelectGame: (game: GameRecord) => void;
  onToggleFavorite: (id: string) => void;
  onTogglePlayed: (id: string) => void;
}

interface ListRowProps {
  game: GameRecord;
  meta?: GameMetadata;
  rowHeight: number;
  isFavorite: boolean;
  isPlayed: boolean;
  onVisible: (game: GameRecord) => void;
  onSelect: () => void;
  onToggleFavorite: () => void;
  onTogglePlayed: () => void;
}

function ListRow({
  game,
  meta,
  rowHeight,
  isFavorite,
  isPlayed,
  onVisible,
  onSelect,
  onToggleFavorite,
  onTogglePlayed,
}: ListRowProps) {
  const rowRef = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onVisible(game);
          observer.disconnect();
        }
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [game, onVisible]);

  const thumbHeight = Math.max(26, rowHeight - 10);
  const thumbWidth = Math.round(thumbHeight * (2 / 3));

  return (
    <tr
      ref={rowRef}
      style={{ height: `${rowHeight}px` }}
      onClick={onSelect}
      className="border-b border-[#252E3B]/70 hover:bg-[#1B222C] transition-colors cursor-pointer group"
    >
      <td className="pl-3 pr-3 py-1">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="rounded overflow-hidden border border-[#252E3B] shrink-0"
            style={{ width: `${thumbWidth}px`, height: `${thumbHeight}px` }}
          >
            <GameCover
              title={game.title}
              coverUrl={meta?.coverUrl}
              coverFallbackUrl={meta?.coverFallbackUrl}
              compact
              className="w-full h-full"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#E6ECF5] group-hover:text-white truncate">
              {game.title}
              {game.changeType === 'added' && (
                <span className="ml-2 text-[11px] font-normal text-[#3B9EEB]">New</span>
              )}
              {game.changeType === 'updated' && (
                <span className="ml-2 text-[11px] font-normal text-[#F59E0B]">Updated</span>
              )}
              {game.isAdult && (
                <span className="ml-2 text-[11px] font-normal text-[#F87171]">18+</span>
              )}
            </p>
            {rowHeight >= 52 && game.notes && (
              <p className="text-xs text-[#8B98AB] truncate max-w-md">{game.notes}</p>
            )}
          </div>
        </div>
      </td>
      <td className={`px-3 py-1 text-xs font-medium whitespace-nowrap ${getStabilityTextClass(game.stability)}`}>
        {game.stability}
      </td>
      <td className={`hidden sm:table-cell px-3 py-1 text-xs whitespace-nowrap ${getPrStatusTextClass(game.prStatus)}`}>
        {game.prStatus === '--' ? '—' : game.prStatus}
      </td>
      <td className={`hidden lg:table-cell px-3 py-1 text-xs whitespace-nowrap ${getDisclosureTextClass(game.disclosure)}`}>
        {game.disclosure}
      </td>
      <td className="hidden md:table-cell px-3 py-1 text-xs font-mono tabular-nums text-right text-[#8B98AB] whitespace-nowrap">
        {meta?.releaseYear ?? '—'}
      </td>
      <td className="pl-2 pr-3 py-1 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? `Remove ${game.title} from favorites` : `Add ${game.title} to favorites`}
            title={isFavorite ? 'Unfavorite' : 'Favorite'}
            className={`p-1.5 rounded transition-colors ${
              isFavorite
                ? 'text-[#3B9EEB] bg-[#3B9EEB]/15'
                : 'text-[#8B98AB] hover:text-[#E6ECF5] hover:bg-[#252E3B]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onTogglePlayed}
            aria-label={isPlayed ? `Mark ${game.title} as unplayed` : `Mark ${game.title} as played`}
            title={isPlayed ? 'Played' : 'Mark played'}
            className={`p-1.5 rounded transition-colors ${
              isPlayed
                ? 'text-[#34D399] bg-[#34D399]/15'
                : 'text-[#8B98AB] hover:text-[#E6ECF5] hover:bg-[#252E3B]'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
}

export function GameList({
  games,
  rowHeight,
  metadataMap,
  favoritesSet,
  playedMap,
  onRequestMetadata,
  onSelectGame,
  onToggleFavorite,
  onTogglePlayed,
}: GameListProps) {
  const pendingBatchRef = useRef<GameRecord[]>([]);
  const flushTimerRef = useRef<number | null>(null);

  const handleVisible = useCallback(
    (game: GameRecord) => {
      pendingBatchRef.current.push(game);
      if (flushTimerRef.current === null) {
        flushTimerRef.current = window.setTimeout(() => {
          const batch = pendingBatchRef.current.splice(0, pendingBatchRef.current.length);
          flushTimerRef.current = null;
          if (batch.length) onRequestMetadata(batch);
        }, 60);
      }
    },
    [onRequestMetadata]
  );

  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
    };
  }, []);

  return (
    <div className="w-full overflow-x-auto border border-[#252E3B] rounded-md bg-[#151A22]">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-[#252E3B] bg-[#12161D] text-xs font-semibold text-[#8B98AB]">
            <th className="pl-3 pr-3 py-2.5">Game</th>
            <th className="px-3 py-2.5 w-32">Stability</th>
            <th className="hidden sm:table-cell px-3 py-2.5 w-28">PR Status</th>
            <th className="hidden lg:table-cell px-3 py-2.5 w-28">AI Disclosure</th>
            <th className="hidden md:table-cell px-3 py-2.5 w-20 text-right">Year</th>
            <th className="pl-2 pr-3 py-2.5 w-20 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {games.map((game) => (
            <ListRow
              key={game.id}
              game={game}
              meta={metadataMap[game.id]}
              rowHeight={rowHeight}
              isFavorite={favoritesSet.has(game.id)}
              isPlayed={Boolean(playedMap[game.id]?.played)}
              onVisible={handleVisible}
              onSelect={() => onSelectGame(game)}
              onToggleFavorite={() => onToggleFavorite(game.id)}
              onTogglePlayed={() => onTogglePlayed(game.id)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
