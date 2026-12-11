import { getVal, normalizeStr, escapeHtml } from './utils.js';
import { parseSubtitles, matchesSubtitleFilter, getPrioritySubLangs } from './badges.js';

export function getShowAudioLang(show) {
  return (getVal(show, 'lang', 'language') || 'EN').toUpperCase();
}

export function getShowParsedSubtitles(show, priorityLangs = ['en', 'de']) {
  if (Array.isArray(show._parsedSubtitles)) return show._parsedSubtitles;
  return parseSubtitles(getVal(show, 'subtitles'), priorityLangs);
}

function computeFilterCounts(textMatchedShows, state) {
  const showsForMediaCounts = textMatchedShows.filter(show => {
    const matchesAudio = state.selectedLangs.length === 0 || state.selectedLangs.includes(getShowAudioLang(show));
    const matchesSubs = matchesSubtitleFilter(getShowParsedSubtitles(show, state.prioritySubLangs), state.selectedSubLangs);
    return matchesAudio && matchesSubs;
  });

  const mediaCounts = {
    all: showsForMediaCounts.length,
    video: 0,
    audio: 0,
    play: 0,
    concert: 0
  };

  showsForMediaCounts.forEach(show => {
    const type = normalizeStr(getVal(show, 'type', 'media_type', 'media'));
    if (type.includes('video') || type.includes('highlight')) mediaCounts.video++;
    if (type.includes('audio') || type.includes('tracked')) mediaCounts.audio++;
    if (type.includes('play')) mediaCounts.play++;
    if (type.includes('concert')) mediaCounts.concert++;
  });

  if (['play', 'concert'].includes(state.currentFilter) && mediaCounts[state.currentFilter] === 0) {
    state.currentFilter = 'all';
  }

  const matchesActiveMedia = (show) => {
    if (state.currentFilter === 'all') return true;
    const type = normalizeStr(getVal(show, 'type', 'media_type', 'media'));
    if (state.currentFilter === 'video') {
      return type.includes('video') || type.includes('highlight');
    }
    if (state.currentFilter === 'audio') {
      return type.includes('audio') || type.includes('tracked');
    }
    return type.includes(state.currentFilter);
  };

  const showsForLangCounts = textMatchedShows.filter(show =>
    matchesActiveMedia(show) &&
    matchesSubtitleFilter(getShowParsedSubtitles(show, state.prioritySubLangs), state.selectedSubLangs)
  );

  const langCounts = {};
  showsForLangCounts.forEach(show => {
    const lang = getShowAudioLang(show);
    langCounts[lang] = (langCounts[lang] || 0) + 1;
  });

  state.selectedLangs.forEach(lang => {
    if (!(lang in langCounts)) langCounts[lang] = 0;
  });

  const showsForSubCounts = textMatchedShows.filter(show => {
    const matchesAudio = state.selectedLangs.length === 0 || state.selectedLangs.includes(getShowAudioLang(show));
    return matchesActiveMedia(show) && matchesAudio;
  });

  const subLangCounts = {};
  showsForSubCounts.forEach(show => {
    const langsInShow = new Set();
    getShowParsedSubtitles(show, state.prioritySubLangs).forEach(group => {
      group.normalizedLangs.forEach(l => langsInShow.add(l));
    });
    langsInShow.forEach(l => {
      subLangCounts[l] = (subLangCounts[l] || 0) + 1;
    });
  });

  state.selectedSubLangs.forEach(lang => {
    if (!(lang in subLangCounts)) subLangCounts[lang] = 0;
  });

  return { mediaCounts, langCounts, subLangCounts };
}

function renderLangDropdownHtml(langCounts, state) {
  const sortedLangs = Object.keys(langCounts).sort((a, b) => a.localeCompare(b));
  const hasSelectedLangs = state.selectedLangs.length > 0;

  const langOptionsHtml = sortedLangs.map(lang => `
    <label class="filter-option">
      <input type="checkbox" value="${escapeHtml(lang)}" ${state.selectedLangs.includes(lang) ? 'checked' : ''}>
      <span>${escapeHtml(lang)}</span>
      <span class="filter-count">(${langCounts[lang]})</span>
    </label>
  `).join('');

  return `
    <div class="filter-dropdown ${state.langDropdownOpen ? 'open' : ''} ${hasSelectedLangs ? 'has-selection' : ''}" id="lang-dropdown">
      <button type="button" class="filter-btn filter-dropdown-btn ${hasSelectedLangs ? 'active' : ''}" id="lang-dropdown-btn">
        <i class="fa-solid fa-language"></i> Lang <i class="fa-solid fa-chevron-down filter-chevron"></i>
      </button>
      <div class="filter-dropdown-menu" id="lang-dropdown-menu">
        <div class="filter-dropdown-scroll">
          ${langOptionsHtml || '<div class="dropdown-empty">No languages</div>'}
        </div>
        ${hasSelectedLangs ? '<button type="button" class="filter-reset-btn" id="lang-reset-btn">Reset</button>' : ''}
      </div>
    </div>
  `;
}

