interface CoverPalette {
  bg: string;
  accent: string;
  rule: string;
  initial: string;
}

// Restrained cool-slate & muted editorial tones so fallback covers blend cohesively in a dark launcher
const PALETTES: Omit<CoverPalette, 'initial'>[] = [
  { bg: 'linear-gradient(155deg, #1B2838 0%, #101620 100%)', accent: '#62A8E5', rule: 'rgba(98,168,229,0.28)' },
  { bg: 'linear-gradient(155deg, #1C2B2D 0%, #0F171A 100%)', accent: '#5BB0A8', rule: 'rgba(91,176,168,0.26)' },
  { bg: 'linear-gradient(155deg, #252336 0%, #12121D 100%)', accent: '#8E8FE0', rule: 'rgba(142,143,224,0.26)' },
  { bg: 'linear-gradient(155deg, #282430 0%, #141219 100%)', accent: '#B88BC4', rule: 'rgba(184,139,196,0.24)' },
  { bg: 'linear-gradient(155deg, #222933 0%, #12161D 100%)', accent: '#7EA1C4', rule: 'rgba(126,161,196,0.26)' },
  { bg: 'linear-gradient(155deg, #2A2520 0%, #141311 100%)', accent: '#C8A377', rule: 'rgba(200,163,119,0.24)' },
  { bg: 'linear-gradient(155deg, #1E2C24 0%, #0F1713 100%)', accent: '#6FB08B', rule: 'rgba(111,176,139,0.24)' },
  { bg: 'linear-gradient(155deg, #2B2126 0%, #141014 100%)', accent: '#C88090', rule: 'rgba(200,128,144,0.24)' },
];

export function getCoverPalette(title: string): CoverPalette {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  const palette = PALETTES[hash % PALETTES.length];
  const trimmed = title.trim();
  const initial = trimmed ? trimmed[0].toUpperCase() : '?';
  return { ...palette, initial };
}

export function getStabilityTextClass(stability: string): string {
  const low = stability.toLowerCase();
  if (low === 'stable') return 'text-[#34D399]';
  if (low.includes('broken')) return 'text-[#F87171]';
  return 'text-[#F59E0B]';
}

export function getPrStatusTextClass(prStatus: string): string {
  const low = prStatus.toLowerCase();
  if (low === 'core' || low === 'merged') return 'text-[#34D399]';
  if (low.includes('review')) return 'text-[#3B9EEB]';
  if (low.includes('not pr')) return 'text-[#8B98AB]';
  return 'text-[#8B98AB]';
}

export function getDisclosureTextClass(disclosure: string): string {
  const low = disclosure.toLowerCase();
  if (low === 'none') return 'text-[#34D399]';
  if (low === 'extensive') return 'text-[#F59E0B]';
  if (low === 'moderate') return 'text-[#D8A85A]';
  return 'text-[#B4C0D2]';
}

export function safeExternalHref(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return undefined;
  } catch {
    return undefined;
  }
}
