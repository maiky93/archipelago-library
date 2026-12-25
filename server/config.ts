import path from 'path';

function envNumber(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

export const PORT = envNumber('PORT', 3000);
export const IS_PROD = process.env.NODE_ENV === 'production';

export const DEFAULT_SHEET_ID = '1iuzDTOAvdoNe8Ne8i461qGNucg5OuEoF-Ikqs8aUQZw';
const rawSheetId = (process.env.ARCHIPELAGO_SHEET_ID || DEFAULT_SHEET_ID).trim();
export const SHEET_ID = /^[a-zA-Z0-9_-]{20,64}$/.test(rawSheetId) ? rawSheetId : DEFAULT_SHEET_ID;
export const DEFAULT_PLAYABLE_GID = '58422002';

export const CATALOG_TTL_MS = 10 * 60 * 1000; // 10 min
export const META_HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const META_MISS_TTL_MS = 12 * 60 * 60 * 1000; // 12 h
export const MAX_BATCH_SIZE = 24;

/** Minimum time between forced (expensive) Google Sheet refreshes / snapshots. */
export const FORCED_REFRESH_COOLDOWN_MS = envNumber('FORCED_REFRESH_COOLDOWN_SECONDS', 60) * 1000;

/**
 * Persistent data directory. Resolved from the working directory (not the module
 * location) so it behaves the same under `tsx` in dev and the bundled server in prod.
 */
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));

/** Built SPA assets served in production. */
export const STATIC_DIR = path.resolve(process.env.STATIC_DIR || path.join(process.cwd(), 'dist'));

/**
 * Express `trust proxy` setting. Defaults to trusting private/loopback hops, which
 * covers Cloudflare Tunnel (cloudflared) and reverse proxies running on the same host
 * or Docker network.
 */
export const TRUST_PROXY = process.env.TRUST_PROXY ?? 'loopback, linklocal, uniquelocal';

export const APP_VERSION = process.env.APP_VERSION || 'dev';

export const USER_AGENT = 'ArchipelagoLibrary/1.0';
