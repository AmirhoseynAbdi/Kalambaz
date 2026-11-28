export interface PersianWordDefinition {
  word: string;
  partOfSpeech: string | null;
  pronunciation: string | null;
  definitions: string[];
  source: 'wiktionary' | 'wikipedia';
  sourceLabel: string;
  sourceUrl: string;
}

const VALID_PERSIAN_WORD_RE = /^[\u0600-\u06FF\u200C]{2,16}$/;

const POS_HEADING_MAP: Array<[RegExp, string]> = [
  [/اسم|نام/i, 'اسم'],
  [/صفت/i, 'صفت'],
  [/مصدر/i, 'مصدر'],
  [/فعل/i, 'فعل'],
  [/قید/i, 'قید'],
  [/حرف اضافه|حرف ربط|حرف/i, 'حرف'],
  [/ضمیر/i, 'ضمیر'],
  [/شبه\s*جمله|صوت/i, 'شبه‌جمله'],
  [/واژه|معنی|معانی/i, 'معنی'],
];

const IGNORED_HEADING_RE =
  /منابع|برگردان|ترجمه|مترادف|هم‌معنی|متضاد|جستارهای وابسته|پیوند به بیرون|مشتقات|واژه‌های مرتبط|ریشه|تلفظ|آوایش|املا|نگارش|یادداشت|پانویس|مثال|کاربرد/i;

/**
 * Strictly validates and normalizes a Persian word for dictionary lookup.
 * Rejects URLs, paths, ASCII/Latin, HTML tags, or excessive lengths.
 */
export function validateDictionaryWord(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip optional harakat
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک');
  if (!VALID_PERSIAN_WORD_RE.test(trimmed)) return null;
  return trimmed;
}

function cleanDefinitionLine(line: string, headword: string): string {
  let cleaned = line
    .replace(/^[\s•·\-*–—۰-۹0-9.)]+/, '')
    .replace(/\u200E|\u200F/g, '') // strip LRM/RLM markers
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // Skip lines that are just the headword repeated (with or without short parenthetical tag)
  const strippedHead = cleaned
    .replace(/\([^)]{1,24}\)/g, '')
    .replace(/[.:،؛!؟]/g, '')
    .trim();
  if (strippedHead === headword || strippedHead.length < 3) {
    return '';
  }

  // Skip pure Latin/ASCII translation lines or truncated grammar tags like "(اِ م"
  if (!/[\u0600-\u06FF]{2,}/.test(cleaned)) return '';
  if (/^\([^)]{1,14}$/.test(cleaned)) return '';

  // Keep definitions crisp and readable inside the modal card
  if (cleaned.length > 220) {
    const cut = cleaned.slice(0, 217);
    const lastPeriod = Math.max(cut.lastIndexOf('۔'), cut.lastIndexOf('.'), cut.lastIndexOf('،'));
    cleaned = lastPeriod > 90 ? `${cut.slice(0, lastPeriod + 1)}` : `${cut.trim()}…`;
  }

  return cleaned;
}

/**
 * Pure parser for Persian Wiktionary plain-text extracts (`action=query&prop=extracts&explaintext=1`).
 */
export function parseWiktionaryExtract(
  extract: string,
  word: string
): PersianWordDefinition | null {
  if (!extract || typeof extract !== 'string') return null;

  const lines = extract.split(/\r?\n/).map((l) => l.trim());

  // Isolate the `== فارسی ==` section when multiple languages exist
  let startIdx = 0;
  let endIdx = lines.length;
  const faStart = lines.findIndex((l) => /^==\s*فارسی\s*==$/.test(l));
  if (faStart !== -1) {
    startIdx = faStart + 1;
    for (let i = startIdx; i < lines.length; i++) {
      if (/^==[^=].*==$/.test(lines[i])) {
        endIdx = i;
        break;
      }
    }
  }

  const sectionLines = lines.slice(startIdx, endIdx);

  let currentHeading = '';
  let partOfSpeech: string | null = null;
  let pronunciation: string | null = null;
  const definitions: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of sectionLines) {
    if (!rawLine) continue;

    const headingMatch = rawLine.match(/^={2,5}\s*(.+?)\s*={2,5}$/);
    if (headingMatch) {
      currentHeading = headingMatch[1].trim();
      if (!partOfSpeech && !IGNORED_HEADING_RE.test(currentHeading)) {
        for (const [regex, label] of POS_HEADING_MAP) {
          if (regex.test(currentHeading)) {
            partOfSpeech = label;
            break;
          }
        }
      }
      continue;
    }

    // Capture pronunciation under آوایش / تلفظ
    if (/آوایش|تلفظ/i.test(currentHeading)) {
      if (!pronunciation && rawLine.length <= 45 && /[\u0600-\u06FF/\[\]]/.test(rawLine)) {
        pronunciation = rawLine.replace(/\u200E|\u200F/g, '').trim();
      }
      continue;
    }

    if (IGNORED_HEADING_RE.test(currentHeading)) {
      continue;
    }

    // Collect definition lines under part-of-speech headings (or unheaded Persian body)
    const isDefinitionSection =
      !currentHeading || POS_HEADING_MAP.some(([regex]) => regex.test(currentHeading));
    if (!isDefinitionSection) continue;

    const cleaned = cleanDefinitionLine(rawLine, word);
    if (!cleaned || seen.has(cleaned)) continue;

    seen.add(cleaned);
    definitions.push(cleaned);
    if (definitions.length >= 3) break;
  }

  if (definitions.length === 0) return null;

  return {
    word,
    partOfSpeech,
    pronunciation,
    definitions,
    source: 'wiktionary',
    sourceLabel: 'ویکی‌واژه فارسی',
    sourceUrl: `https://fa.wiktionary.org/wiki/${encodeURIComponent(word)}`,
  };
}

