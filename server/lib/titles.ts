// Title normalization & similarity scoring used for slugs and artwork matching.

export function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'game';
}

export function cleanTitleForSearch(title: string): string {
  return title
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\b(?:APWorld|Randomizer)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getSearchCandidates(rawTitle: string): string[] {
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

export function scoreTitleMatch(query: string, candidate: string): number {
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
