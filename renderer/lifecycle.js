'use strict';

/* PeaBox renderer lifecycle. Loaded as a classic script immediately before
   the boot entry. Menu dispatch, keyboard handling, drag/drop and startup
   are owned here; domain modules remain consumed through the host bridge. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
const tr = (key, fallback) => (ns.i18n ? ns.i18n.t(key, fallback) : fallback);
const PB = window.PeaBoxShared;
const api = window.api;
const RendererDom = window.PeaBoxRenderer && window.PeaBoxRenderer.dom;
if (!RendererDom) throw new Error('PeaBox renderer DOM module is missing.');
const { $, $$, el, icon, badgeFor, setHidden, toast } = RendererDom;

const RendererContext = window.PeaBoxRenderer && window.PeaBoxRenderer.context;
if (!RendererContext) throw new Error('PeaBox renderer context module is missing.');
const { S, settings, activeKit, currentEntry, nameOf, notify } = RendererContext;
const RendererPaths = window.PeaBoxRenderer && window.PeaBoxRenderer.paths;
if (!RendererPaths) throw new Error('PeaBox renderer path module is missing.');
const { relativeFrom, relativeToRoot, samePath } = RendererPaths;
const RendererModal = window.PeaBoxRenderer && window.PeaBoxRenderer.modal;
if (!RendererModal) throw new Error('PeaBox renderer modal module is missing.');
const { showModal, modalInput } = RendererModal;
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
const RendererCore = window.PeaBoxRenderer && window.PeaBoxRenderer.core;
if (!RendererCore) throw new Error('PeaBox renderer Core module is missing.');
const {
  themeIdForSettings, applyTerminalThemes, chooseThemeFlow, resolvedTheme,
  resolvedMonacoTheme, applyTheme, applyLayout, applyEditorOptions, bindResizers,
  persistSoon, captureCurrentPosition, pushNav, navBack, navForward,
  cycleTabs, reopenClosedEditor, sessionSoon, sessionNow, persistNow,
  showView, toggleSidebar
} = RendererCore;
const RendererWorkspace = window.PeaBoxRenderer && window.PeaBoxRenderer.workspace;
if (!RendererWorkspace) throw new Error('PeaBox renderer Workspace module is missing.');
const {
  monacoReady, initMonaco, updateStatus,
  updatePositionStatus, showWelcome, syncWelcome, openWorkspaceDialog,
  addRootFolder, removeRoot, openWorkspacePath, openRecent, restoreExtraRoots,
  renderRecent, languageLabel
} = RendererWorkspace;
const RendererExplorer = window.PeaBoxRenderer && window.PeaBoxRenderer.explorer;
if (!RendererExplorer) throw new Error('PeaBox renderer Explorer module is missing.');
const {
  renderExplorer, loadChildren, refreshExplorer, copyText, createFileFlow,
  createFolderFlow, fileNewFlow, openFilesFlow
} = RendererExplorer;
const RendererTabs = window.PeaBoxRenderer && window.PeaBoxRenderer.tabs;
if (!RendererTabs) throw new Error('PeaBox renderer Tabs module is missing.');
const {
  activateEntry, openVirtual, openFile, saveFile, saveAll,
  closeEntry, closeAll, syncEditorState
} = RendererTabs;
const RendererSettings = window.PeaBoxRenderer && window.PeaBoxRenderer.settings;
if (!RendererSettings) throw new Error('PeaBox renderer Settings module is missing.');
const {
  settingsRow, textInput, checkbox, selectInput, openSettings,
  showShortcuts, offerRecovery
} = RendererSettings;
const RendererRuntime = window.PeaBoxRenderer && window.PeaBoxRenderer.runtime;
if (!RendererRuntime) throw new Error('PeaBox renderer Runtime module is missing.');
const {
  bindRun, showOutput, showPanel, togglePanel, createTerminal, fitTerminal,
  terminalTheme, runCurrent, stopRun, runProblemsCheck, renderProblems,
  onRunOutput, onRunExit, onTerminalData, onTerminalExit
} = RendererRuntime;
const RendererEditorTools = window.PeaBoxRenderer && window.PeaBoxRenderer.editorTools;
if (!RendererEditorTools) throw new Error('PeaBox renderer Editor Tools module is missing.');
const {
  toggleWordWrap, toggleStickyScroll, toggleSplit, syncSplitModel,
  compareFilesFlow, compareBranchesFlow, exitCompare, insertSnippetFlow,
  editorAction, toggleTheme, zoomEditor, terminalToggle
} = RendererEditorTools;
const RendererCommands = window.PeaBoxRenderer && window.PeaBoxRenderer.commands;
if (!RendererCommands) throw new Error('PeaBox renderer Commands module is missing.');
const {
  ensureFileIndex, refreshOutline, openPalette, closePalette, bindPalette
} = RendererCommands;
const RendererShellSupport = window.PeaBoxRenderer && window.PeaBoxRenderer.shellSupport;
if (!RendererShellSupport) throw new Error('PeaBox renderer Shell Support module is missing.');
const {
  hideContextMenu, showContextMenu, reloadEntry, onFileChanged,
  checkExternalChangesOnFocus, updateEncodingStatus, handleCloseRequest
} = RendererShellSupport;
const RendererPhase2 = window.PeaBoxRenderer && window.PeaBoxRenderer.phase2;
if (!RendererPhase2) throw new Error('PeaBox Phase 2 module is missing.');
const RendererPluginRuntime = window.PeaBoxRenderer && window.PeaBoxRenderer.pluginRuntime;
if (!RendererPluginRuntime) throw new Error('PeaBox plugin runtime module is missing.');

window.PeaBoxRenderer.host = {
  showModal, showView, reloadEntry, refreshExplorer, openFile, maybeRefreshGit,
  openVirtual, showOutput, persistSoon, scheduleGitGutter,
  ensureFileIndex, createTerminal, showPanel,
  settingsRow, textInput, checkbox, selectInput,
  refreshGit, activateEntry, fitTerminal, terminalTheme, sessionSoon,
  resolvedMonacoTheme, toggleBreakpoint, updateEncodingStatus, exitCompare,
  stopDebugSession, renderExplorer, hideContextMenu, refreshBranches,
  closeEntry, saveFile, showContextMenu,
  syncSplitModel, refreshOutline, editorAction, openLargeFileViewer,
  openMarkdownPreview, generateDocsFlow, stashBrowserFlow, toggleZenMode,
  toggleVimMode, deployFlow, sshConnectFlow, runTaskFlow, runKitTaskFlow,
  installKitFlow, loadPlugins, openPluginRegistry, openKitBrowser, openKitCatalog,
  openKitOnboarding
};

// Monaco cancels in-flight word-highlight requests when the editor model changes.
// The cancellation rejects with "Canceled"; it is expected during fast tab switches.
window.addEventListener('unhandledrejection', (event) => {
  const reason = event && event.reason;
  const message = reason && reason.message ? reason.message : String(reason || '');
  const stack = (reason && reason.stack) || '';
  if (message === 'Canceled' && stack.includes('monaco-editor')) event.preventDefault();
});


  const escapeHtml = PB.escapeHtml;
/* ---------------- modals ---------------- */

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
    'plugins.registry': () => openPluginRegistry(),
    'kits.browse': () => openKitBrowser(),
    'kits.catalog': () => openKitCatalog(),
    'kits.onboarding': () => openKitOnboarding({ force: true }),
    'kits.task': () => runKitTaskFlow(),
    'kits.install': () => installKitFlow(),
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
    'view.agent': () => showView('agent'),
    'phase2.open': () => RendererPhase2.openWorkbench(),
    'phase2.audit': () => RendererPhase2.openAudit(),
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

