'use strict';

(function () {

const PB = window.PeaBoxShared;
const api = window.api;
const RendererDom = window.PeaBoxRenderer && window.PeaBoxRenderer.dom;
if (!RendererDom) throw new Error('PeaBox renderer DOM module is missing.');
const { $, $$, el, icon, badgeFor, setHidden, toast } = RendererDom;

const RendererContext = window.PeaBoxRenderer && window.PeaBoxRenderer.context;
if (!RendererContext) throw new Error('PeaBox renderer context module is missing.');
const { S, settings, currentEntry, nameOf, notify } = RendererContext;
const RendererPaths = window.PeaBoxRenderer && window.PeaBoxRenderer.paths;
if (!RendererPaths) throw new Error('PeaBox renderer path module is missing.');
const { relativeFrom, relativeToRoot, samePath } = RendererPaths;
const RendererModal = window.PeaBoxRenderer && window.PeaBoxRenderer.modal;
if (!RendererModal) throw new Error('PeaBox renderer modal module is missing.');
const { showModal, modalChoice, modalInput } = RendererModal;
const RendererSearch = window.PeaBoxRenderer && window.PeaBoxRenderer.search;
if (!RendererSearch) throw new Error('PeaBox renderer search module is missing.');
const {
  bindSearch, toggleReplaceRow, openWorkspaceReplace, replaceAllFlow,
  clearResults, runSearch, searchMatchRanges, renderSearchResults, appendHighlighted
} = RendererSearch;
const RendererGit = window.PeaBoxRenderer && window.PeaBoxRenderer.git;
if (!RendererGit) throw new Error('PeaBox renderer Git module is missing.');
const {
  gitCodeFor, maybeRefreshGit, changeCode, applyGitFiles, updateGitTreeBadges,
  refreshGit, renderGitNoRepo, renderGit, gitRow, gitAction, gitSimple,
  discardChange, openDiff, openHunkDiff, openFileHistory, openFileBlame,
  refreshBranches, validateBranchName, switchBranch, createBranch,
  deleteBranchFlow, amendCommitFlow, commitChanges, gitBulk, gitFullFetch
} = RendererGit;
const RendererGitGutter = window.PeaBoxRenderer && window.PeaBoxRenderer.gitGutter;
if (!RendererGitGutter) throw new Error('PeaBox renderer Git gutter module is missing.');
const {
  gitRelativePath, scheduleGitGutter, updateGitGutter, applyGitGutter,
  scheduleBlameFetch, fetchBlame, blameForLine, toggleInlineBlame,
  applyInlineBlame, clearInlineBlame, wireBlameHover
} = RendererGitGutter;
const RendererLsp = window.PeaBoxRenderer && window.PeaBoxRenderer.lsp;
if (!RendererLsp) throw new Error('PeaBox renderer LSP module is missing.');
const {
  lspRow, showLspServers, showLanguageProfiles, openLspStart, wireLspToEditor,
  activeLspServer, currentLspParams, openLspLocation, goToDefinition,
  findLspReferences, renameSymbolLsp
} = RendererLsp;
const RendererAi = window.PeaBoxRenderer && window.PeaBoxRenderer.ai;
if (!RendererAi) throw new Error('PeaBox renderer AI module is missing.');
const { initAi, openAiChat, openAiSettings } = RendererAi;
const RendererDebug = window.PeaBoxRenderer && window.PeaBoxRenderer.debug;
if (!RendererDebug) throw new Error('PeaBox renderer Debug module is missing.');
const {
  startDebugFlow, stopDebugSession, debugContinue, debugStepOver, debugStepIn,
  debugStepOut, toggleBreakpoint, applyBreakpointDecorations,
  debugToggleBreakpointAtCursor, wireDebugUi
} = RendererDebug;

window.PeaBoxRenderer.host = {
  showModal, showView, reloadEntry, refreshExplorer, openFile, maybeRefreshGit,
  openVirtual, showOutput, persistSoon, scheduleGitGutter,
  ensureFileIndex, createTerminal, showPanel,
  settingsRow, textInput, checkbox, selectInput
};

// Monaco cancels in-flight word-highlight requests when the editor model changes.
// The cancellation rejects with "Canceled"; it is expected during fast tab switches.
window.addEventListener('unhandledrejection', (event) => {
  const reason = event && event.reason;
  const message = reason && reason.message ? reason.message : String(reason || '');
  const stack = (reason && reason.stack) || '';
  if (message === 'Canceled' && stack.includes('monaco-editor')) event.preventDefault();
});

/* ---------------- modals ---------------- */

/* ---------------- context menu ---------------- */

function hideContextMenu() {
  const menu = $('contextMenu');
  menu.classList.add('hidden');
  menu.replaceChildren();
  if (S.menuCleanup) { S.menuCleanup(); S.menuCleanup = null; }
}

function showContextMenu(x, y, items) {
  hideContextMenu();
  const menu = $('contextMenu');
  items.forEach((item) => {
    if (item.separator) { menu.appendChild(el('div', 'context-sep')); return; }
    const btn = el('button', 'context-item' + (item.danger ? ' danger' : ''));
    btn.appendChild(icon(item.icon || 'file'));
    btn.appendChild(el('span', null, item.label));
    btn.disabled = !!item.disabled;
    btn.onclick = () => { hideContextMenu(); item.run(); };
    menu.appendChild(btn);
  });
  menu.classList.remove('hidden');
  menu.style.left = Math.min(x, window.innerWidth - 210) + 'px';
  menu.style.top = Math.min(y, window.innerHeight - menu.offsetHeight - 8) + 'px';

  const close = (event) => {
    if (event.type === 'keydown' && event.key !== 'Escape') return;
    if (event.type === 'pointerdown' && menu.contains(event.target)) return;
    hideContextMenu();
  };
  document.addEventListener('pointerdown', close, true);
  document.addEventListener('keydown', close, true);
  window.addEventListener('blur', hideContextMenu, { once: true });
  document.addEventListener('scroll', hideContextMenu, true);
  S.menuCleanup = () => {
    document.removeEventListener('pointerdown', close, true);
    document.removeEventListener('keydown', close, true);
    document.removeEventListener('scroll', hideContextMenu, true);
  };
}

/* ---------------- theme / layout ---------------- */

function themeIdForSettings() {
  return PB.sanitizeThemeId(settings().monacoTheme) ||
    (settings().theme === 'light' ? 'peabox-light' : 'peabox-dark');
}

function applyTerminalThemes() {
  for (const session of S.terminals.values()) {
    if (session.term) session.term.options.theme = terminalTheme();
  }
}

async function chooseThemeFlow() {
  const originalId = themeIdForSettings();
  let selectedId = originalId;
  const body = el('div', 'theme-picker');
  body.appendChild(el('p', null, 'Preview a theme, then apply it. Cancel restores your current theme.'));
  const list = el('div', 'modal-list theme-list');
  body.appendChild(list);
  const note = el('div', 'theme-preview-note');
  body.appendChild(note);
  const rows = new Map();

  const select = (id) => {
    selectedId = id;
    const meta = PB.themeById(id) || PB.themeById(originalId);
    for (const [themeId, row] of rows) {
      const active = themeId === id;
      row.classList.toggle('selected', active);
      row.setAttribute('aria-pressed', String(active));
      const badge = row.querySelector('.theme-current');
      if (badge) badge.textContent = active ? 'Previewing' : (themeId === originalId ? 'Current' : '');
    }
    note.textContent = meta ? meta.description : '';
    applyTheme(id);
    applyTerminalThemes();
  };

  for (const meta of PB.themes()) {
    const row = el('button', 'modal-item theme-item');
    row.type = 'button';
    row.dataset.themeId = meta.id;
    row.setAttribute('aria-pressed', String(meta.id === selectedId));
    const swatches = el('div', 'theme-swatches');
    for (const color of meta.swatches) {
      const swatch = el('span', 'theme-swatch');
      swatch.style.background = color;
      swatches.appendChild(swatch);
    }
    const text = el('div', 'mi-body');
    text.appendChild(el('div', 'mi-title', meta.label));
    text.appendChild(el('div', 'mi-sub', meta.description));
    const badge = el('span', 'theme-current', meta.id === originalId ? 'Current' : '');
    row.append(swatches, text, badge);
    row.onmouseenter = () => select(meta.id);
    row.onfocus = () => select(meta.id);
    row.onclick = () => select(meta.id);
    rows.set(meta.id, row);
    list.appendChild(row);
  }
  select(originalId);

  const result = await showModal({
    title: 'Choose Theme',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Apply', value: 'apply', class: 'primary' }],
    onReady: () => { const current = rows.get(selectedId); if (current) current.focus(); }
  });
  if (result !== 'apply') {
    applyTheme(originalId);
    applyTerminalThemes();
    return;
  }
  const chosen = PB.themeById(selectedId) || PB.themeById('peabox-dark');
  settings().theme = chosen.uiTheme;
  settings().monacoTheme = chosen.id;
  applyTheme();
  applyTerminalThemes();
  persistSoon();
  toast('Theme: ' + chosen.label, 'success', 1800);
}

function resolvedTheme() {
  const current = document.documentElement.dataset.theme;
  if (current === 'light' || current === 'dark') return current;
  return settings().theme === 'light' ? 'light' : 'dark';
}

function resolvedMonacoTheme() {
  return themeIdForSettings();
}

function applyTheme(themeId) {
  const id = PB.sanitizeThemeId(themeId || settings().monacoTheme) || themeIdForSettings();
  const meta = PB.themeById(id);
  const ui = meta ? meta.uiTheme : (settings().theme === 'light' ? 'light' : 'dark');
  document.documentElement.dataset.theme = ui;
  if (meta) document.documentElement.dataset.themeId = meta.id;
  else delete document.documentElement.dataset.themeId;
  const btn = $('themeBtn');
  btn.replaceChildren(icon(ui === 'dark' ? 'sun' : 'moon'));
  btn.title = ui === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  if (S.editor) monaco.editor.setTheme(meta ? meta.id : resolvedMonacoTheme());
}

function applyLayout() {
  const s = settings();
  document.documentElement.style.setProperty('--sidebar-width', s.sidebarWidth + 'px');
  document.documentElement.style.setProperty('--panel-height', s.panelHeight + 'px');
  $('sidebar').classList.toggle('collapsed', !s.showSidebar);
  $('spacesStatus').textContent = 'Spaces: ' + s.tabSize;
}

function applyEditorOptions() {
  if (!S.editor) return;
  const s = settings();
  S.editor.updateOptions({
    fontSize: s.fontSize,
    fontFamily: s.fontFamily,
    tabSize: s.tabSize,
    wordWrap: s.wordWrap ? 'on' : 'off',
    minimap: { enabled: s.minimap },
    stickyScroll: s.stickyScroll
  });
  if (S.editor2) {
    S.editor2.updateOptions({
      fontSize: s.fontSize,
      fontFamily: s.fontFamily,
      tabSize: s.tabSize,
      wordWrap: s.wordWrap ? 'on' : 'off',
      minimap: { enabled: s.minimap },
      stickyScroll: s.stickyScroll
    });
  }
  $('spacesStatus').textContent = 'Spaces: ' + s.tabSize;
}

function bindResizers() {
  const sidebar = $('sidebar');
  const sidebarResizer = $('sidebarResizer');
  sidebarResizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebar.getBoundingClientRect().width;
    sidebarResizer.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const width = PB.clamp(startWidth + ev.clientX - startX, 180, 520);
      document.documentElement.style.setProperty('--sidebar-width', width + 'px');
    };
    const up = () => {
      sidebarResizer.removeEventListener('pointermove', move);
      sidebarResizer.removeEventListener('pointerup', up);
      settings().sidebarWidth = Math.round(sidebar.getBoundingClientRect().width);
      persistSoon();
    };
    sidebarResizer.addEventListener('pointermove', move);
    sidebarResizer.addEventListener('pointerup', up);
  });

  const panel = $('panel');
  const panelResizer = $('panelResizer');
  panelResizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = panel.getBoundingClientRect().height;
    panelResizer.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const height = PB.clamp(startHeight + startY - ev.clientY, 120, 700);
      document.documentElement.style.setProperty('--panel-height', height + 'px');
    };
    const up = () => {
      panelResizer.removeEventListener('pointermove', move);
      panelResizer.removeEventListener('pointerup', up);
      settings().panelHeight = Math.round(panel.getBoundingClientRect().height);
      persistSoon();
      if (S.activeTerminal) fitTerminal(S.activeTerminal);
    };
    panelResizer.addEventListener('pointermove', move);
    panelResizer.addEventListener('pointerup', up);
  });
}

function persistSoon() {
  if (!S.state) return;
  clearTimeout(S.persistTimer);
  S.persistTimer = setTimeout(() => persistNow(), 250);
}

function captureCurrentPosition() {
  const entry = currentEntry();
  if (!entry || !S.editor) return;
  const pos = S.editor.getPosition();
  if (pos) {
    entry.cursorLine = pos.lineNumber;
    entry.cursorColumn = pos.column;
  }
  entry.scrollTop = S.editor.getScrollTop();
}

/* ---------------- navigation history ---------------- */

function pushNav(path, line, column) {
  if (!path) return;
  const stack = S.navHistory;
  const top = stack[S.navIndex];
  // Skip duplicate entries for the same location.
  if (top && top.path === path && (top.line || 1) === (line || 1) && (top.column || 1) === (column || 1)) return;
  // New navigation truncates any forward history.
  if (S.navIndex < stack.length - 1) stack.length = S.navIndex + 1;
  stack.push({ path, line: line || 1, column: column || 1 });
  if (stack.length > 80) stack.shift();
  S.navIndex = stack.length - 1;
}

function navJump(stackIndex) {
  const stack = S.navHistory;
  if (!stack || stackIndex < 0 || stackIndex >= stack.length || stackIndex === S.navIndex) return;
  const target = stack[stackIndex];
  S.navIndex = stackIndex;
  S.navNavigating = true;
  openFile(target.path, target.line, target.column).finally(() => { S.navNavigating = false; });
}

function navBack() {
  navJump(S.navIndex - 1);
}

function navForward() {
  navJump(S.navIndex + 1);
}

function cycleTabs(direction) {
  const keys = Array.from(S.models.keys());
  if (!keys.length) return;
  const currentIndex = keys.indexOf(S.current);
  const nextIndex = (currentIndex + direction + keys.length) % keys.length;
  activateEntry(keys[nextIndex]);
}

function reopenClosedEditor() {
  if (!S.recentlyClosed || !S.recentlyClosed.length) { toast('No recently closed editors.', 'info', 1800); return; }
  const path = S.recentlyClosed.pop();
  openFile(path).catch(() => toast('Could not reopen ' + nameOf(path), 'warn'));
}

function collectSession() {
  captureCurrentPosition();
  const active = currentEntry();
  const tabs = [];
  for (const entry of S.models.values()) {
    if (entry.virtual || !entry.path) continue;
    tabs.push({
      path: entry.path,
      line: entry.cursorLine || 1,
      column: entry.cursorColumn || 1,
      scrollTop: entry.scrollTop || 0
    });
  }
  return {
    version: 1,
    workspace: S.root,
    activeTab: active && !active.virtual ? active.path : (tabs[0] ? tabs[0].path : null),
    tabs: tabs
  };
}

function sessionSoon() {
  if (!S.state) return;
  clearTimeout(S.sessionTimer);
  S.sessionTimer = setTimeout(() => {
    api.session.save(collectSession()).catch(() => {});
  }, 450);
}

function sessionNow() {
  if (!S.state) return Promise.resolve();
  clearTimeout(S.sessionTimer);
  return api.session.save(collectSession()).catch(() => {});
}

function persistNow() {
  if (!S.state) return;
  S.state.lastFolder = S.root;
  S.state.roots = S.roots.slice();
  S.state.openFiles = Array.from(S.models.values()).filter((e) => !e.virtual && e.path).map((e) => e.path);
  const cur = currentEntry();
  S.state.activeFile = cur && !cur.virtual ? cur.path : null;
  sessionSoon();
  return api.app.saveState(S.state).catch((err) => toast('Could not save session: ' + err.message, 'error'));
}

/* ---------------- views ---------------- */

