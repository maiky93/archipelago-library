// Google Sheet fetching & parsing (CSV export for values + htmlview for hyperlinks).
import type { CatalogResponse, GameLink, GameRecord, SheetTabInfo } from '../../src/types.ts';
import { DEFAULT_PLAYABLE_GID, SHEET_ID, USER_AGENT } from '../config.ts';
import { sanitizeExternalUrl, stripTags, unescapeJsString } from '../lib/text.ts';
import { cleanTitleForSearch, slugify } from '../lib/titles.ts';
import { isIgdbConfigured } from '../metadata/igdb.ts';
import { applyAndRecordHistory } from './history.ts';

export function sheetEditUrl(gid: string): string {
  return `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=${gid}#gid=${gid}`;
}

export function parseCsv(csvText: string): string[][] {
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

function extractHtmlLinksByTitle(html: string): Map<string, HtmlRowLinks> {
  const byTitle = new Map<string, HtmlRowLinks>();

  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  let htmlCols: { game: number; downloads: number; guides: number; support: number } | null = null;

  while ((trMatch = trRegex.exec(html)) !== null) {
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
  }

  return byTitle;
}

async function discoverTabs(): Promise<SheetTabInfo[]> {
  try {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/htmlview`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const tabs: SheetTabInfo[] = [];
    const regex = /items\.push\(\{name:\s*"([^"]+)"[^}]*?gid:\s*"(\d+)"/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      tabs.push({ name: unescapeJsString(match[1]), gid: match[2] });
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

export async function fetchCatalogLive(forceSnapshotLabel?: string): Promise<CatalogResponse> {
  const tabs = await discoverTabs();
  const playableTab =
    tabs.find((t) => /playable\s*worlds/i.test(t.name)) ||
    tabs.find((t) => /worlds|games/i.test(t.name) && !/welcome|form|tool/i.test(t.name));
  const gid = playableTab?.gid || DEFAULT_PLAYABLE_GID;

  const csvUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${gid}`;
  const htmlUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/htmlview/sheet?headers=false&gid=${gid}`;

  const [csvRes, htmlRes] = await Promise.all([
    fetch(csvUrl, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15000) }),
    fetch(htmlUrl, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20000) }).catch(
      () => null
    ),
  ]);

  if (!csvRes.ok) {
    throw new Error(`Google Sheet CSV export failed with status ${csvRes.status}`);
  }

  const rows = parseCsv(await csvRes.text());

  const headerIdx = rows.findIndex((r) => r.some((c) => c.trim().toLowerCase() === 'game'));
  if (headerIdx === -1) {
    throw new Error('Could not locate "Game" column header in the spreadsheet.');
  }

  const headers = rows[headerIdx].map((h) => h.trim().toLowerCase());
  const findCol = (patterns: RegExp[]): number => headers.findIndex((h) => patterns.some((p) => p.test(h)));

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

  let htmlLinks: Map<string, HtmlRowLinks> | null = null;
  if (htmlRes && htmlRes.ok) {
    try {
      htmlLinks = extractHtmlLinksByTitle(await htmlRes.text());
    } catch {
      htmlLinks = null;
    }
  }

  const cell = (r: string[], idx: number) => (idx >= 0 ? r[idx] || '' : '');

  const usedIds = new Map<string, number>();
  const rawGames: GameRecord[] = [];
  const counts = {
    total: 0,
    adult: 0,
    stability: {} as Record<string, number>,
    prStatus: {} as Record<string, number>,
    disclosure: {} as Record<string, number>,
  };

  for (const r of rows.slice(headerIdx + 1)) {
    const title = cell(r, colMap.game).trim();
    if (!title) continue;

    const baseId = slugify(title);
    const seenCount = usedIds.get(baseId) || 0;
    usedIds.set(baseId, seenCount + 1);
    const id = seenCount === 0 ? baseId : `${baseId}-${seenCount + 1}`;

    const stability = normalizeStability(cell(r, colMap.stability));
    const prStatus = normalizePrStatus(cell(r, colMap.prStatus));
    const adultRaw = cell(r, colMap.adult).trim().toLowerCase();
    const isAdult = adultRaw === 'true' || adultRaw === 'yes' || adultRaw === '1' || adultRaw === '✓';
    const disclosure = normalizeDisclosure(cell(r, colMap.disclosure));
    const notes = cell(r, colMap.notes).trim();

    const titleKey = title.toLowerCase().replace(/\s+/g, ' ').trim();
    const links = htmlLinks?.get(titleKey) || null;

    rawGames.push({
      id,
      title,
      searchTitle: cleanTitleForSearch(title) || title,
      stability,
      prStatus,
      isAdult,
      disclosure,
      notes,
      downloads: links?.downloads || [],
      setupGuides: links?.setupGuides || [],
      support: links?.support || [],
      rawDownloadsText: cell(r, colMap.downloads).trim(),
      rawGuidesText: cell(r, colMap.guides).trim(),
      rawSupportText: cell(r, colMap.support).trim(),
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
    sheetUrl: sheetEditUrl(gid),
    syncedAt: new Date().toISOString(),
    stale: false,
    igdbConfigured: isIgdbConfigured(),
    snapshotInfo,
    counts,
  };
}
