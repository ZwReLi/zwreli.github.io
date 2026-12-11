import { getVal, formatDate, normalizeStr, highlightText, escapeHtml, copyTextToClipboard } from './utils.js';
import { getNftBadgeHtml, getSubtitleBadgesHtml, isEntryNft } from './badges.js';
import { getHeaderMediaBadgesHtml, getBodyMediaBadgesHtml, formatTypeTokenLabel } from './media.js';
import { getShowAudioLang, getShowParsedSubtitles } from './filters.js';

function addIconTooltipsToHtml(html, rules) {
  if (!html) return '';
  const tpl = document.createElement('template');
  tpl.innerHTML = html;

  rules.forEach(({ selector, title }) => {
    tpl.content.querySelectorAll(selector).forEach(el => {
      const target = el.closest('.badge') || el;
      if (!target.hasAttribute('title')) {
        target.setAttribute('title', title);
      }
      if (!el.hasAttribute('title')) {
        el.setAttribute('title', title);
      }
    });
  });

  return tpl.innerHTML;
}

function buildChildCardHtml(show, title, state, highlightTokens) {
  const isPending = getVal(show, 'pending') == '1';
  const rawIncomplete = normalizeStr(getVal(show, 'incomplete'));
  const isIncomplete = ['1', 'true', 'yes', 'x'].includes(rawIncomplete);
  const location = getVal(show, 'location');
  const rawDate = getVal(show, 'date');
  const date = formatDate(rawDate);
  const version = getVal(show, 'version');
  const lang = getShowAudioLang(show);

  let dateLocation = date && location
    ? `${date} — ${location}`
    : (date || location || formatDate(getVal(show, 'location_date')));
  if (version) {
    dateLocation += version.startsWith('(') ? ` ${version}` : ` (${version})`;
  }

  const type = getVal(show, 'type', 'media_type', 'media');
  const format = getVal(show, 'format');
  const size = getVal(show, 'filesize', 'size');
  const time = getVal(show, 'time', 'runtime', 'duration');
  const master = getVal(show, 'master');
  const rawEncora = getVal(show, 'encora', 'encora_id').replace(/\.0$/, '');
  const encora = /^\d+$/.test(rawEncora) ? rawEncora : '';
  const nft = getVal(show, 'nft', 'nft_date');
  const isNft = isEntryNft(nft);

  const headerMediaBadgesHtml = getHeaderMediaBadgesHtml(type, format);
  const bodyMediaBadgesHtml = getBodyMediaBadgesHtml(type, format);
  const primaryMediaLabel = format || (type ? formatTypeTokenLabel(type.split(',')[0]) : '');

  const subtitleBadgesHtml = addIconTooltipsToHtml(
    getSubtitleBadgesHtml(
      getShowParsedSubtitles(show, state.prioritySubLangs),
      state.prioritySubLangs
    ),
    [
      { selector: '.fa-ear-deaf', title: 'SDH Subtitle' },
      { selector: '.fa-closed-captioning', title: 'Subtitle' }
    ]
  );

  const nftBadgeHtml = addIconTooltipsToHtml(
    getNftBadgeHtml(nft),
    [
      { selector: '.badge-nft .fa-gift', title: 'NFG (Not For Gift)' },
      { selector: '.badge-nft .fa-arrows-rotate', title: 'NFT (Not For Trade)' },
      { selector: '.fa-gift', title: 'Giftable' },
      { selector: '.fa-arrows-rotate', title: 'Tradable' }
    ]
  );

  const langDisplay = getVal(show, 'lang', 'language')
    ? `<span class="badge" title="Language: ${escapeHtml(lang)}">${escapeHtml(lang)}</span>`
    : '';

  const displayCast = highlightText(getVal(show, 'cast'), highlightTokens);
  const displayMasterNotes = highlightText(getVal(show, 'master-notes', 'master_notes'), highlightTokens);
  const displayMyNotes = highlightText(getVal(show, 'my-notes', 'my_notes'), highlightTokens);
  const displayGenericNotes = highlightText(getVal(show, 'notes'), highlightTokens);
  const previewUrl = getVal(show, 'screenshots', 'flickr');
  const file = getVal(show, 'filename', 'file');
  let price = getVal(show, 'list_price (USD)', 'list_price', 'price').replace(/\.0$/, '');
  if (price && !price.startsWith('$')) price = '$' + price;
  const source = getVal(show, 'aquisition', 'acquisition', 'source', 'gift');
  const link = getVal(show, 'link', 'url');

  const masterNotesHtml = displayMasterNotes
    ? `<div class="section-content master-notes"><i class="fa-solid fa-circle-info" title="Master Notes"></i> ${displayMasterNotes}</div>`
    : '';

  const hasSubOrPreview = Boolean(subtitleBadgesHtml || previewUrl);
  const subtitlesAndPreviewHtml = hasSubOrPreview
    ? `
      <div class="subtitles-preview-row">
        ${subtitleBadgesHtml ? `<div class="subtitle-badges-list">${subtitleBadgesHtml}</div>` : ''}
        ${previewUrl ? `<div class="preview-link"><i class="fa-solid fa-images" title="Preview / Screenshots"></i> <a href="${escapeHtml(previewUrl)}" target="_blank" rel="noopener">${escapeHtml(previewUrl)}</a></div>` : ''}
      </div>
    `
    : '';

  let secondaryNotesHtml = '';
  if (displayMyNotes) {
    secondaryNotesHtml += `<div class="section-title"><i class="fa-solid fa-note-sticky" title="My Notes"></i> My Notes</div><div class="section-content">${displayMyNotes}</div>`;
  }
  if (!displayMasterNotes && !displayMyNotes && displayGenericNotes) {
    secondaryNotesHtml += `<div class="section-title"><i class="fa-solid fa-circle-info" title="Notes"></i> Notes</div><div class="section-content">${displayGenericNotes}</div>`;
  }

  const hasFooterDetails = file || price || source || link;
  const childCollapsed = state.expandLevel <= 1 ? ' collapsed' : '';

  const copyText = [
    title,
    location,
    date,
    master,
    `${primaryMediaLabel}${size ? ` (${size})` : ''}`
  ].filter(Boolean).join(' | ');

  const safeCopyText = escapeHtml(copyText);
  const copyBtn = `<button type="button" class="copy-btn badge" data-copy="${safeCopyText}" title="Copy to clipboard"><i class="fa-regular fa-copy"></i></button>`;

  return `
    <div class="showcard child-card${childCollapsed}${isNft ? ' is-nft' : ''}">
      <div class="card-header child-header">
        <div class="child-header-main">
          <strong class="child-header-date">${escapeHtml(dateLocation || 'Unknown Date/Location')}</strong>
          <div class="child-header-badges">
            <div class="badge-group nowrap">
              ${isPending ? '<span class="badge badge-pending" title="Pending"><i class="fa-solid fa-clock"></i> Pending</span>' : ''}
              ${isIncomplete ? '<span class="badge badge-incomplete" title="Incomplete (missing files)"><i class="fa-solid fa-triangle-exclamation"></i> Incomplete</span>' : ''}
              ${langDisplay}
              ${headerMediaBadgesHtml}
              ${master ? `<span class="badge" title="Master"><i class="fa-solid fa-user-secret" title="Master"></i> ${escapeHtml(master)}</span>` : ''}
            </div>
            <div class="badge-group nowrap right-aligned">
              ${nftBadgeHtml}
              ${copyBtn}
            </div>
          </div>
        </div>
        <button type="button" class="card-toggle-btn" title="Expand / Collapse"><i class="fa-solid fa-chevron-up"></i></button>
      </div>

      <div class="card-details">
        <div class="card-body">
          <div class="badges-row">
            <div class="badge-group">
              ${bodyMediaBadgesHtml}
              ${size ? `<span class="badge" title="Main File Size"><i class="fa-solid fa-file" title="Main File Size"></i> ${escapeHtml(size)}</span>` : ''}
              ${time ? `<span class="badge" title="Runtime"><i class="fa-solid fa-clock" title="Runtime"></i> ${escapeHtml(time)}</span>` : ''}
              ${encora ? `<span class="badge" title="Encora ID"><i class="fa-solid fa-database" title="Encora ID"></i> <a href="https://encora.it/recordings/${encora}" target="_blank" rel="noopener"><u>${encora}</u></a></span>` : ''}
            </div>
          </div>

          ${displayCast ? `<div class="section-content"><i class="fa-solid fa-users" title="Cast"></i> ${displayCast}</div>` : ''}
          ${masterNotesHtml}
          ${subtitlesAndPreviewHtml}
          ${secondaryNotesHtml}

          ${hasFooterDetails ? '<hr>' : ''}
          ${hasFooterDetails ? `
            <div class="card-footer-details">
              <div>
                ${file ? `<div><i class="fa-solid fa-hard-drive" title="Filename"></i> <code>${escapeHtml(file)}</code></div>` : ''}
                ${price ? `<div><i class="fa-solid fa-tag" title="List Price"></i> Price: ${escapeHtml(price)}</div>` : ''}
              </div>
              <div>
                ${source ? `<span><i class="fa-solid fa-gift" title="Acquisition / Source"></i> ${escapeHtml(source)}</span><br>` : ''}
                ${link ? `<i class="fa-solid fa-link" title="Download Link"></i> <a href="${escapeHtml(link)}" target="_blank" rel="noopener">Download Link</a>` : ''}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}