let pluginLoadToken = 0;

const FIRST_PARTY_RUNNERS = {
  'view.vim': () => toggleVimMode(),
  'view.themePicker': () => chooseThemeFlow(),
  'deploy.run': () => deployFlow(),
  'remote.ssh': () => sshConnectFlow(),
  'notes.open': () => { const notes = $('notesArea'); if (notes) notes.focus(); }
};

function pluginHostApi() {
  return {
    showMessage: (message) => toast(String(message || '').slice(0, 500), 'info', 3000),
    getActiveFile: () => { const e = currentEntry(); return e ? e.path : null; },
    getActiveText: () => { const e = currentEntry(); return e ? e.model.getValue().slice(0, 20000) : ''; }
  };
}

async function loadPlugins() {
  const token = ++pluginLoadToken;
  RendererPluginRuntime.deactivateAll();
  for (const previous of S.plugins || []) {
    const commands = (previous.contributions && previous.contributions.commands) || [];
    const ids = commands.map((c) => 'plugin.' + c.id);
    S.pluginCommands = S.pluginCommands.filter((c) => ids.indexOf(c.id) < 0);
  }
  S.plugins = [];
  if (!api.plugins) return;

  if (api.plugins.firstParty) {
    try {
      const firstParty = await api.plugins.firstParty();
      if (token !== pluginLoadToken) return;
      S.firstPartyPlugins = (firstParty && firstParty.plugins) || [];
      for (const plugin of S.firstPartyPlugins) {
        const commands = (plugin.contributions && plugin.contributions.commands) || [];
        for (const command of commands) {
          if (S.pluginCommands.some((c) => c.id === command.id)) continue;
          const run = FIRST_PARTY_RUNNERS[command.id];
          if (!run) continue;
          S.pluginCommands.push({ id: command.id, label: command.label, run, firstParty: true });
        }
      }
    } catch { /* first-party commands stay available from their built-in paths */ }
  }
  if (!S.root) return;
  try {
    const result = await api.plugins.list(S.root);
    if (token !== pluginLoadToken) return;
    const plugins = (result && result.plugins || []).filter((p) => !p.error);
    S.plugins = plugins;
    const hostApi = pluginHostApi();
    for (const plugin of plugins) {
      let active = false;
      if (plugin.main && api.plugins.source) {
        try {
          const loaded = await api.plugins.source({ root: S.root, id: plugin.id });
          if (token !== pluginLoadToken) return;
          if (loaded && loaded.ok) {
            await RendererPluginRuntime.activate(loaded.plugin || plugin, loaded.source, hostApi);
            active = true;
          }
        } catch { /* activation failure leaves declared commands inactive */ }
      }
      if (token !== pluginLoadToken) return;
      const commands = plugin.contributions && plugin.contributions.commands || [];
      for (const command of commands) {
        const id = 'plugin.' + command.id;
        if (S.pluginCommands.some((c) => c.id === id)) continue;
        S.pluginCommands.push({
          id,
          label: command.label,
          run: active
            ? (args) => RendererPluginRuntime.invoke(plugin.id, command.id, args || {})
                .catch((err) => {
                  toast(err.message, 'error', 5000);
                  return { ok: false, error: err.message };
                })
            : () => toast(plugin.name + ': ' + command.label + ' is not activated yet.', 'info')
        });
      }
    }
  } catch { /* plugin discovery must never block workspace loading */ }
}

