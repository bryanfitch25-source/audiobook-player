/* Ebook reader. Shares the phone app's IndexedDB layer, catalog, PC link,
 * and diagnostic logging with app.js (classic scripts, one global scope) --
 * this file only adds what's genuinely ebook-specific: the epub.js render
 * engine, reading controls, TOC, bookmarks, search, highlights, and
 * dictionary lookups. See app.js for pctDone/renderBookRow/
 * remoteToBookShape, which already branch on book.type === 'ebook' to keep
 * ebooks showing up correctly in the shared library/author views. */

// ---------- reader state ----------
let currentReaderBook = null;   // the book record (same shape idb 'books' entries have)
let epubBook = null;            // ePub() instance
let rendition = null;           // book.renderTo(...) result
let readerWakeLock = null;
let readerPushDebounce = null;
let readerLocalSaveDebounce = null;
let readerFontSizePct = 100;
let readerLineSpacingPct = 130;
let readerFontFamily = 'serif';
let readerTheme = 'parchment';
let readerLastRelocatedCfi = null;

function getCurrentReaderBook() { return currentReaderBook; }

const READER_FONT_STACKS = {
  serif: 'Iowan Old Style, "Palatino Linotype", Palatino, Georgia, "Times New Roman", serif',
  sans: '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
};

// ---------- epub.js theme registration ----------
// Two themes built from this app's own tokens instead of epub.js's stock
// white/black, so switching "dark mode" while reading still feels like The
// Pattern rather than a generic reader dropped into it.
function registerReaderThemes(rendition) {
  rendition.themes.register('parchment', {
    body: { background: '#ece0c8 !important', color: '#171310 !important' },
    'a, a:visited': { color: '#6d5729 !important' },
  });
  rendition.themes.register('night', {
    body: { background: '#171310 !important', color: '#ece0c8 !important' },
    'a, a:visited': { color: '#e8c979 !important' },
  });
}

function applyReaderThemeAndFonts() {
  if (!rendition) return;
  rendition.themes.select(readerTheme);
  rendition.themes.fontSize(readerFontSizePct + '%');
  rendition.themes.font(READER_FONT_STACKS[readerFontFamily] || READER_FONT_STACKS.serif);
  rendition.themes.override('line-height', String(readerLineSpacingPct / 100));
  $('font-size-label').textContent = readerFontSizePct + '%';
  $('line-spacing-label').textContent = readerLineSpacingPct + '%';
  document.querySelectorAll('.theme-swatch').forEach((el) => {
    el.classList.toggle('active', el.dataset.theme === readerTheme);
  });
  $('font-family-select').value = readerFontFamily;
}

// ---------- opening a book ----------
async function openReader(bookId) {
  const book = normalizeBook(await idbGet('books', bookId));
  if (!book) return;
  await openReaderWithBook(book);
}

async function openReaderWithBook(book) {
  currentReaderBook = book;
  $('reader-title').textContent = book.title;
  showView('reader');
  updateConnStatus();
  setReaderFullscreen(false); // always open with chrome visible, regardless of how the last book was left

  const isPureStream = !!(book.streamUrl && !book.offline);
  $('btn-reader-keep-offline').classList.toggle('hidden', !isPureStream);
  $('btn-reader-keep-offline').textContent = 'Keep this book offline';

  $('reader-pane').innerHTML = '';
  $('reader-progress-label').textContent = Math.round(book.percent || 0) + '%';
  $('reader-progress-scrub').value = String(Math.round((book.percent || 0) * 10));

  await checkpoint(`reader: opening "${book.title}" (${isPureStream ? 'streamed' : 'local'})`);

  let data;
  try {
    if (isPureStream) {
      const res = await fetch(book.streamUrl);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      data = await res.arrayBuffer();
    } else {
      const rec = await idbGetReconstitutedBlob(book.blobId);
      if (!rec) throw new Error('This book is not available offline and there is no PC connection to stream it from.');
      data = await rec.blob.arrayBuffer();
    }
  } catch (e) {
    await checkpoint('reader: failed to load "' + book.title + '": ' + (e && e.message ? e.message : String(e)));
    alert('Could not open this book: ' + (e && e.message ? e.message : String(e)));
    showView('library');
    return;
  }

  epubBook = ePub(data);
  rendition = epubBook.renderTo('reader-pane', {
    width: '100%',
    height: '100%',
    flow: 'paginated',
    spread: 'none',
  });
  registerReaderThemes(rendition);
  applyReaderThemeAndFonts();

  rendition.on('relocated', onReaderRelocated);
  rendition.on('rendered', () => reapplyStoredHighlights());
  await rendition.display(book.cfi || undefined);

  // Percent-based progress needs a generated locations map -- built once per
  // open, off the main render path so the first page shows immediately.
  epubBook.ready.then(() => epubBook.locations.generate(1600)).then(() => {
    if (currentReaderBook === book) updateReaderProgressFromRendition();
  }).catch(() => {});

  await acquireReaderWakeLock();
  wireReaderTapZones();
  wireReaderTextSelection();
}

