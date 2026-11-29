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
  monacoReady, initMonaco, updateEol, updateStatus, updateDirtyStatus,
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
  updateTab, activateEntry, openVirtual, openFile, saveFile, saveAll,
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
  toggleVimMode, deployFlow, sshConnectFlow, runTaskFlow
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