function showView(view) {
  const map = { explorer: 'explorerView', search: 'searchView', git: 'gitView', outline: 'outlineView' };
  Object.values(map).forEach((id) => setHidden($(id), true));
  setHidden($(map[view] || 'explorerView'), false);
  $$('.activity[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  if (view === 'git') refreshGit();
  if (view === 'search') setTimeout(() => $('searchInput').focus(), 20);
}

function toggleSidebar(force) {
  const s = settings();
  s.showSidebar = force === undefined ? !s.showSidebar : !!force;
  applyLayout();
  persistSoon();
  if (S.activeTerminal) fitTerminal(S.activeTerminal);
}

/* ---------------- editor ---------------- */

let monacoReadyResolve;
const monacoReady = new Promise((resolve) => { monacoReadyResolve = resolve; });

function initMonaco() {
  // Monaco's default factory produces a relative importScripts URL, which is
  // invalid inside a blob worker on file://. Build the same bootstrap proxy
  // with absolute URLs; workerMain.js then loads the right language module on
  // demand, so TS/JS/JSON/CSS/HTML services work from a portable build.
  const monacoRoot = new URL('./node_modules/monaco-editor/min/', document.baseURI).href;
  const workerEntry = new URL('vs/base/worker/workerMain.js', monacoRoot).href;
  const workerProxy = URL.createObjectURL(new Blob([[
    'globalThis.MonacoEnvironment = { baseUrl: ' + JSON.stringify(monacoRoot) + ' };',
    'importScripts(' + JSON.stringify(workerEntry) + ');'
  ].join('\n')], { type: 'text/javascript' }));
  self.MonacoEnvironment = { getWorkerUrl: () => workerProxy };
  require.config({ paths: { vs: './node_modules/monaco-editor/min/vs' } });
  require(['vs/editor/editor.main'], () => {
    // Language services are separate contributions registered by editor.main;
    // they must be requested after it has loaded so the AMD loader can find them.
    require([
      'vs/language/typescript/monaco.contribution',
      'vs/language/json/monaco.contribution',
      'vs/language/css/monaco.contribution',
      'vs/language/html/monaco.contribution'
    ], () => {
    monaco.editor.defineTheme('peabox-dark', {
      base: 'vs-dark', inherit: true,
      rules: [
        { token: 'comment', foreground: '6f7c93', fontStyle: 'italic' },
        { token: 'keyword', foreground: '8ab4ff' },
        { token: 'string', foreground: 'a8d98b' },
        { token: 'number', foreground: 'e8c06a' },
        { token: 'type', foreground: '7fd6d0' }
      ],
      colors: {
        'editor.background': '#0f1116',
        'editor.foreground': '#dbe2ee',
        'editorLineNumber.foreground': '#4d5a70',
        'editorLineNumber.activeForeground': '#94a3ba',
        'editor.selectionBackground': '#24324a',
        'editor.inactiveSelectionBackground': '#1c2638',
        'editor.lineHighlightBackground': '#151b26',
        'editorCursor.foreground': '#4c8dff',
        'editorIndentGuide.background1': '#222a39',
        'editorIndentGuide.activeBackground1': '#3a4a63',
        'editorWidget.background': '#151922',
        'editorWidget.border': '#354054',
        'editorSuggestWidget.background': '#151922',
        'editorSuggestWidget.selectedBackground': '#26344c',
        'editorHoverWidget.background': '#151922',
        'editorHoverWidget.border': '#354054',
        'scrollbarSlider.background': '#35405480',
        'scrollbarSlider.hoverBackground': '#4d5a70a0'
      }
    });
    monaco.editor.defineTheme('peabox-light', {
      base: 'vs', inherit: true,
      rules: [
        { token: 'comment', foreground: '7a879c', fontStyle: 'italic' },
        { token: 'keyword', foreground: '1f5fd0' },
        { token: 'string', foreground: '2b7a3f' },
        { token: 'number', foreground: '9a6100' }
      ],
      colors: {
        'editor.background': '#fbfcfe',
        'editor.foreground': '#263244',
        'editor.lineHighlightBackground': '#f0f4fa',
        'editor.selectionBackground': '#cfe0ff',
        'editorCursor.foreground': '#2563eb',
        'editorWidget.background': '#f2f5fa',
        'editorWidget.border': '#c0cbdb',
        'editorSuggestWidget.background': '#f2f5fa',
        'editorSuggestWidget.selectedBackground': '#dbe8ff',
        'editorHoverWidget.background': '#f2f5fa',
        'editorHoverWidget.border': '#c0cbdb'
      }
    });
    monaco.editor.defineTheme('peabox-solarized-dark', {
      base: 'vs-dark', inherit: true,
      rules: [
        { token: 'comment', foreground: '586e75', fontStyle: 'italic' },
        { token: 'keyword', foreground: '859900' },
        { token: 'string', foreground: '2aa198' },
        { token: 'number', foreground: 'd33682' }
      ],
      colors: {
        'editor.background': '#002b36',
        'editor.foreground': '#839496',
        'editor.lineHighlightBackground': '#073642',
        'editor.selectionBackground': '#073642',
        'editorCursor.foreground': '#93a1a1'
      }
    });
    monaco.editor.defineTheme('peabox-high-contrast', {
      base: 'hc-black', inherit: true,
      rules: [],
      colors: { 'editor.background': '#000000', 'editor.foreground': '#ffffff' }
    });

    S.editor = monaco.editor.create($('editor'), {
      theme: resolvedMonacoTheme(),
      automaticLayout: true,
      fontSize: settings().fontSize,
      fontFamily: settings().fontFamily,
      tabSize: settings().tabSize,
      wordWrap: settings().wordWrap ? 'on' : 'off',
      minimap: { enabled: settings().minimap },
      glyphMargin: true,
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      renderWhitespace: 'selection',
      renderLineHighlight: 'all',
      scrollBeyondLastLine: false,
      padding: { top: 10, bottom: 10 },
      overviewRulerBorder: false,
      fixedOverflowWidgets: true,
      bracketPairColorization: { enabled: true },
      guides: { bracketPairs: true, indentation: true },
      autoClosingBrackets: 'always',
      autoClosingQuotes: 'always',
      autoIndent: 'full',
      formatOnType: false
    });

    S.editor.onDidChangeCursorPosition((e) => {
      $('position').textContent = 'Ln ' + e.position.lineNumber + ', Col ' + e.position.column;
      const entry = currentEntry();
      if (entry) {
        entry.cursorLine = e.position.lineNumber;
        entry.cursorColumn = e.position.column;
        sessionSoon();
      }
    });
    S.editor.onDidChangeModel(() => updateEol());
    // Clicking the glyph margin toggles a breakpoint at that line.
    S.editor.onMouseDown((event) => {
      const type = event && event.target && event.target.type;
      const GLYPH_MARGIN = (monaco.editor.MouseTargetType && monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) || 4;
      if (type !== GLYPH_MARGIN) return;
      const entry = currentEntry();
      if (!entry || !event.target.position) return;
      toggleBreakpoint(entry.path, event.target.position.lineNumber);
    });
    monacoReadyResolve();
    });
  });
}

function updateEol() {
  if (!S.editor || !S.editor.getModel()) { $('eolStatus').textContent = '—'; return; }
  $('eolStatus').textContent = S.editor.getModel().getEOL() === '\r\n' ? 'CRLF' : 'LF';
}

function updateStatus() {
  const entry = currentEntry();
  $('language').textContent = entry ? languageLabel(entry) : 'Plain Text';
  const sizeEl = $('sizeStatus');
  if (sizeEl) sizeEl.textContent = entry && entry.size ? PB.formatBytes(entry.size) : '';
  updateEol();
  updateEncodingStatus();
  updateDirtyStatus();
  updatePositionStatus();
}

function languageLabel(entry) {
  if (!entry) return 'Plain Text';
  if (entry.virtual) return 'Diff';
  const lang = PB.normalizeLanguage(entry.path);
  return lang.charAt(0).toUpperCase() + lang.slice(1);
}

function updatePositionStatus() {
  if (!S.editor) return;
  const pos = S.editor.getPosition();
  if (!pos) { $('position').textContent = 'Ln 1, Col 1'; return; }
  $('position').textContent = 'Ln ' + pos.lineNumber + ', Col ' + pos.column;
}

function updateDirtyStatus() {
  const dirty = Array.from(S.models.values()).filter((e) => e.dirty && !e.virtual).length;
  $('dirtyStatus').textContent = dirty ? dirty + ' unsaved' : '';
  $('dirtyStatus').style.display = dirty ? '' : 'none';
}

/* ---------------- workspace ---------------- */

function showWelcome(show) {
  setHidden($('welcome'), !show);
}

function syncWelcome() {
  showWelcome(!currentEntry());
}

async function loadWorkspace(tree, options) {
  options = options || {};
  S.root = tree.root;
  S.roots = [tree.root];
  S.rootChildren = tree.children || [];
  S.treeCache.clear();
  S.expanded.clear();
  S.selectedPath = null;
  S.fileIndex = null;
  S.fileIndexRoot = null;
  S.git = null;
  S.gitFiles = {};
  S.navHistory = [];
  S.navIndex = -1;
  S.recentlyClosed = [];
  S.blameCache.clear();
  exitCompare();
  stopDebugSession(true);
  $('workspace').textContent = S.root;
  $('workspace').title = S.root;
  $('workspaceBtn').title = S.root;
  renderExplorer();
  hideContextMenu();
  if (!options.keepRecent) {
    S.state.recent = [S.root].concat((S.state.recent || []).filter((x) => x.toLowerCase() !== S.root.toLowerCase())).slice(0, 12);
  }
  renderRecent();
  setHidden($('gitSummary'), false);
  refreshGit();
  refreshBranches();
  api.workspace.watchStart(S.root).catch(() => {});
  persistSoon();
  if (!options.silent) toast('Opened ' + PB.basename(S.root), 'success', 1800);
}

async function openWorkspaceDialog() {
  try {
    const tree = await api.workspace.choose();
    if (!tree) return;
    await loadWorkspace(tree);
    showView('explorer');
  } catch (err) { toast(err.message, 'error'); }
}

async function addRootFolder() {
  try {
    const tree = await api.workspace.choose();
    if (!tree) return;
    if (S.roots.some((root) => samePath(root, tree.root))) { toast('Folder already in workspace.', 'info', 2000); return; }
    S.roots.push(tree.root);
    S.treeCache.set(tree.root, tree.children || []);
    S.expanded.add(tree.root);
    invalidateFileIndex();
    renderExplorer();
    persistSoon();
    toast('Added ' + PB.basename(tree.root), 'success', 1800);
  } catch (err) { toast(err.message, 'error'); }
}

function removeRoot(root) {
  if (!root || samePath(root, S.root) || S.roots.length <= 1) {
    toast('The primary workspace folder cannot be removed.', 'warn');
    return;
  }
  S.roots = S.roots.filter((candidate) => !samePath(candidate, root));
  S.treeCache.delete(root);
  S.expanded.delete(root);
  invalidateFileIndex();
  renderExplorer();
  persistSoon();
  toast('Removed ' + PB.basename(root), 'success', 1800);
}

function invalidateFileIndex() {
  S.fileIndex = null;
  S.fileIndexRoot = null;
}

async function restoreExtraRoots() {
  const saved = (S.state && S.state.roots) || [];
  for (const dir of saved) {
    if (!dir || samePath(dir, S.root) || S.roots.some((root) => samePath(root, dir))) continue;
    try {
      const tree = await api.workspace.load(dir);
      if (!tree) continue;
      S.roots.push(tree.root);
      S.treeCache.set(tree.root, tree.children || []);
      S.expanded.add(tree.root);
    } catch { /* skip stale folders */ }
  }
  if (S.roots.length > 1) renderExplorer();
}

async function openWorkspacePath(dir) {
  try {
    const tree = await api.workspace.load(dir);
    if (!tree) { toast('Folder not found: ' + dir, 'error'); return false; }
    await loadWorkspace(tree, { silent: true });
    return true;
  } catch (err) {
    toast(err.message, 'error');
    return false;
  }
}

async function openRecent(dir) {
  const ok = await openWorkspacePath(dir);
  if (!ok) {
    S.state.recent = (S.state.recent || []).filter((x) => x !== dir);
    renderRecent();
    persistSoon();
  }
}

function removeRecent(dir) {
  S.state.recent = (S.state.recent || []).filter((x) => x !== dir);
  renderRecent();
  persistSoon();
}

function renderRecent() {
  const host = $('recent');
  host.replaceChildren();
  const items = (S.state && S.state.recent) || [];
  if (!items.length) {
    host.appendChild(el('div', 'muted small', 'Projects you open will appear here.'));
    return;
  }
  items.forEach((dir) => {
    const row = el('div', 'recent-item');
    const body = el('div', 'recent-body');
    body.append(el('div', 'recent-name', PB.basename(dir) || dir), el('div', 'recent-path', dir));
    const remove = el('button', 'mini-btn', '');
    remove.appendChild(icon('close'));
    remove.title = 'Remove from recent';
    remove.onclick = (e) => { e.stopPropagation(); removeRecent(dir); };
    row.append(icon('folder'), body, remove);
    row.title = dir;
    row.onclick = () => openRecent(dir);
    host.appendChild(row);
  });
}

/* ---------------- explorer ---------------- */

function renderExplorer() {
  const host = $('tree');
  host.replaceChildren();
  if (!S.roots || !S.roots.length) { host.textContent = S.root ? 'This folder is empty.' : 'Open a folder to begin.'; host.classList.toggle('empty', true); return; }
  host.classList.toggle('empty', false);
  for (const root of S.roots) {
    const header = el('div', 'tree-root-header');
    header.appendChild(el('span', 'root-name', PB.basename(root)));
    header.title = root;
    if (!samePath(root, S.root)) {
      const remove = el('button', 'mini-btn root-remove', '');
      remove.appendChild(icon('close'));
      remove.title = 'Remove ' + PB.basename(root) + ' from workspace';
      remove.setAttribute('aria-label', remove.title);
      remove.onclick = (e) => { e.stopPropagation(); removeRoot(root); };
      header.appendChild(remove);
    }
    host.appendChild(header);
    const kids = S.treeCache.get(root);
    const childHost = el('div', 'tree-children');
    host.appendChild(childHost);
    if (kids) {
      appendNodes(kids, childHost, 0, root);
    } else {
      childHost.classList.add('loading');
      childHost.textContent = 'Loading…';
      loadChildren(root).then(() => renderExplorer());
    }
  }
}

function appendNodes(nodes, host, depth) {
  for (const node of nodes) {
    const row = createTreeRow(node, depth);
    host.appendChild(row);
    if (node.dir && S.expanded.has(node.path)) {
      const kids = S.treeCache.get(node.path);
      const childHost = el('div', 'tree-children');
      host.appendChild(childHost);
      if (kids) appendNodes(kids, childHost, depth + 1);
      else {
        childHost.classList.add('loading');
        childHost.textContent = 'Loading…';
        loadChildren(node.path).then(() => renderExplorer());
      }
    }
  }
}

function createTreeRow(node, depth) {
  const row = el('div', 'tree-row ' + (node.dir ? 'dir' : 'file'));
  row.style.setProperty('--depth', depth);
  row.dataset.path = node.path;
  row.tabIndex = 0;
  row.setAttribute('role', 'treeitem');
  row.setAttribute('aria-level', String(depth + 1));
  row.classList.toggle('selected', S.selectedPath === node.path);
  row.title = node.path;

  if (node.dir) {
    const open = S.expanded.has(node.path);
    row.setAttribute('aria-expanded', String(open));
    row.appendChild(icon(open ? 'chevron-down' : 'chevron-right', 'icon chevron'));
    row.appendChild(icon(open ? 'folder-open' : 'folder', 'icon folder-icon'));
  } else {
    row.appendChild(el('span', 'spacer'));
    row.appendChild(badgeFor(node.path));
  }
  row.appendChild(el('span', 'tree-name', node.name));
  if (!node.dir) {
    const code = gitCodeFor(node.path);
    if (code) row.appendChild(el('span', 'tree-git git-' + code, code));
  }

  row.onclick = (e) => {
    e.stopPropagation();
    S.selectedPath = node.path;
    $$('.tree-row.selected').forEach((n) => n.classList.remove('selected'));
    row.classList.add('selected');
    if (node.dir) toggleFolder(node);
    else openFile(node.path);
  };

  row.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (node.dir) toggleFolder(node); else openFile(node.path);
    } else if (e.key === 'ArrowRight' && node.dir && !S.expanded.has(node.path)) {
      e.preventDefault(); toggleFolder(node);
    } else if (e.key === 'ArrowLeft' && node.dir && S.expanded.has(node.path)) {
      e.preventDefault(); toggleFolder(node);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const rows = $$('.tree-row', $('tree'));
      const index = rows.indexOf(row);
      const next = rows[index + (e.key === 'ArrowDown' ? 1 : -1)];
      if (next) next.focus();
    }
  };

  row.oncontextmenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    S.selectedPath = node.path;
    $$('.tree-row.selected').forEach((n) => n.classList.remove('selected'));
    row.classList.add('selected');
    showTreeMenu(e.clientX, e.clientY, node);
  };

  return row;
}

async function loadChildren(dir) {
  try {
    const kids = await api.workspace.children(dir);
    S.treeCache.set(dir, kids);
    return kids;
  } catch (err) {
    S.expanded.delete(dir);
    toast('Could not read folder: ' + err.message, 'error');
    return [];
  }
}

async function toggleFolder(node) {
  if (S.expanded.has(node.path)) {
    S.expanded.delete(node.path);
    renderExplorer();
    return;
  }
  S.expanded.add(node.path);
  if (!S.treeCache.has(node.path)) await loadChildren(node.path);
  renderExplorer();
}

async function refreshExplorer() {
  if (!S.root) return;
  const expanded = Array.from(S.expanded);
  try {
    const tree = await api.workspace.refresh(S.root);
    S.rootChildren = tree.children || [];
    S.treeCache.clear();
    for (const dir of expanded) {
      try { S.treeCache.set(dir, await api.workspace.children(dir)); } catch { S.expanded.delete(dir); }
    }
    renderExplorer();
    S.fileIndex = null;
    S.fileIndexRoot = null;
  } catch (err) { toast('Refresh failed: ' + err.message, 'error'); }
}

function targetDir() {
  if (!S.selectedPath) return S.root;
  if (S.selectedPath === S.root) return S.root;
  const node = findNode(S.selectedPath);
  if (node && node.dir) return node.path;
  return PB.dirname(S.selectedPath);
}

function findNode(target, nodes) {
  nodes = nodes || S.rootChildren;
  for (const node of nodes) {
    if (node.path === target) return node;
    if (node.dir) {
      const kids = S.treeCache.get(node.path);
      if (kids) {
        const hit = findNode(target, kids);
        if (hit) return hit;
      }
    }
  }
  return null;
}

function showTreeMenu(x, y, node) {
  const items = [];
  if (!node.dir) items.push({ label: 'Open', icon: 'file', run: () => openFile(node.path) });
  items.push(
    { label: 'New File…', icon: 'file-plus', run: () => createFileFlow(node.dir ? node.path : PB.dirname(node.path)) },
    { label: 'New Folder…', icon: 'folder-plus', run: () => createFolderFlow(node.dir ? node.path : PB.dirname(node.path)) },
    { separator: true },
    { label: 'Rename…', icon: 'edit', run: () => renameNode(node) },
    { label: 'Delete', icon: 'trash', danger: true, run: () => deleteNode(node) },
    { separator: true },
    { label: 'Copy Path', icon: 'copy', run: () => copyText(node.path) },
    { label: 'Copy Relative Path', icon: 'copy', run: () => copyText(relativeToRoot(node.path)) },
    { label: 'Reveal in File Explorer', icon: 'external', run: () => api.file.reveal(node.path).catch((e) => toast(e.message, 'error')) }
  );
  showContextMenu(x, y, items);
}

async function copyText(text) {
  try { await api.app.copy(text); toast('Copied to clipboard', 'success', 1400); }
  catch (err) { toast(err.message, 'error'); }
}

async function createFileFlow(dir) {
  if (!S.root) return fileNewFlow();
  dir = dir || targetDir();
  const rel = relativeToRoot(dir);
  const name = await modalInput('New File', 'File name', '', 'Create', 'Created in ' + rel);
  if (!name) return;
  const check = PB.validateEntryName(name);
  if (!check.ok) { toast(check.error, 'error'); return; }
  try {
    const file = await api.workspace.createFile({ dir, name });
    await refreshExplorer();
    await openFile(file);
    maybeRefreshGit();
  } catch (err) { toast(err.message, 'error'); }
}

async function createFolderFlow(dir) {
  if (!S.root) { toast('Open a folder first.', 'warn'); return; }
  dir = dir || targetDir();
  const rel = relativeToRoot(dir);
  const name = await modalInput('New Folder', 'Folder name', '', 'Create', 'Created in ' + rel);
  if (!name) return;
  const check = PB.validateEntryName(name);
  if (!check.ok) { toast(check.error, 'error'); return; }
  try {
    await api.workspace.createFolder({ dir, name });
    await refreshExplorer();
    maybeRefreshGit();
  } catch (err) { toast(err.message, 'error'); }
}

async function fileNewFlow() {
  try {
    const file = await api.file.newFile(S.root);
    if (!file) return;
    await openFile(file);
    if (S.root && PB.isSubPath(S.root, file)) await refreshExplorer();
  } catch (err) { toast(err.message, 'error'); }
}

async function openFilesFlow() {
  try {
    const files = await api.file.openDialog();
    if (!files || !files.length) return;
    for (const file of files) await openFile(file);
  } catch (err) { toast(err.message, 'error'); }
}

async function renameNode(node) {
  if (!node) return;
  const name = await modalInput('Rename', 'New name', node.name, 'Rename', node.path);
  if (!name || name === node.name) return;
  const check = PB.validateEntryName(name);
  if (!check.ok) { toast(check.error, 'error'); return; }
  if (node.dir) {
    const prefix = PB.normalizePath(node.path).toLowerCase() + '/';
    const hasOpen = Array.from(S.models.values()).some((e) => e.path && PB.normalizePath(e.path).toLowerCase().indexOf(prefix) === 0);
    if (hasOpen) { toast('Close files inside this folder before renaming it.', 'warn', 5000); return; }
  }
  const entry = S.models.get(node.path);
  if (entry && entry.dirty) {
    const saved = await saveFile(entry);
    if (!saved || entry.dirty) return;
  }
  try {
    const newPath = await api.file.rename(node.path, name);
    if (entry) {
      await closeEntry(entry, true);
      await openFile(newPath);
    }
    S.selectedPath = newPath;
    await refreshExplorer();
    maybeRefreshGit();
    toast('Renamed to ' + name, 'success', 1600);
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteNode(node) {
  if (!node) return;
  if (node.dir) {
    const prefix = PB.normalizePath(node.path).toLowerCase() + '/';
    const hasOpen = Array.from(S.models.values()).some((e) => e.path && (PB.normalizePath(e.path).toLowerCase() === PB.normalizePath(node.path).toLowerCase() || PB.normalizePath(e.path).toLowerCase().indexOf(prefix) === 0));
    if (hasOpen) { toast('Close files inside this folder before deleting it.', 'warn', 5000); return; }
  }
  const answer = await modalChoice(
    'Delete ' + (node.dir ? 'folder' : 'file') + '?',
    'Permanently delete "' + node.name + '"? This cannot be undone.',
    [{ label: 'Cancel', value: null }, { label: 'Delete', value: 'delete', class: 'danger' }]
  );
  if (answer !== 'delete') return;
  const entry = S.models.get(node.path);
  if (entry) await closeEntry(entry, true);
  try {
    await api.file.remove(node.path);
    if (S.root && PB.normalizePath(S.selectedPath || '').toLowerCase().indexOf(PB.normalizePath(node.path).toLowerCase()) === 0) S.selectedPath = null;
    await refreshExplorer();
    maybeRefreshGit();
    toast('Deleted ' + node.name, 'success', 1800);
  } catch (err) { toast(err.message, 'error'); }
}

/* ---------------- tabs / editor entries ---------------- */

function reorderTabs(fromKey, toKey) {
  const keys = PB.reorderKeys(Array.from(S.models.keys()), fromKey, toKey);
  const next = new Map();
  for (const key of keys) next.set(key, S.models.get(key));
  S.models = next;
  renderTabs();
  persistSoon();
  sessionSoon();
}

function renderTabs() {
  const host = $('tabs');
  host.replaceChildren();
  for (const entry of S.models.values()) {
    const tab = el('div', 'tab' + (entry.key === S.current ? ' active' : '') + (entry.dirty ? ' dirty' : ''));
    tab.tabIndex = 0;
    tab.title = entry.virtual ? entry.label : entry.path;
    tab.appendChild(entry.virtual ? icon('diff', 'file-badge') : badgeFor(entry.path));
    tab.appendChild(el('span', 'tab-name', entry.virtual ? entry.label : nameOf(entry.path)));
    tab.appendChild(el('span', 'tab-dot'));
    const close = el('button', 'tab-close');
    close.appendChild(icon('close'));
    close.title = 'Close';
    close.setAttribute('aria-label', 'Close ' + (entry.virtual ? entry.label : nameOf(entry.path)));
    close.onclick = (e) => { e.stopPropagation(); closeEntry(entry); };
    tab.appendChild(close);
    tab.draggable = true;
    tab.dataset.key = entry.key;
    tab.ondragstart = (e) => { S.dragKey = entry.key; e.dataTransfer.effectAllowed = 'move'; };
    tab.ondragover = (e) => { e.preventDefault(); tab.classList.add('drop-target'); };
    tab.ondragleave = () => tab.classList.remove('drop-target');
    tab.ondrop = (e) => {
      e.preventDefault();
      tab.classList.remove('drop-target');
      if (S.dragKey && S.dragKey !== entry.key) reorderTabs(S.dragKey, entry.key);
      S.dragKey = null;
    };
    tab.ondragend = () => {
      S.dragKey = null;
      $$('.tab').forEach(t => t.classList.remove('drop-target'));
    };
    tab.onclick = () => activateEntry(entry.key);
    tab.onauxclick = (e) => { if (e.button === 1) { e.preventDefault(); closeEntry(entry); } };
    tab.oncontextmenu = (e) => {
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, [
        { label: 'Close', icon: 'close', run: () => closeEntry(entry) },
        { label: 'Close Others', icon: 'close', run: () => closeOthers(entry) },
        { label: 'Close All', icon: 'close', run: () => closeAll() },
        { separator: true },
        { label: 'Copy Path', icon: 'copy', disabled: entry.virtual, run: () => copyText(entry.path) },
        { label: 'Reveal in File Explorer', icon: 'external', disabled: entry.virtual, run: () => api.file.reveal(entry.path).catch((err) => toast(err.message, 'error')) }
      ]);
    };
    entry.tabEl = tab;
    host.appendChild(tab);
    if (entry.key === S.current) setTimeout(() => tab.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 0);
  }
  updateDirtyStatus();
}

function updateTab(entry) {
  if (!entry.tabEl) return;
  entry.tabEl.classList.toggle('active', entry.key === S.current);
  entry.tabEl.classList.toggle('dirty', !!entry.dirty);
  entry.tabEl.title = entry.virtual ? entry.label : entry.path;
  if (entry.virtual) return;
  const name = entry.tabEl.querySelector('.tab-name');
  if (name) name.textContent = nameOf(entry.path) + (entry.deleted ? ' (deleted)' : '');
}

function renderBreadcrumb() {
  const host = $('breadcrumb');
  const entry = currentEntry();
  if (!entry) { setHidden(host, true); host.replaceChildren(); return; }
  setHidden(host, false);
  host.replaceChildren();
  if (entry.virtual) {
    host.appendChild(el('span', 'crumb', entry.label));
    return;
  }
  const rel = relativeToRoot(entry.path);
  const parts = rel.split('/');
  const acc = [];
  parts.forEach((part, index) => {
    if (index) host.appendChild(el('span', 'sep', '›'));
    acc.push(part);
    const target = PB.normalizePath(S.root + '/' + acc.join('/'));
    const crumb = el('span', 'crumb', part);
    crumb.title = 'Reveal in Explorer';
    crumb.onclick = () => revealInExplorer(target);
    host.appendChild(crumb);
  });
}

async function revealInExplorer(path) {
  if (!S.root || !path) return;
  showView('explorer');
  const norm = PB.normalizePath(path).toLowerCase();
  const rootNorm = PB.normalizePath(S.root).toLowerCase();
  if (norm === rootNorm) { S.selectedPath = S.root; renderExplorer(); return; }
  const rel = PB.normalizePath(path).slice(PB.normalizePath(S.root).length + 1);
  const segments = rel.split('/');
  // Expand every ancestor folder, then select the final node.
  let acc = PB.normalizePath(S.root);
  for (let i = 0; i < segments.length - 1; i++) {
    acc = PB.normalizePath(acc + '/' + segments[i]);
    if (!S.expanded.has(acc)) {
      S.expanded.add(acc);
      if (!S.treeCache.has(acc)) {
        try { await loadChildren(acc); } catch { /* skip missing */ }
      }
    }
  }
  S.selectedPath = PB.normalizePath(path);
  renderExplorer();
  const row = $$('#tree .tree-row').find((r) => PB.normalizePath(r.dataset.path || '').toLowerCase() === norm);
  if (row) {
    $$('.tree-row.selected').forEach((n) => n.classList.remove('selected'));
    row.classList.add('selected');
    row.scrollIntoView({ block: 'nearest' });
  }
}

function syncEditorState() {
  const entry = currentEntry();
  if (!S.editor) return;
  S.editor.updateOptions({ readOnly: !!(entry && entry.virtual) });
  if (entry) S.editor.setModel(entry.model);
  else S.editor.setModel(null);
  renderTabs();
  renderBreadcrumb();
  updateStatus();
  syncWelcome();
}

function activateEntry(key) {
  const entry = S.models.get(key);
  if (!entry) return;
  if (S.compare) exitCompare();
  captureCurrentPosition();
  S.current = key;
  hideContextMenu();
  S.editor.updateOptions({ readOnly: !!entry.virtual });
  S.editor.setModel(entry.model);
  if (S.editor2) syncSplitModel();
  if (!entry.virtual) {
    const line = PB.clamp(entry.cursorLine || 1, 1, Math.max(1, entry.model.getLineCount()));
    const column = PB.clamp(entry.cursorColumn || 1, 1, 100000);
    S.editor.setPosition({ lineNumber: line, column: column });
    S.editor.setScrollTop(entry.scrollTop || 0);
  }
  renderTabs();
  renderBreadcrumb();
  updateStatus();
  syncWelcome();
  S.editor.focus();
  persistSoon();
  refreshOutline();
  sessionSoon();
  scheduleGitGutter(entry);
  wireBlameHover(entry.model.getLanguageId());
  scheduleBlameFetch(entry);
  if (S.inlineBlame) applyInlineBlame(entry);
}

function openVirtual(label, content) {
  const key = 'virtual:' + label + ':' + Date.now();
  const model = monaco.editor.createModel(content, 'plaintext', monaco.Uri.parse('peabox-diff://' + encodeURIComponent(label) + '/' + Date.now()));
  const entry = {
    key, path: null, model, label, dirty: false, deleted: false, virtual: true,
    mtime: 0, saving: false, reloading: false, pendingSave: false
  };
  S.models.set(key, entry);
  activateEntry(key);
}

async function openImagePreview(filePath) {
  const body = el('div', 'binary-preview');
  const img = document.createElement('img');
  img.src = 'file://' + encodeURI(filePath.replace(/\\/g, '/'));
  img.style.maxWidth = '100%';
  img.style.maxHeight = '60vh';
  img.alt = PB.basename(filePath);
  body.appendChild(img);
  body.appendChild(el('div', 'modal-note', PB.basename(filePath)));
  await showModal({ title: 'Image Preview', body, actions: [{ label: 'Close', value: null }] });
}

async function openBinaryPreview(filePath) {
  let size = 0;
  let base64 = '';
  try {
    const res = await api.file.readBinary(filePath);
    size = (res && res.size) || 0;
    base64 = (res && res.base64) || '';
  } catch (err) { toast(err.message, 'error'); return; }
  // Decode base64 to bytes.
  let bytes;
  try { bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)); }
  catch { bytes = new Uint8Array(0); }
  const lines = [];
  const CHUNK = 16;
  for (let off = 0; off < bytes.length; off += CHUNK) {
    const slice = bytes.slice(off, off + CHUNK);
    const hex = Array.from(slice).map((b) => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = Array.from(slice).map((b) => (b >= 32 && b < 127) ? String.fromCharCode(b) : '.').join('');
    lines.push(off.toString(16).padStart(8, '0') + '  ' + hex.padEnd(CHUNK * 3 - 1, ' ') + '  |' + ascii + '|');
  }
  const body = el('div', 'binary-preview');
  const pre = el('pre', 'hex-view');
  pre.textContent = lines.join('\\n') || '(empty file)';
  body.appendChild(pre);
  body.appendChild(el('div', 'modal-note', PB.basename(filePath) + '  (' + PB.formatBytes(size) + ')'));
  await showModal({ title: 'Hex View', body, actions: [{ label: 'Close', value: null }] });
}