function onReaderRelocated(location) {
  if (!currentReaderBook) return;
  const cfi = location.start.cfi;
  readerLastRelocatedCfi = cfi;
  currentReaderBook.cfi = cfi;
  updateReaderProgressFromRendition(cfi);
  scheduleReaderProgressSave();
}

function updateReaderProgressFromRendition(cfi) {
  if (!epubBook || !epubBook.locations || !epubBook.locations.length()) return;
  const c = cfi || readerLastRelocatedCfi;
  if (!c) return;
  const pct = Math.round(epubBook.locations.percentageFromCfi(c) * 100);
  currentReaderBook.percent = pct;
  $('reader-progress-label').textContent = pct + '%';
  $('reader-progress-scrub').value = String(pct * 10);
  updateReaderTimeLeft();
}

// Rough estimate, same spirit as the audio player's "remaining time"
// readout -- not meant to be precise, just a useful signal. Average adult
// silent-reading speed is commonly cited around 200-250 wpm; 230 splits
// the difference.
const READER_WORDS_PER_MINUTE = 230;
function updateReaderTimeLeft() {
  const el = $('reader-time-left');
  try {
    const section = rendition.currentLocation().start;
    const doc = rendition.getContents()[0] && rendition.getContents()[0].document;
    if (!doc) { el.textContent = ''; return; }
    const text = doc.body ? doc.body.textContent || '' : '';
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    // location.displayed gives {page, total} for the current section's pagination.
    const disp = section.displayed || { page: 1, total: 1 };
    const wordsLeftInSection = Math.max(0, words * (1 - disp.page / Math.max(1, disp.total)));
    const minutesLeft = Math.round(wordsLeftInSection / READER_WORDS_PER_MINUTE);
    el.textContent = minutesLeft > 0 ? `~${minutesLeft} min left in chapter` : '';
  } catch (e) {
    el.textContent = '';
  }
}

// Local IndexedDB write on every page turn (cheap), PC push debounced so
// rapid page-turning doesn't flood the network -- same spirit as the audio
// player's 10s saveProgressTimer, just event-driven instead of interval-driven
// since reading position only changes on an explicit turn.
function scheduleReaderProgressSave() {
  if (!currentReaderBook) return;
  currentReaderBook.lastPlayed = Date.now();

  clearTimeout(readerLocalSaveDebounce);
  readerLocalSaveDebounce = setTimeout(() => {
    if (!currentReaderBook) return;
    if (!currentReaderBook.streamUrl || currentReaderBook.offline) {
      idbPut('books', currentReaderBook).catch(() => {});
    }
  }, 400);

  if (currentReaderBook.streamUrl && !currentReaderBook.offline && window.PCLink) {
    clearTimeout(readerPushDebounce);
    readerPushDebounce = setTimeout(() => {
      if (!currentReaderBook) return;
      PCLink.pushProgress(currentReaderBook.sourceServerId, {
        cfi: currentReaderBook.cfi,
        percent: currentReaderBook.percent || 0,
        bookmarks: currentReaderBook.bookmarks || [],
        highlights: currentReaderBook.highlights || [],
      });
    }, 3000);
  }
}