function renderSubsDropdownHtml(subLangCounts, state) {
  const hasSubsSelection = state.selectedSubLangs.length > 0;
  const priorityCandidates = state.prioritySubLangs && state.prioritySubLangs.length > 0
    ? state.prioritySubLangs
    : getPrioritySubLangs(state.allShows);

  const pinnedLangs = priorityCandidates.filter(lang => lang in subLangCounts);

  const renderSubOption = (lang) => `
    <label class="filter-option">
      <input type="checkbox" value="${escapeHtml(lang)}" ${state.selectedSubLangs.includes(lang) ? 'checked' : ''}>
      <span>${escapeHtml(lang)}</span>
      <span class="filter-count">(${subLangCounts[lang] || 0})</span>
    </label>
  `;

  const pinnedOptionsHtml = pinnedLangs.map(renderSubOption).join('');

  const remainingSortedLangs = Object.keys(subLangCounts)
    .filter(lang => !pinnedLangs.includes(lang))
    .sort((a, b) => a.localeCompare(b));

  const totalUniqueSubLangs = pinnedLangs.length + remainingSortedLangs.length;
  const exceedsLimit = totalUniqueSubLangs > 6;

  let visibleRemainingLangs = remainingSortedLangs;
  let hasHiddenLangs = false;

  if (exceedsLimit && remainingSortedLangs.length > 0) {
    const frequentRemaining = remainingSortedLangs.filter(
      lang => (subLangCounts[lang] || 0) >= 2 || state.selectedSubLangs.includes(lang)
    );
    if (frequentRemaining.length < remainingSortedLangs.length) {
      hasHiddenLangs = true;
      visibleRemainingLangs = state.showAllSubLangs ? remainingSortedLangs : frequentRemaining;
    }
  }

  const remainingOptionsHtml = visibleRemainingLangs.map(renderSubOption).join('');

  const showAllBtnHtml = hasHiddenLangs && !state.showAllSubLangs
    ? `<button type="button" class="filter-show-more-btn" id="subs-show-all-btn">show all (${totalUniqueSubLangs})</button>`
    : '';

  const resetBtnHtml = hasSubsSelection
    ? '<button type="button" class="filter-reset-btn" id="subs-reset-btn">Reset</button>'
    : '';

  const hasAnyOptions = pinnedOptionsHtml || remainingOptionsHtml;

  return `
    <div class="filter-dropdown subs-dropdown ${state.subsDropdownOpen ? 'open' : ''} ${hasSubsSelection ? 'has-selection' : ''}" id="subs-dropdown">
      <button type="button" class="filter-btn filter-dropdown-btn ${hasSubsSelection ? 'active' : ''}" id="subs-dropdown-btn">
        <i class="fa-solid fa-closed-captioning"></i> Subs <i class="fa-solid fa-chevron-down filter-chevron"></i>
      </button>
      <div class="filter-dropdown-menu" id="subs-dropdown-menu">
        <div class="filter-dropdown-scroll">
          ${pinnedOptionsHtml}
          ${pinnedOptionsHtml && remainingOptionsHtml ? '<div class="dropdown-divider"></div>' : ''}
          ${remainingOptionsHtml}
          ${!hasAnyOptions ? '<div class="dropdown-empty">No subtitles</div>' : ''}
        </div>
        ${showAllBtnHtml}
        ${resetBtnHtml}
      </div>
    </div>
  `;
}

