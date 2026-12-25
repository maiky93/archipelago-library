// Key-less Steam Store search fallback for cover art & basic metadata.
import type { GameMetadata } from '../../src/types.ts';
import { USER_AGENT } from '../config.ts';
import { decodeHtmlEntities } from '../lib/text.ts';
import { cleanTitleForSearch, getSearchCandidates, scoreTitleMatch } from '../lib/titles.ts';

// Gentle concurrency limiter (3 concurrent max)
let steamActive = 0;
const steamQueue: (() => void)[] = [];

async function withSteamSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (steamActive >= 3) {
    await new Promise<void>((resolve) => steamQueue.push(resolve));
  }
  steamActive++;
  try {
    return await fn();
  } finally {
    steamActive--;
    const next = steamQueue.shift();
    if (next) next();
  }
}

interface SteamSearchItem {
  id: number;
  name: string;
}

interface SteamAppDetails {
  success?: boolean;
  data?: {
    short_description?: string;
    genres?: { description?: string }[];
    release_date?: { date?: string };
  };
}

export async function querySteam(id: string, rawTitle: string): Promise<GameMetadata | null> {
  const fullCleaned = cleanTitleForSearch(rawTitle) || rawTitle;

  for (const term of getSearchCandidates(rawTitle)) {
    const matched = await withSteamSlot(async () => {
      const searchUrl = new URL('https://store.steampowered.com/api/storesearch/');
      searchUrl.searchParams.set('term', term);
      searchUrl.searchParams.set('l', 'english');
      searchUrl.searchParams.set('cc', 'US');

      const res = await fetch(searchUrl.toString(), {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return null;

      const json = (await res.json()) as { items?: SteamSearchItem[] };
      const items = json.items || [];
      if (!items.length) return null;

      let best: SteamSearchItem | null = null;
      let bestScore = 0;
      for (const item of items) {
        const score = scoreTitleMatch(fullCleaned, item.name);
        if (score > bestScore) {
          bestScore = score;
          best = item;
        }
      }
      return best && bestScore >= 0.72 ? best : null;
    });

    if (!matched) continue;

    const appId = matched.id;
    let summary: string | undefined;
    let genres: string[] | undefined;
    let releaseYear: number | undefined;

    // Fetch Steam details best-effort with tight timeout
    try {
      const detRes = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=english&cc=US`, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(3500),
      });
      if (detRes.ok) {
        const detJson = (await detRes.json()) as Record<string, SteamAppDetails>;
        const d = detJson[String(appId)]?.data;
        if (d) {
          if (d.short_description) {
            summary = decodeHtmlEntities(d.short_description.replace(/<[^>]+>/g, ' ').trim());
          }
          if (d.genres?.length) {
            genres = d.genres.map((g) => g.description).filter((n): n is string => Boolean(n)).slice(0, 4);
          }
          const yearMatch = d.release_date?.date?.match(/\b(19\d{2}|20\d{2})\b/);
          if (yearMatch) releaseYear = Number(yearMatch[1]);
        }
      }
    } catch {
      // Artwork URLs still work without details
    }

    return {
      id,
      source: 'steam',
      matchedTitle: matched.name,
      coverUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`,
      coverFallbackUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`,
      bannerUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`,
      summary,
      genres,
      platforms: ['PC (Steam)'],
      releaseYear,
      externalUrl: `https://store.steampowered.com/app/${appId}/`,
      fetchedAt: Date.now(),
    };
  }

  return null;
}
