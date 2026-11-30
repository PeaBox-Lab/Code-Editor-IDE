'use strict';

/* PeaBox renderer editor bootstrap and workspace lifecycle. Loaded as a
   classic script before the boot entry. Monaco setup, status helpers and
   workspace/recent-project flows live here; explorer, compare, debug, Git
   and shell callbacks are resolved through PeaBoxRenderer.host. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const { $, el, icon, setHidden, toast } = dom;
  const context = ns.context;
  const { S, settings, currentEntry } = context;
  const { samePath } = ns.paths;
  const bridge = () => ns.host || {};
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
      theme: bridge().resolvedMonacoTheme(),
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
        bridge().sessionSoon();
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
      bridge().toggleBreakpoint(entry.path, event.target.position.lineNumber);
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
  bridge().updateEncodingStatus();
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
  bridge().exitCompare();
  bridge().stopDebugSession(true);
  $('workspace').textContent = S.root;
  $('workspace').title = S.root;
  $('workspaceBtn').title = S.root;
  bridge().renderExplorer();
  bridge().hideContextMenu();
  if (!options.keepRecent) {
    S.state.recent = [S.root].concat((S.state.recent || []).filter((x) => x.toLowerCase() !== S.root.toLowerCase())).slice(0, 12);
  }
  renderRecent();
  setHidden($('gitSummary'), false);
  bridge().refreshGit();
  bridge().refreshBranches();
  api.workspace.watchStart(S.root).catch(() => {});
  await bridge().loadPlugins().catch(() => {});
  S.teamPolicy = await api.policy.load(S.root).catch(() => null);
  bridge().persistSoon();
  if (!options.silent) toast('Opened ' + PB.basename(S.root), 'success', 1800);
}

async function openWorkspaceDialog() {
  try {
    const tree = await api.workspace.choose();
    if (!tree) return;
    await loadWorkspace(tree);
    bridge().showView('explorer');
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
    bridge().renderExplorer();
    bridge().persistSoon();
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
  bridge().renderExplorer();
  bridge().persistSoon();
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
  if (S.roots.length > 1) bridge().renderExplorer();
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
    bridge().persistSoon();
  }
}

function removeRecent(dir) {
  S.state.recent = (S.state.recent || []).filter((x) => x !== dir);
  renderRecent();
  bridge().persistSoon();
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


  ns.workspace = {
    monacoReady, initMonaco, updateEol, updateStatus, languageLabel,
    updatePositionStatus, updateDirtyStatus, showWelcome, syncWelcome,
    loadWorkspace, openWorkspaceDialog, addRootFolder, removeRoot,
    invalidateFileIndex, restoreExtraRoots, openWorkspacePath, openRecent,
    removeRecent, renderRecent
  };
})(window);
