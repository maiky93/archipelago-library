import { ExternalLink, ShieldAlert } from 'lucide-react';
import {
  ARCHIPELAGO_LINKS,
  DISCLOSURE_DEFINITIONS,
  INSTALL_SAFETY_NOTICE,
  PR_STATUS_DEFINITIONS,
  STABILITY_DEFINITIONS,
} from '../lib/faqDefaults.ts';
import {
  getDisclosureTextClass,
  getPrStatusTextClass,
  getStabilityTextClass,
  safeExternalHref,
} from '../lib/coverStyle.ts';

interface FaqViewProps {
  sheetUrl?: string;
  igdbConfigured: boolean;
}

export function FaqView({ sheetUrl, igdbConfigured }: FaqViewProps) {
  const safeSheetUrl = safeExternalHref(sheetUrl || ARCHIPELAGO_LINKS.defaultSheet);

  return (
    <main className="max-w-4xl mx-auto px-4 md:px-8 py-8 space-y-10">
      <header className="border-b border-[#252E3B] pb-6">
        <h1 className="font-display text-2xl md:text-3xl font-bold text-white tracking-tight">
          Guide & FAQ
        </h1>
        <p className="mt-2 text-sm text-[#8B98AB] max-w-2xl leading-relaxed">
          Definitions and community guidance from the Welcome Page of the Archipelago Unofficial Games Sheet.
        </p>
      </header>

      {/* Installation & Safety */}
      <section className="p-5 rounded-md bg-[#151A22] border border-[#252E3B] space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#E6ECF5]">
          <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
          <span>Installing APWorlds Safely</span>
        </div>
        <p className="text-sm text-[#B4C0D2] leading-relaxed">{INSTALL_SAFETY_NOTICE}</p>
      </section>

      {/* Stability tags */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-white">Stability Tags</h2>
        <div className="divide-y divide-[#252E3B] border-y border-[#252E3B]">
          {STABILITY_DEFINITIONS.map((def) => (
            <div key={def.tag} className="py-4 grid sm:grid-cols-[160px_1fr] gap-2 sm:gap-6">
              <p className={`text-sm font-semibold ${getStabilityTextClass(def.tag)}`}>{def.tag}</p>
              <p className="text-sm text-[#B4C0D2] leading-relaxed">{def.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PR Status tags */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-white">PR Status Tags</h2>
        <div className="divide-y divide-[#252E3B] border-y border-[#252E3B]">
          {PR_STATUS_DEFINITIONS.map((def) => (
            <div key={def.tag} className="py-4 grid sm:grid-cols-[160px_1fr] gap-2 sm:gap-6">
              <p className={`text-sm font-semibold ${getPrStatusTextClass(def.tag)}`}>
                {def.tag === '--' ? 'Unlisted (--)' : def.tag}
              </p>
              <p className="text-sm text-[#B4C0D2] leading-relaxed">{def.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* AI Disclosure tags */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-white">AI Disclosure Tags</h2>
        <div className="divide-y divide-[#252E3B] border-y border-[#252E3B]">
          {DISCLOSURE_DEFINITIONS.map((def) => (
            <div key={def.tag} className="py-4 grid sm:grid-cols-[160px_1fr] gap-2 sm:gap-6">
              <p className={`text-sm font-semibold ${getDisclosureTextClass(def.tag)}`}>{def.tag}</p>
              <p className="text-sm text-[#B4C0D2] leading-relaxed">{def.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Cover Art Metadata */}
      <section className="space-y-2 border-t border-[#252E3B] pt-8">
        <h2 className="font-display text-lg font-semibold text-white">Cover Art & Metadata</h2>
        <p className="text-sm text-[#B4C0D2] leading-relaxed">
          {igdbConfigured
            ? 'IGDB API v4 is active on the server to pull portrait box art, summaries, genres, and release years. When a title has no IGDB match, the library falls back to Steam Store artwork and styled typographic covers.'
            : 'The library currently uses key-less Steam Store artwork and styled typographic covers as automatic fallbacks. To enable IGDB v4 box art for console and retro titles, add TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET to your server environment secrets.'}
        </p>
      </section>

      {/* Official Community Links */}
      <section className="space-y-4 border-t border-[#252E3B] pt-8 pb-6">
        <h2 className="font-display text-lg font-semibold text-white">Community Resources</h2>
        <div className="flex flex-wrap gap-3">
          {safeSheetUrl && (
            <a
              href={safeSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#151A22] hover:bg-[#212A36] border border-[#252E3B] text-[#E6ECF5] rounded-md transition-colors"
            >
              <span>Archipelago Games Sheet</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#8B98AB]" />
            </a>
          )}
          <a
            href={ARCHIPELAGO_LINKS.archipelagoGames}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#151A22] hover:bg-[#212A36] border border-[#252E3B] text-[#E6ECF5] rounded-md transition-colors"
          >
            <span>archipelago.gg/games</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#8B98AB]" />
          </a>
          <a
            href={ARCHIPELAGO_LINKS.mainDiscord}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#151A22] hover:bg-[#212A36] border border-[#252E3B] text-[#E6ECF5] rounded-md transition-colors"
          >
            <span>Archipelago Discord</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#8B98AB]" />
          </a>
          <a
            href={ARCHIPELAGO_LINKS.afterDarkDiscord}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#151A22] hover:bg-[#212A36] border border-[#252E3B] text-[#F5C6CD] rounded-md transition-colors"
          >
            <span>After Dark Discord (18+)</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#F87171]" />
          </a>
        </div>
      </section>
    </main>
  );
}
