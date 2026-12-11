import { normalizeSearchText, getVal, formatDate, formatDateFull } from './utils.js';
import { expandLangSearch, expandSubtitleSearch, expandTermAliases, expandVersionAliases } from './lookup.js';

const MONTH_PATTERN = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const DATE_SEGMENT_RE = new RegExp(
  `(?:\\b\\d{4}(?:[-/.](?:\\d{2}|xx|××)){1,2}\\b|\\b${MONTH_PATTERN}\\.?\\s*,?\\s*(?:\\d{1,2}\\s*,?\\s*)?\\d{4}\\b|\\b\\d{1,2}\\s+${MONTH_PATTERN}\\.?\\s+\\d{4}\\b|\\b(?:19|20)\\d{2}\\b)`,
  'i'
);

const DISCORD_HEADER_RE = /—\s*(?:Today at|Yesterday at|\d{1,2}\/\d{1,2}\/\d{2,4},?)\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*$/i;

const NON_MASTER_EXACT = new Set([
  'unknown',
  'unknown master',
  'pro-shot',
  'proshot',
  'pro shot',
  'n/a',
  'na',
  '?',
  'none',
  'tbd',
  'anonymous',
  'anon',
  'video',
  'audio',
  'highlights',
  'highlight',
  'tracked',
  'untracked',
  'mp4',
  'vob',
  'mov',
  'mts',
  'm2ts',
  'mkv',
  'avi',
  'wmv',
  'm4a',
  'mp3',
  'flac',
  'wav',
  'aac',
  'ogg',
  '1080p',
  '720p',
  '4k',
  '2160p',
  'hd',
  'sd',
  'dvd',
  'blu-ray',
  'bluray',
  'english',
  'german',
  'deutsch',
  'dutch',
  'french',
  'spanish',
  'italian',
  'portuguese',
  'japanese',
  'korean',
  'chinese',
  'russian',
  'polish',
  'hungarian',
  'czech',
  'swedish',
  'danish',
  'norwegian',
  'finnish',
  'en',
  'de',
  'nl',
  'fr',
  'es',
  'it',
  'pt',
  'ja',
  'ko',
  'zh',
  'gift',
  'gifting',
  'giftable',
  'gift at your discretion',
  'gift upon request',
  'never gift',
  'no gift',
  'not for gift',
  'nfg',
  'nft',
  'no trade',
  'not for trade',
  'open for trade',
  'limited trade',
  'limited trades',
  'very limited trade',
  'rare',
  'incomplete',
  'partial',
  'act 1',
  'act 2',
  'highlights only',
  'full',
  'full show',
  'housecam',
  'house cam',
  'soundboard',
  'sbd',
  'ald',
  'iem'
]);

const MASTER_DOUBT_WORDS = new Set([
  'unknown',
  'proshot',
  'video',
  'audio',
  'highlights',
  'highlight',
  'tracked',
  'untracked',
  'gift',
  'gifting',
  'giftable',
  'discretion',
  'never',
  'trade',
  'trades',
  'trading',
  'nft',
  'nfg',
  'english',
  'german',
  'dutch',
  'french',
  'spanish',
  'italian',
  'vob',
  'vobs',
  'mp4',
  'mov',
  'mts',
  'mkv',
  'flac',
  'mp3',
  'm4a',
  'wav',
  'looking',
  'want',
  'wants',
  'partial',
  'incomplete',
  'housecam',
  'soundboard'
]);

function stripSpecialChars(str) {
  if (!str) return '';
  return String(str)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDateSegment(segment) {
  const isoWildcard = segment.match(/\b(\d{4})-(0[0-9]|1[0-2]|xx|××)-(00|[0-2][0-9]|3[01]|xx|××)\b/i);
  if (isoWildcard) {
    const year = isoWildcard[1];
    const month = /^(?:xx|××)$/i.test(isoWildcard[2]) ? '00' : isoWildcard[2];
    const day = /^(?:xx|××)$/i.test(isoWildcard[3]) ? '00' : isoWildcard[3];
    return `${year} ${month} ${day}`;
  }
  const withoutParens = segment
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\bhighlights?\b/gi, ' ');
  return stripSpecialChars(withoutParens);
}