async function openFile(filePath, line, column) {
  if (!filePath) return;
  const ext = PB.extname(filePath).toLowerCase();
  const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'bmp']);
  const BINARY_EXTS = new Set(['exe', 'dll', 'bin', 'zip', 'tar', 'gz', '7z', 'rar', 'pdf', 'woff', 'woff2', 'ttf', 'otf', 'mp3', 'mp4', 'wav', 'ogg']);
  if (IMAGE_EXTS.has(ext)) { await openImagePreview(filePath); return; }
  if (BINARY_EXTS.has(ext)) { await openBinaryPreview(filePath); return; }
  let entry = S.models.get(filePath);
  if (!entry) {
    let stat;
    try { stat = await api.file.stat(filePath); } catch { stat = null; }
    const size = stat && (stat.size !== undefined ? stat.size : stat.size);
    const LARGE_FILE = 5 * 1024 * 1024;
    if (stat && size > LARGE_FILE) {
      const answer = await showModal({
        title: 'Large file',
        body: 'This file is ' + PB.formatBytes(size) + '. Opening it in the editor may be slow.',
        actions: [
          { label: 'Cancel', value: null },
          { label: 'Open in viewer', value: 'viewer' },
          { label: 'Open in editor', value: 'open', class: 'primary' }
        ]
      });
      if (answer === null) return;
      if (answer === 'viewer') { await openLargeFileViewer(filePath, size); return; }
    }
    try {
      const res = await api.file.read(filePath);
      const model = monaco.editor.createModel(res.content, PB.normalizeLanguage(filePath), monaco.Uri.file(filePath));
      entry = {
        key: filePath, path: filePath, model, dirty: false, deleted: false, virtual: false,
        mtime: res.mtimeMs !== undefined ? res.mtimeMs : res.mtime, size: res.size,
        cursorLine: 1, cursorColumn: 1, scrollTop: 0,
        saving: false, reloading: false, pendingSave: false,
        recoveryTimer: null, autosaveTimer: null
      };
      S.models.set(filePath, entry);
      bindModel(entry);
      applyBreakpointDecorations(entry);
      api.file.watchStart(filePath).catch(() => {});
    } catch (err) {
      toast('Could not open ' + nameOf(filePath) + ': ' + err.message, 'error', 6000);
      return;
    }
  }
  activateEntry(entry.key);
  if (line) {
    const pos = { lineNumber: PB.clamp(line, 1, Math.max(1, entry.model.getLineCount())), column: PB.clamp(column || 1, 1, 100000) };
    entry.cursorLine = pos.lineNumber;
    entry.cursorColumn = pos.column;
    S.editor.setPosition(pos);
    S.editor.revealPositionInCenter(pos);
  } else if (entry.scrollTop) {
    S.editor.setScrollTop(entry.scrollTop);
  }
  if (!S.navNavigating) pushNav(filePath, entry.cursorLine, entry.cursorColumn);
  S.editor.focus();
}

function bindModel(entry) {
  entry.model.onDidChangeContent(() => {
    if (entry.reloading || entry.virtual) return;
    if (!entry.dirty) {
      entry.dirty = true;
      updateTab(entry);
      updateDirtyStatus();
    }
    const s = settings();
    if (s.autoSave) {
      clearTimeout(entry.autosaveTimer);
      entry.autosaveTimer = setTimeout(() => saveFile(entry), s.autoSaveDelay);
    }
    clearTimeout(entry.recoveryTimer);
    entry.recoveryTimer = setTimeout(() => {
      if (!entry.dirty || entry.virtual) return;
      api.recovery.save({ file: entry.path, content: entry.model.getValue() }).catch(() => {});
    }, 650);
    scheduleGitGutter(entry);
  });
}

async function detectSaveConflict(entry) {
  if (!entry || !entry.path) return 0;
  let st;
  try { st = await api.file.stat(entry.path); } catch { return 0; }
  if (!st || !st.exists) return 0;
  const actual = st.mtimeMs !== undefined ? st.mtimeMs : st.mtime;
  if (!entry.mtime || !actual) return 0;
  if (Math.abs(actual - entry.mtime) < 1.5) return 0;
  if (entry.ignoredMtime && Math.abs(actual - entry.ignoredMtime) < 1.5) return 0;
  return actual;
}