async function openPluginRegistry() {
  if (!api.plugins || !S.root) {
    toast('Open a workspace to browse its plugin registry.', 'info', 4000);
    return;
  }
  try {
    const result = await api.plugins.registry(S.root);
    const body = el('div');
    const plugins = (result && result.plugins) || [];
    if (result && result.error) {
      body.appendChild(el('p', 'modal-note', result.error));
    } else if (!result || !result.configured) {
      body.appendChild(el('p', 'modal-note', 'This workspace has no .peabox/registry.json yet.'));
    } else if (!plugins.length) {
      body.appendChild(el('p', 'modal-note', 'The registry contains no plugins.'));
    } else {
      for (const plugin of plugins) {
        const row = el('div', 'plugin-registry-row');
        row.appendChild(el('strong', null, plugin.name + ' ' + plugin.version));
        row.appendChild(el('div', 'modal-note', plugin.description));
        const state = plugin.installed
          ? (plugin.verified ? 'Installed · hash verified' : 'Installed · ' + (plugin.error || 'unverified'))
          : (plugin.error || 'Not installed');
        const signing = plugin.signing === 'verified' ? 'signed'
          : (plugin.signing === 'invalid' ? 'signature invalid' : 'unsigned');
        row.appendChild(el('div', 'modal-note', plugin.publisher + ' · ' + state + ' · ' + signing));
        body.appendChild(row);
      }
    }
    await showModal({ title: 'Plugin Registry', body, actions: [{ label: 'Close', value: null }] });
  } catch (err) {
    toast('Could not load plugin registry: ' + err.message, 'error', 6000);
  }
}

