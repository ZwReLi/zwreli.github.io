import { escapeHtml } from './utils.js';

export const HIGHLIGHTS_ICON_SVG = '<svg class="icon-highlights-svg" viewBox="0 0 576 512" aria-hidden="true"><title>Highlights</title><path fill="currentColor" fill-rule="evenodd" d="M64 64H320A64 64 0 0 1 384 128V384A64 64 0 0 1 320 448H64A64 64 0 0 1 0 384V128A64 64 0 0 1 64 64ZM192 90L232 201L349.9 204.7L256.7 277L289.6 390.3L192 324L94.4 390.3L127.3 277L34.1 204.7L152 201Z"/><path fill="currentColor" d="M416 192L528.9 112.9C550.2 98 576 113.2 576 139.1V372.9C576 398.8 550.2 414 528.9 400.1L416 320V192Z"/></svg>';

export const UNTRACKED_AUDIO_ICON_SVG = '<svg class="icon-audio-svg" viewBox="0 0 512 512" aria-hidden="true"><title>Untracked Audio</title><path fill="currentColor" d="M16 160H100L224 52V460L100 352H16A16 16 0 0 1 0 336V176A16 16 0 0 1 16 160Z"/><path fill="none" stroke="currentColor" stroke-width="52" stroke-linecap="round" d="M264 288C300 164 340 164 375 256C410 348 450 348 486 224"/></svg>';

export const TRACKED_AUDIO_ICON_SVG = '<svg class="icon-audio-svg" viewBox="0 0 512 512" aria-hidden="true"><title>Tracked Audio</title><path fill="currentColor" d="M16 160H100L224 52V460L100 352H16A16 16 0 0 1 0 336V176A16 16 0 0 1 16 160Z"/><rect fill="currentColor" x="260" y="104" width="244" height="52" rx="26"/><rect fill="currentColor" x="260" y="230" width="244" height="52" rx="26"/><rect fill="currentColor" x="260" y="356" width="244" height="52" rx="26"/></svg>';

function getSingleTypeInfo(token) {
  if (token.includes('highlight')) {
    return { iconHtml: HIGHLIGHTS_ICON_SVG, meaning: 'Highlights' };
  }
  if (token.includes('untracked')) {
    return { iconHtml: UNTRACKED_AUDIO_ICON_SVG, meaning: 'Untracked Audio' };
  }
  if (token.includes('tracked')) {
    return { iconHtml: TRACKED_AUDIO_ICON_SVG, meaning: 'Tracked Audio' };
  }
  if (token.includes('audio')) {
    return { iconHtml: '<svg class="icon-speaker-svg" viewBox="0 0 240 512" aria-hidden="true"><title>Audio</title><path fill="currentColor" d="M16 160H100L224 52V460L100 352H16A16 16 0 0 1 0 336V176A16 16 0 0 1 16 160Z"/></svg>', meaning: 'Audio' };
  }
  if (token.includes('play')) {
    return { iconHtml: '<i class="fa-solid fa-masks-theater" title="Play"></i>', meaning: 'Play' };
  }
  if (token.includes('concert')) {
    return { iconHtml: '<i class="fa-solid fa-drum" title="Concert"></i>', meaning: 'Concert' };
  }
  return { iconHtml: '<i class="fa-solid fa-video" title="Video"></i>', meaning: 'Video' };
}

export function formatTypeTokenLabel(token) {
  const trimmed = token.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function buildMediaBadgeItems(typeStr, formatStr) {
  const rawTokens = (typeStr || '')
    .split(',')
    .map(t => t.trim())
    .filter(Boolean);

  if (rawTokens.length === 0) {
    if (!formatStr) return [];
    return [{
      iconHtml: '<i class="fa-solid fa-video" title="Video"></i>',
      label: formatStr,
      tooltip: `Video — ${formatStr}`
    }];
  }

  const formatParts = (formatStr || '')
    .split(',')
    .map(f => f.trim())
    .filter(Boolean);

  return rawTokens.map((rawToken, idx) => {
    const lower = rawToken.toLowerCase();
    const { iconHtml, meaning } = getSingleTypeInfo(lower);
    const typeLabel = formatTypeTokenLabel(rawToken);
    let label = typeLabel;

    if (formatParts.length === rawTokens.length) {
      label = formatParts[idx];
    } else if (idx === 0 && formatStr) {
      label = lower.includes('highlight') && !formatStr.toLowerCase().includes('highlight')
        ? `${formatStr} (Highlights)`
        : formatStr;
    }

    const tooltip = label.toLowerCase() === meaning.toLowerCase()
      ? meaning
      : `${meaning} — ${label}`;

    return { iconHtml, label, tooltip };
  });
}

export function getHeaderMediaBadgesHtml(typeStr, formatStr) {
  return buildMediaBadgeItems(typeStr, formatStr)
    .map(item => `<span class="badge media-type-badge" title="${escapeHtml(item.tooltip)}">${item.iconHtml}</span>`)
    .join(' ');
}

export function getBodyMediaBadgesHtml(typeStr, formatStr) {
  return buildMediaBadgeItems(typeStr, formatStr)
    .map(item => `<span class="badge media-type-badge" title="${escapeHtml(item.tooltip)}">${item.iconHtml} ${escapeHtml(item.label)}</span>`)
    .join(' ');
}