async function saveFile(entry, options) {
  options = options || {};
  entry = entry || currentEntry();
  if (!entry || entry.virtual) return true;
  if (entry.saving) { entry.pendingSave = true; return false; }
  clearTimeout(entry.autosaveTimer);

  if (!options.force) {
    const conflict = await detectSaveConflict(entry);
    if (conflict) {
      const answer = await modalChoice(
        'File changed on disk',
        '"' + nameOf(entry.path) + '" was modified outside PeaBox. Overwrite the external changes?',
        [
          { label: 'Cancel', value: null },
          { label: 'Reload from Disk', value: 'reload' },
          { label: 'Overwrite', value: 'overwrite', class: 'primary' }
        ]
      );
      if (answer === 'reload') {
        try { await reloadEntry(entry); } catch (err) { toast(err.message, 'error'); }
        return false;
      }
      if (answer !== 'overwrite') return false;
      entry.ignoredMtime = conflict;
    }
  }

  entry.saving = true;
  const version = entry.model.getVersionId();
  const s = settings();
  let profileFormatted = false;
  if (s.profileFormatOnSave && currentEntry() === entry && !entry.virtual) {
    const ids = String(s.profileFormatOnSaveIds || '')
      .split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const profile = PB.profileForLanguage(entry.model.getLanguageId()) || PB.profileForLanguage(entry.path);
    if (profile && profile.formatter && (!ids.length || ids.includes(profile.id))) {
      try {
        const res = await api.format.text({
          profileId: profile.id,
          file: entry.path,
          cwd: S.root || undefined,
          text: entry.model.getValue()
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Formatter failed.');
        entry.reloading = true;
        entry.model.executeEdits('peabox-profile-formatter', [{
          range: entry.model.getFullModelRange(),
          text: res.text,
          forceMoveMarkers: true
        }]);
        entry.reloading = false;
        profileFormatted = true;
      } catch (err) {
        toast('Formatter failed for ' + profile.label + ': ' + err.message, 'error', 5000);
      }
    }
  }
  if (!profileFormatted && s.formatOnSave && currentEntry() === entry && !entry.virtual) {
    const langs = String(s.formatOnSaveLanguages || '')
      .split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const langId = String(entry.model.getLanguageId() || '').toLowerCase();
    if (!langs.length || langs.includes(langId)) {
      try { editorAction('editor.action.formatDocument'); } catch { /* formatter unavailable */ }
    }
  }
  try {
    const res = await api.file.write(entry.path, entry.model.getValue());
    entry.mtime = res.mtimeMs !== undefined ? res.mtimeMs : res.mtime;
    entry.ignoredMtime = null;
    entry.deleted = false;
    if (entry.model.getVersionId() === version) entry.dirty = false;
    await api.recovery.clear(entry.path).catch(() => {});
    updateTab(entry);
    updateDirtyStatus();
    persistSoon();
    sessionSoon();
    maybeRefreshGit();
    if (entry.model.getVersionId() !== version) {
      const s = settings();
      if (s.autoSave) setTimeout(() => saveFile(entry), s.autoSaveDelay);
    }
    return true;
  } catch (err) {
    toast('Save failed: ' + err.message, 'error', 7000);
    return false;
  } finally {
    entry.saving = false;
    if (entry.pendingSave) {
      entry.pendingSave = false;
      if (entry.dirty) setTimeout(() => saveFile(entry), 30);
    }
  }
}

async function saveAll() {
  const dirty = Array.from(S.models.values()).filter((e) => e.dirty && !e.virtual);
  let failures = 0;
  for (const entry of dirty) {
    const ok = await saveFile(entry);
    if (!ok && entry.dirty) failures++;
  }
  if (!failures && dirty.length) toast('Saved ' + dirty.length + ' file' + (dirty.length === 1 ? '' : 's'), 'success', 1600);
  else if (failures) toast(failures + ' file(s) could not be saved.', 'error', 6000);
  return failures === 0;
}

async function closeEntry(entry, force) {
  if (!entry) return false;
  if (entry.saving) { toast('Wait for the save to finish.', 'warn', 2200); return false; }
  if (entry.dirty && !force) {
    const answer = await modalChoice(
      'Unsaved changes',
      '"' + (entry.virtual ? entry.label : nameOf(entry.path)) + '" has unsaved changes.',
      [{ label: 'Cancel', value: null }, { label: "Don't Save", value: 'discard' }, { label: 'Save', value: 'save', class: 'primary' }]
    );
    if (!answer) return false;
    if (answer === 'save') {
      const ok = await saveFile(entry);
      if (!ok || entry.dirty) return false;
    } else if (answer === 'discard' && !entry.virtual) {
      await api.recovery.clear(entry.path).catch(() => {});
    }
  }
  clearTimeout(entry.recoveryTimer);
  clearTimeout(entry.autosaveTimer);
  if (!entry.virtual) {
    api.file.watchStop(entry.path).catch(() => {});
    S.recentlyClosed = S.recentlyClosed.filter((p) => p !== entry.path);
    S.recentlyClosed.push(entry.path);
    if (S.recentlyClosed.length > 12) S.recentlyClosed.shift();
  }
  if (S.editor2 && S.current2 === entry.key) { try { S.editor2.setModel(null); } catch { /* ignore */ } S.current2 = null; }
  try { entry.model.dispose(); } catch { /* ignore */ }
  S.models.delete(entry.key);
  if (S.current === entry.key) {
    const keys = Array.from(S.models.keys());
    S.current = keys.length ? keys[keys.length - 1] : null;
    const next = currentEntry();
    if (next) S.editor.setModel(next.model);
    else S.editor.setModel(null);
  }
  if (S.editor2) syncSplitModel();
  syncEditorState();
  persistSoon();
  return true;
}

async function closeOthers(keep) {
  for (const entry of Array.from(S.models.values())) {
    if (entry.key === keep.key) continue;
    if (entry.dirty) {
      const ok = await closeEntry(entry);
      if (!ok) continue;
    } else {
      await closeEntry(entry, true);
    }
  }
  activateEntry(keep.key);
}

async function closeAll() {
  for (const entry of Array.from(S.models.values())) {
    if (entry.dirty) {
      const ok = await closeEntry(entry);
      if (!ok) continue;
    } else {
      await closeEntry(entry, true);
    }
  }
  syncEditorState();
}

/* ---------------- external changes ---------------- */

async function reloadEntry(entry) {
  const res = await api.file.read(entry.path);
  entry.reloading = true;
  entry.model.setValue(res.content);
  entry.reloading = false;
  entry.dirty = false;
  entry.deleted = false;
  entry.mtime = res.mtimeMs !== undefined ? res.mtimeMs : res.mtime;
  entry.ignoredMtime = null;
  await api.recovery.clear(entry.path).catch(() => {});
  updateTab(entry);
  updateDirtyStatus();
  updateEol();
  toast(nameOf(entry.path) + ' reloaded from disk', 'info', 1800);
}

async function showConflict(entry, event) {
  const answer = await modalChoice(
    'File changed on disk',
    '"' + nameOf(entry.path) + '" changed while you have unsaved edits. Reloading discards your changes.',
    [{ label: 'Keep Mine', value: 'keep' }, { label: 'Reload from Disk', value: 'reload', class: 'primary' }]
  );
  if (answer === 'reload') {
    try { await reloadEntry(entry); } catch (err) { toast(err.message, 'error'); }
  } else if (answer === 'keep') {
    entry.ignoredMtime = event.mtime;
  }
}

async function onFileChanged(event) {
  const entry = S.models.get(event.file);
  if (!entry || entry.virtual) return;
  if (entry.saving) return;
  if (event.deleted) {
    entry.deleted = true;
    updateTab(entry);
    updateDirtyStatus();
    toast(nameOf(entry.path) + ' was deleted on disk', 'warn', 5000);
    return;
  }
  if (!entry.dirty && Math.abs((event.mtime || 0) - (entry.mtime || 0)) < 1.5) return;
  if (entry.ignoredMtime && Math.abs(event.mtime - entry.ignoredMtime) < 1.5) return;
  if (entry.dirty) { await showConflict(entry, event); return; }
  try { await reloadEntry(entry); }
  catch (err) { toast('Could not reload ' + nameOf(entry.path) + ': ' + err.message, 'error'); }
}

async function checkExternalChangesOnFocus() {
  if (S.focusCheckBusy || !S.models.size) return;
  S.focusCheckBusy = true;
  const conflicts = [];
  try {
    for (const entry of Array.from(S.models.values())) {
      if (entry.virtual || entry.saving || !entry.path) continue;
      let st;
      try { st = await api.file.stat(entry.path); } catch { continue; }
      if (!st || !st.exists) {
        if (!entry.deleted) {
          entry.deleted = true;
          updateTab(entry);
          updateDirtyStatus();
        }
        continue;
      }
      const actual = st.mtimeMs !== undefined ? st.mtimeMs : st.mtime;
      if (!entry.mtime || !actual || Math.abs(actual - entry.mtime) < 1.5) continue;
      if (entry.ignoredMtime && Math.abs(actual - entry.ignoredMtime) < 1.5) continue;
      if (entry.dirty) {
        entry.externalMtime = actual;
        conflicts.push(nameOf(entry.path));
        continue;
      }
      try { await reloadEntry(entry); } catch { /* ignore unreadable */ }
    }
  } finally {
    S.focusCheckBusy = false;
  }
  if (conflicts.length) {
    toast(
      conflicts.length + ' file' + (conflicts.length === 1 ? '' : 's') +
      ' changed on disk: ' + conflicts.slice(0, 3).join(', ') +
      (conflicts.length > 3 ? '…' : '') + '. Saving will ask before overwriting.',
      'warn', 7000
    );
  }
}

/**
 * Updates the encoding and EOL indicators in the status bar.
 */
async function updateEncodingStatus() {
  const entry = currentEntry();
  if (!entry || entry.virtual) {
    $('encodingStatus').textContent = '—';
    return;
  }
  try {
    const [enc, eol] = await Promise.all([
      api.file.encoding(entry.path),
      api.file.eol(entry.path)
    ]);
    $('encodingStatus').textContent = (enc.encoding || 'utf-8').toUpperCase() + (enc.bomDetected ? ' (BOM)' : '');
    if (eol && eol.lineEnding) $('eolStatus').textContent = eol.lineEnding;
  } catch { /* ignore */ }
}

/* ---------------- run ---------------- */

function bindRun() {
  $('runBtn').onclick = runCurrent;
  $('stopBtn').onclick = stopRun;
  $('runInputRow').addEventListener('submit', (event) => {
    event.preventDefault();
    sendRunInput();
  });
}

function updateRunInput() {
  const row = $('runInputRow');
  if (!row) return;
  row.classList.toggle('hidden', !S.running || S.panel !== 'outputPane');
}

function focusRunInput() {
  setTimeout(() => { if (S.running && S.panel === 'outputPane') $('runInput').focus(); }, 30);
}

async function sendRunInput() {
  if (!S.running) { updateRunInput(); return; }
  const input = $('runInput');
  const text = input.value;
  try {
    const ok = await api.run.input(text + '\n');
    if (!ok) { toast('The program is not accepting input.', 'warn', 3000); return; }
  } catch (err) {
    toast('Could not send input: ' + err.message, 'error', 5000);
    return;
  }
  appendOutput(text + '\n');
  input.value = '';
  input.focus();
}

function runSpecFor(entry) {
  const s = settings();
  const lang = PB.normalizeLanguage(entry.path);
  const runtimes = s.runtimes;
  if (lang === 'python') return { exe: runtimes.python || 'python', args: [entry.path], name: 'Python' };
  if (lang === 'javascript') return { exe: runtimes.node || 'node', args: [entry.path], name: 'Node.js' };
  if (lang === 'go') return { exe: runtimes.go || 'go', args: ['run', entry.path], name: 'Go' };
  if (lang === 'powershell') return { exe: runtimes.powershell || 'powershell.exe', args: ['-NoLogo', '-ExecutionPolicy', 'Bypass', '-File', entry.path], name: 'PowerShell' };
  if (lang === 'shell') return { exe: 'bash', args: [entry.path], name: 'Shell' };
  return null;
}

async function runCurrent() {
  const entry = currentEntry();
  if (!entry) { toast('Open a file to run.', 'warn'); return; }
  if (entry.virtual) { toast('Diff views cannot be run.', 'warn'); return; }
  if (entry.dirty) {
    const ok = await saveFile(entry);
    if (!ok) return;
  }
  const spec = runSpecFor(entry);
  if (!spec) { toast('No run configuration for ' + PB.normalizeLanguage(entry.path) + ' files.', 'warn', 5000); return; }
  showPanel('outputPane');
  $('output').textContent = '> ' + spec.name + ': ' + spec.exe + ' ' + spec.args.join(' ') + '\n\n';
  try {
    const res = await api.run.start({
      cwd: S.root || PB.dirname(entry.path), exe: spec.exe, args: spec.args, name: spec.name,
      env: { NODE_ENV: settings().env || 'development' }
    });
    S.runId = res.id;
    S.running = true;
    if (S.runBuffer && S.runBuffer.has(res.id)) {
      appendOutput(S.runBuffer.get(res.id));
      S.runBuffer.delete(res.id);
    }
    if (S.runPendingExit && S.runPendingExit.id === res.id) {
      const pending = S.runPendingExit;
      S.runPendingExit = null;
      onRunExit(pending);
      return;
    }
    updateRunInput();
    focusRunInput();
    $('runBtn').disabled = true;
    $('stopBtn').disabled = false;
    const rs = $('runStatus');
    rs.classList.remove('hidden');
    rs.classList.add('running');
    rs.textContent = 'Running ' + spec.name;
    $('status').textContent = 'Running ' + spec.name + '…';
  } catch (err) {
    S.running = false;
    updateRunInput();
    toast('Run failed: ' + err.message, 'error', 6000);
  }
}

async function stopRun() {
  if (!S.running) return;
  try { await api.run.stop(); } catch { /* ignore */ }
  S.running = false;
  $('runBtn').disabled = false;
  $('stopBtn').disabled = true;
  $('runStatus').classList.remove('running');
  $('runStatus').textContent = 'Stopped';
  $('status').textContent = 'Run stopped';
  $('runInput').value = '';
  updateRunInput();
  appendOutput('\n[stopped]\n');
}

function onRunOutput(payload) {
  if (S.runId === null) {
    if (!S.runBuffer) S.runBuffer = new Map();
    S.runBuffer.set(payload.id, (S.runBuffer.get(payload.id) || '') + payload.chunk);
    return;
  }
  if (payload.id !== S.runId) return;
  appendOutput(payload.chunk);
}

/* ---------------- problems ---------------- */

function renderProblems(diagnostics) {
  const list = $('problemsList');
  list.replaceChildren();
  if (!diagnostics.length) {
    list.appendChild(el('div', 'problems-empty', 'No problems found.'));
    return;
  }
  for (const d of diagnostics) {
    const row = el('button', 'problem-item ' + (d.severity === 'warning' ? 'warning' : 'error'));
    row.appendChild(icon(d.severity === 'warning' ? 'warning' : 'warning'));
    const body = el('div', 'problem-body');
    body.appendChild(el('div', 'problem-title', d.message));
    body.appendChild(el('div', 'problem-loc', PB.basename(d.file) + ':' + d.line + ':' + d.column));
    row.appendChild(body);
    row.onclick = () => { if (d.file) openFile(d.file, d.line, d.column); };
    list.appendChild(row);
  }
}

async function runProblemsCheck() {
  const entry = currentEntry();
  if (!entry || entry.virtual) { toast('Open a file to check.', 'info', 1800); return; }
  const res = await api.problems.check({
    file: entry.path, lang: PB.normalizeLanguage(entry.path),
    cwd: S.root, runtimes: settings().runtimes
  });
  if (!res.ok) { toast('Problems check failed: ' + (res.error || 'unknown'), 'error', 6000); return; }
  S.problems = res.diagnostics || [];
  renderProblems(S.problems);
  showPanel('problemsPane');
}

async function clearProblems() {
  S.problems = [];
  renderProblems([]);
  showPanel('outputPane');
}

function onRunExit(payload) {
  if (S.runId === null) { S.runPendingExit = payload; return; }
  if (payload.id !== S.runId) return;
  S.running = false;
  S.runId = null;
  $('runBtn').disabled = false;
  $('stopBtn').disabled = true;
  $('runInput').value = '';
  updateRunInput();
  const ok = payload.code === 0;
  $('runStatus').classList.remove('running');
  $('runStatus').textContent = ok ? 'Finished' : 'Exit ' + payload.code;
  $('status').textContent = 'Process exited with code ' + payload.code + ' (' + PB.formatDuration(payload.duration) + ')';
  appendOutput('\n[process exited with code ' + payload.code + ' · ' + PB.formatDuration(payload.duration) + ']\n');
  if (!ok) toast('Process exited with code ' + payload.code, 'warn', 4500);
}

function appendOutput(text) {
  const out = $('output');
  out.textContent = PB.applyCarriageReturns(out.textContent, text);
  const pane = $('outputPane');
  pane.scrollTop = pane.scrollHeight;
}

function showOutput(text) {
  showPanel('outputPane');
  if (text !== undefined) {
    $('output').textContent = text;
    $('outputPane').scrollTop = 0;
  }
}

/* ---------------- terminal ---------------- */

function showPanel(panelName) {
  $('panel').classList.remove('hidden');
  S.panel = panelName || S.panel;
  $$('.panel-tab').forEach((b) => b.classList.toggle('active', b.dataset.panel === S.panel));
  setHidden($('terminalPane'), S.panel !== 'terminalPane');
  setHidden($('outputPane'), S.panel !== 'outputPane');
  setHidden($('problemsPane'), S.panel !== 'problemsPane');
  setHidden($('debugPane'), S.panel !== 'debugPane');
  setHidden($('notesPane'), S.panel !== 'notesPane');
  updateRunInput();
  if (S.panel === 'terminalPane' && S.activeTerminal) setTimeout(() => fitTerminal(S.activeTerminal), 30);
}

function togglePanel(panelName) {
  const panel = $('panel');
  if (!panel.classList.contains('hidden')) {
    panel.classList.add('hidden');
    return;
  }
  if (panelName) showPanel(panelName);
  else if (S.terminals.size) showPanel('terminalPane');
  else showPanel('outputPane');
}

function terminalTheme() {
  const dark = resolvedTheme() === 'dark';
  return {
    background: dark ? '#0f1116' : '#fbfcfe',
    foreground: dark ? '#dbe2ee' : '#263244',
    cursor: dark ? '#4c8dff' : '#2563eb',
    selectionBackground: dark ? '#2b3a55' : '#cfe0ff'
  };
}

async function createTerminal() {
  if (typeof Terminal === 'undefined' || typeof FitAddon === 'undefined') {
    toast('Terminal libraries are not loaded. Run npm install.', 'error', 7000);
    return;
  }
  showPanel('terminalPane');
  const localId = 'term-' + (++S.terminalSeq);
  const pane = el('div', 'terminal-pane');
  pane.dataset.term = localId;
  $('terminalHost').appendChild(pane);

  const term = new Terminal({
    cursorBlink: true,
    fontFamily: 'Consolas, "Cascadia Code", monospace',
    fontSize: settings().terminalFontSize,
    theme: terminalTheme(),
    allowProposedApi: true,
    scrollback: 5000
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(pane);
  const session = { localId, serverId: null, term, fit, pane, tab: null, ready: false };
  S.terminals.set(localId, session);
  addTerminalTab(session);
  activateTerminal(localId);
  fitTerminal(session);

  term.onData((data) => {
    if (session.serverId) api.terminal.input({ id: session.serverId, data });
    else session.pendingInput = (session.pendingInput || '') + data;
  });

  try {
    const res = await api.terminal.create({
      clientId: localId,
      cwd: S.root || null,
      shell: settings().terminalShell,
      cols: term.cols || 100,
      rows: term.rows || 30
    });
    if (!res.ok) {
      showTerminalError(res.error || 'Terminal could not start.');
      if (session.tab) session.tab.classList.add('failed');
      return;
    }
    session.serverId = res.id;
    session.shell = res.shell;
    session.ready = true;
    $('terminalError').classList.add('hidden');
    if (session.pendingInput) { api.terminal.input({ id: res.id, data: session.pendingInput }); session.pendingInput = ''; }
    if (S.termDataBuffer) {
      const buffered = S.termDataBuffer.get(localId) || S.termDataBuffer.get(res.id);
      if (buffered) term.write(buffered);
      S.termDataBuffer.delete(localId);
      S.termDataBuffer.delete(res.id);
    }
    fitTerminal(session);
    term.focus();
  } catch (err) {
    showTerminalError(err.message);
    if (session.tab) session.tab.classList.add('failed');
  }
}

function addTerminalTab(session) {
  const tab = el('div', 'terminal-tab');
  tab.appendChild(el('span', 'term-open', '●'));
  tab.appendChild(el('span', null, 'Terminal ' + (S.terminalSeq)));
  const close = el('button', 'term-close');
  close.appendChild(icon('close'));
  close.title = 'Close terminal';
  close.onclick = (e) => { e.stopPropagation(); closeTerminal(session.localId); };
  tab.appendChild(close);
  tab.onclick = () => activateTerminal(session.localId);
  session.tab = tab;
  $('terminalTabs').appendChild(tab);
}

function activateTerminal(localId) {
  const session = S.terminals.get(localId);
  if (!session) return;
  S.activeTerminal = session;
  $$('.terminal-pane').forEach((p) => p.classList.toggle('active', p.dataset.term === localId));
  $$('.terminal-tab').forEach((t) => t.classList.toggle('active', t === session.tab));
  showPanel('terminalPane');
  setTimeout(() => { fitTerminal(session); session.term.focus(); }, 30);
}

function fitTerminal(session) {
  if (!session || !session.fit) return;
  try {
    if ($('panel').classList.contains('hidden')) return;
    if (!session.pane.isConnected || !session.pane.classList.contains('active')) return;
    session.fit.fit();
    if (session.serverId) api.terminal.resize({ id: session.serverId, cols: session.term.cols, rows: session.term.rows });
  } catch { /* ignore */ }
}

async function closeTerminal(localId) {
  const session = S.terminals.get(localId);
  if (!session) return;
  if (session.serverId) { try { await api.terminal.kill(session.serverId); } catch { /* ignore */ } }
  try { session.term.dispose(); } catch { /* ignore */ }
  session.pane.remove();
  if (session.tab) session.tab.remove();
  S.terminals.delete(localId);
  if (S.activeTerminal === session) {
    S.activeTerminal = null;
    const remaining = Array.from(S.terminals.values());
    if (remaining.length) activateTerminal(remaining[remaining.length - 1].localId);
  }
}

function showTerminalError(message) {
  const box = $('terminalError');
  box.textContent = message;
  box.classList.remove('hidden');
  showPanel('terminalPane');
}

function onTerminalData(payload) {
  for (const session of S.terminals.values()) {
    if (session.serverId === payload.id || (payload.clientId && session.localId === payload.clientId)) {
      session.term.write(payload.data);
      return;
    }
  }
  const key = payload.clientId || ('id-' + payload.id);
  if (!S.termDataBuffer) S.termDataBuffer = new Map();
  S.termDataBuffer.set(key, (S.termDataBuffer.get(key) || '') + payload.data);
}

function onTerminalExit(payload) {
  for (const session of S.terminals.values()) {
    if (session.serverId === payload.id || (payload.clientId && session.localId === payload.clientId)) {
      session.term.write('\r\n[process exited: ' + payload.exitCode + ']\r\n');
      if (session.tab) session.tab.classList.add('exited');
      return;
    }
  }
}

/* ---------------- quick open file index ---------------- */

async function ensureFileIndex() {
  const roots = S.roots.length ? S.roots : (S.root ? [S.root] : []);
  if (!roots.length) return [];
  const cacheKey = roots.map((root) => PB.normalizePath(root).toLowerCase()).join('|');
  if (S.fileIndex && S.fileIndexRoot === cacheKey) return S.fileIndex;
  const excludes = PB.splitExcludes(settings().excludes);
  const files = [];
  const seen = new Set();
  let truncated = false;
  for (const root of roots) {
    const res = await api.workspace.files({ root, excludes });
    for (const file of res.files || []) {
      const key = PB.normalizePath(file.path).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      files.push({
        path: file.path,
        rel: roots.length > 1 ? PB.basename(root) + '/' + file.rel : file.rel
      });
    }
    truncated = truncated || !!res.truncated;
  }
  S.fileIndex = files;
  S.fileIndexRoot = cacheKey;
  if (truncated) toast('File index truncated at 25,000 files per root.', 'warn', 4000);
  return S.fileIndex;
}

/* ---------------- commands ---------------- */

function commandList() {
  const base = [
    { id: 'file.new', label: 'File: New File', key: 'Ctrl+N', run: () => fileNewFlow() },
    { id: 'file.open', label: 'File: Open File…', key: 'Ctrl+Alt+O', run: () => openFilesFlow() },
    { id: 'workspace.open', label: 'File: Open Folder…', key: 'Ctrl+O', run: () => openWorkspaceDialog() },
    { id: 'workbench.switchWorkspace', label: 'Workspaces: Switch Recent Workspace…', key: 'Ctrl+Alt+P', run: () => openPalette('workspaces') },
    { id: 'workspace.addRoot', label: 'File: Add Folder to Workspace…', run: () => addRootFolder() },
    { id: 'file.save', label: 'File: Save', key: 'Ctrl+S', run: () => saveFile() },
    { id: 'file.saveAll', label: 'File: Save All', key: 'Ctrl+Alt+S', run: () => saveAll() },
    { id: 'file.close', label: 'File: Close Editor', key: 'Ctrl+W', run: () => closeEntry(currentEntry()) },
    { id: 'file.closeAll', label: 'File: Close All Editors', run: () => closeAll() },
    { id: 'file.compare', label: 'File: Compare Files…', run: () => compareFilesFlow() },
    { id: 'git.compareBranches', label: 'Git: Compare Branches…', run: () => compareBranchesFlow() },
    { id: 'view.markdownPreview', label: 'View: Markdown Preview', run: () => openMarkdownPreview() },
    { id: 'file.insertSnippet', label: 'Editor: Insert Snippet…', run: () => insertSnippetFlow() },
    { id: 'view.explorer', label: 'View: Explorer', key: 'Ctrl+Shift+E', run: () => showView('explorer') },
    { id: 'view.search', label: 'View: Search', key: 'Ctrl+Shift+F', run: () => showView('search') },
    { id: 'view.replace', label: 'Search: Replace in Files…', key: 'Ctrl+Shift+H', run: () => openWorkspaceReplace() },
    { id: 'view.git', label: 'View: Source Control', key: 'Ctrl+Shift+G', run: () => showView('git') },
    { id: 'view.sidebar', label: 'View: Toggle Sidebar', key: 'Ctrl+B', run: () => toggleSidebar() },
    { id: 'view.panel', label: 'View: Toggle Panel', key: 'Ctrl+J', run: () => togglePanel() },
    { id: 'view.terminal', label: 'View: Toggle Terminal', key: 'Ctrl+`', run: () => terminalToggle() },
    { id: 'view.output', label: 'View: Show Output', run: () => showPanel('outputPane') },
    { id: 'view.theme', label: 'View: Toggle Theme', run: () => toggleTheme() },
    { id: 'view.wordWrap', label: 'View: Toggle Word Wrap', run: () => toggleWordWrap() },
    { id: 'view.stickyScroll', label: 'View: Toggle Sticky Scroll', key: 'Ctrl+Shift+S', run: () => toggleStickyScroll() },
    { id: 'view.outline', label: 'View: Show Outline', key: 'Ctrl+Shift+U', run: () => showView('outline') },
    { id: 'view.split', label: 'View: Toggle Split Editor', key: 'Ctrl+\\', run: () => toggleSplit() },
    { id: 'view.symbols', label: 'View: Go to Symbol…', key: 'Ctrl+Shift+O', run: () => openPalette('symbols') },
    { id: 'workbench.navBack', label: 'Go Back', key: 'Alt+←', run: () => navBack() },
    { id: 'workbench.navForward', label: 'Go Forward', key: 'Alt+→', run: () => navForward() },
    { id: 'workbench.nextEditor', label: 'View: Open Next Editor', key: 'Ctrl+Tab', run: () => cycleTabs(1) },
    { id: 'workbench.prevEditor', label: 'View: Open Previous Editor', key: 'Ctrl+Shift+Tab', run: () => cycleTabs(-1) },
    { id: 'workbench.reopenClosed', label: 'File: Reopen Closed Editor', key: 'Ctrl+Shift+T', run: () => reopenClosedEditor() },
    { id: 'view.zoomIn', label: 'View: Increase Editor Font Size', key: 'Ctrl+=', run: () => zoomEditor(1) },
    { id: 'view.zoomOut', label: 'View: Decrease Editor Font Size', key: 'Ctrl+-', run: () => zoomEditor(-1) },
    { id: 'view.zoomReset', label: 'View: Reset Editor Font Size', key: 'Ctrl+0', run: () => zoomEditor(0) },
    { id: 'view.zen', label: 'View: Toggle Zen Mode', run: () => toggleZenMode() },
    { id: 'view.vim', label: 'View: Toggle Vim Mode', run: () => toggleVimMode() },
    { id: 'view.themePicker', label: 'View: Choose Theme…', run: () => chooseThemeFlow() },
    { id: 'transform.json', label: 'Transform: Format JSON', run: () => applyTextTransform('format-json') },
    { id: 'transform.sort', label: 'Transform: Sort Lines Ascending', run: () => applyTextTransform('sort-lines') },
    { id: 'transform.dedupe', label: 'Transform: Remove Duplicate Lines', run: () => applyTextTransform('dedupe-lines') },
    { id: 'transform.trim', label: 'Transform: Trim Trailing Whitespace', run: () => applyTextTransform('trim-trailing-whitespace') },
    { id: 'transform.upper', label: 'Transform: Uppercase', run: () => applyTextTransform('uppercase') },
    { id: 'transform.lower', label: 'Transform: Lowercase', run: () => applyTextTransform('lowercase') },
    { id: 'transform.title', label: 'Transform: Title Case', run: () => applyTextTransform('title-case') },
    { id: 'transform.camel', label: 'Transform: camelCase', run: () => applyTextTransform('camel-case') },
    { id: 'transform.snake', label: 'Transform: snake_case', run: () => applyTextTransform('snake-case') },
    { id: 'transform.kebab', label: 'Transform: kebab-case', run: () => applyTextTransform('kebab-case') },
    { id: 'app.settings', label: 'Preferences: Open Settings', key: 'Ctrl+,', run: () => openSettings() },
    { id: 'app.settingsProfiles', label: 'Preferences: Manage Settings Profiles', run: () => openSettings() },
    { id: 'app.shortcuts', label: 'Preferences: Edit Keyboard Shortcuts', run: () => showShortcuts() },
    { id: 'git.refresh', label: 'Git: Refresh', run: () => refreshGit() },
    { id: 'git.commit', label: 'Git: Commit', key: 'Ctrl+Enter', run: () => commitChanges() },
    { id: 'git.stageAll', label: 'Git: Stage All', run: () => gitBulk('stageAll') },
    { id: 'git.unstageAll', label: 'Git: Unstage All', run: () => gitBulk('unstageAll') },
    { id: 'git.pull', label: 'Git: Pull', run: () => gitBulk('pull') },
    { id: 'git.push', label: 'Git: Push', run: () => gitBulk('push') },
    { id: 'git.stash', label: 'Git: Stash Changes', run: () => gitBulk('stash') },
    { id: 'git.stashBrowser', label: 'Git: Stash Browser…', run: () => stashBrowserFlow() },
    { id: 'git.stashPop', label: 'Git: Pop Stash', run: () => gitBulk('stashPop') },
    { id: 'git.newBranch', label: 'Git: Create Branch…', run: () => createBranch() },
    { id: 'git.deleteBranch', label: 'Git: Delete Branch…', run: () => deleteBranchFlow() },
    { id: 'git.amend', label: 'Git: Amend Last Commit…', run: () => amendCommitFlow() },
    { id: 'git.inlineBlame', label: 'Git: Toggle Inline Blame', run: () => toggleInlineBlame() },
    { id: 'run.start', label: 'Run: Run Current File', key: 'F5', run: () => runCurrent() },
    { id: 'deploy.run', label: 'Deploy: Run Deploy Command', run: () => deployFlow() },
    { id: 'remote.ssh', label: 'Remote: Connect to SSH host', run: () => sshConnectFlow() },
    { id: 'task.run', label: 'Task: Run npm script…', run: () => runTaskFlow() },
    { id: 'run.stop', label: 'Run: Stop', key: 'Shift+F5', run: () => stopRun() },
    { id: 'debug.start', label: 'Debug: Start Debugging…', run: () => startDebugFlow() },
    { id: 'debug.stop', label: 'Debug: Stop Session', key: 'Shift+F5', run: () => stopDebugSession() },
    { id: 'debug.toggleBreakpoint', label: 'Debug: Toggle Breakpoint at Cursor', key: 'F9', run: () => debugToggleBreakpointAtCursor() },
    { id: 'debug.continue', label: 'Debug: Continue', key: 'F5', run: () => debugContinue() },
    { id: 'debug.stepOver', label: 'Debug: Step Over', key: 'F10', run: () => debugStepOver() },
    { id: 'debug.stepIn', label: 'Debug: Step In', key: 'F11', run: () => debugStepIn() },
    { id: 'debug.stepOut', label: 'Debug: Step Out', key: 'Shift+F11', run: () => debugStepOut() },
    { id: 'terminal.new', label: 'Terminal: New Terminal', run: () => createTerminal() },
    { id: 'run.clearOutput', label: 'Output: Clear', run: () => { $('output').textContent = ''; showPanel('outputPane'); } },
    { id: 'editor.find', label: 'Editor: Find', key: 'Ctrl+F', run: () => editorAction('actions.find') },
    { id: 'editor.replace', label: 'Editor: Replace', key: 'Ctrl+H', run: () => editorAction('editor.action.startFindReplaceAction') },
    { id: 'editor.gotoLine', label: 'Editor: Go to Line…', key: 'Ctrl+G', run: () => editorAction('editor.action.gotoLine') },
    { id: 'editor.format', label: 'Editor: Format Document', key: 'Shift+Alt+F', run: () => editorAction('editor.action.formatDocument') },
    { id: 'editor.goToDefinition', label: 'Editor: Go to Definition', key: 'F12', run: () => goToDefinition() },
    { id: 'editor.findReferences', label: 'Editor: Find All References', key: 'Shift+F12', run: () => findLspReferences() },
    { id: 'editor.renameSymbol', label: 'Editor: Rename Symbol', key: 'F2', run: () => renameSymbolLsp() },
    { id: 'editor.foldAll', label: 'Editor: Fold All', run: () => editorAction('editor.action.foldAll') },
    { id: 'editor.unfoldAll', label: 'Editor: Unfold All', run: () => editorAction('editor.action.unfoldAll') },
    { id: 'editor.toggleFolds', label: 'Editor: Toggle All Folds', run: () => editorAction('editor.action.toggleAllFolding') },
    { id: 'editor.multiCursorNext', label: 'Editor: Add Cursor at Next Match', key: 'Ctrl+D', run: () => editorAction('editor.action.addSelectionToNextFindMatch') },
    { id: 'editor.multiCursorAll', label: 'Editor: Select All Occurrences', key: 'Ctrl+Shift+L', run: () => editorAction('editor.action.selectHighlights') },
    { id: 'editor.cursorAbove', label: 'Editor: Add Cursor Above', key: 'Ctrl+Alt+↑', run: () => editorAction('editor.action.insertCursorAbove') },
    { id: 'editor.cursorBelow', label: 'Editor: Add Cursor Below', key: 'Ctrl+Alt+↓', run: () => editorAction('editor.action.insertCursorBelow') },
    { id: 'editor.deleteLine', label: 'Editor: Delete Line', key: 'Ctrl+Shift+K', run: () => editorAction('editor.action.deleteLines') },
    { id: 'editor.toggleComment', label: 'Editor: Toggle Line Comment', key: 'Ctrl+/', run: () => editorAction('editor.action.toggleComment') },
    { id: 'editor.blockComment', label: 'Editor: Toggle Block Comment', key: 'Shift+Alt+A', run: () => editorAction('editor.action.blockComment') },
    { id: 'editor.formatSelection', label: 'Editor: Format Selection', key: 'Ctrl+Alt+F', run: () => editorAction('editor.action.formatSelection') },
    { id: 'editor.indentLines', label: 'Editor: Indent Selection', run: () => editorAction('editor.action.indentLines') },
    { id: 'editor.outdentLines', label: 'Editor: Outdent Selection', run: () => editorAction('editor.action.outdentLines') },
    { id: 'editor.joinLines', label: 'Editor: Join Lines', run: () => editorAction('editor.action.joinLines') },
    { id: 'editor.copyLineDown', label: 'Editor: Duplicate Line Down', key: 'Shift+Alt+↓', run: () => editorAction('editor.action.copyLinesDownAction') },
    { id: 'editor.copyLineUp', label: 'Editor: Duplicate Line Up', key: 'Shift+Alt+↑', run: () => editorAction('editor.action.copyLinesUpAction') },
    { id: 'editor.moveLineDown', label: 'Editor: Move Line Down', key: 'Alt+↓', run: () => editorAction('editor.action.moveLinesDownAction') },
    { id: 'editor.moveLineUp', label: 'Editor: Move Line Up', key: 'Alt+↑', run: () => editorAction('editor.action.moveLinesUpAction') },
    { id: 'editor.jumpToBracket', label: 'Editor: Jump to Matching Bracket', key: 'Ctrl+Shift+\\', run: () => editorAction('editor.action.jumpToBracket') },
    { id: 'editor.insertLineBefore', label: 'Editor: Insert Line Above', key: 'Ctrl+Shift+Enter', run: () => editorAction('editor.action.insertLineBefore') },
    { id: 'editor.insertLineAfter', label: 'Editor: Insert Line Below', key: 'Ctrl+Enter', run: () => editorAction('editor.action.insertLineAfter') },
    { id: 'editor.formatOnSave', label: 'Editor: Toggle Format On Save', run: () => toggleFormatOnSave() },
    { id: 'problems.check', label: 'Problems: Check Current File', run: () => runProblemsCheck() },
    { id: 'problems.show', label: 'View: Show Problems', run: () => runProblemsCheck() },
    { id: 'language.profiles', label: 'Language Profiles: Detect And Start…', run: () => showLanguageProfiles() },
    { id: 'lsp.list', label: 'Language Servers: List', run: () => showLspServers() },
    { id: 'lsp.start', label: 'Language Servers: Start…', run: () => openLspStart() },
    { id: 'lsp.wire', label: 'Language Servers: Wire to Current Editor', run: () => wireLspToEditor() },
    { id: 'ai.settings', label: 'AI: Open AI Settings', run: () => openAiSettings() },
    { id: 'ai.chat', label: 'AI: Chat', run: () => openAiChat() },
    { id: 'docs.generate', label: 'Docs: Generate README (AI)', run: () => generateDocsFlow() }
  ];
  return base.concat(S.pluginCommands || []);
}

function toggleFormatOnSave() {
  const s = settings();
  s.formatOnSave = !s.formatOnSave;
  persistSoon();
  toast('Format on save ' + (s.formatOnSave ? 'enabled' : 'disabled'), 'info', 1600);
}

function toggleWordWrap() {
  const s = settings();
  s.wordWrap = !s.wordWrap;
  applyEditorOptions();
  persistSoon();
  toast('Word wrap ' + (s.wordWrap ? 'enabled' : 'disabled'), 'info', 1600);
}

function toggleStickyScroll() {
  const s = settings();
  s.stickyScroll = !s.stickyScroll;
  applyEditorOptions();
  persistSoon();
  toast('Sticky scroll ' + (s.stickyScroll ? 'enabled' : 'disabled'), 'info', 1600);
}

function editorOptions() {
  return {
    theme: resolvedMonacoTheme(),
    automaticLayout: true,
    fontSize: settings().fontSize,
    fontFamily: settings().fontFamily,
    tabSize: settings().tabSize,
    wordWrap: settings().wordWrap ? 'on' : 'off',
    minimap: { enabled: settings().minimap },
    glyphMargin: true,
    smoothScrolling: true,
    stickyScroll: settings().stickyScroll,
    cursorBlinking: 'smooth',
    cursorSmoothCaretAnimation: 'on',
    renderWhitespace: 'selection',
    renderLineHighlight: 'all',
    scrollBeyondLastLine: false,
    padding: { top: 10, bottom: 10 },
    overviewRulerBorder: false,
    fixedOverflowWidgets: true,
    bracketPairColorization: { enabled: true },
    guides: { bracketPairs: true, indentation: true }
  };
}

function toggleSplit() {
  const area = $('editorArea');
  const host2 = $('editor2');
  if (S.editor2) {
    try { S.editor2.dispose(); } catch { /* ignore */ }
    S.editor2 = null;
    S.current2 = null;
    setHidden(host2, true);
    area.classList.remove('split');
    if (S.editor && S.editor.layout) S.editor.layout();
    toast('Split editor closed', 'info', 1400);
    return;
  }
  const entry = currentEntry();
  if (!entry || entry.virtual) { toast('Open a regular file first.', 'info', 1800); return; }
  setHidden(host2, false);
  area.classList.add('split');
  S.editor2 = monaco.editor.create($('editor2'), Object.assign(editorOptions(), { model: entry.model }));
  S.current2 = entry.key;
  if (S.editor && S.editor.layout) S.editor.layout();
  toast('Split editor opened', 'info', 1400);
}

function syncSplitModel() {
  if (!S.editor2) return;
  const entry = currentEntry();
  if (!entry) { S.current2 = null; return; }
  S.current2 = entry.key;
  try { S.editor2.setModel(entry.model); } catch (err) { /* model may be disposed */ }
}

/* ---------------- compare files (diff view) ---------------- */

async function compareFilesFlow() {
  try {
    const originals = await api.file.openDialog();
    if (!originals || !originals.length) return;
    const modified = await api.file.openDialog();
    if (!modified || !modified.length) return;
    await openCompare(originals[0], modified[0]);
  } catch (err) { toast(err.message, 'error'); }
}

async function compareBranchesFlow() {
  if (!S.root) { toast('Open a folder first.', 'warn'); return; }
  let branches, current;
  try {
    const res = await api.git.branches(S.root);
    branches = res.branches || [];
    current = res.current || '';
  } catch (err) { toast(err.message, 'error'); return; }
  if (branches.length < 2) { toast('Need at least two branches to compare.', 'info', 2500); return; }

  const body = el('div');
  body.appendChild(el('p', null, 'Compare two branches and see changed files.'));
  const row1 = el('div', 'modal-row');
  row1.appendChild(el('label', 'modal-note', 'Base'));
  const baseSelect = el('select', 'modal-input');
  branches.forEach((b) => { const o = el('option', null, b); o.value = b; if (b === current) o.selected = true; baseSelect.appendChild(o); });
  row1.appendChild(baseSelect);
  const row2 = el('div', 'modal-row');
  row2.appendChild(el('label', 'modal-note', 'Head'));
  const headSelect = el('select', 'modal-input');
  branches.forEach((b) => { const o = el('option', null, b); o.value = b; if (b !== current) o.selected = true; headSelect.appendChild(o); });
  row2.appendChild(headSelect);
  body.append(row1, row2);

  const answer = await showModal({
    title: 'Compare Branches',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Compare', value: 'compare', class: 'primary' }]
  });
  if (answer !== 'compare') return;
  const base = baseSelect.value;
  const head = headSelect.value;
  if (base === head) { toast('Choose two different branches.', 'warn'); return; }

  let res;
  try { res = await api.git.diffBranches({ cwd: S.root, base, head }); }
  catch (err) { toast(err.message, 'error'); return; }
  if (!res || !res.ok) { toast((res && res.error) || 'Could not compare branches.', 'error'); return; }
  const files = res.files || [];
  if (!files.length) { toast(base + ' and ' + head + ' are identical.', 'info', 2500); return; }

  const listBody = el('div');
  listBody.appendChild(el('div', 'modal-note', files.length + ' file(s) changed between ' + base + ' and ' + head + '.'));
  const list = el('div', 'modal-list');
  files.forEach((f) => {
    const item = el('div', 'modal-item');
    const badge = el('span', 'git-status-badge status-' + f.status.charAt(0).toLowerCase(), f.status.charAt(0));
    const name = el('span', 'mi-title', f.path);
    item.append(badge, name);
    list.appendChild(item);
  });
  listBody.appendChild(list);
  await showModal({
    title: base + ' ↔ ' + head,
    body: listBody,
    actions: [{ label: 'Close', value: null }]
  });
}

async function openCompare(originalPath, modifiedPath) {
  let a, b;
  try { a = await api.file.read(originalPath); }
  catch (err) { toast('Could not read ' + nameOf(originalPath) + ': ' + err.message, 'error', 5000); return; }
  try { b = await api.file.read(modifiedPath); }
  catch (err) { toast('Could not read ' + nameOf(modifiedPath) + ': ' + err.message, 'error', 5000); return; }
  exitCompare();
  const originalModel = monaco.editor.createModel(a.content, PB.normalizeLanguage(originalPath), monaco.Uri.parse('peabox-compare://' + encodeURIComponent(originalPath)));
  const modifiedModel = monaco.editor.createModel(b.content, PB.normalizeLanguage(modifiedPath), monaco.Uri.parse('peabox-compare://' + encodeURIComponent(modifiedPath)));
  S.compare = { originalModel, modifiedModel, originalPath, modifiedPath };
  setHidden($('editor'), true);
  setHidden($('editor2'), true);
  setHidden($('breadcrumb'), true);
  setHidden($('diffEditor'), false);
  S.diffEditor = monaco.editor.createDiffEditor($('diffEditor'), Object.assign(editorOptions(), {
    readOnly: true,
    renderSideBySide: true,
    originalEditable: false,
    enableSplitViewResizing: true,
    ignoreTrimWhitespace: false
  }));
  S.diffEditor.setModel({ original: originalModel, modified: modifiedModel });
  toast('Comparing ' + nameOf(originalPath) + ' ↔ ' + nameOf(modifiedPath) + ' · Esc to exit', 'info', 4200);
}

function exitCompare() {
  if (!S.compare) return;
  const compare = S.compare;
  S.compare = null;
  try { if (S.diffEditor) S.diffEditor.dispose(); } catch { /* ignore */ }
  S.diffEditor = null;
  try { compare.originalModel.dispose(); } catch { /* ignore */ }
  try { compare.modifiedModel.dispose(); } catch { /* ignore */ }
  setHidden($('diffEditor'), true);
  setHidden($('editor'), false);
  setHidden($('breadcrumb'), !currentEntry());
  const entry = currentEntry();
  if (entry) {
    S.editor.setModel(entry.model);
    S.editor.focus();
  }
}

function applyTextTransform(id) {
  const entry = currentEntry();
  if (!entry) { toast('Open a file to transform.', 'warn'); return; }
  if (entry.virtual) { toast('Diff views cannot be transformed.', 'warn'); return; }
  const before = entry.model.getValue();
  const result = PB.transformText(before, id, { indent: settings().tabSize });
  if (!result.ok) { toast('Transform failed: ' + result.error, 'error', 6000); return; }
  if (!result.changed) { toast('No changes needed.', 'info', 1600); return; }
  const range = entry.model.getFullModelRange();
  entry.model.pushStackElement();
  entry.model.pushEditOperations([], [{ range, text: result.text, forceMoveMarkers: true }], () => null);
  entry.model.pushStackElement();
  toast('Transformed ' + nameOf(entry.path), 'success', 1800);
}

/* ---------------- snippets ---------------- */

async function insertSnippetFlow() {
  const entry = currentEntry();
  if (!entry || !S.editor) { toast('Open a file to insert a snippet.', 'warn'); return; }
  if (entry.virtual) { toast('This editor is read-only.', 'warn'); return; }
  const langId = entry.model.getLanguageId();
  let snippets = PB.snippetsFor(langId);
  if (!snippets.length && entry.path) snippets = PB.snippetsFor(PB.extname(entry.path));
  if (!snippets.length) { toast('No snippets available for ' + languageLabel(entry) + '.', 'info', 2500); return; }

  const body = el('div');
  const filter = el('input', 'modal-input');
  filter.type = 'text';
  filter.placeholder = 'Filter snippets…';
  filter.spellcheck = false;
  body.appendChild(filter);
  const list = el('div', 'modal-list snippet-list');
  body.appendChild(list);

  const picked = await showModal({
    title: 'Insert Snippet',
    body,
    actions: [{ label: 'Cancel', value: null }],
    onReady: ({ finish }) => {
      const renderItems = (query) => {
        list.replaceChildren();
        const q = (query || '').toLowerCase();
        const matches = snippets.filter((s) => !q || s.name.toLowerCase().includes(q));
        if (!matches.length) { list.appendChild(el('div', 'modal-note', 'No matching snippets.')); return; }
        matches.forEach((snippet) => {
          const item = el('div', 'modal-item');
          item.appendChild(el('div', 'mi-title', snippet.name));
          item.appendChild(el('div', 'mi-sub', snippet.body.split('\n')[0].slice(0, 90)));
          item.tabIndex = 0;
          item.setAttribute('role', 'option');
          item.onclick = () => finish(snippet);
          item.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(snippet); } };
          list.appendChild(item);
        });
      };
      filter.addEventListener('input', () => renderItems(filter.value));
      filter.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const first = list.querySelector('.modal-item');
          if (first) first.click();
        }
      });
      renderItems('');
      setTimeout(() => filter.focus(), 30);
    }
  });
  if (picked) insertSnippet(picked);
}

