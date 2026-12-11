import { normalizeStr, getVal, renderCatalogStats } from './utils.js';
import { parseSubtitles, matchesSubtitleFilter, getPrioritySubLangs, sortSubLangs } from './badges.js';
import { initTheme } from './theme.js';
import { initInfoHub, renderRecentAdditions, renderNftHighlights, renderMyMasters, renderHotWants } from './hub.js';
import { renderFilterButtons, getShowAudioLang } from './filters.js';
import { renderCatalog } from './cards.js';
import { buildShowSearchFields, parseBulkSearchQueries, matchAndRankShows } from './search.js';

const SPREADSHEET_URL = 'https://docs.google.com/spreadsheets/d/1FSgFA8Q2097dSFyUqh1ttkQvuzNSn3O8Qi3xlmGG4OE';
const BASE_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRFLXmcxhCukoZ49uM8o6XV8dILDUB51kDuH14e6ebmEpZiip3WbV4IYExQzUt00B93RH1rfIOsXT61/pub?gid=0&single=true&output=csv';
const CSV_URL = `${BASE_CSV_URL}&_=${Date.now()}`;

const state = {
  allShows: [],
  prioritySubLangs: ['en', 'de'],
  currentFilter: 'video',
  selectedLangs: [],
  langDropdownOpen: false,
  selectedSubLangs: [],
  subsDropdownOpen: false,
  showAllSubLangs: false,
  expandLevel: 1,
  multilineSearch: false
};

function stripLeadingArticle(title) {
  return title.replace(/^(?:the|a|an|der|die|das)\s+/i, '').trim();
}

function sortShows(shows) {
  shows.sort((a, b) => {
    const titleA = getVal(a, 'title', 'show');
    const titleB = getVal(b, 'title', 'show');
    const titleCmp = stripLeadingArticle(titleA).localeCompare(
      stripLeadingArticle(titleB),
      undefined,
      { sensitivity: 'base', numeric: true }
    ) || titleA.localeCompare(titleB, undefined, { sensitivity: 'base', numeric: true });
    if (titleCmp !== 0) return titleCmp;

    const dateA = getVal(a, 'date');
    const dateB = getVal(b, 'date');
    const dateCmp = dateB.localeCompare(dateA, undefined, { sensitivity: 'base', numeric: true });
    if (dateCmp !== 0) return dateCmp;

    const locA = getVal(a, 'location');
    const locB = getVal(b, 'location');
    const locCmp = locA.localeCompare(locB, undefined, { sensitivity: 'base', numeric: true });
    if (locCmp !== 0) return locCmp;

    const verA = getVal(a, 'version');
    const verB = getVal(b, 'version');
    return verA.localeCompare(verB, undefined, { sensitivity: 'base', numeric: true });
  });
}

function prepareShows(shows) {
  shows.forEach(show => {
    show._parsedSubtitles = parseSubtitles(getVal(show, 'subtitles'));
  });

  state.prioritySubLangs = getPrioritySubLangs(shows);

  shows.forEach(show => {
    show._parsedSubtitles.forEach(group => {
      group.langs = sortSubLangs(group.langs, state.prioritySubLangs);
      group.normalizedLangs = sortSubLangs(group.normalizedLangs, state.prioritySubLangs);
    });
    show._searchFields = buildShowSearchFields(show);
  });

  sortShows(shows);
}

function applyActiveFilters(shows) {
  return shows.filter(show => {
    const type = normalizeStr(getVal(show, 'type', 'media_type', 'media'));
    let matchesMedia = state.currentFilter === 'all';
    if (!matchesMedia) {
      if (state.currentFilter === 'video') {
        matchesMedia = type.includes('video') || type.includes('highlight');
      } else if (state.currentFilter === 'audio') {
        matchesMedia = type.includes('audio') || type.includes('tracked');
      } else {
        matchesMedia = type.includes(state.currentFilter);
      }
    }
    const showLang = getShowAudioLang(show);
    const matchesLang = state.selectedLangs.length === 0 || state.selectedLangs.includes(showLang);
    const matchesSubs = matchesSubtitleFilter(show._parsedSubtitles, state.selectedSubLangs);
    return matchesMedia && matchesLang && matchesSubs;
  });
}

function getActiveSearchField() {
  return state.multilineSearch
    ? document.getElementById('search-textarea')
    : document.getElementById('search-input');
}

function getSearchQueryValue() {
  const field = getActiveSearchField();
  return field ? field.value : '';
}

function setSearchQueryValue(value) {
  const inputEl = document.getElementById('search-input');
  const textareaEl = document.getElementById('search-textarea');
  if (inputEl) inputEl.value = value;
  if (textareaEl) textareaEl.value = value;
}

function setMultilineSearchMode(enabled, focusField = true) {
  const inputEl = document.getElementById('search-input');
  const textareaEl = document.getElementById('search-textarea');
  const toggleBtn = document.getElementById('search-multiline-btn');
  if (!inputEl || !textareaEl || !toggleBtn) return;

  const currentValue = getSearchQueryValue();
  state.multilineSearch = Boolean(enabled);

  if (state.multilineSearch) {
    textareaEl.value = currentValue;
    inputEl.hidden = true;
    textareaEl.hidden = false;
    toggleBtn.classList.add('active');
    toggleBtn.setAttribute('aria-pressed', 'true');
    if (focusField) textareaEl.focus();
  } else {
    const singleLineValue = currentValue
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean)
      .join(' // ');
    inputEl.value = singleLineValue;
    textareaEl.hidden = true;
    inputEl.hidden = false;
    toggleBtn.classList.remove('active');
    toggleBtn.setAttribute('aria-pressed', 'false');
    if (focusField) inputEl.focus();
  }
}