function persistReaderBookmarksAndHighlightsNow() {
  if (!currentReaderBook) return;
  if (!currentReaderBook.streamUrl || currentReaderBook.offline) {
    idbPut('books', currentReaderBook).catch(() => {});
  } else if (window.PCLink) {
    PCLink.pushProgress(currentReaderBook.sourceServerId, {
      cfi: currentReaderBook.cfi,
      percent: currentReaderBook.percent || 0,
      bookmarks: currentReaderBook.bookmarks || [],
      highlights: currentReaderBook.highlights || [],
    });
  }
}

async function acquireReaderWakeLock() {
  try {
    if ('wakeLock' in navigator) readerWakeLock = await navigator.wakeLock.request('screen');
  } catch (e) {} // best-effort -- e.g. denied, or unsupported
}
function releaseReaderWakeLock() {
  if (readerWakeLock) { readerWakeLock.release().catch(() => {}); readerWakeLock = null; }
}

function closeReader() {
  scheduleReaderProgressSave();
  releaseReaderWakeLock();
  if (rendition) { try { rendition.destroy(); } catch (e) {} rendition = null; }
  if (epubBook) { try { epubBook.destroy(); } catch (e) {} epubBook = null; }
  currentReaderBook = null;
  showView('library');
  renderLibrary();
}

// Called from app.js's removeBookRecordFromDevice when the book currently
// open in the reader is the one being removed (e.g. "remove offline copy"
// tapped from the library row while the same book happens to be open).
function closeReaderOnRemoval() {
  releaseReaderWakeLock();
  if (rendition) { try { rendition.destroy(); } catch (e) {} rendition = null; }
  if (epubBook) { try { epubBook.destroy(); } catch (e) {} epubBook = null; }
  currentReaderBook = null;
  if (viewReader.classList.contains('active')) showView('library');
}

// ---------- page-turn tap zones ----------
function wireReaderTapZones() {
  $('reader-tap-prev').onclick = () => { if (rendition) rendition.prev(); };
  $('reader-tap-next').onclick = () => { if (rendition) rendition.next(); };
  $('reader-tap-center').onclick = () => toggleReaderFullscreen();
}

// Hides the topbar/progress-bar/keep-offline chrome so the reading pane
// fills the screen -- toggled via the topbar button, a tap in the middle of
// the page (the standard ereader gesture: edges turn pages, center toggles
// chrome), or the small always-visible X in the corner while full screen is
// on, so there's never a state with no way back out.
function setReaderFullscreen(on) {
  viewReader.classList.toggle('reader-fullscreen', on);
  $('btn-reader-exit-fullscreen').classList.toggle('hidden', !on);
  // The pane's available height changes when the chrome above/below it is
  // hidden or shown; epub.js paginates against whatever size it last saw,
  // so it has to be told explicitly once the layout has actually settled.
  if (rendition) requestAnimationFrame(() => requestAnimationFrame(() => rendition.resize()));
}
function toggleReaderFullscreen() {
  setReaderFullscreen(!viewReader.classList.contains('reader-fullscreen'));
}