/**
 * Pure parser for Persian Wikipedia REST summary JSON (`/api/rest_v1/page/summary/<word>`).
 */
export function parseWikipediaSummary(
  summary: { title?: string; extract?: string; type?: string } | null | undefined,
  word: string
): PersianWordDefinition | null {
  if (!summary || typeof summary.extract !== 'string') return null;
  if (summary.type === 'disambiguation') return null;

  const raw = summary.extract.replace(/\s+/g, ' ').trim();
  if (raw.length < 12 || !/[\u0600-\u06FF]{3,}/.test(raw)) return null;

  // Keep the first 1–2 concise sentences (max ~260 chars)
  const sentences = raw.split(/(?<=[.؟!])\s+/).filter(Boolean);
  let concise = sentences[0] || raw;
  if (sentences.length > 1 && concise.length < 130 && concise.length + sentences[1].length <= 270) {
    concise = `${concise} ${sentences[1]}`;
  }
  if (concise.length > 270) {
    concise = `${concise.slice(0, 267).trim()}…`;
  }

  return {
    word,
    partOfSpeech: null,
    pronunciation: null,
    definitions: [concise],
    source: 'wikipedia',
    sourceLabel: 'ویکی‌پدیا فارسی',
    sourceUrl: `https://fa.wikipedia.org/wiki/${encodeURIComponent(summary.title || word)}`,
  };
}

/**
 * Client-side dictionary lookup:
 * 1. Calls our server proxy `/api/word-definition?word=...` (Node Express or PHP cPanel)
 * 2. Falls back to direct CORS Wikimedia API (`fa.wiktionary.org` -> `fa.wikipedia.org`)
 *    if the backend route is unavailable.
 */
export async function fetchPersianWordDefinition(
  rawWord: string
): Promise<PersianWordDefinition | null> {
  const word = validateDictionaryWord(rawWord);
  if (!word) return null;

  // 1. Primary: backend proxy route
  try {
    const res = await fetch(`/api/word-definition?word=${encodeURIComponent(word)}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.found && data?.definition) {
        return data.definition as PersianWordDefinition;
      }
      if (data && data.found === false) {
        return null;
      }
    }
  } catch {
    // Fall through to direct CORS Wikimedia lookup
  }

  // 2. Fallback: direct CORS call to Persian Wiktionary
  try {
    const wiktUrl = `https://fa.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(
      word
    )}&format=json&origin=*`;
    const r1 = await fetch(wiktUrl);
    if (r1.ok) {
      const j1 = await r1.json();
      const pages = j1?.query?.pages || {};
      const firstPage = Object.values(pages)[0] as { extract?: string } | undefined;
      const parsed = firstPage?.extract ? parseWiktionaryExtract(firstPage.extract, word) : null;
      if (parsed) return parsed;
    }
  } catch {
    // Continue to Wikipedia fallback
  }

  // 3. Fallback: direct CORS call to Persian Wikipedia REST summary
  try {
    const wikiUrl = `https://fa.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(word)}`;
    const r2 = await fetch(wikiUrl);
    if (r2.ok) {
      const j2 = await r2.json();
      const parsed = parseWikipediaSummary(j2, word);
      if (parsed) return parsed;
    }
  } catch {
    // Offline or unavailable
  }

  return null;
}