function syncClearButton(rawValue) {
  const clearBtn = document.getElementById('search-clear-btn');
  if (clearBtn) {
    clearBtn.hidden = rawValue.length === 0;
  }
}

function updateCatalog() {
  const rawQuery = getSearchQueryValue();
  syncClearButton(rawQuery);

  const parsedQueries = parseBulkSearchQueries(rawQuery);
  const textMatchedShows = matchAndRankShows(state.allShows, parsedQueries);
  const highlightTokens = parsedQueries.flatMap(q => q.tokens);

  renderFilterButtons(textMatchedShows, state, {
    onFilterChange: (newFilter) => {
      state.currentFilter = newFilter;
      updateCatalog();
    },
    onLangChange: (newLangs) => {
      state.selectedLangs = newLangs;
      updateCatalog();
    },
    onSubsChange: (newSubLangs) => {
      state.selectedSubLangs = newSubLangs;
      updateCatalog();
    },
    onToggleAll: () => {
      state.expandLevel = (state.expandLevel + 1) % 3;
      updateCatalog();
    }
  });

  const finalShows = applyActiveFilters(textMatchedShows);
  renderCatalog(finalShows, state, highlightTokens);
}

function navigateToCatalogSearch(searchQuery, expandLevel = 2) {
  if (state.multilineSearch) {
    setMultilineSearchMode(false, false);
  }
  setSearchQueryValue(searchQuery);
  state.currentFilter = 'all';
  state.selectedLangs = [];
  state.selectedSubLangs = [];
  state.expandLevel = expandLevel;
  updateCatalog();

  const searchWrapper = document.getElementById('search-wrapper');
  if (searchWrapper) {
    searchWrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function showLoadError() {
  const loadingEl = document.getElementById('loading');
  if (!loadingEl) return;

  loadingEl.style.display = 'block';
  loadingEl.innerHTML = `
    <div class="error-text">
      <i class="fa-solid fa-triangle-exclamation"></i>
      Failed to load the catalog data. Please click <a href="${SPREADSHEET_URL}" target="_blank" rel="noopener">here</a>.
    </div>
  `;
}

function bindSearchControls() {
  const inputEl = document.getElementById('search-input');
  const textareaEl = document.getElementById('search-textarea');
  const clearBtn = document.getElementById('search-clear-btn');
  const multilineBtn = document.getElementById('search-multiline-btn');

  if (inputEl) {
    inputEl.addEventListener('input', () => {
      updateCatalog();
    });

    inputEl.addEventListener('paste', (e) => {
      const pastedText = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      if (pastedText.includes('\n')) {
        e.preventDefault();
        setMultilineSearchMode(true, false);
        textareaEl.value = pastedText;
        textareaEl.focus();
        updateCatalog();
      }
    });
  }

  if (textareaEl) {
    textareaEl.addEventListener('input', () => {
      updateCatalog();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      setSearchQueryValue('');
      updateCatalog();
      const activeField = getActiveSearchField();
      if (activeField) activeField.focus();
    });
  }

  if (multilineBtn) {
    multilineBtn.addEventListener('click', () => {
      setMultilineSearchMode(!state.multilineSearch, true);
      updateCatalog();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initInfoHub();
  bindSearchControls();

  const spreadsheetLink = document.getElementById('spreadsheet-link');
  if (spreadsheetLink) {
    spreadsheetLink.href = SPREADSHEET_URL;
  }

  const loadingEl = document.getElementById('loading');
  const loadTimeout = setTimeout(showLoadError, 10000);

  Papa.parse(CSV_URL, {
    download: true,
    header: true,
    skipEmptyLines: true,
    complete: function(results) {
      clearTimeout(loadTimeout);
      if (!results.data || results.data.length === 0) {
        showLoadError();
        return;
      }
      if (loadingEl) loadingEl.style.display = 'none';
      state.allShows = results.data;
      prepareShows(state.allShows);

      const handleHighlightSelect = (selectedShow) => {
        const title = getVal(selectedShow, 'title', 'show');
        const rawDate = getVal(selectedShow, 'date');
        const master = getVal(selectedShow, 'master');
        navigateToCatalogSearch([title, rawDate, master].filter(Boolean).join(' '), 2);
      };

      renderRecentAdditions(state.allShows, handleHighlightSelect);
      renderHotWants(state.allShows, handleHighlightSelect);
      renderNftHighlights(state.allShows, handleHighlightSelect);
      renderMyMasters(state.allShows, handleHighlightSelect);
      updateCatalog();
      renderCatalogStats(state.allShows, navigateToCatalogSearch);
    },
    error: function(err) {
      clearTimeout(loadTimeout);
      console.error(err);
      showLoadError();
    }
  });
});