async function availableKits() {
  const all = [];
  if (api.kits && api.kits.firstParty) {
    try {
      const result = await api.kits.firstParty();
      S.firstPartyKits = (result && result.kits) || [];
      for (const kit of S.firstPartyKits) {
        all.push(Object.assign({}, kit, { source: 'Built-in' }));
      }
    } catch { /* first-party kits are optional */ }
  }
  if (api.kits && api.kits.list && S.root) {
    try {
      const result = await api.kits.list(S.root);
      S.kits = (result && result.kits) || [];
      for (const kit of S.kits) {
        if (!kit.error) all.push(Object.assign({}, kit, { source: 'Workspace' }));
      }
    } catch { /* workspace kits must never block the browser */ }
  } else {
    S.kits = [];
  }
  const seen = new Set();
  return all.filter((kit) => {
    if (!kit || !kit.id || seen.has(kit.id)) return false;
    seen.add(kit.id);
    return true;
  });
}

function kitProfileId() {
  const s = settings();
  return PB.isBuiltinSettingsProfile(s.activeProfileId) ? s.activeProfileId : 'default';
}

function kitActivationMap() {
  if (!S.state) S.state = PB.defaultState();
  if (!S.state.activeKits) S.state.activeKits = {};
  return S.state.activeKits;
}

function refreshKitSettings() {
  applyTheme();
  applyLayout();
  applyEditorOptions();
  applyTerminalThemes();
  persistSoon();
}

function switchKit(kit) {
  if (!kit || !kit.id) return false;
  const policy = S.teamPolicy && S.teamPolicy.policy;
  if (policy && !PB.teamPolicyAllowsKit(policy, kit.id)) {
    toast('Team policy blocks the ' + (kit.name || kit.id) + ' kit in this workspace.', 'error', 5000);
    return false;
  }
  const s = settings();
  const profileId = kitProfileId();
  const activations = kitActivationMap();
  const previous = activations[profileId];

  let base = PB.sanitizeSettings(s);
  if (previous) base = PB.restoreKitSettings(s, previous);
  const patch = PB.kitSettingsPatch(kit.settings);
  const baseline = {};
  Object.keys(patch).forEach((key) => { baseline[key] = base[key]; });

  Object.assign(s, base);
  Object.assign(s, PB.applyKitSettings(s, kit));
  s.profiles[profileId] = PB.snapshotSettings(s);
  activations[profileId] = PB.sanitizeKitActivation({
    kitId: kit.id,
    version: kit.version,
    name: kit.name,
    appliedAt: new Date().toISOString(),
    baseline: baseline,
    snippets: kit.snippets || [],
    tasks: kit.tasks || []
  });
  refreshKitSettings();
  toast('Switched to ' + kit.name + '. Only the values it changes were replaced.', 'success', 4000);
  return true;
}

