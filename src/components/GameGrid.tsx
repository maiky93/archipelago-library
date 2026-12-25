import { useCallback, useEffect, useRef } from 'react';
import { Check, Heart } from 'lucide-react';
import type { GameMetadata, GameRecord, PlayedEntry } from '../types.ts';
import { GameCover } from './GameCover.tsx';
import { getStabilityTextClass } from '../lib/coverStyle.ts';

interface GameGridProps {
  games: GameRecord[];
  cardSize: number;
  metadataMap: Record<string, GameMetadata>;
  favoritesSet: Set<string>;
  playedMap: Record<string, PlayedEntry>;
  onRequestMetadata: (games: GameRecord[]) => void;
  onSelectGame: (game: GameRecord) => void;
  onToggleFavorite: (id: string) => void;
  onTogglePlayed: (id: string) => void;
}

interface GridCardProps {
  game: GameRecord;
  meta?: GameMetadata;
  isFavorite: boolean;
  isPlayed: boolean;
  compact: boolean;
  onVisible: (game: GameRecord) => void;
  onSelect: () => void;
  onToggleFavorite: () => void;
  onTogglePlayed: () => void;
}

function GridCard({
  game,
  meta,
  isFavorite,
  isPlayed,
  compact,
  onVisible,
  onSelect,
  onToggleFavorite,
  onTogglePlayed,
}: GridCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onVisible(game);
          observer.disconnect();
        }
      },
      { rootMargin: '280px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [game, onVisible]);

  const showPr = game.prStatus && game.prStatus !== '--';

  return (
    <div ref={cardRef} className="group flex flex-col min-w-0">
      <div
        className={`relative aspect-[2/3] w-full overflow-hidden rounded-md border border-[#252E3B] group-hover:border-[#3B9EEB]/70 bg-[#151A22] transition-all duration-150 ${
          isPlayed ? 'opacity-90 group-hover:opacity-100' : ''
        }`}
      >
        <button
          type="button"
          onClick={onSelect}
          className="block w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3B9EEB]"
          aria-label={`Open details for ${game.title}`}
        >
          <GameCover
            title={game.title}
            coverUrl={meta?.coverUrl}
            coverFallbackUrl={meta?.coverFallbackUrl}
            className="w-full h-full transition-transform duration-200 ease-out group-hover:scale-[1.03]"
          />
          {/* Hover contrast scrim */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150" />
        </button>

        {/* Quick action controls (visible on hover, focus, or when active) */}
        <div
          className={`absolute top-2 right-2 flex items-center gap-1 transition-opacity duration-150 ${
            isFavorite || isPlayed
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            aria-label={isFavorite ? `Remove ${game.title} from favorites` : `Add ${game.title} to favorites`}
            title={isFavorite ? 'Unfavorite' : 'Favorite'}
            className={`w-7 h-7 rounded-md flex items-center justify-center backdrop-blur-sm border transition-colors ${
              isFavorite
                ? 'bg-[#3B9EEB]/90 border-[#54AEF3] text-white'
                : 'bg-[#0E1116]/80 border-[#323E4F] text-[#E6ECF5] hover:border-[#3B9EEB]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlayed();
            }}
            aria-label={isPlayed ? `Mark ${game.title} as unplayed` : `Mark ${game.title} as played`}
            title={isPlayed ? 'Played' : 'Mark played'}
            className={`w-7 h-7 rounded-md flex items-center justify-center backdrop-blur-sm border transition-colors ${
              isPlayed
                ? 'bg-[#34D399]/90 border-[#34D399] text-[#0E1116]'
                : 'bg-[#0E1116]/80 border-[#323E4F] text-[#E6ECF5] hover:border-[#34D399]'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Clean unboxed bottom caption when hovered */}
        {meta?.releaseYear && !compact && (
          <span className="pointer-events-none absolute bottom-2 left-2.5 text-[11px] font-mono tabular-nums text-[#E6ECF5] opacity-0 group-hover:opacity-100 transition-opacity duration-150">
            {meta.releaseYear}
          </span>
        )}
      </div>

      {/* Unboxed zero-pill title and metadata underneath */}
      <button
        type="button"
        onClick={onSelect}
        className="mt-2 text-left min-w-0 focus-visible:outline-none focus-visible:underline"
      >
        <p
          className={`font-medium text-[#E6ECF5] group-hover:text-white truncate leading-snug ${
            compact ? 'text-xs' : 'text-[13px]'
          }`}
          title={game.title}
        >
          {game.title}
        </p>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8B98AB] truncate">
          <span className={getStabilityTextClass(game.stability)}>{game.stability}</span>
          {showPr && !compact && (
            <>
              <span aria-hidden="true">·</span>
              <span>{game.prStatus}</span>
            </>
          )}
          {game.changeType === 'added' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#3B9EEB]">New</span>
            </>
          )}
          {game.changeType === 'updated' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#F59E0B]">Updated</span>
            </>
          )}
          {game.isAdult && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#F87171]">18+</span>
            </>
          )}
        </div>
      </button>
    </div>
  );
}

export function GameGrid({
  games,
  cardSize,
  metadataMap,
  favoritesSet,
  playedMap,
  onRequestMetadata,
  onSelectGame,
  onToggleFavorite,
  onTogglePlayed,
}: GameGridProps) {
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

  const compact = cardSize < 160;

  return (
    <div
      className="grid gap-4 md:gap-5"
      style={{
        gridTemplateColumns: `repeat(auto-fill, minmax(${cardSize}px, 1fr))`,
      }}
    >
      {games.map((game) => (
        <GridCard
          key={game.id}
          game={game}
          meta={metadataMap[game.id]}
          isFavorite={favoritesSet.has(game.id)}
          isPlayed={Boolean(playedMap[game.id]?.played)}
          compact={compact}
          onVisible={handleVisible}
          onSelect={() => onSelectGame(game)}
          onToggleFavorite={() => onToggleFavorite(game.id)}
          onTogglePlayed={() => onTogglePlayed(game.id)}
        />
      ))}
    </div>
  );
}