function insertSnippet(snippet) {
  const entry = currentEntry();
  if (!entry || !S.editor) return;
  const before = entry.model.getValue();
  try {
    S.editor.focus();
    S.editor.trigger('peabox', 'editor.action.insertSnippet', { snippet: snippet.body });
  } catch { /* fall through to plain insert */ }
  if (entry.model.getValue() === before) {
    // Fallback: strip tabstops/placeholders and insert as plain text.
    const plain = snippet.body
      .replace(/\$\{\d+:([^}]*)\}/g, '$1')
      .replace(/\$\d+/g, '');
    const pos = S.editor.getPosition();
    S.editor.executeEdits('peabox-snippets', [{ range: new monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column), text: plain, forceMoveMarkers: true }]);
  }
  persistSoon();
}

function editorAction(id, args) {
  if (!S.editor) return;
  S.editor.focus();
  const action = S.editor.getAction(id);
  if (action) { action.run(); return; }
  try { S.editor.trigger('peabox', id, args || {}); } catch { /* command id not registered */ }
}

function toggleTheme() {
  const light = resolvedTheme() === 'dark';
  settings().theme = light ? 'light' : 'dark';
  settings().monacoTheme = light ? 'peabox-light' : 'peabox-dark';
  applyTheme();
  applyTerminalThemes();
  persistSoon();
}

function zoomEditor(delta) {
  const s = settings();
  s.fontSize = delta === 0 ? 14 : PB.clamp(s.fontSize + delta, 10, 30);
  applyEditorOptions();
  persistSoon();
  toast('Editor font size: ' + s.fontSize + 'px', 'info', 1400);
}

function terminalToggle() {
  if ($('panel').classList.contains('hidden')) {
    if (!S.terminals.size) createTerminal();
    else showPanel('terminalPane');
  } else if (S.panel === 'terminalPane') {
    $('panel').classList.add('hidden');
  } else {
    showPanel('terminalPane');
  }
}

/* ---------------- command palette / quick open ---------------- */

let paletteToken = 0;

const PALETTE_PLACEHOLDERS = {
  files: 'Search files by name…',
  commands: 'Type a command…',
  symbols: 'Jump to a symbol…',
  workspaces: 'Switch to a recent workspace…'
};

function paletteModeFromInput(value) {
  const clean = String(value).replace(/^\s+/, '');
  if (clean.charAt(0) === '>') return 'commands';
  if (clean.charAt(0) === '@') return 'symbols';
  if (clean.charAt(0) === '%') return 'workspaces';
  return 'files';
}

function paletteQuery(value, mode) {
  const source = String(value);
  if (mode === 'commands') return source.replace(/^\s*>\s*/, '').trim();
  if (mode === 'symbols') return source.replace(/^\s*@\s*/, '').trim();
  if (mode === 'workspaces') return source.replace(/^\s*%\s*/, '').trim();
  return source.trim();
}

async function openPalette(mode) {
  const input = $('command-palette-input');
  const target = mode === 'commands' || mode === 'symbols' || mode === 'workspaces' ? mode : 'files';
  S.palette.open = true;
  S.palette.index = 0;
  S.palette.mode = target;
  input.value = target === 'commands' ? '>' : target === 'symbols' ? '@' : target === 'workspaces' ? '%' : '';
  input.placeholder = PALETTE_PLACEHOLDERS[target];
  $('command-palette-overlay').classList.remove('hidden');
  hideContextMenu();
  await renderPalette();
  setTimeout(() => {
    input.focus();
    const end = input.value.length;
    try { input.setSelectionRange(end, end); } catch { /* ignore */ }
  }, 20);
}

function closePalette() {
  if (!S.palette.open) return;
  S.palette.open = false;
  paletteToken++;
  $('command-palette-overlay').classList.add('hidden');
  $('command-palette-input').removeAttribute('aria-activedescendant');
  S.palette.items = [];
  S.palette.index = 0;
}

function jumpToSymbol(symbol) {
  const entry = currentEntry();
  if (!entry || !S.editor) return;
  const line = PB.clamp(symbol.line || 1, 1, Math.max(1, entry.model.getLineCount()));
  const column = PB.clamp(symbol.column || 1, 1, 100000);
  entry.cursorLine = line;
  entry.cursorColumn = column;
  const pos = { lineNumber: line, column: column };
  S.editor.setPosition(pos);
  S.editor.revealPositionInCenter(pos);
  S.editor.focus();
  updatePositionStatus();
  sessionSoon();
}

function computeCodeMetrics(text) {
  const lines = String(text || '').split(/\r?\n/);
  let code = 0, blank = 0, comments = 0, functions = 0, complexity = 1;
  for (const line of lines) {
    const t = line.trim();
    if (!t) { blank++; continue; }
    if (/^(\/\/|#|\/\*|\*|<!--)/.test(t)) { comments++; continue; }
    code++;
    if (/\bfunction\b|\bdef\b|\bfn\b|=>/.test(t)) functions++;
    const keywords = t.match(/\b(if|for|while|case|catch|&&|\|\||\?)\b/g);
    if (keywords) complexity += keywords.length;
  }
  return { total: lines.length, code, blank, comments, functions, complexity };
}

function refreshOutline() {
  const host = $('outlineTree');
  host.replaceChildren();
  const entry = currentEntry();
  if (!entry || entry.virtual) {
    host.appendChild(el('div', 'tree empty', 'Open a file to see symbols.'));
    return;
  }
  const ext = PB.extname(entry.path);
  const symbols = PB.extractDocumentSymbols(entry.model.getValue(), ext);
  if (!symbols.length) {
    host.appendChild(el('div', 'tree empty', 'No symbols found in this file.'));
  } else {
    for (const sym of symbols) {
      const row = el('div', 'outline-item');
      row.appendChild(el('span', 'outline-kind ' + (sym.kind || ''), (sym.kind || 'sym').slice(0, 2).toUpperCase()));
      row.appendChild(el('span', 'outline-name', sym.name));
      row.title = sym.name + '  (line ' + sym.line + ')';
      row.onclick = () => jumpToSymbol(sym);
      host.appendChild(row);
    }
  }
  // Code metrics footer.
  const metrics = computeCodeMetrics(entry.model.getValue());
  const footer = el('div', 'outline-metrics');
  footer.textContent = 'Lines: ' + metrics.total + '  Code: ' + metrics.code + '  Comments: ' + metrics.comments + '  Blank: ' + metrics.blank + '  Fns: ' + metrics.functions + '  Complexity: ' + metrics.complexity;
  host.appendChild(footer);
}

function symbolPaletteItems(query) {
  const entry = currentEntry();
  if (!entry) return [];
  const extension = entry.virtual ? '' : PB.extname(entry.path);
  const symbols = PB.extractDocumentSymbols(entry.model.getValue(), extension);
  const scored = [];
  for (const symbol of symbols) {
    const match = query ? PB.fuzzyMatch(query, symbol.name) : { score: 0, positions: [] };
    if (!match) continue;
    scored.push({ symbol, match });
  }
  scored.sort((a, b) => b.match.score - a.match.score || a.symbol.line - b.symbol.line);
  return scored.map(({ symbol, match }) => ({
    id: 'symbol:' + symbol.line + ':' + symbol.name,
    label: symbol.name,
    kind: symbol.kind,
    detail: symbol.detail,
    line: symbol.line,
    positions: match.positions,
    run: () => jumpToSymbol(symbol)
  }));
}

function workspacePaletteItems(query) {
  const dirs = [];
  const push = (dir) => {
    if (typeof dir !== 'string' || !dir) return;
    const normalized = PB.normalizePath(dir);
    if (!dirs.some((entry) => PB.normalizePath(entry).toLowerCase() === normalized.toLowerCase())) dirs.push(dir);
  };
  push(S.root);
  for (const dir of (S.state && S.state.recent) || []) push(dir);
  return dirs.map((dir) => {
    const label = PB.basename(dir) || dir;
    const match = query ? PB.fuzzyMatch(query, label + ' ' + dir) : { score: 0, positions: [] };
    return { dir, label, queryMatch: match };
  }).filter((item) => !query || item.queryMatch)
    .sort((a, b) => b.queryMatch.score - a.queryMatch.score)
    .slice(0, 80)
    .map((item) => ({
      id: 'workspace:' + item.dir,
      label: item.dir === S.root ? item.label + ' (current)' : item.label,
      path: item.dir,
      positions: item.queryMatch.positions,
      run: () => { if (item.dir !== S.root) openRecent(item.dir); closePalette(); }
    }));
}

async function renderPalette() {
  const token = ++paletteToken;
  const input = $('command-palette-input');
  const value = input.value;
  const mode = paletteModeFromInput(value);
  const query = paletteQuery(value, mode);
  S.palette.mode = mode;
  input.placeholder = PALETTE_PLACEHOLDERS[mode];

  let items = [];
  if (mode === 'commands') {
    items = PB.fuzzyMatchCommands(query, commandList(), 80).map((c) => ({
      id: c.id, label: c.label, key: c.key, run: c.run, positions: c.positions
    }));
  } else if (mode === 'symbols') {
    items = symbolPaletteItems(query).slice(0, 200);
    if (!currentEntry()) {
      $('command-palette-results').replaceChildren(el('div', 'search-empty', 'Open a file to list its symbols.'));
      $('command-palette-hint').textContent = 'Esc to close';
      S.palette.items = [];
      return;
    }
  } else if (mode === 'workspaces') {
    items = workspacePaletteItems(query);
  } else if (!S.root) {
    $('command-palette-results').replaceChildren(el('div', 'search-empty', 'Open a folder to search files.'));
    $('command-palette-hint').textContent = '';
    S.palette.items = [];
    return;
  } else {
    let files = [];
    try { files = await ensureFileIndex(); }
    catch (err) { toast('Could not build file list: ' + err.message, 'error'); }
    if (token !== paletteToken) return;
    items = PB.fuzzyMatchFiles(query, files, 150).map((f) => ({
      id: f.path, label: f.name, path: f.rel, positions: f.positions, run: () => openFile(f.path)
    }));
  }

  if (token !== paletteToken) return;
  S.palette.items = items;
  if (S.palette.index >= items.length) S.palette.index = 0;
  renderPaletteList(items, query, mode);
}

function renderPaletteList(items, query, mode) {
  const host = $('command-palette-results');
  host.replaceChildren();
  if (!items.length) {
    const message = mode === 'commands' ? 'No matching commands.'
      : mode === 'symbols' ? 'No matching symbols.'
        : mode === 'workspaces' ? 'No matching workspaces.' : 'No matching files.';
    host.appendChild(el('div', 'search-empty', message));
    $('command-palette-hint').textContent = mode === 'files' && !S.root ? '' : 'Esc to close';
    return;
  }
  const rowIcon = mode === 'commands' ? 'palette'
    : mode === 'symbols' ? 'list'
      : mode === 'workspaces' ? 'folder-open' : 'file';
  items.forEach((item, index) => {
    const row = el('div', 'palette-item' + (index === S.palette.index ? ' active' : ''));
    row.id = 'palette-option-' + index;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', index === S.palette.index ? 'true' : 'false');
    row.appendChild(icon(rowIcon));
    const name = el('span', 'p-name');
    appendMatch(name, item.label, query, mode !== 'files', item.positions);
    row.appendChild(name);
    if (item.path) row.appendChild(el('span', 'p-path', item.path));
    if (mode === 'symbols') {
      row.appendChild(el('span', 'p-kind', item.kind || 'symbol'));
      row.appendChild(el('span', 'p-line', 'Ln ' + item.line));
    }
    if (item.key) row.appendChild(el('span', 'p-key', item.key));
    row.onmouseenter = () => { S.palette.index = index; markPaletteActive(); };
    row.onclick = () => { S.palette.index = index; paletteAccept(); };
    host.appendChild(row);
  });
  const verb = mode === 'symbols' ? 'jump' : mode === 'workspaces' ? 'switch to' : 'open';
  $('command-palette-hint').textContent = items.length + ' result' + (items.length === 1 ? '' : 's') +
    ' · Enter to ' + verb + ' · ↑↓ to navigate · Esc to close';
  markPaletteActive(true);
}

function appendMatch(host, text, query, fuzzy, knownPositions) {
  if (!query) { host.textContent = text; return; }
  if (fuzzy) {
    const match = knownPositions ? { positions: knownPositions } : PB.fuzzyMatch(query, text);
    if (match) {
      const positions = new Set(match.positions);
      let buffer = '';
      const flush = () => { if (buffer) { host.appendChild(document.createTextNode(buffer)); buffer = ''; } };
      for (let i = 0; i < text.length; i++) {
        if (positions.has(i)) { flush(); host.appendChild(el('mark', null, text.charAt(i))); }
        else buffer += text.charAt(i);
      }
      flush();
      return;
    }
  }
  host.textContent = text;
}

function markPaletteActive(scroll) {
  const rows = $$('.palette-item', $('command-palette-results'));
  rows.forEach((row, index) => {
    const active = index === S.palette.index;
    row.classList.toggle('active', active);
    row.setAttribute('aria-selected', active ? 'true' : 'false');
    if (active && scroll && typeof row.scrollIntoView === 'function') {
      row.scrollIntoView({ block: 'nearest' });
    }
  });
  const input = $('command-palette-input');
  const active = rows[S.palette.index];
  if (active) input.setAttribute('aria-activedescendant', active.id);
  else input.removeAttribute('aria-activedescendant');
}

function paletteMove(delta) {
  const count = S.palette.items.length;
  if (!count) return;
  S.palette.index = (S.palette.index + delta + count) % count;
  markPaletteActive(true);
}

function paletteAccept() {
  const item = S.palette.items[S.palette.index];
  if (!item) return;
  closePalette();
  try { item.run(); } catch (err) { toast(err.message, 'error'); }
}

function bindPalette() {
  const input = $('command-palette-input');
  input.addEventListener('input', () => { S.palette.index = 0; renderPalette(); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); paletteMove(1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); paletteMove(-1); }
    else if (event.key === 'Enter') { event.preventDefault(); paletteAccept(); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closePalette(); }
  });
  $('command-palette-overlay').addEventListener('pointerdown', (event) => {
    if (event.target === $('command-palette-overlay')) closePalette();
  });
}

