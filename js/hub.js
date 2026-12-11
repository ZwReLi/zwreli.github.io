import { getVal, formatDate, escapeHtml } from './utils.js';
import { getHeaderMediaBadgesHtml } from './media.js';

export function initInfoHub() {
  const hubBox = document.getElementById('info-hub-box');
  if (!hubBox) return;

  const tabs = hubBox.querySelectorAll('[data-hub-tab]');
  const panels = hubBox.querySelectorAll('[data-hub-panel]');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-hub-tab');
      const isAlreadyActive = tab.classList.contains('active') && !hubBox.classList.contains('collapsed');

      if (isAlreadyActive) {
        hubBox.classList.add('collapsed');
        tabs.forEach(t => {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        return;
      }

      hubBox.classList.remove('collapsed');
      tabs.forEach(t => {
        const isMatch = t === tab;
        t.classList.toggle('active', isMatch);
        t.setAttribute('aria-selected', String(isMatch));
      });
      panels.forEach(p => {
        p.classList.toggle('active', p.getAttribute('data-hub-panel') === target);
      });
    });
  });
}

function parseNftDateValue(nftStr) {
  if (!nftStr) return null;
  const match = String(nftStr).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }

  return {
    date: parsed,
    iso: `${match[1]}-${match[2]}-${match[3]}`
  };
}

function parseAcquisitionDateValue(dateStr) {
  if (!dateStr) return null;
  const trimmed = String(dateStr).trim();

  let year;
  let month;
  let day;
  const isoMatch = trimmed.match(/(\d{4})-(\d{2})-(\d{2})/);
  const deMatch = trimmed.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (deMatch) {
    day = Number(deMatch[1]);
    month = Number(deMatch[2]);
    year = Number(deMatch[3]);
  } else {
    return null;
  }

  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }

  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return {
    date: parsed,
    raw: iso,
    sortKey: iso
  };
}

function renderHubEntryRows(containerEl, items, getDateBadgeHtml, onSelectShow) {
  if (!containerEl) return;

  if (items.length === 0) {
    containerEl.innerHTML = '<li class="hub-entry-empty">No entries found.</li>';
    return;
  }

  containerEl.innerHTML = items.map((item, idx) => {
    const { show } = item;
    const title = getVal(show, 'title', 'show') || 'Unknown';
    const date = formatDate(getVal(show, 'date'));
    const location = getVal(show, 'location');
    const master = getVal(show, 'master');
    const type = getVal(show, 'type', 'media_type', 'media');
    const format = getVal(show, 'format');

    const titleHtml = `<strong class="hub-entry-title">${escapeHtml(title)}</strong>`;
    const dateHtml = date ? `<span class="hub-entry-date"> - ${escapeHtml(date)}</span>` : '';
    const locationHtml = location ? `<span class="hub-entry-location">, ${escapeHtml(location)}</span>` : '';

    const masterBadge = master
      ? `<span class="badge hub-master-badge" title="Master"><i class="fa-solid fa-user-secret" title="Master"></i> ${escapeHtml(master)}</span>`
      : '';
    const mediaBadge = getHeaderMediaBadgesHtml(type, format);
    const rightDateBadge = getDateBadgeHtml(item);

    return `
      <li class="hub-entry-item" data-idx="${idx}" title="Click to view in catalog">
        <div class="hub-entry-info">
          ${titleHtml}${dateHtml}${locationHtml}
        </div>
        <div class="hub-entry-badges">
          ${masterBadge}
          ${mediaBadge}
          ${rightDateBadge}
        </div>
      </li>
    `;
  }).join('');

  containerEl.querySelectorAll('.hub-entry-item').forEach(li => {
    li.addEventListener('click', () => {
      const idx = Number(li.getAttribute('data-idx'));
      if (items[idx] && typeof onSelectShow === 'function') {
        onSelectShow(items[idx].show);
      }
    });
  });
}

export function renderMyMasters(allShows, onSelectShow) {
  const listEl = document.getElementById('my-masters-list');
  if (!listEl || !Array.isArray(allShows)) return;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const masterShows = allShows
    .filter(show => getVal(show, 'master').trim().toLowerCase() === 'zwreli')
    .sort((a, b) => {
      const dateA = getVal(a, 'date') || '';
      const dateB = getVal(b, 'date') || '';
      const titleA = getVal(a, 'title', 'show') || '';
      const titleB = getVal(b, 'title', 'show') || '';
      return dateB.localeCompare(dateA) || titleA.localeCompare(titleB, undefined, { sensitivity: 'base' });
    });

  const items = masterShows.map(show => ({ show }));

  renderHubEntryRows(
    listEl,
    items,
    ({ show }) => {
      const rawNft = getVal(show, 'nft', 'nft_date');
      const parsed = parseNftDateValue(rawNft);
      if (!parsed) return '';

      const isFuture = parsed.date > today;
      const badgeClass = isFuture ? 'badge badge-nft' : 'badge';
      const titleText = isFuture ? `NFT until ${parsed.iso} (open through me)` : `NFT expired ${parsed.iso}`;

      return `
        <span class="${badgeClass}" title="${escapeHtml(titleText)}">
          <i class="fa-solid fa-arrows-rotate"></i> ${escapeHtml(formatDate(parsed.iso))}
        </span>
      `;
    },
    onSelectShow
  );
}