// ---------- keep offline / remove ----------
async function keepOfflineEbook() {
  if (!currentReaderBook || !currentReaderBook.streamUrl || currentReaderBook.offline) return;
  const btn = $('btn-reader-keep-offline');
  const original = currentReaderBook;
  btn.disabled = true;
  try {
    await checkpoint(`reader: keep offline: fetching "${original.title}"`);
    const res = await fetch(original.streamUrl);
    if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
    const contentType = res.headers.get('content-type') || 'application/epub+zip';
    const total = Number(res.headers.get('content-length')) || original.sizeBytes || 0;

    const FLUSH_BYTES = 8 * 1024 * 1024;
    const reader = res.body.getReader();
    const parts = [];
    let buffer = [];
    let bufferedBytes = 0;
    let received = 0;
    const flush = () => {
      if (!buffer.length) return;
      parts.push(new Blob(buffer, { type: contentType }));
      buffer = [];
      bufferedBytes = 0;
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer.push(value);
      bufferedBytes += value.length;
      received += value.length;
      if (bufferedBytes >= FLUSH_BYTES) flush();
      const pct = total ? Math.round((received / total) * 100) : 0;
      btn.textContent = `Keeping offline... ${pct}%`;
    }
    flush();
    const blob = new Blob(parts, { type: contentType });
    parts.length = 0;

    await checkpoint(`reader: keep offline: writing "${original.title}" to IndexedDB (${fmtBytes(blob.size)})`);
    const blobId = uid();
    await idbPutBlobChunked(blobId, blob, contentType, (done, count) => {
      btn.textContent = `Saving... ${Math.round((done / count) * 100)}%`;
    });

    const record = {
      id: uid(),
      type: 'ebook',
      title: original.title,
      author: original.author,
      series: original.series || null,
      seriesNumber: original.seriesNumber,
      blobId,
      cfi: original.cfi,
      percent: original.percent || 0,
      bookmarks: original.bookmarks || [],
      highlights: original.highlights || [],
      sizeBytes: blob.size,
      addedDate: Date.now(),
      lastPlayed: Date.now(),
      offline: true,
      streamUrl: original.streamUrl,
      sourceServerId: original.sourceServerId,
      sourceServerUrl: original.sourceServerUrl,
    };
    await idbPut('books', record);
    clearDiagLogMarker();

    currentReaderBook = record;
    btn.classList.add('hidden');
    updateConnStatus();
    await renderLibrary();
    await refreshStorageBar();
  } catch (e) {
    await checkpoint('reader: keep offline: failed: ' + (e && e.message ? e.message : String(e)));
    alert('Could not save this book offline: ' + (e && e.message ? e.message : String(e)));
  } finally {
    btn.disabled = false;
    btn.textContent = 'Keep this book offline';
  }
}

// ---------- table of contents ----------
async function openReaderToc() {
  if (!epubBook) return;
  const nav = await epubBook.loaded.navigation;
  const list = $('reader-toc-list');
  list.innerHTML = '';
  (nav.toc || []).forEach((item) => {
    const li = document.createElement('li');
    li.className = 'chapter-row';
    li.textContent = item.label.trim();
    li.addEventListener('click', () => {
      rendition.display(item.href);
      $('modal-reader-toc').classList.add('hidden');
    });
    list.appendChild(li);
  });
  $('modal-reader-toc').classList.remove('hidden');
}

// ---------- bookmarks ----------
function renderReaderBookmarks() {
  const list = $('reader-bookmarks-list');
  const empty = $('reader-bookmarks-empty');
  list.innerHTML = '';
  const bookmarks = (currentReaderBook && currentReaderBook.bookmarks) || [];
  empty.classList.toggle('hidden', bookmarks.length > 0);
  bookmarks.forEach((bm, i) => {
    const li = document.createElement('li');
    li.className = 'chapter-row';
    li.innerHTML = `<span>${escapeHtml(bm.label)}</span>`;
    li.addEventListener('click', () => {
      rendition.display(bm.cfi);
      $('modal-reader-bookmarks').classList.add('hidden');
    });
    const removeBtn = document.createElement('button');
    removeBtn.className = 'row-remove-offline';
    removeBtn.innerHTML = '&#10005;';
    removeBtn.setAttribute('aria-label', 'Remove bookmark');
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      currentReaderBook.bookmarks.splice(i, 1);
      persistReaderBookmarksAndHighlightsNow();
      renderReaderBookmarks();
    });
    li.appendChild(removeBtn);
    list.appendChild(li);
  });
}