function restoreActiveKit() {
  const s = settings();
  const profileId = kitProfileId();
  const activations = kitActivationMap();
  const activation = activations[profileId];
  if (!activation) return false;
  Object.assign(s, PB.restoreKitSettings(s, activation));
  s.profiles[profileId] = PB.snapshotSettings(s);
  delete activations[profileId];
  refreshKitSettings();
  toast('Restored settings from before ' + (activation.name || activation.kitId) + '.', 'success', 3500);
  return true;
}

async function exportKit(kit) {
  if (!api.kits || !api.kits.exportFile) {
    toast('Kit export is unavailable in this build.', 'error');
    return;
  }
  try {
    const target = await api.kits.exportFile(kit);
    if (target) toast('Exported kit to ' + PB.basename(target), 'success', 3500);
  } catch (err) {
    toast('Could not export kit: ' + err.message, 'error', 6000);
  }
}

async function installKitFlow(expectedId, expectedSha256) {
  if (!S.root) { toast('Open a folder first.', 'warn'); return false; }
  const policy = S.teamPolicy && S.teamPolicy.policy;
  if (expectedId && policy && !PB.teamPolicyAllowsKit(policy, expectedId)) {
    toast('Team policy does not allow this kit in the workspace.', 'error', 5000);
    return false;
  }
  if (!api.kits || !api.kits.installFile) {
    toast('Kit install is unavailable in this build.', 'error');
    return false;
  }
  try {
    const result = await api.kits.installFile({
      root: S.root,
      expectedId: expectedId || '',
      expectedSha256: expectedSha256 || ''
    });
    if (!result || result.canceled) return false;
    if (!result.ok) {
      toast(result.error || 'Could not install the kit.', 'error', 6000);
      return false;
    }
    toast((result.updated ? 'Updated ' : 'Installed ') +
      ((result.kit && result.kit.name) || 'kit') + '.', 'success', 3500);
    await openKitBrowser();
    return true;
  } catch (err) {
    toast('Could not install kit: ' + err.message, 'error', 6000);
    return false;
  }
}

async function openKitCatalog() {
  if (!api.kits || !api.kits.catalog) {
    toast('The curated kit catalog is unavailable in this build.', 'error');
    return;
  }
  try {
    const result = await api.kits.catalog();
    const entries = (result && result.catalog && result.catalog.kits) || [];
    const body = el('div');
    body.appendChild(el('p', 'modal-note',
      'Maintainer-reviewed offline catalog. Install verifies the canonical SHA-256 of a locally exported manifest.'));
    for (const entry of entries) {
      const row = el('div', 'plugin-registry-row');
      row.appendChild(el('strong', null, entry.name + ' ' + entry.version));
      row.appendChild(el('div', 'modal-note', entry.description));
      row.appendChild(el('div', 'modal-note',
        'Reviewed · ' + entry.author + ' · ' + entry.sha256.slice(0, 12) + '…'));
      const button = el('button', '', 'Install…');
      button.dataset.action = 'install';
      button.dataset.id = entry.id;
      button.dataset.hash = entry.sha256;
      row.appendChild(button);
      body.appendChild(row);
    }
    const selected = await showModal({
      title: 'Curated Kit Catalog',
      body,
      actions: [{ label: 'Close', value: null }],
      onReady: ({ finish }) => {
        for (const button of body.querySelectorAll('button[data-action="install"]')) {
          button.onclick = () => finish({
            id: button.dataset.id,
            hash: button.dataset.hash
          });
        }
      }
    });
    if (selected && selected.id) await installKitFlow(selected.id, selected.hash);
  } catch (err) {
    toast('Could not load the kit catalog: ' + err.message, 'error', 6000);
  }
}

function kitOnboardingState() {
  if (!S.state) S.state = PB.defaultState();
  if (!S.state.kitOnboarding) S.state.kitOnboarding = PB.sanitizeKitOnboarding(null);
  return S.state.kitOnboarding;
}