/* ---------------- settings ---------------- */

function settingsRow(labelText, desc, control) {
  const row = el('div', 'settings-row');
  const left = el('div');
  left.appendChild(el('div', null, labelText));
  if (desc) left.appendChild(el('div', 'desc', desc));
  row.append(left, control);
  return row;
}

function textInput(value, type) {
  const input = el('input');
  input.type = type || 'text';
  input.value = value === undefined || value === null ? '' : String(value);
  return input;
}

function checkbox(value) {
  const input = el('input');
  input.type = 'checkbox';
  input.checked = !!value;
  return input;
}

function selectInput(options, value) {
  const select = el('select');
  for (const [val, label] of options) {
    const opt = el('option', null, label);
    opt.value = val;
    opt.selected = val === value;
    select.appendChild(opt);
  }
  return select;
}

async function openSettings() {
  const s = settings();
  const body = el('div', 'settings-grid');
  let finishModal = null;

  const profilesSection = el('section', 'settings-section');
  profilesSection.appendChild(el('h4', null, 'Profiles & Sync'));
  const profileSelect = selectInput([], s.activeProfileId || 'default');
  profilesSection.appendChild(settingsRow(
    'Active profile', 'Switching saves current values to the previous profile.', profileSelect
  ));
  const profileName = textInput('');
  profileName.placeholder = 'New profile name';
  profileName.maxLength = 40;
  const profileActions = el('div', 'inline');
  const newProfile = el('button', 'mini-btn', 'New');
  const renameProfile = el('button', 'mini-btn', 'Rename');
  const deleteProfile = el('button', 'mini-btn', 'Delete');
  const exportSettings = el('button', 'mini-btn', 'Export…');
  const importSettings = el('button', 'mini-btn', 'Import…');
  profileActions.append(newProfile, renameProfile, deleteProfile, exportSettings, importSettings);
  profilesSection.appendChild(settingsRow(
    'Profile actions', 'Export and import use a local JSON file chosen in a native dialog; provider keys are excluded.', profileActions
  ));
  profilesSection.appendChild(settingsRow(
    'Profile name', 'Used by New and Rename. Built-in profiles stay available.', profileName
  ));
  const syncStatus = el('div', 'settings-status');
  profilesSection.appendChild(syncStatus);
  body.appendChild(profilesSection);

  const gitSync = el('section', 'settings-section');
  gitSync.appendChild(el('h4', null, 'Git Sync'));
  const repoStatus = el('div', 'settings-status');
  gitSync.appendChild(repoStatus);
  const syncFile = textInput(s.sync.file, 'text');
  syncFile.placeholder = PB.settingsSyncFile();
  syncFile.maxLength = 120;
  const gitActions = el('div', 'inline');
  const chooseRepo = el('button', 'mini-btn', 'Choose…');
  const pushGit = el('button', 'mini-btn', 'Push to Git…');
  const pullGit = el('button', 'mini-btn', 'Pull from Git…');
  gitActions.append(chooseRepo, pushGit, pullGit);
  gitSync.appendChild(settingsRow(
    'Local repository', 'Choose a Git repository in a native dialog. PeaBox writes only the settings JSON file and commits only that file.', gitActions
  ));
  gitSync.appendChild(settingsRow('Settings file', 'A JSON file inside the chosen repository. Provider API keys are never written.', syncFile));
  const gitDetail = el('div', 'settings-status');
  gitSync.appendChild(gitDetail);
  body.appendChild(gitSync);

  function profileOptions() {
    return Object.keys(s.profiles || {}).sort((a, b) => {
      const aBuiltin = PB.isBuiltinSettingsProfile(a) ? 0 : 1;
      const bBuiltin = PB.isBuiltinSettingsProfile(b) ? 0 : 1;
      return aBuiltin - bBuiltin || PB.settingsProfileLabel(a).localeCompare(PB.settingsProfileLabel(b));
    }).map((id) => [id, PB.settingsProfileLabel(id)]);
  }

  function refreshProfileControls() {
    profileSelect.replaceChildren();
    for (const [id, label] of profileOptions()) {
      const option = el('option', null, label);
      option.value = id;
      option.selected = id === s.activeProfileId;
      profileSelect.appendChild(option);
    }
    const builtin = PB.isBuiltinSettingsProfile(s.activeProfileId);
    renameProfile.disabled = builtin;
    deleteProfile.disabled = builtin;
    syncStatus.textContent = 'Active: ' + PB.settingsProfileLabel(s.activeProfileId)
      + ' · ' + Object.keys(s.profiles || {}).length + ' local profiles · saved locally';
  }

  function refreshGitSync() {
    const configured = !!(s.sync && s.sync.repo);
    repoStatus.textContent = configured ? s.sync.repo : 'No repository selected';
    chooseRepo.textContent = configured ? 'Change…' : 'Choose…';
    pushGit.disabled = !configured;
    pullGit.disabled = !configured;
    gitDetail.textContent = configured
      ? 'Ready · ' + PB.settingsSyncFile()
        + (s.sync.lastSyncAt ? ' · last sync ' + new Date(s.sync.lastSyncAt).toLocaleString() : '')
      : 'Choose a local Git repository to enable push and pull.';
    if (!configured) return;
    api.settings.gitStatus({ repo: s.sync.repo, file: syncFile.value })
      .then((res) => {
        if (res && res.ok) gitDetail.textContent = 'Branch ' + res.branch
          + ' · ' + (res.remote ? 'remote ' + res.remote : 'local only')
          + ' · ' + res.file
          + (s.sync.lastSyncAt ? ' · last sync ' + new Date(s.sync.lastSyncAt).toLocaleString() : '');
      })
      .catch(() => { /* status is advisory; actions report their own errors */ });
  }

  function saveCurrentProfile() {
    s.profiles[s.activeProfileId] = PB.snapshotSettings(s);
  }

  function applySettingsChanges() {
    applyTheme(); applyLayout(); applyEditorOptions();
    for (const session of S.terminals.values()) {
      session.term.options.fontSize = s.terminalFontSize;
      session.term.options.theme = terminalTheme();
      fitTerminal(session);
    }
    S.fileIndex = null;
    S.fileIndexRoot = null;
  }

  function reopenAfterProfileChange() {
    persistSoon();
    if (finishModal) finishModal('reopen');
  }

  profileSelect.onchange = () => {
    const target = PB.sanitizeSettingsProfileId(profileSelect.value);
    if (!target || !s.profiles[target] || target === s.activeProfileId) return;
    saveCurrentProfile();
    s.activeProfileId = target;
    Object.assign(s, PB.snapshotSettings(s.profiles[target]));
    applySettingsChanges();
    reopenAfterProfileChange();
  };
  newProfile.onclick = () => {
    const id = PB.sanitizeSettingsProfileId(profileName.value);
    if (!id) { toast('Enter a profile name.', 'error'); return; }
    if (s.profiles[id]) { toast('A profile with that name already exists.', 'error'); return; }
    saveCurrentProfile();
    s.profiles[id] = PB.snapshotSettings(s);
    s.activeProfileId = id;
    profileName.value = '';
    reopenAfterProfileChange();
  };
  renameProfile.onclick = () => {
    const oldId = s.activeProfileId;
    if (PB.isBuiltinSettingsProfile(oldId)) { toast('Built-in profiles cannot be renamed.', 'error'); return; }
    const id = PB.sanitizeSettingsProfileId(profileName.value);
    if (!id) { toast('Enter a new profile name.', 'error'); return; }
    if (s.profiles[id]) { toast('A profile with that name already exists.', 'error'); return; }
    saveCurrentProfile();
    s.profiles[id] = s.profiles[oldId];
    delete s.profiles[oldId];
    s.activeProfileId = id;
    profileName.value = '';
    reopenAfterProfileChange();
  };
  deleteProfile.onclick = () => {
    const oldId = s.activeProfileId;
    if (PB.isBuiltinSettingsProfile(oldId)) { toast('Built-in profiles cannot be deleted.', 'error'); return; }
    delete s.profiles[oldId];
    s.activeProfileId = 'default';
    Object.assign(s, PB.snapshotSettings(s.profiles.default));
    applySettingsChanges();
    reopenAfterProfileChange();
  };
  exportSettings.onclick = async () => {
    exportSettings.disabled = true;
    try {
      const target = await api.settings.exportFile();
      if (target) toast('Settings exported to ' + PB.basename(target), 'success', 3000);
    } catch (err) { toast(err.message, 'error'); }
    finally { exportSettings.disabled = false; }
  };
  importSettings.onclick = async () => {
    importSettings.disabled = true;
    try {
      const imported = await api.settings.importFile();
      if (!imported) return;
      const currentSync = PB.sanitizeSettingsSync(s.sync);
      Object.assign(s, imported);
      s.sync = currentSync;
      applySettingsChanges();
      reopenAfterProfileChange();
    } catch (err) { toast(err.message, 'error'); }
    finally { importSettings.disabled = false; }
  };

  chooseRepo.onclick = async () => {
    chooseRepo.disabled = true;
    try {
      const repo = await api.settings.gitChooseRepo();
      if (!repo) return;
      s.sync.repo = repo;
      s.sync.enabled = true;
      await persistNow();
      refreshGitSync();
      toast('Settings repository selected', 'success', 2000);
    } catch (err) { toast(err.message, 'error'); }
    finally { chooseRepo.disabled = false; }
  };
  pushGit.onclick = async () => {
    pushGit.disabled = true;
    try {
      await persistNow();
      const res = await api.settings.gitPush({ repo: s.sync.repo, file: syncFile.value });
      if (!res || !res.ok) throw new Error((res && res.text) || 'Git push failed.');
      s.sync.file = res.file || PB.settingsSyncFile();
      s.sync.lastSyncAt = new Date().toISOString();
      await persistNow();
      refreshGitSync();
      toast(res.text, 'success', 4000);
    } catch (err) { toast(err.message, 'error'); }
    finally { pushGit.disabled = false; }
  };
  pullGit.onclick = async () => {
    pullGit.disabled = true;
    try {
      const res = await api.settings.gitPull({ repo: s.sync.repo, file: syncFile.value });
      if (!res || !res.ok) throw new Error((res && res.text) || 'Git pull failed.');
      const currentSync = PB.sanitizeSettingsSync(s.sync);
      Object.assign(s, res.settings);
      s.sync = currentSync;
      s.sync.file = res.file || PB.settingsSyncFile();
      s.sync.lastSyncAt = new Date().toISOString();
      applySettingsChanges();
      await persistNow();
      if (finishModal) finishModal('reopen');
    } catch (err) { toast(err.message, 'error'); }
    finally { pullGit.disabled = false; }
  };
  refreshProfileControls();
  refreshGitSync();

  const appearance = el('section', 'settings-section');
  appearance.appendChild(el('h4', null, 'Appearance'));
  const themeChoices = PB.themes().map((t) => [t.id, t.label]);
  const theme = selectInput(themeChoices, themeIdForSettings());
  appearance.appendChild(settingsRow('Colour theme', 'Named colours for the interface, editor and terminal.', theme));
  const fontFamily = textInput(s.fontFamily);
  appearance.appendChild(settingsRow('Editor font', 'Any font installed on this system.', fontFamily));
  const fontSize = textInput(s.fontSize, 'number');
  fontSize.min = '10'; fontSize.max = '30';
  appearance.appendChild(settingsRow('Font size', 'In pixels.', fontSize));
  const tabSize = selectInput([['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['8', '8']], String(s.tabSize));
  appearance.appendChild(settingsRow('Tab size', 'Number of spaces per indentation level.', tabSize));
  const wordWrap = checkbox(s.wordWrap);
  appearance.appendChild(settingsRow('Word wrap', 'Wrap long lines instead of scrolling.', wordWrap));
  const minimap = checkbox(s.minimap);
  appearance.appendChild(settingsRow('Minimap', 'Show the code overview on the right.', minimap));
  const stickyScroll = checkbox(s.stickyScroll);
  appearance.appendChild(settingsRow('Sticky scroll', 'Keep the cursor at the top while scrolling.', stickyScroll));
  body.appendChild(appearance);

  const editing = el('section', 'settings-section');
  editing.appendChild(el('h4', null, 'Editing'));
  const autoSave = checkbox(s.autoSave);
  editing.appendChild(settingsRow('Auto save', 'Save files shortly after you stop typing.', autoSave));
  const autoSaveDelay = textInput(s.autoSaveDelay, 'number');
  autoSaveDelay.min = '250'; autoSaveDelay.max = '10000'; autoSaveDelay.step = '50';
  editing.appendChild(settingsRow('Auto save delay', 'Milliseconds of inactivity before saving.', autoSaveDelay));
  const formatOnSave = checkbox(s.formatOnSave);
  editing.appendChild(settingsRow('Format on save', 'Run the Monaco formatter before saving. Languages: ' + (s.formatOnSaveLanguages || '').replace(/,/g, ', '), formatOnSave));
  const formatOnSaveLanguages = textInput(s.formatOnSaveLanguages, 'text');
  formatOnSaveLanguages.placeholder = 'javascript,typescript,json,html,css,scss,less,markdown';
  editing.appendChild(settingsRow('Format on save languages', 'Comma-separated Monaco language ids that may be formatted.', formatOnSaveLanguages));
  body.appendChild(editing);

  const formatterSection = el('section', 'settings-section');
  formatterSection.appendChild(el('h4', null, 'Profile Formatters'));
  const profileFormatOnSave = checkbox(s.profileFormatOnSave);
  formatterSection.appendChild(settingsRow(
    'Format with language profile',
    'Run the formatter from the detected language profile before saving. The tool must be on PATH.',
    profileFormatOnSave
  ));
  const profileFormatIds = textInput(s.profileFormatOnSaveIds, 'text');
  profileFormatIds.placeholder = 'javascript,python,go,rust,cpp,java,php,ruby,shell';
  formatterSection.appendChild(settingsRow(
    'Profile formatter ids',
    'Comma-separated profile ids allowed to format on save. Leave blank for all.',
    profileFormatIds
  ));
  body.appendChild(formatterSection);

  const terminalSection = el('section', 'settings-section');
  terminalSection.appendChild(el('h4', null, 'Terminal'));
  const termFont = textInput(s.terminalFontSize, 'number');
  termFont.min = '9'; termFont.max = '24';
  terminalSection.appendChild(settingsRow('Terminal font size', 'In pixels.', termFont));
  const shell = textInput(s.terminalShell);
  shell.placeholder = 'Default shell';
  terminalSection.appendChild(settingsRow('Shell', 'Leave blank to use the system default.', shell));
  body.appendChild(terminalSection);

  const runtimes = el('section', 'settings-section');
  runtimes.appendChild(el('h4', null, 'Runtimes'));
  const runtimeInputs = {};
  const runtimeDefs = [
    ['python', 'Python', 'Used for .py files'],
    ['node', 'Node.js', 'Used for .js files'],
    ['go', 'Go', 'Used for .go files'],
    ['powershell', 'PowerShell', 'Used for .ps1 files']
  ];
  for (const [key, label, desc] of runtimeDefs) {
    const wrap = el('div', 'inline');
    const input = textInput(s.runtimes[key]);
    const test = el('button', null, 'Check');
    const detect = el('button', null, 'Detect');
    const status = el('div', 'runtime-status');
    test.onclick = async () => {
      test.disabled = true;
      status.textContent = 'Checking…';
      try {
        const res = await api.run.check(input.value.trim());
        status.textContent = res.ok ? (res.text.split('\n')[0] || 'Available') : (res.text || 'Not found');
        status.style.color = res.ok ? 'var(--green)' : 'var(--red)';
      } catch (err) { status.textContent = err.message; status.style.color = 'var(--red)'; }
      finally { test.disabled = false; }
    };
    detect.onclick = async () => {
      detect.disabled = true;
      status.textContent = 'Detecting…';
      status.style.color = 'var(--faint)';
      try {
        const res = await api.runtime.detect({ name: input.value.trim() || key, path: input.value.trim() });
        if (res.ok) {
          input.value = res.path;
          status.textContent = 'Detected: ' + (res.text.split('\n')[0] || 'OK');
          status.style.color = 'var(--green)';
        } else {
          status.textContent = (res.text || 'Not found');
          status.style.color = 'var(--red)';
        }
      } catch (err) { status.textContent = err.message; status.style.color = 'var(--red)'; }
      finally { detect.disabled = false; }
    };
    wrap.append(input, test, detect);
    const row = settingsRow(label, desc, wrap);
    row.appendChild(status);
    runtimeInputs[key] = input;
    runtimes.appendChild(row);
  }
  body.appendChild(runtimes);

  const advanced = el('section', 'settings-section');
  advanced.appendChild(el('h4', null, 'Workspace'));
  const excludes = textInput(s.excludes);
  excludes.placeholder = 'node_modules, .git, dist';
  advanced.appendChild(settingsRow('Excluded folders', 'Comma-separated names skipped by search and indexing.', excludes));
  body.appendChild(advanced);

  const aiSection = el('section', 'settings-section');
  aiSection.appendChild(el('h4', null, 'AI'));
  const aiEnabled = checkbox(s.ai.enabled);
  aiSection.appendChild(settingsRow('Enable AI', 'Turn on AI-powered inline completions and chat.', aiEnabled));
  const aiProviderList = (S.ai.providers.length ? S.ai.providers : (PB.aiProviders ? PB.aiProviders() : [])).map((p) => [p.id, p.label]);
  const aiProvider = selectInput(aiProviderList, s.ai.provider);
  aiSection.appendChild(settingsRow('Provider', 'Choose the AI provider.', aiProvider));
  const aiModel = textInput(s.ai.model || '', 'text');
  aiModel.placeholder = 'e.g. gpt-4o-mini, claude-3-5-sonnet-latest';
  aiSection.appendChild(settingsRow('Model', 'Model name (leave blank for default).', aiModel));
  const aiEndpoint = textInput(s.ai.endpoint || '', 'text');
  aiEndpoint.placeholder = 'Optional custom endpoint URL';
  aiSection.appendChild(settingsRow('Endpoint', 'Override default endpoint (advanced).', aiEndpoint));
  const aiKeysBtn = el('button', 'mini-btn', 'Manage API Keys…');
  aiKeysBtn.onclick = () => { openAiSettings(); };
  aiSection.appendChild(settingsRow('API Keys', 'Set provider API keys (encrypted at rest).', aiKeysBtn));
  body.appendChild(aiSection);

  const note = el('p', 'modal-note', 'Changes apply immediately after saving. Restart is not required.');
  body.appendChild(note);

  const result = await showModal({
    title: 'Settings', body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Save', value: 'save', class: 'primary' }],
    onReady: ({ finish }) => { finishModal = finish; }
  });
  if (result === 'reopen') { await openSettings(); return; }
  if (result !== 'save') return;

  const selectedTheme = PB.themeById(theme.value) || PB.themeById(themeIdForSettings());
  s.monacoTheme = selectedTheme.id;
  s.theme = selectedTheme.uiTheme;
  s.fontFamily = fontFamily.value.trim() || 'Consolas, "Cascadia Code", monospace';
  s.fontSize = PB.clamp(fontSize.value, 10, 30);
  s.tabSize = PB.clamp(tabSize.value, 1, 8);
  s.wordWrap = wordWrap.checked;
  s.minimap = minimap.checked;
  s.autoSave = autoSave.checked;
  s.autoSaveDelay = PB.clamp(autoSaveDelay.value, 250, 10000);
  s.formatOnSave = formatOnSave.checked;
  s.formatOnSaveLanguages = formatOnSaveLanguages.value.trim() || s.formatOnSaveLanguages;
  s.profileFormatOnSave = profileFormatOnSave.checked;
  s.profileFormatOnSaveIds = profileFormatIds.value.trim() || s.profileFormatOnSaveIds;
  s.sync.file = PB.sanitizeSettingsSync({ file: syncFile.value }).file;
  s.terminalFontSize = PB.clamp(termFont.value, 9, 24);
  s.terminalShell = shell.value.trim();
  s.excludes = excludes.value.trim() || PB.DEFAULT_EXCLUDES.join(', ');
  for (const key of Object.keys(runtimeInputs)) s.runtimes[key] = runtimeInputs[key].value.trim() || s.runtimes[key];

  s.ai.enabled = aiEnabled.checked;
  s.ai.provider = aiProvider.value;
  s.ai.model = aiModel.value.trim();
  s.ai.endpoint = aiEndpoint.value.trim();
  S.ai.enabled = aiEnabled.checked;   // ✅ Keep runtime cache in sync

  applySettingsChanges();
  saveCurrentProfile();
  persistSoon();
  toast('Settings saved', 'success', 1600);
}

async function importKeybindingsFlow() {
  const body = el('div', 'keys-import');
  body.appendChild(el('p', 'modal-note', 'Paste a JSON export from PeaBox. Existing bindings are replaced by the imported ones.'));
  const area = el('textarea');
  area.rows = 12;
  area.spellcheck = false;
  area.placeholder = '{ "version": 1, "bindings": [...] }';
  body.appendChild(area);
  const answer = await showModal({
    title: 'Import Keybindings',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Import', value: 'import', class: 'primary' }]
  });
  return answer === 'import' ? area.value : null;
}

async function showShortcuts(pending) {
  const defaults = PB.defaultKeyBindings();
  const overrides = pending && typeof pending === 'object' && !Array.isArray(pending)
    ? Object.assign({}, pending)
    : Object.assign({}, settings().keybindings || {});
  const body = el('div', 'keys-editor');
  body.appendChild(el('p', 'modal-note',
    'Edit workbench chords. Clear a field to unassign it. Monaco keeps its own editor keybindings.'
  ));

  const banner = el('div', 'key-conflict');
  body.appendChild(banner);

  const list = el('div', 'shortcut-list');
  const inputs = {};
  const rows = {};
  const resets = {};

  defaults.forEach((binding) => {
    const row = el('div', 'key-row');
    row.dataset.binding = binding.id;
    const label = el('span', 'key-label', binding.label);
    label.title = binding.id;
    const input = el('input');
    input.type = 'text';
    input.value = PB.normalizeKeyBinding(overrides[binding.id]);
    if (!input.value && !Object.prototype.hasOwnProperty.call(overrides, binding.id)) input.value = binding.key;
    input.maxLength = 32;
    input.spellcheck = false;
    input.placeholder = 'Unassigned';
    input.setAttribute('aria-label', binding.label + ' keybinding');
    const reset = el('button', 'mini-btn', 'Reset');
    reset.type = 'button';
    row.append(label, input, reset);
    list.appendChild(row);
    inputs[binding.id] = input;
    rows[binding.id] = row;
    resets[binding.id] = reset;
  });
  body.appendChild(list);

  function sync() {
    const candidate = {};
    defaults.forEach((binding) => {
      const normalized = PB.normalizeKeyBinding(inputs[binding.id].value);
      if (normalized !== binding.key) candidate[binding.id] = normalized;
    });
    const conflicts = PB.keybindingConflicts(PB.effectiveKeybindings(candidate));
    const conflicting = new Set();
    conflicts.forEach((item) => item.ids.forEach((id) => conflicting.add(id)));
    defaults.forEach((binding) => {
      rows[binding.id].classList.toggle('conflict', conflicting.has(binding.id));
      resets[binding.id].disabled = PB.normalizeKeyBinding(inputs[binding.id].value) === binding.key;
    });
    banner.textContent = conflicts.length
      ? 'Conflicts: ' + conflicts.map((c) => c.key + ' → ' + c.ids.join(', ')).join(' · ')
      : 'Changes stay in this local profile. Clear a field to unassign a command.';
    banner.classList.toggle('has-conflict', conflicts.length > 0);
    return { candidate, conflicts };
  }

  Object.keys(inputs).forEach((id) => {
    inputs[id].addEventListener('input', sync);
    resets[id].addEventListener('click', () => {
      const binding = defaults.find((b) => b.id === id);
      inputs[id].value = binding.key;
      sync();
    });
  });
  sync();

  const answer = await showModal({
    title: 'Keyboard Shortcuts',
    body,
    actions: [
      { label: 'Cancel', value: null },
      { label: 'Reset All', value: 'reset' },
      { label: 'Import JSON…', value: 'import' },
      { label: 'Export JSON', value: 'export' },
      { label: 'Save', value: 'save', class: 'primary' }
    ]
  });
  const current = sync();

  if (answer === 'save') {
    if (current.conflicts.length) {
      toast('Resolve keybinding conflicts before saving.', 'error', 5000);
      return showShortcuts(current.candidate);
    }
    settings().keybindings = current.candidate;
    persistSoon();
    toast('Keyboard shortcuts saved.', 'success', 1800);
    return;
  }
  if (answer === 'reset') {
    settings().keybindings = {};
    persistSoon();
    toast('Keyboard shortcuts reset to defaults.', 'success', 1800);
    return;
  }
  if (answer === 'export') {
    try {
      await api.app.copy(PB.exportKeybindings(PB.effectiveKeybindings(current.candidate)));
      toast('Keybindings JSON copied to clipboard.', 'success', 2200);
    } catch (err) { toast(err.message, 'error'); }
    return showShortcuts(current.candidate);
  }
  if (answer === 'import') {
    const text = await importKeybindingsFlow();
    if (text === null) return showShortcuts(current.candidate);
    const parsed = PB.parseKeybindingsJson(text);
    if (!parsed.ok) {
      toast(parsed.error, 'error', 6000);
      return showShortcuts(current.candidate);
    }
    return showShortcuts(parsed.overrides);
  }
}

/* ---------------- recovery ---------------- */

async function offerRecovery() {
  if (S.recoveryOffered) return;
  S.recoveryOffered = true;
  let list = [];
  try { list = await api.recovery.list(); } catch { return; }
  if (!Array.isArray(list) || !list.length) return;
  const usable = list.filter((r) => r.exists);
  if (!usable.length) {
    await Promise.all(list.map((r) => api.recovery.clear(r.file).catch(() => {})));
    return;
  }

  const body = el('div');
  body.appendChild(el('p', null, 'PeaBox found unsaved work from a previous session. Restore it?'));
  const box = el('div', 'modal-list');
  const chosen = new Set();
  for (const rec of usable) {
    const item = el('label', 'modal-item');
    const check = el('input');
    check.type = 'checkbox';
    check.checked = true;
    check.onchange = () => { if (check.checked) chosen.add(rec.file); else chosen.delete(rec.file); };
    if (check.checked) chosen.add(rec.file);
    const text = el('div', 'mi-body');
    text.append(
      el('div', 'mi-title', relativeToRoot(rec.file)),
      el('div', 'mi-sub', PB.relativeTime(rec.savedAt) + ' · ' + PB.formatBytes(rec.size))
    );
    item.append(check, text);
    box.appendChild(item);
  }
  body.appendChild(box);

  const answer = await showModal({
    title: 'Recover unsaved work', body,
    actions: [
      { label: 'Discard All', value: 'discard' },
      { label: 'Restore Selected', value: 'restore', class: 'primary' }
    ]
  });

  if (answer !== 'restore') {
    await Promise.all(usable.map((r) => api.recovery.clear(r.file).catch(() => {})));
    return;
  }

  let restored = 0;
  for (const rec of usable) {
    if (!chosen.has(rec.file)) { await api.recovery.clear(rec.file).catch(() => {}); continue; }
    try {
      const data = await api.recovery.read(rec.file);
      if (!data) continue;
      await openFile(rec.file);
      const entry = S.models.get(rec.file);
      if (!entry) continue;
      entry.model.setValue(data.content);
      entry.dirty = true;
      updateTab(entry);
      await api.recovery.clear(rec.file).catch(() => {});
      restored++;
    } catch { /* skip unreadable */ }
  }
  updateDirtyStatus();
  if (restored) {
    toast('Restored ' + restored + ' recovered file' + (restored === 1 ? '' : 's') + '. Review and save.', 'success', 6000);
  }
}

/* ---------------- close request ---------------- */

async function handleCloseRequest() {
  if (S.closePrompt) return;
  S.closePrompt = true;
  try {
    await persistNow();
    await sessionNow();
    const dirty = Array.from(S.models.values()).filter((e) => e.dirty && !e.virtual);
    if (!dirty.length) { await api.app.close('close'); return; }
    const answer = await modalChoice(
      'Unsaved changes',
      'You have ' + dirty.length + ' unsaved file' + (dirty.length === 1 ? '' : 's') + '. Save before closing?',
      [
        { label: 'Cancel', value: null },
        { label: 'Close Without Saving', value: 'discard' },
        { label: 'Save and Close', value: 'save', class: 'primary' }
      ]
    );
    if (answer === 'save') {
      const ok = await saveAll();
      if (ok) await api.app.close('close');
    } else if (answer === 'discard') {
      await Promise.all(dirty.map((e) => api.recovery.clear(e.path).catch(() => {})));
      await api.app.close('close');
    }
  } finally {
    S.closePrompt = false;
  }
}

/* ---------------- menu commands ---------------- */

function handleMenuCommand(payload) {
  const id = payload && payload.id;
  const arg = payload && payload.arg;
  const map = {
    'workspace.open': () => openWorkspaceDialog(),
    'workbench.switchWorkspace': () => openPalette('workspaces'),
    'workspace.openRecent': () => openRecent(arg),
    'file.open': () => openFilesFlow(),
    'file.new': () => fileNewFlow(),
    'file.save': () => saveFile(),
    'file.saveAll': () => saveAll(),
    'file.close': () => closeEntry(currentEntry()),
    'file.closeAll': () => closeAll(),
    'workbench.navBack': () => navBack(),
    'workbench.navForward': () => navForward(),
    'workbench.nextEditor': () => cycleTabs(1),
    'workbench.prevEditor': () => cycleTabs(-1),
    'workbench.reopenClosed': () => reopenClosedEditor(),
    'file.compare': () => compareFilesFlow(),
    'git.compareBranches': () => compareBranchesFlow(),
    'view.markdownPreview': () => openMarkdownPreview(),
    'file.insertSnippet': () => insertSnippetFlow(),
    'app.settings': () => openSettings(),
    'app.settingsProfiles': () => openSettings(),
    'app.shortcuts': () => showShortcuts(),
    'palette.commands': () => openPalette('commands'),
    'palette.files': () => openPalette('files'),
    'palette.symbols': () => openPalette('symbols'),
    'view.explorer': () => showView('explorer'),
    'view.search': () => showView('search'),
    'view.replace': () => openWorkspaceReplace(),
    'view.wordWrap': () => toggleWordWrap(),
    'view.stickyScroll': () => toggleStickyScroll(),
    'view.git': () => showView('git'),
    'view.sidebar': () => toggleSidebar(),
    'view.panel': () => togglePanel(),
    'view.output': () => showPanel('outputPane'),
    'view.zoomIn': () => zoomEditor(1),
    'view.zoomOut': () => zoomEditor(-1),
    'view.zoomReset': () => zoomEditor(0),
    'view.zen': () => toggleZenMode(),
    'view.theme': () => toggleTheme(),
    'view.themePicker': () => chooseThemeFlow(),
    'editor.split': () => toggleSplit(),
    'terminal.toggle': () => terminalToggle(),
    'run.start': () => runCurrent(),
    'run.stop': () => stopRun(),
    'task.run': () => runTaskFlow(),
    'run.startOrContinue': () => { if (S.debug) debugContinue(); else runCurrent(); },
    'debug.start': () => startDebugFlow(),
    'debug.stop': () => stopDebugSession(),
    'debug.toggleBreakpoint': () => debugToggleBreakpointAtCursor(),
    'debug.continue': () => debugContinue(),
    'debug.stepOver': () => debugStepOver(),
    'debug.stepIn': () => debugStepIn(),
    'debug.stepOut': () => debugStepOut(),
    'editor.find': () => editorAction('actions.find'),
    'editor.replace': () => editorAction('editor.action.startFindReplaceAction'),
    'editor.gotoLine': () => editorAction('editor.action.gotoLine'),
    'editor.foldAll': () => editorAction('editor.action.foldAll'),
    'editor.unfoldAll': () => editorAction('editor.action.unfoldAll'),
    'editor.toggleFolds': () => editorAction('editor.action.toggleAllFolding'),
    'editor.multiCursorNext': () => editorAction('editor.action.addSelectionToNextFindMatch'),
    'editor.multiCursorAll': () => editorAction('editor.action.selectHighlights'),
    'editor.cursorAbove': () => editorAction('editor.action.insertCursorAbove'),
    'editor.cursorBelow': () => editorAction('editor.action.insertCursorBelow'),
    'editor.deleteLine': () => editorAction('editor.action.deleteLines'),
    'editor.toggleComment': () => editorAction('editor.action.toggleComment'),
    'editor.blockComment': () => editorAction('editor.action.blockComment'),
    'editor.formatDocument': () => editorAction('editor.action.formatDocument'),
    'editor.formatSelection': () => editorAction('editor.action.formatSelection'),
    'editor.indentLines': () => editorAction('editor.action.indentLines'),
    'editor.outdentLines': () => editorAction('editor.action.outdentLines'),
    'editor.joinLines': () => editorAction('editor.action.joinLines'),
    'editor.copyLineDown': () => editorAction('editor.action.copyLinesDownAction'),
    'editor.copyLineUp': () => editorAction('editor.action.copyLinesUpAction'),
    'editor.moveLineDown': () => editorAction('editor.action.moveLinesDownAction'),
    'editor.moveLineUp': () => editorAction('editor.action.moveLinesUpAction'),
    'editor.jumpToBracket': () => editorAction('editor.action.jumpToBracket'),
    'editor.insertLineBefore': () => editorAction('editor.action.insertLineBefore'),
    'editor.insertLineAfter': () => editorAction('editor.action.insertLineAfter'),
    'editor.goToDefinition': () => goToDefinition(),
    'editor.findReferences': () => findLspReferences(),
    'editor.renameSymbol': () => renameSymbolLsp(),
    'git.newBranch': () => createBranch(),
    'git.deleteBranch': () => deleteBranchFlow(),
    'git.amend': () => amendCommitFlow(),
    'git.inlineBlame': () => toggleInlineBlame()
  };
  const fn = map[id];
  if (fn) fn();
}

function dispatchKeyBinding(id) {
  if (id.indexOf('debug.') === 0 && id !== 'debug.toggleBreakpoint' && !S.debug) return;
  handleMenuCommand({ id });
}

/* ---------------- keyboard ---------------- */

function renderMarkdown(text) {
  const lines = String(text || '').split(/\\r?\\n/);
  const out = [];
  let inCode = false;
  let codeLines = [];
  let inList = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      if (inCode) { out.push('<pre><code>' + escapeHtml(codeLines.join('\\n')) + '</code></pre>'); codeLines = []; inCode = false; }
      else { if (inList) { out.push('</ul>'); inList = false; } inCode = true; }
      continue;
    }
    if (inCode) { codeLines.push(line); continue; }
    if (/^#{1,6}\\s/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      const level = line.match(/^#+/)[0].length;
      out.push('<h' + level + '>' + inlineMd(line.replace(/^#+\\s*/, '')) + '</h' + level + '>');
      continue;
    }
    if (/^[-*]\\s/.test(line)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push('<li>' + inlineMd(line.replace(/^[-*]\\s/, '')) + '</li>');
      continue;
    }
    if (line.trim() === '') {
      if (inList) { out.push('</ul>'); inList = false; }
      continue;
    }
    if (inList) { out.push('</ul>'); inList = false; }
    out.push('<p>' + inlineMd(line) + '</p>');
  }
  if (inCode) out.push('<pre><code>' + escapeHtml(codeLines.join('\\n')) + '</code></pre>');
  if (inList) out.push('</ul>');
  return out.join('\\n');
}

function inlineMd(text) {
  return escapeHtml(text)
    .replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>')
    .replace(/\\*(.+?)\\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\\[(.+?)\\]\\((.+?)\\)/g, '<a href=\"$2\" target=\"_blank\" rel=\"noopener\">$1</a>');
}

function openMarkdownPreview() {
  const entry = currentEntry();
  if (!entry || entry.virtual) { toast('Open a Markdown file first.', 'warn'); return; }
  const body = el('div', 'markdown-preview');
  body.innerHTML = renderMarkdown(entry.model.getValue());
  showModal({
    title: 'Preview · ' + PB.basename(entry.path),
    body,
    actions: [{ label: 'Close', value: null }]
  });
}
async function runTaskFlow() {
  if (!S.root) { toast('Open a folder first.', 'warn'); return; }
  let scripts = {};
  try {
    const sep = (S.root.endsWith('/') || S.root.endsWith('\\')) ? '' : '/';
    const res = await api.file.read(S.root + sep + 'package.json');
    const pkg = JSON.parse(res.content || '{}');
    scripts = (pkg && pkg.scripts) || {};
  } catch (err) { toast('No package.json found in workspace root.', 'warn', 3000); return; }
  const names = Object.keys(scripts);
  if (!names.length) { toast('No scripts found in package.json.', 'info', 2500); return; }

  const body = el('div');
  body.appendChild(el('p', null, 'Run a script from package.json.'));
  const list = el('div', 'modal-list');
  body.appendChild(list);

  const chosen = await new Promise((resolve) => {
    names.forEach((name) => {
      const item = el('div', 'modal-item');
      item.appendChild(el('div', 'mi-title', name));
      item.appendChild(el('div', 'mi-sub', scripts[name]));
      item.tabIndex = 0;
      item.onclick = () => resolve(name);
      item.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); resolve(name); } };
      list.appendChild(item);
    });
    showModal({
      title: 'Run Task',
      body,
      actions: [{ label: 'Cancel', value: null }]
    }).then((v) => { if (v !== null) resolve(null); });
  });
  if (!chosen) return;

  if (!S.activeTerminal) {
    try { await createTerminal(); } catch { /* ignore */ }
  }
  if (S.activeTerminal && S.activeTerminal.serverId) {
    const cmd = PB.taskCommand(chosen) + '\r';
    try { await api.terminal.input({ id: S.activeTerminal.serverId, data: cmd }); } catch (err) { toast(err.message, 'error'); }
    showPanel('terminalPane');
    toast('Running task: ' + chosen, 'info', 2000);
  } else {
    toast('Could not open a terminal.', 'error');
  }
}

async function stashBrowserFlow() {
  if (!S.root) { toast('Open a folder first.', 'warn'); return; }
  let res;
  try { res = await api.git.stashList(S.root); }
  catch (err) { toast(err.message, 'error'); return; }
  const stashes = (res && res.stashes) || [];
  if (!stashes.length) { toast('No stashes found.', 'info', 2200); return; }

  const body = el('div');
  const list = el('div', 'modal-list');
  stashes.forEach((s) => {
    const item = el('div', 'modal-item');
    const info = el('div', 'mi-body');
    info.appendChild(el('div', 'mi-title', s.ref + '  ' + s.message));
    info.appendChild(el('div', 'mi-sub', s.date));
    const applyBtn = el('button', 'mini-btn', 'Apply');
    applyBtn.onclick = async (e) => { e.stopPropagation(); const r = await api.git.stashApply({ cwd: S.root, ref: s.ref }); toast(r.ok ? 'Applied ' + s.ref : (r.text || 'Apply failed.'), r.ok ? 'success' : 'error', 3000); await refreshGit(); };
    const dropBtn = el('button', 'mini-btn', 'Drop');
    dropBtn.onclick = async (e) => { e.stopPropagation(); const r = await api.git.stashDrop({ cwd: S.root, ref: s.ref }); toast(r.ok ? 'Dropped ' + s.ref : (r.text || 'Drop failed.'), r.ok ? 'success' : 'error', 3000); await refreshGit(); await stashBrowserFlow(); };
    item.append(info, applyBtn, dropBtn);
    list.appendChild(item);
  });
  body.appendChild(list);
  await showModal({ title: 'Stash Browser', body, actions: [{ label: 'Close', value: null }] });
}
function toggleZenMode() {
  document.body.classList.toggle('zen-mode');
  const on = document.body.classList.contains('zen-mode');
  toast(on ? 'Zen mode on (Esc to exit).' : 'Zen mode off.', 'info', 1800);
  if (S.editor && S.editor.layout) setTimeout(() => S.editor.layout(), 50);
}
function cycleEnv() {
  const envs = ['development', 'staging', 'production'];
  const s = settings();
  const cur = s.env || 'development';
  const idx = envs.indexOf(cur);
  s.env = envs[(idx + 1) % envs.length];
  applyEnv();
  persistSoon();
  toast('Environment: ' + s.env, 'info', 1600);
}

function applyEnv() {
  const s = settings();
  const env = s.env || 'development';
  const el = $('envStatus');
  if (el) { el.textContent = env; el.title = 'Environment: ' + env + ' (click to cycle)'; }
}
async function generateDocsFlow() {
  if (!S.root) { toast('Open a folder first.', 'warn'); return; }
  const provider = settings().ai.provider;
  if (!provider) { toast('Configure an AI provider in Settings first.', 'warn'); return; }
  toast('Generating documentation…', 'info', 2000);
  // Build a compact context: file tree + package.json.
  let tree = '';
  try {
    const files = await api.workspace.files({ root: S.root, max: 200 });
    tree = (files && files.files ? files.files : []).map((f) => f.rel || f.path).join('\n');
  } catch { tree = '(file list unavailable)'; }
  let pkg = '';
  try {
    const sep = S.root.endsWith('/') || S.root.endsWith('\\') ? '' : '/';
    const res = await api.file.read(S.root + sep + 'package.json');
    pkg = res.content || '';
  } catch { pkg = '(no package.json)'; }
  const context = 'Project root: ' + S.root + '\\n\\npackage.json:\\n' + pkg.slice(0, 4000) + '\\n\\nFile tree:\\n' + tree.slice(0, 6000);
  const question = 'Generate a complete, well-structured README.md for this project. Include: title, description, features, installation, usage, project structure, and license placeholder. Return only the markdown content, no commentary.';
  let res;
  try { res = await api.ai.chat({ provider, question, context }); }
  catch (err) { toast('AI request failed: ' + err.message, 'error', 6000); return; }
  if (!res || !res.ok || !res.text) { toast((res && res.error) || 'No response from AI.', 'error', 6000); return; }

  const body = el('div');
  const preview = el('pre', 'markdown-preview');
  preview.textContent = res.text;
  body.appendChild(preview);

  const answer = await showModal({
    title: 'Generated README.md',
    body,
    actions: [
      { label: 'Cancel', value: null },
      { label: 'Create README.md', value: 'create', class: 'primary' }
    ]
  });
  if (answer !== 'create') return;
  const sep = S.root.endsWith('/') || S.root.endsWith('\\') ? '' : '/';
  const target = S.root + sep + 'README.md';
  try {
    await api.file.write(target, res.text);
    toast('Created README.md', 'success', 2200);
    await openFile(target);
  } catch (err) { toast('Could not write README.md: ' + err.message, 'error', 6000); }
}
function initPluginApi() {
  window.peabox = window.peabox || {};
  window.peabox.registerCommand = function (id, label, run) {
    if (!id || !label || typeof run !== 'function') return false;
    if (S.pluginCommands.some((c) => c.id === id)) return false;
    S.pluginCommands.push({ id: 'plugin.' + id, label: String(label), run });
    return true;
  };
  window.peabox.showMessage = function (msg) { toast(String(msg || ''), 'info', 3000); };
  window.peabox.getActiveFile = function () { const e = currentEntry(); return e ? e.path : null; };
  window.peabox.getActiveText = function () { const e = currentEntry(); return e ? e.model.getValue() : ''; };
}
async function deployFlow() {
  const s = settings();
  let cmd = s.deployCommand || '';
  if (!cmd) {
    cmd = await modalInput('Deploy', 'Deploy command (runs in terminal)', 'npm run deploy', 'Save & Run');
    if (!cmd) return;
    s.deployCommand = cmd;
    persistSoon();
  }
  if (!S.activeTerminal) {
    try { await createTerminal(); } catch { /* ignore */ }
  }
  if (S.activeTerminal && S.activeTerminal.serverId) {
    try { await api.terminal.input({ id: S.activeTerminal.serverId, data: cmd + '\r' }); } catch (err) { toast(err.message, 'error'); return; }
    showPanel('terminalPane');
    toast('Deploying: ' + cmd, 'info', 2000);
  } else {
    toast('Could not open a terminal.', 'error');
  }
}
async function openLargeFileViewer(filePath, size) {
  const body = el('div', 'binary-preview');
  const pre = el('pre', 'hex-view');
  pre.textContent = 'Loading…';
  body.appendChild(pre);
  const moreBtn = el('button', 'mini-btn', 'Load more');
  body.appendChild(moreBtn);
  body.appendChild(el('div', 'modal-note', PB.basename(filePath) + '  (' + PB.formatBytes(size) + ')'));

  let offset = 0;
  const CHUNK = 64 * 1024;
  async function loadMore() {
    const res = await api.file.readChunk({ file: filePath, offset, length: CHUNK });
    if (res.binary) { pre.textContent = 'Binary file — use Hex View instead.'; moreBtn.disabled = true; return; }
    pre.textContent += (pre.textContent === 'Loading…' ? '' : '') + res.chunk;
    if (pre.textContent === 'Loading…') pre.textContent = res.chunk || '';
    offset += res.bytesRead;
    moreBtn.disabled = offset >= res.total;
    moreBtn.textContent = moreBtn.disabled ? 'End of file' : 'Load more';
  }
  // reset
  pre.textContent = '';
  moreBtn.onclick = loadMore;
  await loadMore();
  await showModal({ title: 'Large File Viewer', body, actions: [{ label: 'Close', value: null }] });
}
async function sshConnectFlow() {
  const host = await modalInput('Remote: Connect', 'SSH host (user@host or host)', '', 'Connect');
  if (!host) return;
  const port = await modalInput('Remote: Connect', 'Port (blank for 22)', '22', 'Connect');
  if (port === null) return;
  const cmd = PB.sshCommand(host, port);
  if (!cmd) { toast('Enter a valid SSH host.', 'warn'); return; }
  if (!S.activeTerminal) {
    try { await createTerminal(); } catch { /* ignore */ }
  }
  if (S.activeTerminal && S.activeTerminal.serverId) {
    try { await api.terminal.input({ id: S.activeTerminal.serverId, data: cmd + '\r' }); } catch (err) { toast(err.message, 'error'); return; }
    showPanel('terminalPane');
    toast('Connecting: ' + cmd, 'info', 2000);
  } else {
    toast('Could not open a terminal.', 'error');
  }
}
function toggleVimMode() {
  S.vimMode = !S.vimMode;
  S.vimState = S.vimMode ? 'normal' : 'insert';
  S.vimBuffer = '';
  toast(S.vimMode ? 'Vim mode ON (Esc → normal, i → insert).' : 'Vim mode OFF.', 'info', 2000);
  updateVimStatus();
}

function updateVimStatus() {
  const el = $('vimStatus');
  if (!el) return;
  if (!S.vimMode) { el.textContent = ''; return; }
  el.textContent = '-- ' + (S.vimState === 'normal' ? 'NORMAL' : 'INSERT') + ' --';
}

function vimHandleKey(event) {
  if (!S.vimMode || !S.editor) return false;
  const entry = currentEntry();
  if (!entry) return false;
  const key = event.key;
  // Insert mode: only Esc returns to normal.
  if (S.vimState === 'insert') {
    if (key === 'Escape') {
      S.vimState = 'normal';
      S.vimBuffer = '';
      updateVimStatus();
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    return false;
  }
  // Normal mode handling.
  const pos = S.editor.getPosition();
  const model = S.editor.getModel();
  if (!pos || !model) return false;

  // Collect multi-key sequences.
  const seq = S.vimBuffer + key;
  // Single-char motions
  let handled = false;
  if (key === 'h') { S.editor.setPosition({ lineNumber: pos.lineNumber, column: Math.max(1, pos.column - 1) }); handled = true; }
  else if (key === 'l') { S.editor.setPosition({ lineNumber: pos.lineNumber, column: Math.min(model.getLineMaxColumn(pos.lineNumber), pos.column + 1) }); handled = true; }
  else if (key === 'j') { S.editor.setPosition({ lineNumber: Math.min(model.getLineCount(), pos.lineNumber + 1), column: pos.column }); handled = true; }
  else if (key === 'k') { S.editor.setPosition({ lineNumber: Math.max(1, pos.lineNumber - 1), column: pos.column }); handled = true; }
  else if (key === '0') { S.editor.setPosition({ lineNumber: pos.lineNumber, column: 1 }); handled = true; }
  else if (key === '$') { S.editor.setPosition({ lineNumber: pos.lineNumber, column: model.getLineMaxColumn(pos.lineNumber) }); handled = true; }
  else if (key === 'G') { S.editor.setPosition({ lineNumber: model.getLineCount(), column: 1 }); S.editor.revealLine(model.getLineCount()); handled = true; }
  else if (key === 'g' && S.vimBuffer !== 'g') { S.vimBuffer = 'g'; event.preventDefault(); event.stopPropagation(); return true; }
  else if (key === 'g' && S.vimBuffer === 'g') { S.editor.setPosition({ lineNumber: 1, column: 1 }); S.editor.revealLine(1); S.vimBuffer = ''; handled = true; }
  else if (key === 'i') { S.vimState = 'insert'; S.vimBuffer = ''; updateVimStatus(); handled = true; }
  else if (key === 'a') { S.editor.setPosition({ lineNumber: pos.lineNumber, column: Math.min(model.getLineMaxColumn(pos.lineNumber), pos.column + 1) }); S.vimState = 'insert'; S.vimBuffer = ''; updateVimStatus(); handled = true; }
  else if (key === 'o') { const ln = pos.lineNumber; S.editor.executeEdits('vim', [{ range: new monaco.Range(ln, model.getLineMaxColumn(ln), ln, model.getLineMaxColumn(ln)), text: '\\n', forceMoveMarkers: true }]); S.editor.setPosition({ lineNumber: ln + 1, column: 1 }); S.vimState = 'insert'; S.vimBuffer = ''; updateVimStatus(); handled = true; }
  else if (key === 'O') { const ln = pos.lineNumber; S.editor.executeEdits('vim', [{ range: new monaco.Range(ln, 1, ln, 1), text: '\\n', forceMoveMarkers: true }]); S.editor.setPosition({ lineNumber: ln, column: 1 }); S.vimState = 'insert'; S.vimBuffer = ''; updateVimStatus(); handled = true; }
  else if (key === 'x') { S.editor.executeEdits('vim', [{ range: new monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, Math.min(model.getLineMaxColumn(pos.lineNumber), pos.column + 1)), text: '', forceMoveMarkers: true }]); handled = true; }
  else if (key === 'd' && S.vimBuffer !== 'd') { S.vimBuffer = 'd'; event.preventDefault(); event.stopPropagation(); return true; }
  else if (key === 'd' && S.vimBuffer === 'd') { // dd
    const ln = pos.lineNumber; const lineCount = model.getLineCount();
    const range = ln < lineCount ? new monaco.Range(ln, 1, ln + 1, 1) : new monaco.Range(ln, 1, ln, model.getLineMaxColumn(ln));
    const text = model.getLineContent(ln);
    S.vimYank = text;
    S.editor.executeEdits('vim', [{ range, text: '', forceMoveMarkers: true }]);
    S.vimBuffer = '';
    handled = true;
  }
  else if (key === 'y' && S.vimBuffer !== 'y') { S.vimBuffer = 'y'; event.preventDefault(); event.stopPropagation(); return true; }
  else if (key === 'y' && S.vimBuffer === 'y') { // yy
    S.vimYank = model.getLineContent(pos.lineNumber);
    S.vimBuffer = '';
    toast('Yanked line.', 'info', 1200);
    handled = true;
  }
  else if (key === 'p') {
    const text = (S.vimYank || '') + '\\n';
    S.editor.executeEdits('vim', [{ range: new monaco.Range(pos.lineNumber, model.getLineMaxColumn(pos.lineNumber), pos.lineNumber, model.getLineMaxColumn(pos.lineNumber)), text, forceMoveMarkers: true }]);
    S.vimBuffer = '';
    handled = true;
  }
  else if (key === 'u') { S.editor.trigger('vim', 'undo', {}); S.vimBuffer = ''; handled = true; }
  else if (key === ':') {
    modalInput('Vim command', ':', '', 'Run').then((cmd) => {
      if (cmd === 'w' || cmd === 'wq') { saveFile(); }
      if (cmd === 'q' || cmd === 'wq') { closeEntry(currentEntry()); }
    });
    S.vimBuffer = '';
    handled = true;
  }
  else if (key === '/') {
    S.editor.focus();
    S.editor.trigger('vim', 'actions.find', {});
    S.vimBuffer = '';
    handled = true;
  }
  else {
    // Unknown key: reset buffer
    S.vimBuffer = '';
  }

  if (handled) {
    S.vimBuffer = S.vimBuffer === 'g' || S.vimBuffer === 'd' || S.vimBuffer === 'y' ? S.vimBuffer : '';
    updateVimStatus();
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  // If buffer pending and key not consumed, reset
  if (S.vimBuffer) { S.vimBuffer = ''; updateVimStatus(); }
  return false;
}
function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/* ---------------- external drag & drop (from OS file explorer) ---------------- */

function isFileDrag(event) {
  return event.dataTransfer && Array.from(event.dataTransfer.types || []).includes('Files');
}

function wireExternalDragDrop() {
  let depth = 0;
  document.addEventListener('dragenter', (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    depth++;
    document.body.classList.add('drop-overlay');
  });
  document.addEventListener('dragover', (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', (event) => {
    if (!isFileDrag(event)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) document.body.classList.remove('drop-overlay');
  });
  document.addEventListener('drop', (event) => {
    depth = 0;
    document.body.classList.remove('drop-overlay');
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const files = Array.from(event.dataTransfer.files || []);
    if (!files.length) return;
    handleDroppedFiles(files);
  });
}

async function handleDroppedFiles(files) {
  for (const file of files) {
    const path = file.path;
    if (!path) { toast('Could not determine the dropped file path.', 'warn', 3000); continue; }
    try {
      const st = await api.file.stat(path);
      if (st.isDirectory) {
        await openWorkspacePath(path);
        showView('explorer');
      } else if (st.isFile) {
        await openFile(path);
      } else {
        toast('Unsupported drop target: ' + nameOf(path), 'warn', 3000);
      }
    } catch (err) {
      toast('Could not open dropped item: ' + err.message, 'error', 4000);
    }
  }
}

function onKeyDown(event) {
  if (S.modalOpen) return;
  if (event.key === 'Escape') {
    if (S.palette.open) { closePalette(); return; }
    if (document.body.classList.contains('zen-mode')) { toggleZenMode(); return; }
    if (S.compare) { exitCompare(); return; }
    hideContextMenu();
    return;
  }
  if (S.palette.open) return;

  const chord = PB.keyFromEvent(event);
  if (!chord) return;
  const binding = PB.findKeyBinding(PB.effectiveKeybindings(settings().keybindings), chord);
  if (!binding) return;
  if ((binding.id === 'editor.insertLineBefore' || binding.id === 'editor.insertLineAfter') && isTypingTarget(event.target)) return;
  event.preventDefault();
  dispatchKeyBinding(binding.id);
}

/* ---------------- init ---------------- */

function collapseAll() {
  S.expanded.clear();
  renderExplorer();
}

let workspaceRefreshTimer = null;
function onWorkspaceChanged() {
  clearTimeout(workspaceRefreshTimer);
  workspaceRefreshTimer = setTimeout(() => {
    S.fileIndex = null;
    S.fileIndexRoot = null;
    if (S.root) refreshExplorer();
    maybeRefreshGit();
  }, 500);
}

function bindEvents() {
  $('workspaceBtn').onclick = () => openWorkspaceDialog();
  $('welcomeOpen').onclick = () => openWorkspaceDialog();
  $('welcomeNew').onclick = () => fileNewFlow();
  $('welcomePalette').onclick = () => openPalette('commands');
  $('commandButton').onclick = () => openPalette('files');
  $('saveBtn').onclick = () => saveFile();
  $('themeBtn').onclick = () => toggleTheme();
  $('settingsBtn').onclick = () => openSettings();
  $('newFileBtn').onclick = () => createFileFlow();
  $('newFolderBtn').onclick = () => createFolderFlow();
  $('collapseBtn').onclick = () => collapseAll();
  $('refreshBtn').onclick = () => refreshExplorer();

  $$('.activity[data-view]').forEach((btn) => {
    btn.onclick = () => showView(btn.dataset.view);
  });

  $('gitRefresh').onclick = () => refreshGit();
  $('outlineBtn').onclick = () => showView('outline');
  $('outlineRefresh').onclick = () => refreshOutline();
  $('gitNewBranch').onclick = () => createBranch();
  $('gitBranch').onchange = (event) => switchBranch(event.target.value);
  $('commitBtn').onclick = () => commitChanges();
  $('gitStageAll').onclick = () => gitBulk('stageAll');
  $('gitUnstageAll').onclick = () => gitBulk('unstageAll');
  $('gitPull').onclick = () => gitBulk('pull');
  $('gitPush').onclick = () => gitBulk('push');
  $('gitFetch').onclick = () => gitFullFetch();
  $('gitStash').onclick = () => gitBulk('stash');
  $('gitStashPop').onclick = () => gitBulk('stashPop');

  $('commitMessage').addEventListener('input', (event) => {
    S.state.gitMessage = event.target.value;
    persistSoon();
  });
  $('commitMessage').addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      commitChanges();
    }
  });

  $$('.panel-tab').forEach((btn) => {
    btn.onclick = () => showPanel(btn.dataset.panel);
  });
  $('newTerminal').onclick = () => createTerminal();
  $('clearOutput').onclick = () => { $('output').textContent = ''; };
  $('closePanel').onclick = () => $('panel').classList.add('hidden');
  $('panelBtn').onclick = () => togglePanel();
  $('gitStatus').onclick = () => showView('git');
  const notesArea = $('notesArea');
  if (notesArea) {
    notesArea.value = (S.state && S.state.notes) || '';
    notesArea.addEventListener('input', () => {
      if (!S.state) S.state = PB.defaultState();
      S.state.notes = notesArea.value;
      persistSoon();
    });
  }
  $('envStatus').onclick = () => cycleEnv();

  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('keydown', (e) => { if (vimHandleKey(e)) e.stopImmediatePropagation(); }, true);
  wireExternalDragDrop();
  wireDebugUi();
  window.addEventListener('resize', () => { if (S.activeTerminal) fitTerminal(S.activeTerminal); });
  window.addEventListener('focus', () => {
    checkExternalChangesOnFocus().catch(() => {});
    maybeRefreshGit();
    sessionSoon();
  });
  window.addEventListener('beforeunload', () => {
    try { persistNow(); sessionNow(); } catch { /* ignore */ }
  });
}

