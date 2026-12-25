import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  CatalogResponse,
  ChangeType,
  GameLink,
  GameMetadata,
  GameRecord,
  SheetTabInfo,
  SnapshotInfo,
  SnapshotSummary,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_SHEET_ID = '1iuzDTOAvdoNe8Ne8i461qGNucg5OuEoF-Ikqs8aUQZw';
const rawSheetId = (process.env.ARCHIPELAGO_SHEET_ID || DEFAULT_SHEET_ID).trim();
const SHEET_ID = /^[a-zA-Z0-9_-]{20,64}$/.test(rawSheetId) ? rawSheetId : DEFAULT_SHEET_ID;
const DEFAULT_PLAYABLE_GID = '58422002';
const CATALOG_TTL_MS = 10 * 60 * 1000; // 10 min
const META_HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const META_MISS_TTL_MS = 12 * 60 * 60 * 1000; // 12 h
const MAX_BATCH_SIZE = 24;

// Confined server-side data directory for saved snapshots & cached cover metadata
const DATA_DIR = path.resolve(__dirname, 'data');
function resolveDataFile(filename: string): string {
  const safeBase = path.basename(filename);
  const resolved = path.resolve(DATA_DIR, safeBase);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data file path.');
  }
  return resolved;
}

const HISTORY_FILE = resolveDataFile('catalog-history.json');
const META_CACHE_FILE = resolveDataFile('metadata-cache.json');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// ---------------------------------------------------------------------------
// Security & URL helpers
// ---------------------------------------------------------------------------

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
}

function isPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = lower.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function sanitizeExternalUrl(raw: string): string | null {
  if (!raw) return null;
  let candidate = decodeHtmlEntities(raw).trim();
  try {
    const parsed = new URL(candidate);
    if (
      (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') &&
      parsed.pathname === '/url'
    ) {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (target) {
        candidate = target.trim();
      }
    }
    const finalUrl = new URL(candidate);
    if (finalUrl.protocol !== 'https:' && finalUrl.protocol !== 'http:') return null;
    if (isPrivateHost(finalUrl.hostname)) return null;
    return finalUrl.toString();
  } catch {
    return null;
  }
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

// ---------------------------------------------------------------------------
// Title normalization & similarity scoring
// ---------------------------------------------------------------------------

function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'game';
}

function cleanTitleForSearch(title: string): string {
  return title
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\b(?:APWorld|Randomizer)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSearchCandidates(rawTitle: string): string[] {
  const cleaned = cleanTitleForSearch(rawTitle) || rawTitle;
  const candidates: string[] = [cleaned];

  if (cleaned.includes(':')) {
    const beforeColon = cleaned.split(':')[0].trim();
    const afterColon = cleaned.split(':').slice(1).join(':').trim();
    if (beforeColon.length >= 4 && !candidates.includes(beforeColon)) {
      candidates.push(beforeColon);
    }
    if (afterColon.length >= 5 && !candidates.includes(afterColon)) {
      candidates.push(afterColon);
    }
  }
  if (cleaned.includes(' - ')) {
    const beforeDash = cleaned.split(' - ')[0].trim();
    if (beforeDash.length >= 4 && !candidates.includes(beforeDash)) {
      candidates.push(beforeDash);
    }
  }
  return candidates.slice(0, 2);
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(?:the|a|an|of|and|edition|definitive|remastered|remake|hd|goty|game of the year)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTitleMatch(query: string, candidate: string): number {
  const qNorm = normalizeForMatch(query);
  const cNorm = normalizeForMatch(candidate);
  if (!qNorm || !cNorm) return 0;
  if (qNorm === cNorm) return 1.0;

  const badSuffix =
    /\b(?:soundtrack|ost|artbook|art book|demo|playtest|prologue|dlc|season pass|expansion|patch|server|dedicated server|sdk|editor|wallpaper|trailer)\b/i;
  if (badSuffix.test(candidate) && !badSuffix.test(query)) return 0;

  const qTokens = new Set(qNorm.split(' ').filter(Boolean));
  const cTokens = new Set(cNorm.split(' ').filter(Boolean));
  let overlap = 0;
  for (const tok of qTokens) {
    if (cTokens.has(tok)) overlap++;
  }
  const precision = overlap / Math.max(cTokens.size, 1);
  const recall = overlap / Math.max(qTokens.size, 1);
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  if (cNorm.startsWith(qNorm) || qNorm.startsWith(cNorm)) {
    return Math.max(f1, 0.72);
  }
  return f1;
}

// ---------------------------------------------------------------------------
// Persistent Catalog History & Snapshot Diffing
// ---------------------------------------------------------------------------

interface StoredGameFingerprint {
  title: string;
  firstSeenAt: string;
  lastUpdatedAt: string;
  hash: string;
  fields: Record<string, string>;
  changeType: ChangeType;
  changedFields: string[];
}

interface StoredCatalogHistory {
  baselineDate: string;
  games: Record<string, StoredGameFingerprint>;
  snapshots: SnapshotSummary[];
  lastSavedGames?: GameRecord[];
}

function computeFieldsMap(g: GameRecord): Record<string, string> {
  return {
    Stability: g.stability,
    'PR Status': g.prStatus,
    '18+ / Unrated': g.isAdult ? 'Yes' : 'No',
    'AI Disclosure': g.disclosure,
    Notes: g.notes,
    Downloads: g.downloads.map((d) => `${d.label}|${d.url}`).join(';'),
    'Setup Guides': g.setupGuides.map((d) => `${d.label}|${d.url}`).join(';'),
    Support: g.support.map((d) => `${d.label}|${d.url}`).join(';'),
  };
}

function hashFields(fields: Record<string, string>): string {
  return crypto.createHash('sha1').update(JSON.stringify(fields)).digest('hex').slice(0, 16);
}

let historyCache: StoredCatalogHistory | null = null;

function loadHistory(): StoredCatalogHistory | null {
  if (historyCache) return historyCache;
  try {
    if (!fs.existsSync(HISTORY_FILE)) return null;
    const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredCatalogHistory;
    if (parsed && typeof parsed === 'object' && parsed.games && parsed.baselineDate) {
      historyCache = parsed;
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function saveHistory(history: StoredCatalogHistory): void {
  historyCache = history;
  try {
    ensureDataDir();
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history), 'utf8');
  } catch {
    // Non-fatal if disk is read-only
  }
}

function applyAndRecordHistory(
  rawGames: GameRecord[],
  forceSnapshotLabel?: string
): { games: GameRecord[]; snapshotInfo: SnapshotInfo } {
  const now = new Date().toISOString();
  const existing = loadHistory();

  const isFirstBaseline = !existing || Object.keys(existing.games).length === 0;
  const baselineDate = isFirstBaseline ? now : existing.baselineDate;
  const nextGamesMap: Record<string, StoredGameFingerprint> = existing
    ? { ...existing.games }
    : {};

  let addedNow = 0;
  let updatedNow = 0;

  const enrichedGames: GameRecord[] = rawGames.map((g) => {
    const fields = computeFieldsMap(g);
    const hash = hashFields(fields);
    const prev = existing?.games[g.id];

    if (isFirstBaseline) {
      nextGamesMap[g.id] = {
        title: g.title,
        firstSeenAt: now,
        lastUpdatedAt: now,
        hash,
        fields,
        changeType: 'baseline',
        changedFields: [],
      };
      return {
        ...g,
        firstSeenAt: now,
        lastUpdatedAt: now,
        changeType: 'baseline',
        changedFields: [],
      };
    }

    if (!prev) {
      addedNow++;
      nextGamesMap[g.id] = {
        title: g.title,
        firstSeenAt: now,
        lastUpdatedAt: now,
        hash,
        fields,
        changeType: 'added',
        changedFields: [],
      };
      return {
        ...g,
        firstSeenAt: now,
        lastUpdatedAt: now,
        changeType: 'added',
        changedFields: [],
      };
    }

    if (prev.hash !== hash) {
      updatedNow++;
      const changedFields = Object.keys(fields).filter((k) => fields[k] !== prev.fields?.[k]);
      nextGamesMap[g.id] = {
        title: g.title,
        firstSeenAt: prev.firstSeenAt,
        lastUpdatedAt: now,
        hash,
        fields,
        changeType: 'updated',
        changedFields,
      };
      return {
        ...g,
        firstSeenAt: prev.firstSeenAt,
        lastUpdatedAt: now,
        changeType: 'updated',
        changedFields,
      };
    }

    // Unchanged since previous sync — retain original change metadata
    return {
      ...g,
      firstSeenAt: prev.firstSeenAt,
      lastUpdatedAt: prev.lastUpdatedAt,
      changeType: prev.changeType,
      changedFields: prev.changedFields,
    };
  });

  const snapshots: SnapshotSummary[] = existing?.snapshots ? [...existing.snapshots] : [];
  if (isFirstBaseline || addedNow > 0 || updatedNow > 0 || forceSnapshotLabel) {
    snapshots.unshift({
      savedAt: now,
      total: enrichedGames.length,
      added: isFirstBaseline ? 0 : addedNow,
      updated: isFirstBaseline ? 0 : updatedNow,
      label: forceSnapshotLabel || (isFirstBaseline ? 'Initial Baseline' : undefined),
    });
  }
  const cappedSnapshots = snapshots.slice(0, 50);

  if (isFirstBaseline || addedNow > 0 || updatedNow > 0 || forceSnapshotLabel) {
    saveHistory({
      baselineDate,
      games: nextGamesMap,
      snapshots: cappedSnapshots,
      lastSavedGames: enrichedGames,
    });
  }

  let addedSinceBaseline = 0;
  let updatedSinceBaseline = 0;
  for (const g of enrichedGames) {
    if (g.changeType === 'added') addedSinceBaseline++;
    else if (g.changeType === 'updated') updatedSinceBaseline++;
  }

  const snapshotInfo: SnapshotInfo = {
    baselineDate,
    lastSnapshotDate: cappedSnapshots[0]?.savedAt || now,
    snapshotCount: cappedSnapshots.length,
    addedSinceBaseline,
    updatedSinceBaseline,
    recentSnapshots: cappedSnapshots.slice(0, 10),
  };

  return { games: enrichedGames, snapshotInfo };
}

// ---------------------------------------------------------------------------
// Google Sheet fetching & parsing (CSV + HTML hyperlinks)
// ---------------------------------------------------------------------------

function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
        if (ch === '\r') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (ch !== '\r') {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function extractLinksFromCellHtml(cellHtml: string): GameLink[] {
  const links: GameLink[] = [];
  const seen = new Set<string>();
  const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(cellHtml)) !== null) {
    const url = sanitizeExternalUrl(match[1]);
    if (!url || seen.has(url)) continue;
    const label = stripTags(match[2]) || 'Link';
    seen.add(url);
    links.push({ label, url });
  }
  return links;
}

interface HtmlRowLinks {
  downloads: GameLink[];
  setupGuides: GameLink[];
  support: GameLink[];
}

function extractHtmlLinksByTitle(
  html: string
): { byTitle: Map<string, HtmlRowLinks>; ordered: { title: string; links: HtmlRowLinks }[] } {
  const byTitle = new Map<string, HtmlRowLinks>();
  const ordered: { title: string; links: HtmlRowLinks }[] = [];

  const body = html;
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  let htmlCols: { game: number; downloads: number; guides: number; support: number } | null = null;

  while ((trMatch = trRegex.exec(body)) !== null) {
    const rowHtml = trMatch[1];
    const cells: string[] = [];
    const tdRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRegex.exec(rowHtml)) !== null) {
      cells.push(tdMatch[1]);
    }
    if (cells.length === 0) continue;

    if (!htmlCols) {
      const textCells = cells.map((c) => stripTags(c).toLowerCase());
      const gameIdx = textCells.findIndex((t) => t === 'game');
      if (gameIdx >= 0) {
        htmlCols = {
          game: gameIdx,
          downloads: textCells.findIndex((t) => /links?\s*&?\s*downloads?|download|apworld/.test(t)),
          guides: textCells.findIndex((t) => /setup|guide/.test(t)),
          support: textCells.findIndex((t) => /support|discord|thread/.test(t)),
        };
      }
      continue;
    }

    const titleText = stripTags(cells[htmlCols.game] || '');
    if (!titleText) continue;

    const rowLinks: HtmlRowLinks = {
      downloads: htmlCols.downloads >= 0 ? extractLinksFromCellHtml(cells[htmlCols.downloads] || '') : [],
      setupGuides: htmlCols.guides >= 0 ? extractLinksFromCellHtml(cells[htmlCols.guides] || '') : [],
      support: htmlCols.support >= 0 ? extractLinksFromCellHtml(cells[htmlCols.support] || '') : [],
    };
    const key = titleText.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!byTitle.has(key)) {
      byTitle.set(key, rowLinks);
    }
    ordered.push({ title: titleText, links: rowLinks });
  }

  return { byTitle, ordered };
}

