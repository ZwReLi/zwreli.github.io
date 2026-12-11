const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'June',
  'July', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const MONTH_NAMES_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const ISO_DATE_GLOBAL_RE = /(\d{4})-(0[0-9]|1[0-2])-(00|[0-2][0-9]|3[01])/g;

export function normalizeStr(str) {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeSearchText(str) {
  if (!str) return '';
  return normalizeStr(str)
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopyText(text));
  }
  return fallbackCopyText(text);
}

function fallbackCopyText(text) {
  return new Promise((resolve, reject) => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.className = 'clipboard-fallback-textarea';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    try {
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) {
        resolve();
      } else {
        reject(new Error('Copy command failed'));
      }
    } catch (err) {
      document.body.removeChild(textarea);
      reject(err);
    }
  });
}

export function getVal(item, ...keys) {
  if (!item) return '';
  for (const key of keys) {
    if (item[key] !== undefined && item[key] !== null) {
      const val = String(item[key]).trim();
      if (val !== '' && val.toLowerCase() !== 'nan') return val;
    }
    const targetNorm = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const actualKey in item) {
      const actualNorm = actualKey.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (actualNorm === targetNorm && item[actualKey] !== undefined && item[actualKey] !== null) {
        const val = String(item[actualKey]).trim();
        if (val !== '' && val.toLowerCase() !== 'nan') return val;
      }
    }
  }
  return '';
}

function formatDateWithMonths(dateStr, monthNames) {
  if (!dateStr) return '';
  return dateStr.replace(ISO_DATE_GLOBAL_RE, (match, year, monthStr, dayStr) => {
    if (monthStr === '00') return year;
    const monthName = monthNames[parseInt(monthStr, 10) - 1];
    if (dayStr === '00') return `${monthName} ${year}`;
    return `${monthName} ${parseInt(dayStr, 10)}, ${year}`;
  });
}

export function formatDateFull(dateStr) {
  return formatDateWithMonths(dateStr, MONTH_NAMES_FULL);
}

export function formatDate(dateStr) {
  return formatDateWithMonths(dateStr, MONTH_NAMES_SHORT);
}