export function renderHotWants(allShows, onSelectShow) {
  const listEl = document.getElementById('hot-wants-list');
  if (!listEl || !Array.isArray(allShows)) return;

  const ranked = allShows
    .map(show => {
      const rawWanted = getVal(show, 'wanted');
      const count = parseInt(String(rawWanted).trim(), 10);
      return {
        show,
        count: Number.isFinite(count) ? count : 0,
        perfDate: getVal(show, 'date') || '',
        title: getVal(show, 'title', 'show') || ''
      };
    })
    .filter(item => item.count > 0)
    .sort((a, b) =>
      b.count - a.count ||
      b.perfDate.localeCompare(a.perfDate) ||
      a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
    )
    .slice(0, 5);

  renderHubEntryRows(listEl, ranked, () => '', onSelectShow);
}

export function renderRecentAdditions(allShows, onSelectShow) {
  const listEl = document.getElementById('recent-additions-list');
  const headingEl = document.getElementById('recent-additions-heading');
  if (!listEl || !Array.isArray(allShows)) return;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const MS_PER_DAY = 86400000;

  const entries = [];
  allShows.forEach(show => {
    const rawAqDate = getVal(show, 'aq.date', 'aq_date', 'aqdate', 'acquisition_date');
    const parsed = parseAcquisitionDateValue(rawAqDate);
    if (!parsed) return;

    const daysAgo = Math.round((today - parsed.date) / MS_PER_DAY);
    entries.push({
      show,
      aqDateRaw: parsed.raw,
      sortKey: parsed.sortKey,
      daysAgo,
      perfDate: getVal(show, 'date') || '',
      title: getVal(show, 'title', 'show') || ''
    });
  });

  entries.sort((a, b) =>
    b.sortKey.localeCompare(a.sortKey) ||
    b.perfDate.localeCompare(a.perfDate) ||
    a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  );

  const MIN_ENTRIES = 4;
  const MAX_ENTRIES = 6;
  const DAY_WINDOWS = [3, 7, 10, 30, 60, 90, 180, 365];

  let selectedWindow = null;
  let recentItems = [];

  for (const days of DAY_WINDOWS) {
    const matching = entries.filter(item => item.daysAgo >= 0 && item.daysAgo <= days);
    if (matching.length >= MIN_ENTRIES) {
      selectedWindow = days;
      recentItems = matching.slice(0, MAX_ENTRIES);
      break;
    }
  }

  if (selectedWindow === null) {
    recentItems = entries.slice(0, MAX_ENTRIES);
  }

  if (headingEl) {
    const label = selectedWindow !== null ? `recently added (last ${selectedWindow} days)` : 'recently added';
    headingEl.textContent = label;
  }

  renderHubEntryRows(listEl, recentItems, () => '', onSelectShow);
}

export function renderNftHighlights(allShows, onSelectShow) {
  const nftBox = document.getElementById('nft-box');
  const freshListEl = document.getElementById('nft-fresh-list');
  const upcomingListEl = document.getElementById('nft-upcoming-list');
  if (!nftBox || !freshListEl || !upcomingListEl) return;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const MS_PER_DAY = 86400000;

  const expired = [];
  const upcoming = [];

  allShows.forEach(show => {
    const rawNft = getVal(show, 'nft', 'nft_date');
    const parsed = parseNftDateValue(rawNft);
    if (!parsed) return;

    const diffDays = Math.round((parsed.date - today) / MS_PER_DAY);
    const entry = {
      show,
      nftDate: parsed.date,
      nftIso: parsed.iso,
      diffDays
    };

    if (diffDays > 0 && diffDays <= 45) {
      upcoming.push(entry);
    } else if (diffDays <= 0 && diffDays >= -45) {
      expired.push(entry);
    }
  });

  expired.sort((a, b) => b.nftDate - a.nftDate);
  const expiredLast30 = expired.filter(item => item.diffDays >= -30);
  const freshItems = expiredLast30.length >= 5
    ? expiredLast30.slice(0, 10)
    : expired.slice(0, 5);

  upcoming.sort((a, b) => a.nftDate - b.nftDate);
  const upcomingNext30 = upcoming.filter(item => item.diffDays >= 0 && item.diffDays <= 30);
  const upcomingItems = upcomingNext30.length >= 5
    ? upcomingNext30.slice(0, 10)
    : upcoming.slice(0, 5);

  if (freshItems.length === 0 && upcomingItems.length === 0) {
    nftBox.style.display = 'none';
    return;
  }
  nftBox.style.display = '';

  renderHubEntryRows(
    freshListEl,
    freshItems,
    (item) => `
      <span class="badge" title="${escapeHtml(`NFT expired ${item.nftIso}`)}">
        <i class="fa-solid fa-arrows-rotate"></i> ${escapeHtml(formatDate(item.nftIso))}
      </span>
    `,
    onSelectShow
  );

  renderHubEntryRows(
    upcomingListEl,
    upcomingItems,
    (item) => `
      <span class="badge badge-nft" title="${escapeHtml(`NFT until ${item.nftIso}`)}">
        <i class="fa-solid fa-arrows-rotate"></i> ${escapeHtml(formatDate(item.nftIso))}
      </span>
    `,
    onSelectShow
  );
}
