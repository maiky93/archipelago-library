import { RefreshCw } from 'lucide-react';
import type { AppPage } from '../types.ts';
import { safeExternalHref } from '../lib/coverStyle.ts';
import { ARCHIPELAGO_LINKS } from '../lib/faqDefaults.ts';

interface TopBarProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onSync: () => void;
  syncing: boolean;
  sheetUrl?: string;
}

export function TopBar({ activePage, onNavigate, onSync, syncing, sheetUrl }: TopBarProps) {
  const safeSheetUrl = safeExternalHref(sheetUrl || ARCHIPELAGO_LINKS.defaultSheet);

  return (
    <header className="sticky top-0 z-30 h-14 bg-[#151A22]/95 backdrop-blur-sm border-b border-[#252E3B] px-4 md:px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single-line Brand Wordmark */}
      <button
        type="button"
        onClick={() => onNavigate('library')}
        className="font-display text-lg font-semibold tracking-tight text-[#E6ECF5] hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] rounded"
      >
        Archipelago Library
      </button>

      {/* Zone 2: Concise single-line navigation links */}
      <nav
        aria-label="Primary"
        className="hidden md:flex items-center gap-6 text-sm font-medium"
      >
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] rounded-sm ${
            activePage === 'library'
              ? 'text-[#E6ECF5] border-[#3B9EEB]'
              : 'text-[#8B98AB] border-transparent hover:text-[#E6ECF5]'
          }`}
        >
          Library
        </button>
        <button
          type="button"
          onClick={() => onNavigate('collections')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] rounded-sm ${
            activePage === 'collections'
              ? 'text-[#E6ECF5] border-[#3B9EEB]'
              : 'text-[#8B98AB] border-transparent hover:text-[#E6ECF5]'
          }`}
        >
          Collections
        </button>
        <button
          type="button"
          onClick={() => onNavigate('yaml')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] rounded-sm ${
            activePage === 'yaml'
              ? 'text-[#E6ECF5] border-[#3B9EEB]'
              : 'text-[#8B98AB] border-transparent hover:text-[#E6ECF5]'
          }`}
        >
          YAML Editor
        </button>
        <button
          type="button"
          onClick={() => onNavigate('faq')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] rounded-sm ${
            activePage === 'faq'
              ? 'text-[#E6ECF5] border-[#3B9EEB]'
              : 'text-[#8B98AB] border-transparent hover:text-[#E6ECF5]'
          }`}
        >
          Guide & FAQ
        </button>
        {safeSheetUrl && (
          <a
            href={safeSheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="py-1 text-[#8B98AB] hover:text-[#E6ECF5] border-b-2 border-transparent hover:border-[#323E4F] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] rounded-sm"
          >
            Sheet Source
          </a>
        )}
      </nav>

      {/* Zone 3: Single Primary Action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold text-white bg-[#3B9EEB] hover:bg-[#54AEF3] disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9EEB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#151A22]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Syncing' : 'Sync Sheet'}</span>
        </button>
      </div>
    </header>
  );
}