function formatBingeDuration(totalSeconds) {
  const totalHours = Math.floor(totalSeconds / 3600);
  const totalDays = Math.floor(totalHours / 24);
  const weeks = Math.floor(totalDays / 7);
  const days = totalDays % 7;
  const hours = totalHours % 24;

  const parts = [];
  if (weeks > 0) parts.push(`${weeks} ${weeks === 1 ? 'week' : 'weeks'}`);
  if (days > 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  if (hours > 0 || parts.length === 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);

  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function parseDurationSeconds(timeStr) {
  if (!timeStr) return 0;
  const parts = String(timeStr).trim().split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function parseSizeMB(sizeStr) {
  if (!sizeStr) return 0;
  const match = String(sizeStr).trim().match(/([\d.,]+)\s*(tb|gb|mb|kb)/i);
  if (!match) return 0;
  const num = parseFloat(match[1].replace(',', '.'));
  if (isNaN(num)) return 0;
  const unit = match[2].toLowerCase();
  if (unit === 'tb') return num * 1024 * 1024;
  if (unit === 'gb') return num * 1024;
  if (unit === 'kb') return num / 1024;
  return num;
}

function getTopCounts(countsMap) {
  let max = 0;
  let winners = [];
  let secondMax = 0;
  let runnersUp = [];

  Object.entries(countsMap).forEach(([name, count]) => {
    if (count <= 0) return;
    if (count > max) {
      secondMax = max;
      runnersUp = winners;
      max = count;
      winners = [name];
    } else if (count === max) {
      winners.push(name);
    } else if (count > secondMax) {
      secondMax = count;
      runnersUp = [name];
    } else if (count === secondMax) {
      runnersUp.push(name);
    }
  });

  winners.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  runnersUp.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

  return { winners, max, runnersUp, secondMax };
}

export function renderCatalogStats(shows, onStatClick) {
  const statsEl = document.getElementById('catalog-stats');
  if (!statsEl || !Array.isArray(shows)) return;

  const totalCount = shows.length;
  const titleCounts = {};
  const masterCounts = {};

let knownSeconds = 0;
  let knownDurationCount = 0;
  let knownMB = 0;
  let knownSizeCount = 0;
  let nftCount = 0;
  let oldest = null;
  let newest = null;

  const todayIso = new Date().toISOString().slice(0, 10);
  const excludedMasters = ['unknown', 'unknown master', 'pro-shot', 'proshot', 'pro shot', 'n/a', '?'];

  shows.forEach(show => {
    const title = getVal(show, 'title', 'show');
    if (title) {
      titleCounts[title] = (titleCounts[title] || 0) + 1;
    }

    const master = getVal(show, 'master');
    if (master && !excludedMasters.includes(master.toLowerCase())) {
      masterCounts[master] = (masterCounts[master] || 0) + 1;
    }

    const nftRaw = String(getVal(show, 'nft', 'nft_date') || '').trim();
    const nftMatch = nftRaw.match(/(\d{4})-(\d{2})-(\d{2})/);
    let isFutureNftDate = false;
    if (nftMatch && nftMatch[1] !== '0000') {
      const y = nftMatch[1];
      const m = nftMatch[2] === '00' ? '12' : nftMatch[2];
      const d = nftMatch[2] === '00' ? '31' : (nftMatch[3] === '00' ? '31' : nftMatch[3]);
      isFutureNftDate = `${y}-${m}-${d}` >= todayIso;
    }

    if (isFutureNftDate || /\b(nft|no[\s-]?trade|not\s+for\s+trade)\b/i.test(nftRaw)) {
      nftCount++;
    }

    const durationSec = parseDurationSeconds(getVal(show, 'time', 'runtime', 'duration'));
    if (durationSec > 0) {
      knownSeconds += durationSec;
      knownDurationCount++;
    }

    const sizeMB = parseSizeMB(getVal(show, 'filesize', 'size'));
    if (sizeMB > 0) {
      knownMB += sizeMB;
      knownSizeCount++;
    }

    const rawDate = getVal(show, 'date');
    const dateMatch = rawDate && String(rawDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateMatch && dateMatch[1] !== '0000') {
      const year = dateMatch[1];
      const month = dateMatch[2] === '00' ? '06' : dateMatch[2];
      const day = dateMatch[2] === '00' ? '30' : (dateMatch[3] === '00' ? '15' : dateMatch[3]);
      const sortKey = `${year}-${month}-${day}`;

      if (!oldest || sortKey < oldest.sortKey) {
        oldest = { sortKey, show };
      }
      if (!newest || sortKey > newest.sortKey) {
        newest = { sortKey, show };
      }
    }
  });

  const estimatedTotalSeconds = knownDurationCount > 0
    ? Math.round((knownSeconds / knownDurationCount) * totalCount)
    : 0;
  const estimatedTotalMB = knownSizeCount > 0
    ? (knownMB / knownSizeCount) * totalCount
    : 0;

  const bingeText = formatBingeDuration(estimatedTotalSeconds);
  const floppyDisks = Math.round(estimatedTotalMB / 1.44).toLocaleString('de-DE');

  statsEl.innerHTML = `You'll need over <strong>${bingeText}</strong> for a non-stop binge and <strong>${floppyDisks}</strong> floppy disks to store it all!`;

  const statsList = document.getElementById('stats-list');
  if (!statsList) return;

  statsList.querySelectorAll('.dynamic-stat-item').forEach(el => el.remove());

  const makeLink = (labelHtml, searchQuery, expandLevel = 1) =>
    `<span class="stat-link" role="button" tabindex="0" data-search="${escapeHtml(searchQuery)}" data-expand="${expandLevel}" title="Click to view in catalog">${labelHtml}</span>`;

  const formatLeaderStat = (stat) => {
    const winnerLinks = stat.winners.map(w => makeLink(escapeHtml(w), w, 1)).join(', ');
    let text = `${winnerLinks} (${stat.max})`;
    if (stat.secondMax > 0 && stat.runnersUp.length > 0) {
      const runnerUpLinks = stat.runnersUp.map(r => makeLink(escapeHtml(r), r, 1)).join(', ');
      const label = stat.runnersUp.length > 1 ? 'runners-up' : 'runner-up';
      text += ` · ${label}: ${runnerUpLinks} (${stat.secondMax})`;
    }
    return text;
  };

  const formatRecordLink = (entry) => {
    if (!entry) return '—';
    const rawTitle = getVal(entry.show, 'title', 'show') || 'Unknown';
    const rawDate = getVal(entry.show, 'date');
    const rawMaster = getVal(entry.show, 'master');

    const dateDisplay = escapeHtml(formatDate(rawDate));
    const locationDisplay = escapeHtml(getVal(entry.show, 'location'));
    const masterDisplay = escapeHtml(rawMaster);
    const details = [dateDisplay, locationDisplay, masterDisplay].filter(Boolean).join(' - ');
    const query = [rawTitle, rawDate, rawMaster].filter(Boolean).join(' ');

    return makeLink(`<strong>${escapeHtml(rawTitle)}</strong>${details ? ` (${details})` : ''}`, query, 2);
  };

  const topTitle = getTopCounts(titleCounts);
  const topMaster = getTopCounts(masterCounts);

  const extraRows = [
    oldest && {
      icon: 'fa-hourglass-start',
      html: `<strong>Oldest recording:</strong> ${formatRecordLink(oldest)}`
    },
    newest && {
      icon: 'fa-hourglass-end',
      html: `<strong>Newest recording:</strong> ${formatRecordLink(newest)}`
    },
    topTitle.max > 0 && {
      icon: 'fa-theater-masks',
      html: `<strong>Most recordings per title:</strong> ${formatLeaderStat(topTitle)}`
    },
    topMaster.max > 0 && {
      icon: 'fa-user-secret',
      html: `<strong>Most recordings per master:</strong> ${formatLeaderStat(topMaster)}`
    },
    {
      icon: 'fa-arrows-rotate',
      html: `<strong>Trading status:</strong> ${totalCount - nftCount} tradable, ${nftCount} currently NFT`
    }
  ].filter(Boolean);

  extraRows.forEach(row => {
    const li = document.createElement('li');
    li.className = 'dynamic-stat-item';
    li.innerHTML = `<i class="fa-solid ${row.icon}"></i><div>${row.html}</div>`;
    statsList.appendChild(li);
  });

  statsList.querySelectorAll('.stat-link').forEach(link => {
    const trigger = () => {
      const searchQuery = link.getAttribute('data-search') || '';
      const expandLevel = Number(link.getAttribute('data-expand') || 1);

      if (typeof onStatClick === 'function') {
        onStatClick(searchQuery, expandLevel);
        return;
      }

      const searchInput = document.getElementById('search-input');
      if (searchInput) {
        searchInput.value = searchQuery;
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
        searchInput.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    link.addEventListener('click', trigger);
    link.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        trigger();
      }
    });
  });
}

function makeDiacriticRegex(token) {
  const normToken = normalizeStr(token);
  let pattern = '';
  for (const ch of normToken) {
    switch (ch) {
      case 'a': pattern += '[aAáàảãạăắằẳẵặâấầẩẫậäåÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬÄÅ]'; break;
      case 'e': pattern += '[eEéèẻẽẹêếềểễệëÉÈẺẼẸÊẾỀỂỄỆË]'; break;
      case 'i': pattern += '[iIíìỉĩịîïÍÌỈĨỊÎÏ]'; break;
      case 'o': pattern += '[oOóòỏõọôốồổỗộơớờởỡợöÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÖ]'; break;
      case 'u': pattern += '[uUúùủũụưứừửữựüÚÙỦŨỤƯỨỪỬỮỰÜ]'; break;
      case 'c': pattern += '[cCçÇ]'; break;
      case 'n': pattern += '[nNñÑ]'; break;
      case 's': pattern += '[sSß]'; break;
      case 'z': pattern += '[zZžŽ]'; break;
      case 'y': pattern += '[yYýỳỷỹỵÿÝỲỶỸỴŸ]'; break;
      default:
        pattern += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        break;
    }
  }
  return pattern;
}

export function highlightText(text, queryTokens) {
  if (!text) return text;
  const tokens = Array.isArray(queryTokens)
    ? queryTokens
    : String(queryTokens || '').trim().split(/\s+/).filter(Boolean);

  if (tokens.length === 0) return text;

  const uniqueTokens = [...new Set(tokens.map(t => t.trim()).filter(Boolean))];
  const patterns = uniqueTokens.map(token => makeDiacriticRegex(token));
  patterns.sort((a, b) => b.length - a.length);

  try {
    const regex = new RegExp(`(${patterns.join('|')})`, 'gi');
    return text.replace(regex, '<mark>$1</mark>');
  } catch (e) {
    return text;
  }
}
