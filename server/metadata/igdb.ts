// IGDB v4 lookups via Twitch client-credentials OAuth, throttled to < 4 req/s.
import type { GameMetadata } from '../../src/types.ts';
import { sanitizeExternalUrl } from '../lib/text.ts';
import { cleanTitleForSearch, getSearchCandidates, scoreTitleMatch } from '../lib/titles.ts';

export function isIgdbConfigured(): boolean {
  return Boolean(process.env.TWITCH_CLIENT_ID?.trim() && process.env.TWITCH_CLIENT_SECRET?.trim());
}

let twitchTokenCache: { token: string; expiresAt: number } | null = null;

async function getTwitchToken(): Promise<string | null> {
  const clientId = process.env.TWITCH_CLIENT_ID?.trim();
  const clientSecret = process.env.TWITCH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  if (twitchTokenCache && Date.now() < twitchTokenCache.expiresAt) {
    return twitchTokenCache.token;
  }

  try {
    const tokenUrl = new URL('https://id.twitch.tv/oauth2/token');
    tokenUrl.searchParams.set('client_id', clientId);
    tokenUrl.searchParams.set('client_secret', clientSecret);
    tokenUrl.searchParams.set('grant_type', 'client_credentials');

    const res = await fetch(tokenUrl.toString(), { method: 'POST', signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    const expiresInMs = Math.max(((data.expires_in || 3600) - 120) * 1000, 60_000);
    twitchTokenCache = { token: data.access_token, expiresAt: Date.now() + expiresInMs };
    return twitchTokenCache.token;
  } catch {
    return null;
  }
}

let igdbLastCall = 0;
let igdbChain: Promise<void> = Promise.resolve();

function scheduleIgdb<T>(fn: () => Promise<T>): Promise<T> {
  let resolveOut!: (v: T) => void;
  let rejectOut!: (e: unknown) => void;
  const out = new Promise<T>((res, rej) => {
    resolveOut = res;
    rejectOut = rej;
  });

  igdbChain = igdbChain.then(async () => {
    const wait = Math.max(0, 260 - (Date.now() - igdbLastCall));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    igdbLastCall = Date.now();
    try {
      resolveOut(await fn());
    } catch (err) {
      rejectOut(err);
    }
  });

  return out;
}

interface IgdbGameResult {
  name?: string;
  summary?: string;
  first_release_date?: number;
  url?: string;
  cover?: { image_id?: string };
  screenshots?: { image_id?: string }[];
  genres?: { name?: string }[];
  platforms?: { name?: string }[];
}

export async function queryIgdb(id: string, rawTitle: string): Promise<GameMetadata | null> {
  const token = await getTwitchToken();
  const clientId = process.env.TWITCH_CLIENT_ID?.trim();
  if (!token || !clientId) return null;

  const fullCleaned = cleanTitleForSearch(rawTitle) || rawTitle;
  for (const title of getSearchCandidates(rawTitle)) {
    const escaped = title.replace(/["\\]/g, '').trim();
    if (!escaped) continue;

    const hit = await scheduleIgdb(async (): Promise<GameMetadata | null> => {
      const body =
        `search "${escaped}"; ` +
        `fields name,summary,first_release_date,url,cover.image_id,screenshots.image_id,genres.name,platforms.name; ` +
        `limit 6;`;

      const res = await fetch('https://api.igdb.com/v4/games', {
        method: 'POST',
        headers: {
          'Client-ID': clientId,
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'text/plain',
        },
        body,
        signal: AbortSignal.timeout(8000),
      });

      if (res.status === 401) {
        twitchTokenCache = null;
        return null;
      }
      if (!res.ok) return null;

      const results = (await res.json()) as IgdbGameResult[];
      if (!Array.isArray(results) || results.length === 0) return null;

      let best: IgdbGameResult | null = null;
      let bestScore = 0;
      for (const item of results) {
        if (!item.name) continue;
        let score = scoreTitleMatch(fullCleaned, item.name);
        if (item.cover?.image_id) score += 0.06;
        if (score > bestScore) {
          bestScore = score;
          best = item;
        }
      }

      if (!best || bestScore < 0.65) return null;

      const coverId = best.cover?.image_id;
      const shotId = best.screenshots?.[0]?.image_id;
      const releaseYear = best.first_release_date
        ? new Date(best.first_release_date * 1000).getUTCFullYear()
        : undefined;

      return {
        id,
        source: 'igdb',
        matchedTitle: best.name,
        coverUrl: coverId ? `https://images.igdb.com/igdb/image/upload/t_cover_big_2x/${coverId}.jpg` : undefined,
        coverFallbackUrl: coverId ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${coverId}.jpg` : undefined,
        bannerUrl: shotId ? `https://images.igdb.com/igdb/image/upload/t_1080p/${shotId}.jpg` : undefined,
        summary: best.summary,
        genres: best.genres?.map((g) => g.name).filter((n): n is string => Boolean(n)).slice(0, 4),
        platforms: best.platforms?.map((p) => p.name).filter((n): n is string => Boolean(n)).slice(0, 5),
        releaseYear,
        externalUrl: best.url ? sanitizeExternalUrl(best.url) || undefined : undefined,
        fetchedAt: Date.now(),
      };
    });

    if (hit) return hit;
  }
  return null;
}