function bindFilterBarEvents(container, state, callbacks) {
  const { onFilterChange, onLangChange, onSubsChange, onToggleAll } = callbacks;

  const syncDropdownClasses = () => {
    const lDrop = document.getElementById('lang-dropdown');
    const sDrop = document.getElementById('subs-dropdown');
    if (lDrop) lDrop.classList.toggle('open', state.langDropdownOpen);
    if (sDrop) sDrop.classList.toggle('open', state.subsDropdownOpen);
  };

  container.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      onFilterChange(btn.getAttribute('data-filter'));
    });
  });

  const langDropdown = document.getElementById('lang-dropdown');
  const langBtn = document.getElementById('lang-dropdown-btn');
  const langMenu = document.getElementById('lang-dropdown-menu');

  if (langDropdown && langBtn && langMenu) {
    langBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !state.langDropdownOpen;
      state.langDropdownOpen = willOpen;
      if (willOpen) {
        state.subsDropdownOpen = false;
        state.showAllSubLangs = false;
      }
      syncDropdownClasses();
    });

    langMenu.addEventListener('click', (e) => e.stopPropagation());

    langMenu.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        state.langDropdownOpen = true;
        const checked = Array.from(langMenu.querySelectorAll('input[type="checkbox"]:checked'))
          .map(input => input.value);
        onLangChange(checked);
      });
    });
  }

  const langResetBtn = document.getElementById('lang-reset-btn');
  if (langResetBtn) {
    langResetBtn.addEventListener('click', () => {
      state.langDropdownOpen = false;
      onLangChange([]);
    });
  }

  const subsDropdown = document.getElementById('subs-dropdown');
  const subsBtn = document.getElementById('subs-dropdown-btn');
  const subsMenu = document.getElementById('subs-dropdown-menu');

  if (subsDropdown && subsBtn && subsMenu) {
    subsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !state.subsDropdownOpen;
      state.subsDropdownOpen = willOpen;
      if (willOpen) {
        state.langDropdownOpen = false;
        state.showAllSubLangs = false;
        onSubsChange(state.selectedSubLangs);
        return;
      }
      state.showAllSubLangs = false;
      syncDropdownClasses();
    });

    subsMenu.addEventListener('click', (e) => e.stopPropagation());

    subsMenu.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        state.subsDropdownOpen = true;
        const checkedLangs = Array.from(subsMenu.querySelectorAll('input[type="checkbox"]:checked'))
          .map(input => input.value);
        onSubsChange(checkedLangs);
      });
    });
  }

  const subsShowAllBtn = document.getElementById('subs-show-all-btn');
  if (subsShowAllBtn) {
    subsShowAllBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.showAllSubLangs = true;
      state.subsDropdownOpen = true;
      onSubsChange(state.selectedSubLangs);
    });
  }

  const subsResetBtn = document.getElementById('subs-reset-btn');
  if (subsResetBtn) {
    subsResetBtn.addEventListener('click', () => {
      state.subsDropdownOpen = false;
      state.showAllSubLangs = false;
      onSubsChange([]);
    });
  }

  if (!window._filterOutsideClickBound) {
    window._filterOutsideClickBound = true;
    document.addEventListener('click', () => {
      state.langDropdownOpen = false;
      state.subsDropdownOpen = false;
      state.showAllSubLangs = false;
      syncDropdownClasses();
    });
  }

  const toggleAllBtn = document.getElementById('toggle-all-btn');
  if (toggleAllBtn) {
    toggleAllBtn.addEventListener('click', () => {
      onToggleAll();
    });
  }
}

export function renderFilterButtons(textMatchedShows, state, callbacks) {
  const container = document.getElementById('filter-container');
  if (!container) return;

  const { mediaCounts, langCounts, subLangCounts } = computeFilterCounts(textMatchedShows, state);

const filterConfigs = [
    { id: 'all', label: `All ${mediaCounts.all}`, iconHtml: '', show: true },
    { id: 'video', label: `${mediaCounts.video}`, iconHtml: '<i class="fa-solid fa-video"></i>', show: true },
    { id: 'audio', label: `${mediaCounts.audio}`, iconHtml: '<svg class="icon-speaker-svg" viewBox="0 0 240 512" aria-hidden="true"><title>Audio</title><path fill="currentColor" d="M16 160H100L224 52V460L100 352H16A16 16 0 0 1 0 336V176A16 16 0 0 1 16 160Z"/></svg>', show: true },
    { id: 'play', label: `(${mediaCounts.play})`, iconHtml: '<i class="fa-solid fa-masks-theater"></i>', show: mediaCounts.play > 0 },
    { id: 'concert', label: `(${mediaCounts.concert})`, iconHtml: '<i class="fa-solid fa-drum"></i>', show: mediaCounts.concert > 0 }
  ];

  const buttonsHtml = filterConfigs
    .filter(f => f.show)
    .map(f => `
      <button type="button" class="filter-btn ${state.currentFilter === f.id ? 'active' : ''}" data-filter="${f.id}">
        ${f.iconHtml ? `${f.iconHtml} ` : ''}${f.label}
      </button>
    `)
    .join('');

  const langDropdownHtml = renderLangDropdownHtml(langCounts, state);
  const subsDropdownHtml = renderSubsDropdownHtml(subLangCounts, state);

  let toggleLabel = 'Expand';
  let toggleIcon = 'fa-angle-down';
  if (state.expandLevel === 1) {
    toggleLabel = 'Expand All';
    toggleIcon = 'fa-angles-down';
  } else if (state.expandLevel === 2) {
    toggleLabel = 'Collapse All';
    toggleIcon = 'fa-angles-up';
  }

  container.innerHTML = `
    <div class="media-filter-group">
      ${buttonsHtml}
    </div>
    ${langDropdownHtml}
    ${subsDropdownHtml}
    <button type="button" class="filter-btn toggle-all-btn" id="toggle-all-btn">
      <i class="fa-solid ${toggleIcon}"></i> ${toggleLabel}
    </button>
  `;

  bindFilterBarEvents(container, state, callbacks);
}