function recordKitOnboarding(status, suggestion) {
  const record = kitOnboardingState();
  record.status = status;
  record.suggestion = suggestion || '';
  record.updatedAt = new Date().toISOString();
  S.state.kitOnboarding = PB.sanitizeKitOnboarding(record);
  persistSoon();
  return S.state.kitOnboarding;
}

async function openKitOnboarding(options) {
  const request = options && typeof options === 'object' ? options : {};
  const record = kitOnboardingState();
  if (!request.force && record.status !== 'unseen') return false;
  if (S.modalOpen) return false;

  const roles = PB.kitRoles();
  const body = el('div');
  body.appendChild(el('p', 'modal-note',
    tr('kit.onboardingPrompt', 'What do you build? Pick a role and PeaBox will suggest one reviewed offline kit. Nothing is applied until you confirm.')));
  const list = el('div', 'modal-list');
  for (const role of roles) {
    const item = el('div', 'modal-item');
    item.appendChild(el('div', 'mi-title', role.label));
    item.appendChild(el('div', 'mi-sub', role.hint));
    item.tabIndex = 0;
    item.setAttribute('role', 'option');
    item.dataset.role = role.id;
    list.appendChild(item);
  }
  body.appendChild(list);

  const roleId = await showModal({
    title: 'Welcome to PeaBox',
    body,
    actions: [{ label: 'Skip', value: 'skip' }],
    onReady: ({ finish }) => {
      for (const item of list.querySelectorAll('[data-role]')) {
        item.onclick = () => finish(item.dataset.role);
        item.onkeydown = (event) => {
          if (event.key === 'Enter') { event.preventDefault(); finish(item.dataset.role); }
        };
      }
    }
  });
  if (!roleId || roleId === 'skip') {
    recordKitOnboarding('dismissed', '');
    return false;
  }

  const suggestion = PB.suggestKitForRole(roleId);
  if (!suggestion) {
    recordKitOnboarding('dismissed', '');
    return false;
  }
  const onboardingPolicy = S.teamPolicy && S.teamPolicy.policy;
  if (onboardingPolicy && !PB.teamPolicyAllowsKit(onboardingPolicy, suggestion.kitId)) {
    toast('Team policy does not allow the suggested kit in this workspace.', 'warn', 4000);
    recordKitOnboarding('dismissed', suggestion.kitId);
    return false;
  }

  let pin = null;
  try {
    const result = await api.kits.catalog();
    pin = ((result && result.catalog && result.catalog.kits) || [])
      .find((entry) => entry.id === suggestion.kitId);
  } catch { /* handled below if the catalog cannot be read */ }
  const kits = await availableKits();
  const kit = kits.find((item) => item.id === suggestion.kitId);
  if (!kit || !pin) {
    toast('No catalog kit is available for that role yet.', 'warn', 4000);
    recordKitOnboarding('dismissed', suggestion.kitId);
    return false;
  }

  const recBody = el('div');
  recBody.appendChild(el('p', 'modal-note', 'Based on ' + suggestion.label + ', start with ' + kit.name + '.'));
  recBody.appendChild(el('p', null, kit.description || suggestion.hint));
  recBody.appendChild(el('div', 'modal-note',
    'Reviewed offline kit · v' + kit.version + ' · ' + pin.sha256.slice(0, 12) + '…'));
  recBody.appendChild(el('p', 'modal-note',
    'Applying changes only the allowlisted settings this kit declares. Task commands stay inert until you explicitly run them later.'));

  const decision = await showModal({
    title: 'Recommended Kit',
    body: recBody,
    actions: [{ label: 'Not now', value: 'dismiss' }, { label: 'Apply kit', value: 'apply', class: 'primary' }]
  });
  if (decision !== 'apply') {
    recordKitOnboarding('dismissed', suggestion.kitId);
    return false;
  }

  switchKit(kit);
  recordKitOnboarding('completed', suggestion.kitId);
  return true;
}

