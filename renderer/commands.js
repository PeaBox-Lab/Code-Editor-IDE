'use strict';

/* PeaBox renderer command registry and command palette. Loaded as a classic
   script before the boot entry. Domain actions are consumed from earlier
   renderer modules; boot-entry helpers are resolved through the host bridge. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const { $, $$, el, icon, toast } = ns.dom;
  const { S, settings, currentEntry } = ns.context;
  const {
    chooseThemeFlow, showView, toggleSidebar, navBack, navForward,
    cycleTabs, reopenClosedEditor, sessionSoon
  } = ns.core;
  const { openWorkspaceDialog, addRootFolder, openRecent, updatePositionStatus } = ns.workspace;
  const { fileNewFlow, openFilesFlow } = ns.explorer;
  const { saveFile, saveAll, closeEntry, closeAll, openFile } = ns.tabs;
  const { openWorkspaceReplace } = ns.search;
  const { refreshGit, commitChanges, gitBulk, createBranch, deleteBranchFlow, amendCommitFlow } = ns.git;
  const { toggleInlineBlame } = ns.gitGutter;
  const {
    showLspServers, showLanguageProfiles, openLspStart, wireLspToEditor,
    goToDefinition, findLspReferences, renameSymbolLsp
  } = ns.lsp;
  const { openAiSettings, openAiChat } = ns.ai;
  const {
    startDebugFlow, stopDebugSession, debugContinue, debugStepOver,
    debugStepIn, debugStepOut, debugToggleBreakpointAtCursor
  } = ns.debug;
  const { showPanel, togglePanel, createTerminal, runCurrent, stopRun, runProblemsCheck } = ns.runtime;
  const {
    compareFilesFlow, compareBranchesFlow, insertSnippetFlow, applyTextTransform,
    toggleTheme, toggleWordWrap, toggleStickyScroll, toggleSplit, zoomEditor,
    terminalToggle, toggleFormatOnSave, editorAction
  } = ns.editorTools;
  const { openSettings, showShortcuts } = ns.settings;
  const host = () => ns.host || {};
  const hideContextMenu = () => host().hideContextMenu();
  const openMarkdownPreview = () => host().openMarkdownPreview();
  const generateDocsFlow = () => host().generateDocsFlow();
  const stashBrowserFlow = () => host().stashBrowserFlow();
  const toggleZenMode = () => host().toggleZenMode();
  const toggleVimMode = () => host().toggleVimMode();
  const deployFlow = () => host().deployFlow();
  const sshConnectFlow = () => host().sshConnectFlow();
  const runTaskFlow = () => host().runTaskFlow();
  const runKitTaskFlow = () => host().runKitTaskFlow();
  const installKitFlow = () => host().installKitFlow();
  const openKitCatalog = () => host().openKitCatalog();
  const openKitOnboarding = () => host().openKitOnboarding({ force: true });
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
    { id: 'kits.task', label: 'Kits: Run Active Kit Task…', run: () => runKitTaskFlow() },
    { id: 'kits.install', label: 'Kits: Install Or Update From File…', run: () => installKitFlow() },
    { id: 'kits.catalog', label: 'Kits: Browse Curated Catalog…', run: () => openKitCatalog() },
    { id: 'kits.onboarding', label: 'Kits: Choose Your Role…', run: () => openKitOnboarding() },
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
    { id: 'docs.generate', label: 'Docs: Generate README (AI)', run: () => generateDocsFlow() },
    { id: 'phase2.open', label: 'Agent Tools: Open Workbench', run: () => win.PeaBoxRenderer.phase2.openWorkbench() },
    { id: 'phase2.audit', label: 'Agent Tools: Show MCP Audit', run: () => win.PeaBoxRenderer.phase2.openAudit() },
    { id: 'phase2.index', label: 'Agent Tools: Index Local Context', run: () => win.PeaBoxRenderer.phase2.indexFlow() },
    { id: 'phase2.context', label: 'Agent Tools: Find Skills', run: () => win.PeaBoxRenderer.phase2.refreshContext() },
    { id: 'plugins.registry', label: 'Plugins: Browse Local Registry', run: () => host().openPluginRegistry() },
    { id: 'kits.browse', label: 'Kits: Browse Local Kits', run: () => host().openKitBrowser() }
  ];
  const commands = new Map();
  for (const command of base) commands.set(command.id, command);
  for (const command of S.pluginCommands || []) {
    if (!command || !command.id) continue;
    const existing = commands.get(command.id);
    if (existing && command.firstParty) {
      commands.set(command.id, Object.assign({}, existing, command));
    } else if (!commands.has(command.id)) {
      commands.set(command.id, command);
    }
  }
  return Array.from(commands.values());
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


  ns.commands = {
    ensureFileIndex, commandList, refreshOutline, openPalette, closePalette,
    bindPalette, renderPalette, paletteMove, paletteAccept
  };
})(window);