function toggleBookmarkAtCurrentPosition() {
  if (!currentReaderBook || !rendition) return;
  const loc = rendition.currentLocation();
  if (!loc || !loc.start) return;
  const cfi = loc.start.cfi;
  if (!currentReaderBook.bookmarks) currentReaderBook.bookmarks = [];
  const idx = currentReaderBook.bookmarks.findIndex((b) => b.cfi === cfi);
  if (idx >= 0) {
    currentReaderBook.bookmarks.splice(idx, 1);
    $('btn-reader-bookmark').innerHTML = '&#9825;';
  } else {
    let label = 'Bookmark';
    try {
      const doc = rendition.getContents()[0] && rendition.getContents()[0].document;
      const text = (doc && doc.body && doc.body.textContent || '').trim().slice(0, 60);
      if (text) label = text + '...';
    } catch (e) {}
    currentReaderBook.bookmarks.push({ cfi, label });
    $('btn-reader-bookmark').innerHTML = '&#9829;';
  }
  persistReaderBookmarksAndHighlightsNow();
}

// ---------- in-book search ----------
async function runReaderSearch(query) {
  const status = $('reader-search-status');
  const list = $('reader-search-results');
  list.innerHTML = '';
  if (!query || query.trim().length < 2) { status.textContent = ''; return; }
  status.textContent = 'Searching...';

  const results = [];
  try {
    for (const item of epubBook.spine.spineItems) {
      await item.load(epubBook.load.bind(epubBook));
      const found = item.find(query.trim());
      results.push(...found);
      item.unload();
      if (results.length >= 50) break;
    }
  } catch (e) {}

  status.textContent = results.length ? `${results.length} result${results.length === 1 ? '' : 's'}` : 'No results found.';
  results.slice(0, 50).forEach((r) => {
    const li = document.createElement('li');
    li.className = 'chapter-row';
    li.textContent = r.excerpt;
    li.addEventListener('click', () => {
      rendition.display(r.cfi);
      $('modal-reader-search').classList.add('hidden');
    });
    list.appendChild(li);
  });
}

// ---------- text selection: highlights + dictionary ----------
let pendingSelection = null; // { cfiRange, text }

function wireReaderTextSelection() {
  rendition.on('selected', (cfiRange, contents) => {
    pendingSelection = { cfiRange, text: contents.window.getSelection().toString() };
    const picker = $('highlight-picker');
    picker.classList.remove('hidden');
  });
  rendition.on('relocated', () => $('highlight-picker').classList.add('hidden'));
}

function applyHighlight(color) {
  if (!pendingSelection || !currentReaderBook || !rendition) return;
  const { cfiRange, text } = pendingSelection;
  try {
    rendition.annotations.highlight(cfiRange, {}, () => {}, 'epub-highlight', { fill: color, 'fill-opacity': '0.35' });
  } catch (e) {}
  if (!currentReaderBook.highlights) currentReaderBook.highlights = [];
  currentReaderBook.highlights.push({ cfi: cfiRange, color, note: '', text: (text || '').slice(0, 300) });
  persistReaderBookmarksAndHighlightsNow();
  $('highlight-picker').classList.add('hidden');
  pendingSelection = null;
}

function reapplyStoredHighlights() {
  if (!currentReaderBook || !rendition) return;
  (currentReaderBook.highlights || []).forEach((h) => {
    try { rendition.annotations.highlight(h.cfi, {}, () => {}, 'epub-highlight', { fill: h.color, 'fill-opacity': '0.35' }); } catch (e) {}
  });
}

// Best-effort, never blocks reading -- offline or a lookup miss just closes
// the popup with a plain "not found" message rather than erroring.
async function lookUpDictionaryWord() {
  if (!pendingSelection || !pendingSelection.text) return;
  const word = pendingSelection.text.trim().split(/\s+/)[0].replace(/[^a-zA-Z'-]/g, '');
  if (!word) return;
  $('highlight-picker').classList.add('hidden');
  $('dictionary-word').textContent = word;
  $('dictionary-body').textContent = 'Looking it up...';
  $('modal-reader-dictionary').classList.remove('hidden');
  try {
    const res = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word));
    if (!res.ok) throw new Error('not found');
    const data = await res.json();
    const meaning = data[0] && data[0].meanings && data[0].meanings[0];
    const def = meaning && meaning.definitions && meaning.definitions[0];
    $('dictionary-body').textContent = def ? `(${meaning.partOfSpeech}) ${def.definition}` : 'No definition found.';
  } catch (e) {
    $('dictionary-body').textContent = 'No definition found (or you are offline).';
  }
}