function bindParentCardEvents(parentCard) {
  const parentHeader = parentCard.querySelector('.parent-header');
  if (parentHeader) {
    parentHeader.addEventListener('click', () => {
      parentCard.classList.toggle('collapsed');
    });
  }

  parentCard.querySelectorAll('.child-header').forEach(header => {
    header.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.copy-btn')) return;
      e.stopPropagation();
      const childCard = header.closest('.child-card');
      if (childCard) childCard.classList.toggle('collapsed');
    });
  });

  parentCard.querySelectorAll('.badge-sub-expandable').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isExpanded = btn.getAttribute('data-expanded') === 'true';
      btn.setAttribute('data-expanded', String(!isExpanded));
    });
  });

  parentCard.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const text = btn.getAttribute('data-copy');
      copyTextToClipboard(text)
        .then(() => {
          const originalHtml = btn.innerHTML;
          btn.innerHTML = '<i class="fa-solid fa-check"></i>';
          btn.classList.add('copied');
          setTimeout(() => {
            btn.innerHTML = originalHtml;
            btn.classList.remove('copied');
          }, 1500);
        })
        .catch(err => console.error('Copy failed:', err));
    });
  });
}

export function renderCatalog(shows, state, highlightTokens = []) {
  const container = document.getElementById('catalog-container');
  container.innerHTML = '';

  if (shows.length === 0) {
    container.innerHTML = '<div class="catalog-empty">No matching entries found.</div>';
    return;
  }

  const groupedShows = {};
  shows.forEach(show => {
    const title = getVal(show, 'title', 'show') || 'Unknown Production';
    if (!groupedShows[title]) groupedShows[title] = [];
    groupedShows[title].push(show);
  });

  const fragment = document.createDocumentFragment();

  Object.keys(groupedShows).forEach(title => {
    const group = groupedShows[title];
    const parentCard = document.createElement('div');
    const parentCollapsed = state.expandLevel === 0 ? ' collapsed' : '';
    parentCard.className = `showcard parent-card${parentCollapsed}`;

    const childrenHtml = group
      .map(show => buildChildCardHtml(show, title, state, highlightTokens))
      .join('');

    parentCard.innerHTML = `
      <div class="card-header parent-header">
        <h2 class="card-title">${escapeHtml(title)}</h2>
        <button type="button" class="card-toggle-btn" title="Expand / Collapse"><i class="fa-solid fa-chevron-up"></i></button>
      </div>
      <div class="card-details parent-details">
        ${childrenHtml}
      </div>
    `;

    bindParentCardEvents(parentCard);
    fragment.appendChild(parentCard);
  });

  container.appendChild(fragment);
}