function unescapeJsString(str: string): string {
  return str
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

async function discoverTabs(): Promise<SheetTabInfo[]> {
  try {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/htmlview`, {
      headers: { 'User-Agent': 'ArchipelagoLibrary/1.0' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const tabs: SheetTabInfo[] = [];
    const regex = /items\.push\(\{name:\s*"([^"]+)"[^}]*?gid:\s*"(\d+)"/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      tabs.push({
        name: unescapeJsString(match[1]),
        gid: match[2],
      });
    }
    return tabs;
  } catch {
    return [];
  }
}

function normalizeStability(raw: string): string {
  const val = raw.trim();
  if (!val) return 'Unstable';
  const low = val.toLowerCase();
  if (low === 'stable') return 'Stable';
  if (low === 'unstable') return 'Unstable';
  if (low.includes('broken')) return 'Broken on Main';
  return val;
}

function normalizePrStatus(raw: string): string {
  const val = raw.trim();
  if (!val || val === '-' || val === '--' || val === '—') return '--';
  const low = val.toLowerCase();
  if (low === 'core') return 'Core';
  if (low === 'merged') return 'Merged';
  if (low.includes('review')) return 'In Review';
  if (low.includes('not pr')) return 'Not PRing';
  return val;
}

function normalizeDisclosure(raw: string): string {
  const val = raw.trim();
  if (!val) return 'Unknown';
  const low = val.toLowerCase();
  if (low === 'unknown') return 'Unknown';
  if (low === 'none') return 'None';
  if (low === 'consulted') return 'Consulted';
  if (low === 'minimal') return 'Minimal';
  if (low === 'moderate') return 'Moderate';
  if (low === 'extensive') return 'Extensive';
  return val;
}

let catalogCache: { data: CatalogResponse; expiresAt: number } | null = null;
let catalogInFlight: Promise<CatalogResponse> | null = null;

async function fetchCatalogLive(forceSnapshotLabel?: string): Promise<CatalogResponse> {
  const tabs = await discoverTabs();
  const playableTab =
    tabs.find((t) => /playable\s*worlds/i.test(t.name)) ||
    tabs.find((t) => /worlds|games/i.test(t.name) && !/welcome|form|tool/i.test(t.name));
  const gid = playableTab?.gid || DEFAULT_PLAYABLE_GID;

  const csvUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${gid}`;
  const htmlUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/htmlview/sheet?headers=false&gid=${gid}`;

  const [csvRes, htmlRes] = await Promise.all([
    fetch(csvUrl, { headers: { 'User-Agent': 'ArchipelagoLibrary/1.0' }, signal: AbortSignal.timeout(15000) }),
    fetch(htmlUrl, { headers: { 'User-Agent': 'ArchipelagoLibrary/1.0' }, signal: AbortSignal.timeout(20000) }).catch(
      () => null
    ),
  ]);

  if (!csvRes.ok) {
    throw new Error(`Google Sheet CSV export failed with status ${csvRes.status}`);
  }

  const csvText = await csvRes.text();
  const rows = parseCsv(csvText);

  const headerIdx = rows.findIndex((r) =>
    r.some((c) => c.trim().toLowerCase() === 'game')
  );
  if (headerIdx === -1) {
    throw new Error('Could not locate "Game" column header in the spreadsheet.');
  }

  const headers = rows[headerIdx].map((h) => h.trim().toLowerCase());
  const findCol = (patterns: RegExp[]): number =>
    headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const colMap = {
    game: findCol([/^game$/i, /title/i, /name/i]),
    stability: findCol([/stability/i, /status/i]),
    prStatus: findCol([/^pr\s*status/i, /\bpr\b/i]),
    adult: findCol([/18\+/, /unrated/i, /after\s*dark/i, /nsfw/i]),
    downloads: findCol([/links?\s*&?\s*downloads?/i, /download/i, /apworld/i]),
    guides: findCol([/setup/i, /guide/i]),
    support: findCol([/support/i, /discord/i, /thread/i]),
    disclosure: findCol([/disclosure/i, /\bai\b/i]),
    notes: findCol([/notes?/i, /comment/i]),
  };

  if (colMap.game < 0) colMap.game = 0;

  let htmlLinkData: ReturnType<typeof extractHtmlLinksByTitle> | null = null;
  if (htmlRes && htmlRes.ok) {
    try {
      const htmlText = await htmlRes.text();
      htmlLinkData = extractHtmlLinksByTitle(htmlText);
    } catch {
      htmlLinkData = null;
    }
  }

  const usedIds = new Map<string, number>();
  const rawGames: GameRecord[] = [];
  const counts = {
    total: 0,
    adult: 0,
    stability: {} as Record<string, number>,
    prStatus: {} as Record<string, number>,
    disclosure: {} as Record<string, number>,
  };

  const dataRows = rows.slice(headerIdx + 1);
  for (let i = 0; i < dataRows.length; i++) {
    const r = dataRows[i];
    const title = (r[colMap.game] || '').trim();
    if (!title) continue;

    const baseId = slugify(title);
    const seenCount = usedIds.get(baseId) || 0;
    usedIds.set(baseId, seenCount + 1);
    const id = seenCount === 0 ? baseId : `${baseId}-${seenCount + 1}`;

    const stability = normalizeStability(colMap.stability >= 0 ? r[colMap.stability] || '' : '');
    const prStatus = normalizePrStatus(colMap.prStatus >= 0 ? r[colMap.prStatus] || '' : '');
    const adultRaw = (colMap.adult >= 0 ? r[colMap.adult] || '' : '').trim().toLowerCase();
    const isAdult = adultRaw === 'true' || adultRaw === 'yes' || adultRaw === '1' || adultRaw === '✓';
    const disclosure = normalizeDisclosure(colMap.disclosure >= 0 ? r[colMap.disclosure] || '' : '');
    const notes = (colMap.notes >= 0 ? r[colMap.notes] || '' : '').trim();

    const rawDownloadsText = (colMap.downloads >= 0 ? r[colMap.downloads] || '' : '').trim();
    const rawGuidesText = (colMap.guides >= 0 ? r[colMap.guides] || '' : '').trim();
    const rawSupportText = (colMap.support >= 0 ? r[colMap.support] || '' : '').trim();

    const titleKey = title.toLowerCase().replace(/\s+/g, ' ').trim();
    const htmlLinks = htmlLinkData?.byTitle.get(titleKey) || null;

    rawGames.push({
      id,
      title,
      searchTitle: cleanTitleForSearch(title) || title,
      stability,
      prStatus,
      isAdult,
      disclosure,
      notes,
      downloads: htmlLinks?.downloads || [],
      setupGuides: htmlLinks?.setupGuides || [],
      support: htmlLinks?.support || [],
      rawDownloadsText,
      rawGuidesText,
      rawSupportText,
    });

    counts.total++;
    if (isAdult) counts.adult++;
    counts.stability[stability] = (counts.stability[stability] || 0) + 1;
    counts.prStatus[prStatus] = (counts.prStatus[prStatus] || 0) + 1;
    counts.disclosure[disclosure] = (counts.disclosure[disclosure] || 0) + 1;
  }

  const { games, snapshotInfo } = applyAndRecordHistory(rawGames, forceSnapshotLabel);

  return {
    games,
    tabs: tabs.length ? tabs : [{ name: 'Playable Worlds', gid }],
    sheetUrl: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=${gid}#gid=${gid}`,
    syncedAt: new Date().toISOString(),
    stale: false,
    igdbConfigured: isIgdbConfigured(),
    snapshotInfo,
    counts,
  };
}

// ---------------------------------------------------------------------------
// IGDB v4 (Twitch OAuth) + Steam Store Search fallback + Persistent Cache
// ---------------------------------------------------------------------------

function isIgdbConfigured(): boolean {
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

    const res = await fetch(tokenUrl.toString(), {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    const expiresInMs = Math.max(((data.expires_in || 3600) - 120) * 1000, 60_000);
    twitchTokenCache = {
      token: data.access_token,
      expiresAt: Date.now() + expiresInMs,
    };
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

async function queryIgdb(id: string, rawTitle: string): Promise<GameMetadata | null> {
  const token = await getTwitchToken();
  const clientId = process.env.TWITCH_CLIENT_ID?.trim();
  if (!token || !clientId) return null;

  const fullCleaned = cleanTitleForSearch(rawTitle) || rawTitle;
  const candidates = getSearchCandidates(rawTitle);
  for (const title of candidates) {
    const escaped = title.replace(/["\\]/g, '').trim();
    if (!escaped) continue;

    const hit = await scheduleIgdb(async () => {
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
        source: 'igdb' as const,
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

// Gentle concurrency limiter for Steam Store fallback (3 concurrent max)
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

async function querySteam(id: string, rawTitle: string): Promise<GameMetadata | null> {
  const fullCleaned = cleanTitleForSearch(rawTitle) || rawTitle;
  const candidates = getSearchCandidates(rawTitle);

  for (const term of candidates) {
    const matched = await withSteamSlot(async () => {
      const searchUrl = new URL('https://store.steampowered.com/api/storesearch/');
      searchUrl.searchParams.set('term', term);
      searchUrl.searchParams.set('l', 'english');
      searchUrl.searchParams.set('cc', 'US');

      const res = await fetch(searchUrl.toString(), {
        headers: { 'User-Agent': 'ArchipelagoLibrary/1.0' },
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

      if (!best || bestScore < 0.72) return null;
      return best;
    });

    if (!matched) continue;

    const appId = matched.id;
    let summary: string | undefined;
    let genres: string[] | undefined;
    let releaseYear: number | undefined;

    // Fetch Steam details best-effort with tight timeout
    try {
      const detRes = await fetch(
        `https://store.steampowered.com/api/appdetails?appids=${appId}&l=english&cc=US`,
        {
          headers: { 'User-Agent': 'ArchipelagoLibrary/1.0' },
          signal: AbortSignal.timeout(3500),
        }
      );
      if (detRes.ok) {
        const detJson = (await detRes.json()) as Record<
          string,
          {
            success?: boolean;
            data?: {
              short_description?: string;
              genres?: { description?: string }[];
              release_date?: { date?: string };
            };
          }
        >;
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

const metadataCache = new Map<string, { data: GameMetadata; expiresAt: number }>();
const metadataInFlight = new Map<string, Promise<GameMetadata>>();
let metaPersistTimer: ReturnType<typeof setTimeout> | null = null;

function loadMetadataCache(): void {
  try {
    if (!fs.existsSync(META_CACHE_FILE)) return;
    const raw = fs.readFileSync(META_CACHE_FILE, 'utf8');
    const entries = JSON.parse(raw) as [string, { data: GameMetadata; expiresAt: number }][];
    if (!Array.isArray(entries)) return;
    const now = Date.now();
    for (const [k, v] of entries) {
      if (v && v.expiresAt > now && v.data) {
        metadataCache.set(k, v);
      }
    }
  } catch {
    // Ignore corrupt cache file
  }
}

function schedulePersistMetadataCache(): void {
  if (metaPersistTimer) return;
  metaPersistTimer = setTimeout(() => {
    metaPersistTimer = null;
    try {
      ensureDataDir();
      const now = Date.now();
      const valid = [...metadataCache.entries()].filter(([, v]) => v.expiresAt > now);
      fs.writeFileSync(META_CACHE_FILE, JSON.stringify(valid), 'utf8');
    } catch {
      // Non-fatal
    }
  }, 2500);
}

loadMetadataCache();

async function resolveMetadata(id: string, rawTitle: string): Promise<GameMetadata> {
  const cached = metadataCache.get(id);
  if (cached && Date.now() < cached.expiresAt) {
    // If IGDB just became configured and previous entry was a miss, allow re-checking
    if (!(isIgdbConfigured() && cached.data.source === 'none')) {
      return cached.data;
    }
  }

  const existing = metadataInFlight.get(id);
  if (existing) return existing;

  const task = (async (): Promise<GameMetadata> => {
    try {
      let result: GameMetadata | null = null;
      if (isIgdbConfigured()) {
        result = await queryIgdb(id, rawTitle);
      }
      if (!result) {
        result = await querySteam(id, rawTitle);
      }
      if (result) {
        metadataCache.set(id, { data: result, expiresAt: Date.now() + META_HIT_TTL_MS });
        schedulePersistMetadataCache();
        return result;
      }
    } catch {
      // Fall through to cached miss
    }
    const miss: GameMetadata = { id, source: 'none', fetchedAt: Date.now() };
    metadataCache.set(id, { data: miss, expiresAt: Date.now() + META_MISS_TTL_MS });
    schedulePersistMetadataCache();
    return miss;
  })().finally(() => {
    metadataInFlight.delete(id);
  });

  metadataInFlight.set(id, task);
  return task;
}

// ---------------------------------------------------------------------------
// Express app & API routes
// ---------------------------------------------------------------------------

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const history = loadHistory();
    res.json({
      ok: true,
      igdbConfigured: isIgdbConfigured(),
      hasSnapshot: Boolean(history),
      baselineDate: history?.baselineDate || null,
    });
  });

  app.get('/api/catalog', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === 'true';

    if (!forceRefresh && catalogCache && Date.now() < catalogCache.expiresAt) {
      return res.json(catalogCache.data);
    }

    try {
      if (!catalogInFlight) {
        catalogInFlight = fetchCatalogLive().finally(() => {
          catalogInFlight = null;
        });
      }
      const data = await catalogInFlight;
      catalogCache = { data, expiresAt: Date.now() + CATALOG_TTL_MS };
      return res.json(data);
    } catch (err) {
      if (catalogCache) {
        return res.json({ ...catalogCache.data, stale: true });
      }
      const history = loadHistory();
      if (history?.lastSavedGames?.length) {
        return res.json({
          games: history.lastSavedGames,
          tabs: [{ name: 'Playable Worlds', gid: DEFAULT_PLAYABLE_GID }],
          sheetUrl: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=${DEFAULT_PLAYABLE_GID}#gid=${DEFAULT_PLAYABLE_GID}`,
          syncedAt: history.snapshots[0]?.savedAt || history.baselineDate,
          stale: true,
          igdbConfigured: isIgdbConfigured(),
          snapshotInfo: {
            baselineDate: history.baselineDate,
            lastSnapshotDate: history.snapshots[0]?.savedAt || history.baselineDate,
            snapshotCount: history.snapshots.length,
            addedSinceBaseline: history.lastSavedGames.filter((g) => g.changeType === 'added').length,
            updatedSinceBaseline: history.lastSavedGames.filter((g) => g.changeType === 'updated').length,
            recentSnapshots: history.snapshots.slice(0, 10),
          },
          counts: {
            total: history.lastSavedGames.length,
            adult: history.lastSavedGames.filter((g) => g.isAdult).length,
            stability: {},
            prStatus: {},
            disclosure: {},
          },
        });
      }
      const message = err instanceof Error ? err.message : 'Unable to reach Google Sheets.';
      return res.status(502).json({ error: message });
    }
  });

  app.post('/api/catalog/snapshot', async (req: Request, res: Response) => {
    const labelRaw = (req.body as { label?: unknown })?.label;
    const label =
      typeof labelRaw === 'string' && labelRaw.trim()
        ? labelRaw.trim().slice(0, 80)
        : `Snapshot ${new Date().toISOString().slice(0, 10)}`;

    try {
      const data = await fetchCatalogLive(label);
      catalogCache = { data, expiresAt: Date.now() + CATALOG_TTL_MS };
      return res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save snapshot.';
      return res.status(502).json({ error: message });
    }
  });

  app.post('/api/metadata', async (req: Request, res: Response) => {
    const body = req.body as { items?: unknown };
    if (!body || !Array.isArray(body.items)) {
      return res.status(400).json({ error: 'Expected items array.' });
    }

    const sanitized = body.items
      .slice(0, MAX_BATCH_SIZE)
      .filter(
        (entry): entry is { id: string; title: string } =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as { id?: unknown }).id === 'string' &&
          typeof (entry as { title?: unknown }).title === 'string'
      )
      .map((entry) => ({
        id: entry.id.trim().slice(0, 120),
        title: entry.title.trim().slice(0, 160),
      }))
      .filter((entry) => entry.id.length > 0 && entry.title.length > 0);

    const results: Record<string, GameMetadata> = {};
    const settled = await Promise.all(
      sanitized.map((item) => resolveMetadata(item.id, item.title))
    );
    for (const meta of settled) {
      results[meta.id] = meta;
    }

    return res.json({
      results,
      igdbConfigured: isIgdbConfigured(),
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Archipelago Library server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