// ---------- event wiring ----------
function wireReaderEvents() {
  $('btn-reader-back').addEventListener('click', closeReader);
  $('btn-reader-keep-offline').addEventListener('click', keepOfflineEbook);

  // Tap zones (prev/next/center) are wired per-book-open by
  // wireReaderTapZones() instead of here, since .onclick assignment there
  // safely replaces itself on each open rather than stacking duplicate
  // addEventListener handlers across repeated opens.
  $('btn-reader-fullscreen').addEventListener('click', () => toggleReaderFullscreen());
  $('btn-reader-exit-fullscreen').addEventListener('click', () => setReaderFullscreen(false));

  $('btn-reader-toc').addEventListener('click', openReaderToc);
  $('btn-close-reader-toc').addEventListener('click', () => $('modal-reader-toc').classList.add('hidden'));

  $('btn-reader-bookmark').addEventListener('click', () => {
    toggleBookmarkAtCurrentPosition();
    renderReaderBookmarks();
    $('modal-reader-bookmarks').classList.remove('hidden');
  });
  $('btn-close-reader-bookmarks').addEventListener('click', () => $('modal-reader-bookmarks').classList.add('hidden'));

  $('btn-reader-search').addEventListener('click', () => {
    $('reader-search-input').value = '';
    $('reader-search-results').innerHTML = '';
    $('reader-search-status').textContent = '';
    $('modal-reader-search').classList.remove('hidden');
  });
  $('btn-close-reader-search').addEventListener('click', () => $('modal-reader-search').classList.add('hidden'));
  let searchDebounce = null;
  $('reader-search-input').addEventListener('input', (e) => {
    clearTimeout(searchDebounce);
    const q = e.target.value;
    searchDebounce = setTimeout(() => runReaderSearch(q), 400);
  });

  $('btn-reader-settings').addEventListener('click', () => $('modal-reader-settings').classList.remove('hidden'));
  $('btn-close-reader-settings').addEventListener('click', () => $('modal-reader-settings').classList.add('hidden'));
  $('btn-font-smaller').addEventListener('click', () => { readerFontSizePct = Math.max(70, readerFontSizePct - 10); applyReaderThemeAndFonts(); });
  $('btn-font-larger').addEventListener('click', () => { readerFontSizePct = Math.min(200, readerFontSizePct + 10); applyReaderThemeAndFonts(); });
  $('btn-spacing-smaller').addEventListener('click', () => { readerLineSpacingPct = Math.max(100, readerLineSpacingPct - 10); applyReaderThemeAndFonts(); });
  $('btn-spacing-larger').addEventListener('click', () => { readerLineSpacingPct = Math.min(200, readerLineSpacingPct + 10); applyReaderThemeAndFonts(); });
  $('font-family-select').addEventListener('change', (e) => { readerFontFamily = e.target.value; applyReaderThemeAndFonts(); });
  document.querySelectorAll('.theme-swatch').forEach((el) => {
    el.addEventListener('click', () => { readerTheme = el.dataset.theme; applyReaderThemeAndFonts(); });
  });

  $('reader-progress-scrub').addEventListener('change', (e) => {
    if (!epubBook || !epubBook.locations || !epubBook.locations.length()) return;
    const pct = parseFloat(e.target.value) / 1000;
    const cfi = epubBook.locations.cfiFromPercentage(pct);
    if (cfi) rendition.display(cfi);
  });

  document.querySelectorAll('.highlight-swatch').forEach((el) => {
    el.addEventListener('click', () => applyHighlight(el.dataset.color));
  });
  $('btn-dictionary-lookup').addEventListener('click', lookUpDictionaryWord);
  $('btn-close-reader-dictionary').addEventListener('click', () => $('modal-reader-dictionary').classList.add('hidden'));

  document.addEventListener('click', (e) => {
    const picker = $('highlight-picker');
    if (!picker.classList.contains('hidden') && !picker.contains(e.target)) picker.classList.add('hidden');
  });
}

document.addEventListener('DOMContentLoaded', wireReaderEvents);