function bindSubscriptions() {
  api.on.menu(handleMenuCommand);
  api.on.fileChanged((payload) => { onFileChanged(payload).catch(() => {}); });
  api.on.workspaceChanged(() => onWorkspaceChanged());
  api.on.runOutput(onRunOutput);
  api.on.runExit(onRunExit);
  api.on.terminalData(onTerminalData);
  api.on.terminalExit(onTerminalExit);
  api.on.closeRequest(() => { handleCloseRequest().catch(() => {}); });
  api.on.lspDiagnostics((payload) => {
    if (!payload || !Array.isArray(payload.diagnostics)) return;
    const file = uriToFile(payload.uri);
    const mapped = payload.diagnostics.map((d) => ({
      severity: (d.severity === 2 || d.severity === 'warning') ? 'warning' : 'error',
      message: d.message || 'Problem',
      file: file || null,
      line: ((d.range && d.range.start && d.range.start.line) || 0) + 1,
      column: ((d.range && d.range.start && d.range.start.character) || 0) + 1
    }));
    // Replace diagnostics for this file (keep others).
    S.problems = (S.problems || []).filter((p) => !file || p.file !== file);
    S.problems = S.problems.concat(mapped);
    if (S.panel === 'problemsPane') renderProblems(S.problems);
  });
}