async function maybeOfferKitOnboarding(info) {
  if (info && info.testMode) return false;
  if (activeKit() || S.modalOpen) return false;
  if (kitOnboardingState().status !== 'unseen') return false;
  await openKitOnboarding();
  return true;
}

async function runKitTaskFlow() {
  const activation = activeKit();
  const tasks = (activation && activation.tasks) || [];
  if (!tasks.length) { toast('The active kit has no task templates.', 'info', 2500); return; }
  if (!S.root) { toast('Open a folder first.', 'warn'); return; }

  const body = el('div');
  body.appendChild(el('p', 'modal-note', 'Task templates from ' +
    (activation.name || activation.kitId) + '. Commands run in the integrated terminal.'));
  const list = el('div', 'modal-list');
  body.appendChild(list);
  const chosen = await showModal({
    title: 'Kit Tasks',
    body,
    actions: [{ label: 'Cancel', value: null }],
    onReady: ({ finish }) => {
      for (const task of tasks) {
        const item = el('div', 'modal-item');
        item.appendChild(el('div', 'mi-title', task.label));
        item.appendChild(el('div', 'mi-sub', task.command));
        item.tabIndex = 0;
        item.setAttribute('role', 'option');
        item.onclick = () => finish(task);
        item.onkeydown = (event) => {
          if (event.key === 'Enter') { event.preventDefault(); finish(task); }
        };
        list.appendChild(item);
      }
    }
  });
  if (!chosen) return;

  const confirmBody = el('div');
  confirmBody.appendChild(el('p', 'modal-note', 'Run this command in the terminal?'));
  confirmBody.appendChild(el('pre', 'modal-note', chosen.command));
  confirmBody.appendChild(el('p', 'modal-note', 'Kit commands are data, not automatic code; review them before running.'));
  const confirmed = await showModal({
    title: 'Run Kit Task',
    body: confirmBody,
    actions: [{ label: 'Cancel', value: null }, { label: 'Run', value: 'run', class: 'primary' }]
  });
  if (confirmed !== 'run') return;

  if (!S.activeTerminal) {
    try { await createTerminal(); } catch { /* ignore */ }
  }
  if (!S.activeTerminal || !S.activeTerminal.serverId) {
    toast('Could not open a terminal.', 'error');
    return;
  }
  try {
    await api.terminal.input({ id: S.activeTerminal.serverId, data: chosen.command + '\r' });
  } catch (err) { toast(err.message, 'error'); return; }
  showPanel('terminalPane');
  toast('Running kit task: ' + chosen.label, 'info', 2000);
}

