import { useEffect, useState } from 'react';
import { getCoverPalette } from '../lib/coverStyle.ts';

interface GameCoverProps {
  title: string;
  coverUrl?: string;
  coverFallbackUrl?: string;
  compact?: boolean;
  className?: string;
}

export function GameCover({
  title,
  coverUrl,
  coverFallbackUrl,
  compact = false,
  className = '',
}: GameCoverProps) {
  const [stage, setStage] = useState<'primary' | 'fallback' | 'placeholder'>(
    coverUrl ? 'primary' : coverFallbackUrl ? 'fallback' : 'placeholder'
  );
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setStage(coverUrl ? 'primary' : coverFallbackUrl ? 'fallback' : 'placeholder');
    setLoaded(false);
  }, [coverUrl, coverFallbackUrl]);

  const activeSrc =
    stage === 'primary' ? coverUrl : stage === 'fallback' ? coverFallbackUrl : undefined;
  const palette = getCoverPalette(title);

  const handleError = () => {
    if (stage === 'primary' && coverFallbackUrl && coverFallbackUrl !== coverUrl) {
      setStage('fallback');
      setLoaded(false);
    } else {
      setStage('placeholder');
      setLoaded(false);
    }
  };

  return (
    <div
      className={`relative overflow-hidden select-none bg-[#151A22] ${className}`}
      style={{ background: palette.bg }}
    >
      {/* Styled typographic poster fallback (always rendered underneath for instant visual polish) */}
      <div
        className={`absolute inset-0 flex flex-col justify-between ${
          compact ? 'p-1.5 items-center justify-center' : 'p-3.5'
        }`}
        aria-hidden={Boolean(activeSrc && loaded)}
      >
        {compact ? (
          <span
            className="font-display font-bold text-sm tracking-tight"
            style={{ color: palette.accent }}
          >
            {palette.initial}
          </span>
        ) : (
          <>
            <div className="flex items-start justify-between">
              <span
                className="font-display text-2xl font-bold leading-none opacity-80"
                style={{ color: palette.accent }}
              >
                {palette.initial}
              </span>
              <span
                className="block w-6 h-px mt-3"
                style={{ backgroundColor: palette.rule }}
              />
            </div>
            <div className="space-y-1.5">
              <div
                className="w-full h-px"
                style={{ backgroundColor: palette.rule }}
              />
              <p className="font-display text-[13px] font-semibold leading-snug text-[#E6ECF5] line-clamp-3">
                {title}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Real cover art (fades in smoothly when loaded, zero broken image frames) */}
      {activeSrc && (
        <img
          src={activeSrc}
          alt={title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={handleError}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