function uriToFile(uri) {
  if (!uri) return null;
  if (uri.startsWith('file://')) {
    try { return decodeURIComponent(uri.replace('file://', '').replace(/^\/([A-Za-z]:)/, '$1')); } catch { return uri.replace('file://', ''); }
  }
  return uri;
}

async function restoreSession() {
  let session = null;
  try { session = await api.session.load(); } catch { /* fall back to state.json */ }
  const cli = S.cli;

  let workspace = session && session.workspace ? session.workspace : (S.state && S.state.lastFolder);
  if (cli && cli.isDir) workspace = cli.path;
  if (workspace) await openWorkspacePath(workspace);
  if (S.root) await restoreExtraRoots();

  if (S.state.gitMessage) $('commitMessage').value = S.state.gitMessage;

  const savedTabs = session && Array.isArray(session.tabs) ? session.tabs : [];
  const tabs = savedTabs.length
    ? savedTabs
    : (Array.isArray(S.state.openFiles) ? S.state.openFiles : []).map((p) => ({ path: p, line: 1, column: 1, scrollTop: 0 }));

  for (const tab of tabs) {
    if (!S.editor) break;
    if (!tab || !tab.path) continue;
    try { await openFile(tab.path); } catch { /* skip unavailable */ }
    const entry = S.models.get(tab.path);
    if (!entry) continue;
    entry.cursorLine = tab.line || 1;
    entry.cursorColumn = tab.column || 1;
    entry.scrollTop = tab.scrollTop || 0;
  }

  const cliFile = cli && !cli.isDir ? cli.path : null;
  if (cliFile) {
    try { await openFile(cliFile); } catch { /* ignore unreadable */ }
  }

  const active = (session && session.activeTab) || (S.state && S.state.activeFile) || cliFile;
  if (active && S.models.has(active)) activateEntry(active);
  else if (S.models.size) activateEntry(Array.from(S.models.keys())[S.models.size - 1]);
  syncEditorState();
}

function hideBoot() {
  const boot = $('boot');
  if (!boot) return;
  boot.classList.add('fade');
  setTimeout(() => { if (boot.isConnected) boot.remove(); }, 320);
}

async function boot() {
  if (!PB) { document.body.textContent = 'PeaBox could not load its shared helpers.'; return; }
  bindEvents();
  bindSearch();
  bindRun();
  bindResizers();
  bindPalette();
  bindSubscriptions();
  initPluginApi();

  const info = await api.app.info().catch(() => null);
  if (info) S.cli = info.cli || null;

  try {
    S.state = await api.app.loadState();
  } catch (err) {
    S.state = PB.defaultState();
    toast('Could not load your session: ' + err.message, 'error', 6000);
  }
  if (!S.state || !S.state.settings) S.state = PB.defaultState();

  // Load AI providers, saved key status, and enabled flag from main process / settings.
  await initAi();

  applyTheme();
  applyLayout();
  applyEnv();
  renderRecent();
  const na = $('notesArea');
  if (na) na.value = (S.state && S.state.notes) || '';
  showWelcome(true);

  initMonaco();
  await Promise.race([monacoReady, new Promise((resolve) => setTimeout(resolve, 9000))]);

  if (!S.editor) {
    toast('The editor engine could not start. Try reinstalling dependencies with npm install.', 'error', 12000);
    showOutput('Editor engine failed to load.\nRun: npm install\nThen restart PeaBox IDE.\n');
  } else {
    await restoreSession();
    applyEditorOptions();
  }

  try { await offerRecovery(); } catch { /* ignore */ }

  if (info) {
    $('status').textContent = 'PeaBox IDE ' + info.version + ' · Electron ' + info.electron;
    setTimeout(() => { if (!S.running) $('status').textContent = 'Ready'; }, 5000);
  }

  hideBoot();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { boot().catch((err) => {
    console.error(err);
    const bootEl = $('boot');
    if (bootEl) bootEl.remove();
    toast('PeaBox failed to start: ' + err.message, 'error', 12000);
  }); });
} else {
  boot().catch((err) => {
    console.error(err);
    const bootEl = $('boot');
    if (bootEl) bootEl.remove();
    toast('PeaBox failed to start: ' + err.message, 'error', 12000);
  });
}

})();