async function openKitBrowser() {
  const kits = await availableKits();
  const activation = activeKit();
  const body = el('div');
  if (!kits.length) {
    body.appendChild(el('p', 'modal-note', 'No kits found. Add a .peabox/kits/<id>/peabox-kit.json manifest to this workspace.'));
  } else {
    body.appendChild(el('p', 'modal-note',
      'Switching captures only the values a kit changes. Snippets and tasks become available after switching; plugin references stay declarations.'));
    const toolbar = el('div', 'inline');
    const installButton = el('button', '', 'Install from File…');
    installButton.dataset.action = 'install';
    toolbar.appendChild(installButton);
    body.appendChild(toolbar);
    for (const kit of kits) {
      const isActive = !!(activation && activation.kitId === kit.id);
      const row = el('div', 'plugin-registry-row');
      row.appendChild(el('strong', null, kit.name + ' ' + kit.version));
      row.appendChild(el('div', 'modal-note', kit.description));
      const counts = [
        isActive ? 'Active' : (kit.source || 'Kit'),
        (kit.plugins || []).length + ' plugin refs',
        (kit.snippets || []).length + ' snippets',
        (kit.tasks || []).length + ' tasks'
      ].join(' · ');
      row.appendChild(el('div', 'modal-note', counts));
      const actions = el('div', 'inline');
      const switchButton = el('button', '', isActive ? 'Switch Again' : 'Apply');
      switchButton.dataset.action = 'switch';
      switchButton.dataset.kit = kit.id;
      actions.appendChild(switchButton);
      const exportButton = el('button', 'mini-btn', 'Export…');
      exportButton.dataset.action = 'export';
      exportButton.dataset.kit = kit.id;
      actions.appendChild(exportButton);
      if (kit.source === 'Workspace') {
        const updateButton = el('button', 'mini-btn', 'Update…');
        updateButton.dataset.action = 'update';
        updateButton.dataset.kit = kit.id;
        actions.appendChild(updateButton);
      }
      if (isActive) {
        const restoreButton = el('button', 'mini-btn', 'Restore');
        restoreButton.dataset.action = 'restore';
        restoreButton.dataset.kit = kit.id;
        actions.appendChild(restoreButton);
      }
      row.appendChild(actions);
      body.appendChild(row);
    }
  }

  const selected = await showModal({
    title: 'Kits',
    body,
    actions: [{ label: 'Close', value: null }],
    onReady: ({ finish }) => {
      for (const button of body.querySelectorAll('button[data-action]')) {
        button.onclick = () => finish({
          action: button.dataset.action,
          kit: button.dataset.kit
        });
      }
    }
  });
  if (!selected || !selected.action) return;
  if (selected.action === 'restore') { restoreActiveKit(); return; }
  if (selected.action === 'install') { await installKitFlow(); return; }
  if (selected.action === 'update') { await installKitFlow(selected.kit); return; }
  const kit = kits.find((item) => item.id === selected.kit);
  if (!kit) return;
  if (selected.action === 'export') { await exportKit(kit); return; }

  const isActive = !!(activation && activation.kitId === kit.id);
  const confirmBody = el('div');
  confirmBody.appendChild(el('p', 'modal-note',
    (isActive ? 'Switch ' : 'Apply ') + kit.name +
    ' to the active settings profile? Unrelated settings are preserved.'));
  const confirmed = await showModal({
    title: isActive ? 'Switch Kit' : 'Apply Kit',
    body: confirmBody,
    actions: [{ label: 'Cancel', value: null }, { label: 'Apply', value: 'apply', class: 'primary' }]
  });
  if (confirmed === 'apply') switchKit(kit);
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
    loadPlugins().catch(() => {});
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
  RendererPhase2.init();
  initPluginApi();
  await loadPlugins();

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
    setTimeout(() => { if (!S.running) $('status').textContent = tr('status.ready', 'Ready'); }, 5000);
  }

  hideBoot();
  void maybeOfferKitOnboarding(info).catch(() => { /* onboarding never blocks boot */ });
}


function start() {
  const fail = (err) => {
    console.error(err);
    const bootEl = $('boot');
    if (bootEl) bootEl.remove();
    toast('PeaBox failed to start: ' + err.message, 'error', 12000);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { boot().catch(fail); });
  } else {
    boot().catch(fail);
  }
}

  ns.lifecycle = {
    handleMenuCommand, dispatchKeyBinding, renderMarkdown, inlineMd, openMarkdownPreview, runTaskFlow, stashBrowserFlow, toggleZenMode, cycleEnv, applyEnv, generateDocsFlow, initPluginApi, deployFlow, openLargeFileViewer, sshConnectFlow, toggleVimMode, updateVimStatus, vimHandleKey, isTypingTarget, isFileDrag, wireExternalDragDrop, handleDroppedFiles, onKeyDown, collapseAll, onWorkspaceChanged, openPluginRegistry, openKitBrowser, openKitCatalog, openKitOnboarding, maybeOfferKitOnboarding, switchKit, restoreActiveKit, exportKit, installKitFlow, runKitTaskFlow, bindEvents, bindSubscriptions, uriToFile, restoreSession, hideBoot, boot, start
  };
})(window);