function extractConfidentMaster(rawCandidate) {
  if (!rawCandidate) return '';

  const cleaned = rawCandidate.replace(/\s*https?:\/\/\S+.*$/i, '').trim();
  if (!cleaned) return '';

  if (/^[(\[{]|^(?:https?:|www\.)/i.test(cleaned)) return '';
  if (/[!?:;=@#$%*]/.test(cleaned)) return '';
  if (/\b(?:19|20)\d{2}\b/.test(cleaned)) return '';
  if (/\b\d+(?:[.,]\d+)?\s*(?:tb|gb|mb|kb|p)\b/i.test(cleaned)) return '';

  if (NON_MASTER_EXACT.has(cleaned.toLowerCase())) return '';

  const subHandles = cleaned.split(/\s*[/&]\s*/).map(h => h.trim()).filter(Boolean);
  if (subHandles.length === 0 || subHandles.length > 3) return '';

  const validParts = [];
  for (const handle of subHandles) {
    if (NON_MASTER_EXACT.has(handle.toLowerCase())) return '';
    const stripped = stripSpecialChars(handle);
    if (!stripped) return '';
    const words = stripped.split(/\s+/);
    if (words.length > 3) return '';
    if (words.some(word => MASTER_DOUBT_WORDS.has(word.toLowerCase()))) return '';
    validParts.push(stripped);
  }

  return validParts.join(' ');
}

function parseStructuredListingLine(line) {
  const raw = line.trim();
  if (!raw || DISCORD_HEADER_RE.test(raw)) return null;

  const withoutUrl = raw.replace(/(?:\s*[-|]\s*)?https?:\/\/\S+.*$/i, '').trim();
  if (!withoutUrl) return null;

  let parts = null;
  if (withoutUrl.includes(' | ')) {
    parts = withoutUrl.split(' | ').map(p => p.trim()).filter(Boolean);
  } else if (withoutUrl.includes(' - ')) {
    parts = withoutUrl.split(' - ').map(p => p.trim()).filter(Boolean);
  }

  if (!parts || parts.length < 3) return null;

  let dateIdx = -1;
  for (let i = 1; i < Math.min(parts.length, 5); i++) {
    if (DATE_SEGMENT_RE.test(parts[i])) {
      dateIdx = i;
      break;
    }
  }

  if (dateIdx === -1) return null;

  let rawTitle = parts[0];
  if (/^concerts\s*\(miscellaneous\)$/i.test(rawTitle) && dateIdx > 1) {
    rawTitle = parts[1];
  }

  const title = stripSpecialChars(rawTitle);
  const date = cleanDateSegment(parts[dateIdx]);
  const master = dateIdx + 1 < parts.length
    ? extractConfidentMaster(parts[dateIdx + 1])
    : '';

  if (!title || !date) return null;
  return { title, date, master };
}

export function parseBulkSearchQueries(rawInput) {
  if (!rawInput || !rawInput.trim()) {
    return [];
  }

  const rawLines = rawInput
    .split(/\r?\n/)
    .flatMap(line => line.split('//'))
    .map(part => part.trim())
    .filter(Boolean);

  const hasDiscordHeaders = rawLines.some(line => DISCORD_HEADER_RE.test(line));
  const parsedListings = rawLines.map(line => parseStructuredListingLine(line));
  const structuredCount = parsedListings.filter(Boolean).length;
  const isBulkPaste = hasDiscordHeaders || structuredCount >= 2 || (structuredCount === 1 && rawLines.length === 1);

  const queries = [];
  const seenNormalized = new Set();

  rawLines.forEach((line, idx) => {
    const structured = parsedListings[idx];
    if (structured) {
      const searchParts = [structured.title, structured.date, structured.master].filter(Boolean);
      const cleanedText = searchParts.join(' ');
      const normalized = normalizeSearchText(cleanedText);
      const tokens = normalized.split(/\s+/).filter(Boolean);

      if (tokens.length > 0 && !seenNormalized.has(normalized)) {
        seenNormalized.add(normalized);
        queries.push({ normalized, tokens });
      }
      return;
    }

    if (isBulkPaste) {
      return;
    }

    const cleanedText = stripSpecialChars(line) || line;
    const normalized = normalizeSearchText(cleanedText);
    const tokens = normalized.split(/\s+/).filter(Boolean);

    if (tokens.length > 0 && !seenNormalized.has(normalized)) {
      seenNormalized.add(normalized);
      queries.push({ normalized, tokens });
    }
  });

  return queries;
}

export function buildShowSearchFields(show) {
  const title = normalizeSearchText(getVal(show, 'title', 'show'));
  const rawLocation = getVal(show, 'location');
  const location = normalizeSearchText(rawLocation);
  const locationExpanded = normalizeSearchText(expandTermAliases(rawLocation));

  const rawVersion = getVal(show, 'version');
  const version = normalizeSearchText(rawVersion);
  const versionExpanded = normalizeSearchText(expandVersionAliases(rawVersion));

  const rawDateValue = getVal(show, 'date');
  const rawDate = normalizeSearchText(rawDateValue);
  const dateFormatted = normalizeSearchText(formatDate(rawDateValue));
  const dateFull = normalizeSearchText(formatDateFull(rawDateValue));
  const type = normalizeSearchText(getVal(show, 'type', 'media_type', 'media'));
  const rawLang = getVal(show, 'lang', 'language');
  const langExpanded = normalizeSearchText(expandLangSearch(rawLang));
  const master = normalizeSearchText(getVal(show, 'master'));
  const encora = normalizeSearchText(getVal(show, 'encora', 'encora_id'));
  const time = normalizeSearchText(getVal(show, 'time', 'runtime', 'duration'));
  const subtitles = normalizeSearchText(getVal(show, 'subtitles'));
  const subtitlesExpanded = normalizeSearchText(expandSubtitleSearch(show._parsedSubtitles));

  const primaryText = [
    title,
    location,
    locationExpanded,
    version,
    versionExpanded,
    rawDate,
    dateFormatted,
    dateFull,
    type,
    langExpanded,
    subtitles,
    subtitlesExpanded,
    master,
    encora,
    time
  ].filter(Boolean).join(' ');

  const cast = normalizeSearchText(getVal(show, 'cast'));
  const masterNotes = normalizeSearchText(getVal(show, 'master-notes', 'master_notes'));
  const myNotes = normalizeSearchText(getVal(show, 'my-notes', 'my_notes'));
  const genericNotes = normalizeSearchText(getVal(show, 'notes'));

  const secondaryText = [cast, masterNotes, myNotes, genericNotes].filter(Boolean).join(' ');
  const fullText = `${primaryText} ${secondaryText}`.trim();

  return { title, primaryText, fullText };
}

function scoreShowAgainstQuery(searchFields, queryObj) {
  const { title, primaryText, fullText } = searchFields;
  const { normalized, tokens } = queryObj;

  const matchesAllTokens = tokens.every(token => fullText.includes(token));
  if (!matchesAllTokens) return null;

  if (!normalized) return 6;
  if (title === normalized) return 1;
  if (title.includes(normalized)) return 2;
  if (primaryText.includes(normalized)) return 3;
  if (fullText.includes(normalized)) return 4;
  if (tokens.every(token => primaryText.includes(token))) return 5;
  return 6;
}

export function matchAndRankShows(shows, parsedQueries) {
  if (!parsedQueries || parsedQueries.length === 0) {
    return [...shows];
  }

  const matchedResults = [];

  shows.forEach(show => {
    const fields = show._searchFields || buildShowSearchFields(show);
    let bestPriority = Infinity;

    for (const queryObj of parsedQueries) {
      const score = scoreShowAgainstQuery(fields, queryObj);
      if (score !== null && score < bestPriority) {
        bestPriority = score;
        if (bestPriority === 1) break;
      }
    }

    if (bestPriority < Infinity) {
      matchedResults.push({ show, priority: bestPriority });
    }
  });

  matchedResults.sort((a, b) => a.priority - b.priority);
  return matchedResults.map(item => item.show);
}
