'use strict';

/* Static validation for PeaBox IDE. No dependencies, safe to run in CI.
   Checks syntax, DOM ids, preload API surface, IPC channels and icon names. */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const teamPolicyModule = require('../main/team-policy');

const root = path.resolve(__dirname, '..');
const problems = [];
const rel = (p) => path.relative(root, p) || p;
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

const REQUIRED = [
  'main.js', 'main/settings-sync.js', 'main/team-policy.js',
  'main/mcp-client.js', 'main/agent.js',
  'main/local-context.js', 'main/cost.js', 'main/multimodal.js',
  'main/terminal-support.js', 'main/release-channel.js', 'main/plugin-host.js',
  'main/plugin-registry.js', 'main/first-party-plugins.js',
  'main/registry-key.js', 'main/kit-host.js', 'main/first-party-kits.js',
  'main/kit-export.js', 'main/kit-install.js', 'main/kit-catalog.js',
  'main/kit-landing.js', 'main/remote.js', 'preload.js',
  'renderer/dom.js', 'renderer/context.js', 'renderer/modal.js', 'renderer/paths.js',
  'renderer/search.js', 'renderer/git.js', 'renderer/git-gutter.js',
  'renderer/lsp.js', 'renderer/ai.js', 'renderer/debug.js',
  'renderer/core.js', 'renderer/workspace.js', 'renderer/explorer.js',
  'renderer/tabs.js', 'renderer/settings.js', 'renderer/runtime.js',
  'renderer/editor-tools.js', 'renderer/commands.js',
  'renderer/shell-support.js', 'renderer/phase2.js', 'renderer/plugin-runtime.js',
  'renderer/lifecycle.js', 'renderer/i18n.js', 'renderer.js', 'shared.js', 'locales/en.js',
  'locales/README.md', 'index.html', 'style.css', 'package.json',
  'tools/plugin-cli.js', 'tools/kit-cli.js',
  'docs/kit-catalog-pins.json', 'docs/kit-reference-projects.json',
  'docs/kits/index.md', 'docs/education/pilot-guide.md', 'docs/team-policy.md',
  'tests/fixture/.peabox/registry.json',
  'tests/fixture/.peabox/team-policy.json',
  'tests/fixture/.peabox/kits/fixture/peabox-kit.json',
  '.github/workflows/ci.yml'
];

for (const file of REQUIRED) {
  if (!exists(file)) problems.push('Missing required file: ' + file);
}
for (const doc of [
  'LICENSE', 'ROADMAP.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'eslint.config.js',
  'SIGNING.md', 'docs/zero-setup.md', 'docs/demo/peabox-zero-setup.gif',
  'docs/demo/peabox-zero-setup.mp4', 'packaging/README.md',
  'packaging/winget/PeaBox.PeaBox-IDE.yaml',
  'packaging/chocolatey/peabox-ide.nuspec',
  'packaging/chocolatey/tools/chocolateyinstall.ps1',
  'packaging/homebrew/peabox-ide.rb'
]) {
  if (!exists(doc)) problems.push('Missing required document/config: ' + doc);
}

const SCRIPTS = [
  'main.js', 'main/settings-sync.js', 'main/team-policy.js',
  'main/mcp-client.js', 'main/agent.js',
  'main/local-context.js', 'main/cost.js', 'main/multimodal.js',
  'main/terminal-support.js', 'main/release-channel.js', 'main/plugin-host.js',
  'main/plugin-registry.js', 'main/first-party-plugins.js',
  'main/registry-key.js', 'main/kit-host.js', 'main/first-party-kits.js',
  'main/kit-export.js', 'main/kit-install.js', 'main/kit-catalog.js',
  'main/kit-landing.js', 'main/remote.js', 'preload.js',
  'renderer/dom.js', 'renderer/context.js', 'renderer/modal.js', 'renderer/paths.js',
  'renderer/search.js', 'renderer/git.js', 'renderer/git-gutter.js',
  'renderer/lsp.js', 'renderer/ai.js', 'renderer/debug.js',
  'renderer/core.js', 'renderer/workspace.js', 'renderer/explorer.js',
  'renderer/tabs.js', 'renderer/settings.js', 'renderer/runtime.js',
  'renderer/editor-tools.js', 'renderer/commands.js',
  'renderer/shell-support.js', 'renderer/phase2.js', 'renderer/plugin-runtime.js',
  'renderer/lifecycle.js', 'renderer/i18n.js', 'renderer.js', 'shared.js', 'locales/en.js',
  'tools/validate.js', 'tools/plugin-cli.js', 'tools/kit-cli.js', 'tools/postinstall.js',
  'tools/signing-check.js', 'tools/sign-artifacts.js', 'tools/capture-demo.js'
];
for (const file of SCRIPTS) {
  if (!exists(file)) continue;
  const res = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
  if (res.status !== 0) {
    problems.push('Syntax error in ' + file + ':\n' + (res.stderr || res.stdout || '').trim());
  }
}

if (problems.length) {
  fail();
}

const html = read('index.html');
const RENDERER_MODULES = [
  'renderer/dom.js', 'renderer/context.js', 'renderer/modal.js',
  'renderer/paths.js', 'renderer/search.js', 'renderer/git.js',
  'renderer/git-gutter.js', 'renderer/lsp.js', 'renderer/ai.js',
  'renderer/debug.js', 'renderer/core.js', 'renderer/workspace.js',
  'renderer/explorer.js', 'renderer/tabs.js', 'renderer/settings.js',
  'renderer/runtime.js', 'renderer/editor-tools.js', 'renderer/commands.js',
  'renderer/shell-support.js', 'renderer/phase2.js', 'renderer/plugin-runtime.js',
  'renderer/lifecycle.js', 'renderer.js'
];
const renderer = RENDERER_MODULES.map(read).join('\n');
const preload = read('preload.js');
const main = read('main.js');
const mainSettingsSync = read('main/settings-sync.js');
const teamPolicySource = read('main/team-policy.js');
const phase2Modules = [
  read('main/mcp-client.js'), read('main/agent.js'), read('main/local-context.js'),
  read('main/cost.js'), read('main/multimodal.js')
];
const mainContracts = main + '\n' + mainSettingsSync + '\n' + teamPolicySource + '\n' +
  read('main/remote.js') + '\n' +
  read('main/kit-export.js') + '\n' + read('main/kit-install.js') + '\n' +
  read('main/kit-catalog.js') + '\n' + phase2Modules.join('\n');
const pkg = JSON.parse(read('package.json'));

const scriptOrder = [
  'shared.js', 'locales/en.js', 'renderer/i18n.js',
  'renderer/dom.js', 'renderer/context.js', 'renderer/modal.js',
  'renderer/paths.js', 'renderer/search.js', 'renderer/git.js',
  'renderer/git-gutter.js', 'renderer/lsp.js', 'renderer/ai.js',
  'renderer/debug.js', 'renderer/core.js', 'renderer/workspace.js',
  'renderer/explorer.js', 'renderer/tabs.js', 'renderer/settings.js',
  'renderer/runtime.js', 'renderer/editor-tools.js', 'renderer/commands.js',
  'renderer/shell-support.js', 'renderer/phase2.js', 'renderer/plugin-runtime.js',
  'renderer/lifecycle.js', 'renderer.js'
].map((file) => html.indexOf('src="' + file + '"'));
if (!scriptOrder.every((index, i) => index >= 0 && (i === 0 || index > scriptOrder[i - 1]))) {
  problems.push('index.html must load shared, locales, i18n, dom, context, modal, paths, search, git, gutter, lsp, ai, debug, core, workspace, explorer, tabs, settings, runtime, editor-tools, commands, shell-support, phase2, plugin-runtime, lifecycle, then renderer.js.');
}

const hostMatch = read('renderer/lifecycle.js').match(/window\.PeaBoxRenderer\.host\s*=\s*\{([\s\S]*?)\};/);
const hostCallbacks = [
  'showModal', 'showView', 'reloadEntry', 'refreshExplorer', 'openFile',
  'maybeRefreshGit', 'openVirtual', 'showOutput', 'persistSoon', 'scheduleGitGutter',
  'ensureFileIndex', 'createTerminal', 'showPanel',
  'settingsRow', 'textInput', 'checkbox', 'selectInput',
  'refreshGit', 'activateEntry', 'fitTerminal', 'terminalTheme', 'sessionSoon',
  'resolvedMonacoTheme', 'toggleBreakpoint', 'updateEncodingStatus',
  'exitCompare', 'stopDebugSession', 'renderExplorer', 'hideContextMenu',
  'refreshBranches', 'closeEntry', 'saveFile', 'showContextMenu',
  'syncSplitModel', 'refreshOutline', 'editorAction', 'openLargeFileViewer',
  'openMarkdownPreview', 'generateDocsFlow', 'stashBrowserFlow', 'toggleZenMode',
  'toggleVimMode', 'deployFlow', 'sshConnectFlow', 'runTaskFlow',
  'loadPlugins', 'openPluginRegistry', 'openKitBrowser', 'runKitTaskFlow'
];
if (!hostMatch) problems.push('renderer/lifecycle.js must register window.PeaBoxRenderer.host.');
else {
  for (const callback of hostCallbacks) {
    if (!new RegExp('\\b' + callback + '\\b').test(hostMatch[1])) {
      problems.push('Renderer host bridge is missing callback: ' + callback);
    }
  }
}

const bootSource = read('renderer.js');
if (!/!ns\.lifecycle/.test(bootSource) || !/ns\.lifecycle\.start\(\)/.test(bootSource)) {
  problems.push('renderer.js must validate and start window.PeaBoxRenderer.lifecycle.');
}

const gitExportMatch = read('renderer/git.js').match(/ns\.git\s*=\s*\{([\s\S]*?)\};/);
const gitExports = [
  'gitCodeFor', 'maybeRefreshGit', 'refreshGit', 'renderGit', 'gitSimple',
  'commitChanges', 'gitBulk', 'gitFullFetch'
];
if (!gitExportMatch) problems.push('renderer/git.js must export window.PeaBoxRenderer.git.');
else {
  for (const name of gitExports) {
    if (!new RegExp('\\b' + name + '\\b').test(gitExportMatch[1])) {
      problems.push('Renderer Git module is missing export: ' + name);
    }
  }
}

const gutterExportMatch = read('renderer/git-gutter.js').match(/ns\.gitGutter\s*=\s*\{([\s\S]*?)\};/);
const gutterExports = [
  'scheduleGitGutter', 'toggleInlineBlame', 'applyInlineBlame', 'clearInlineBlame',
  'wireBlameHover'
];
if (!gutterExportMatch) problems.push('renderer/git-gutter.js must export window.PeaBoxRenderer.gitGutter.');
else {
  for (const name of gutterExports) {
    if (!new RegExp('\\b' + name + '\\b').test(gutterExportMatch[1])) {
      problems.push('Renderer Git gutter module is missing export: ' + name);
    }
  }
}

const lspExportMatch = read('renderer/lsp.js').match(/ns\.lsp\s*=\s*\{([\s\S]*?)\};/);
const lspExports = [
  'showLspServers', 'showLanguageProfiles', 'openLspStart', 'wireLspToEditor',
  'goToDefinition', 'findLspReferences', 'renameSymbolLsp'
];
if (!lspExportMatch) problems.push('renderer/lsp.js must export window.PeaBoxRenderer.lsp.');
else {
  for (const name of lspExports) {
    if (!new RegExp('\\b' + name + '\\b').test(lspExportMatch[1])) {
      problems.push('Renderer LSP module is missing export: ' + name);
    }
  }
}

const aiExportMatch = read('renderer/ai.js').match(/ns\.ai\s*=\s*\{([\s\S]*?)\};/);
const aiExports = [
  'initAi', 'wireAiLanguages', 'triggerAiCompletion', 'openAiChat',
  'openAiSettings', 'openAiFileCreator', 'openAiProjectScaffold',
  'applyAiToCurrentFile'
];
if (!aiExportMatch) problems.push('renderer/ai.js must export window.PeaBoxRenderer.ai.');
else {
  for (const name of aiExports) {
    if (!new RegExp('\\b' + name + '\\b').test(aiExportMatch[1])) {
      problems.push('Renderer AI module is missing export: ' + name);
    }
  }
}

const debugExportMatch = read('renderer/debug.js').match(/ns\.debug\s*=\s*\{([\s\S]*?)\};/);
const debugExports = [
  'startDebugFlow', 'stopDebugSession', 'debugContinue', 'debugStepOver',
  'toggleBreakpoint', 'applyBreakpointDecorations', 'sendBreakpointsToAdapter',
  'highlightPausedLine', 'wireDebugUi', 'debugToggleBreakpointAtCursor'
];
if (!debugExportMatch) problems.push('renderer/debug.js must export window.PeaBoxRenderer.debug.');
else {
  for (const name of debugExports) {
    if (!new RegExp('\\b' + name + '\\b').test(debugExportMatch[1])) {
      problems.push('Renderer Debug module is missing export: ' + name);
    }
  }
}

const coreExportMatch = read('renderer/core.js').match(/ns\.core\s*=\s*\{([\s\S]*?)\};/);
const coreExports = [
  'chooseThemeFlow', 'applyTheme', 'applyLayout', 'applyEditorOptions',
  'bindResizers', 'persistSoon', 'pushNav', 'navBack', 'navForward',
  'cycleTabs', 'sessionSoon', 'sessionNow', 'persistNow', 'showView',
  'toggleSidebar'
];
if (!coreExportMatch) problems.push('renderer/core.js must export window.PeaBoxRenderer.core.');
else {
  for (const name of coreExports) {
    if (!new RegExp('\\b' + name + '\\b').test(coreExportMatch[1])) {
      problems.push('Renderer Core module is missing export: ' + name);
    }
  }
}

const workspaceExportMatch = read('renderer/workspace.js').match(/ns\.workspace\s*=\s*\{([\s\S]*?)\};/);
const workspaceExports = [
  'initMonaco', 'updateStatus', 'updateDirtyStatus', 'syncWelcome',
  'openWorkspaceDialog', 'addRootFolder', 'removeRoot', 'openWorkspacePath',
  'openRecent', 'restoreExtraRoots', 'renderRecent'
];
if (!workspaceExportMatch) problems.push('renderer/workspace.js must export window.PeaBoxRenderer.workspace.');
else {
  for (const name of workspaceExports) {
    if (!new RegExp('\\b' + name + '\\b').test(workspaceExportMatch[1])) {
      problems.push('Renderer Workspace module is missing export: ' + name);
    }
  }
}

const explorerExportMatch = read('renderer/explorer.js').match(/ns\.explorer\s*=\s*\{([\s\S]*?)\};/);
const explorerExports = [
  'renderExplorer', 'loadChildren', 'refreshExplorer', 'copyText',
  'createFileFlow', 'createFolderFlow', 'fileNewFlow', 'openFilesFlow',
  'renameNode', 'deleteNode'
];
if (!explorerExportMatch) problems.push('renderer/explorer.js must export window.PeaBoxRenderer.explorer.');
else {
  for (const name of explorerExports) {
    if (!new RegExp('\\b' + name + '\\b').test(explorerExportMatch[1])) {
      problems.push('Renderer Explorer module is missing export: ' + name);
    }
  }
}

const tabsExportMatch = read('renderer/tabs.js').match(/ns\.tabs\s*=\s*\{([\s\S]*?)\};/);
const tabsExports = [
  'renderTabs', 'updateTab', 'revealInExplorer', 'syncEditorState',
  'activateEntry', 'openVirtual', 'openFile', 'saveFile', 'saveAll',
  'closeEntry', 'closeAll'
];
if (!tabsExportMatch) problems.push('renderer/tabs.js must export window.PeaBoxRenderer.tabs.');
else {
  for (const name of tabsExports) {
    if (!new RegExp('\\b' + name + '\\b').test(tabsExportMatch[1])) {
      problems.push('Renderer Tabs module is missing export: ' + name);
    }
  }
}

const settingsExportMatch = read('renderer/settings.js').match(/ns\.settings\s*=\s*\{([\s\S]*?)\};/);
const settingsExports = [
  'settingsRow', 'textInput', 'checkbox', 'selectInput', 'openSettings',
  'importKeybindingsFlow', 'showShortcuts', 'offerRecovery'
];
if (!settingsExportMatch) problems.push('renderer/settings.js must export window.PeaBoxRenderer.settings.');
else {
  for (const name of settingsExports) {
    if (!new RegExp('\\b' + name + '\\b').test(settingsExportMatch[1])) {
      problems.push('Renderer Settings module is missing export: ' + name);
    }
  }
}

const runtimeExportMatch = read('renderer/runtime.js').match(/ns\.runtime\s*=\s*\{([\s\S]*?)\};/);
const runtimeExports = [
  'bindRun', 'runCurrent', 'stopRun', 'runProblemsCheck', 'renderProblems',
  'showOutput', 'showPanel', 'togglePanel', 'createTerminal', 'fitTerminal',
  'terminalTheme', 'onRunOutput', 'onRunExit', 'onTerminalData', 'onTerminalExit'
];
if (!runtimeExportMatch) problems.push('renderer/runtime.js must export window.PeaBoxRenderer.runtime.');
else {
  for (const name of runtimeExports) {
    if (!new RegExp('\\b' + name + '\\b').test(runtimeExportMatch[1])) {
      problems.push('Renderer Runtime module is missing export: ' + name);
    }
  }
}

const editorToolsExportMatch = read('renderer/editor-tools.js').match(/ns\.editorTools\s*=\s*\{([\s\S]*?)\};/);
const editorToolsExports = [
  'toggleFormatOnSave', 'toggleWordWrap', 'toggleStickyScroll', 'editorOptions',
  'toggleSplit', 'syncSplitModel', 'compareFilesFlow', 'compareBranchesFlow',
  'openCompare', 'exitCompare', 'applyTextTransform', 'insertSnippetFlow',
  'insertSnippet', 'editorAction', 'toggleTheme', 'zoomEditor', 'terminalToggle'
];
if (!editorToolsExportMatch) problems.push('renderer/editor-tools.js must export window.PeaBoxRenderer.editorTools.');
else {
  for (const name of editorToolsExports) {
    if (!new RegExp('\\b' + name + '\\b').test(editorToolsExportMatch[1])) {
      problems.push('Renderer Editor Tools module is missing export: ' + name);
    }
  }
}

const commandsExportMatch = read('renderer/commands.js').match(/ns\.commands\s*=\s*\{([\s\S]*?)\};/);
const commandsExports = [
  'ensureFileIndex', 'commandList', 'refreshOutline', 'openPalette',
  'closePalette', 'bindPalette', 'renderPalette', 'paletteMove', 'paletteAccept'
];
if (!commandsExportMatch) problems.push('renderer/commands.js must export window.PeaBoxRenderer.commands.');
else {
  for (const name of commandsExports) {
    if (!new RegExp('\\b' + name + '\\b').test(commandsExportMatch[1])) {
      problems.push('Renderer Commands module is missing export: ' + name);
    }
  }
}

const shellSupportExportMatch = read('renderer/shell-support.js').match(/ns\.shellSupport\s*=\s*\{([\s\S]*?)\};/);
const shellSupportExports = [
  'hideContextMenu', 'showContextMenu', 'reloadEntry', 'showConflict',
  'onFileChanged', 'checkExternalChangesOnFocus', 'updateEncodingStatus',
  'handleCloseRequest'
];
if (!shellSupportExportMatch) problems.push('renderer/shell-support.js must export window.PeaBoxRenderer.shellSupport.');
else {
  for (const name of shellSupportExports) {
    if (!new RegExp('\\b' + name + '\\b').test(shellSupportExportMatch[1])) {
      problems.push('Renderer Shell Support module is missing export: ' + name);
    }
  }
}

const lifecycleExportMatch = read('renderer/lifecycle.js').match(/ns\.lifecycle\s*=\s*\{([\s\S]*?)\};/);
const lifecycleExports = [
  'handleMenuCommand', 'dispatchKeyBinding', 'openMarkdownPreview', 'runTaskFlow',
  'generateDocsFlow', 'toggleZenMode', 'toggleVimMode', 'bindEvents',
  'bindSubscriptions', 'restoreSession', 'boot', 'start'
];
if (!lifecycleExportMatch) problems.push('renderer/lifecycle.js must export window.PeaBoxRenderer.lifecycle.');
else {
  for (const name of lifecycleExports) {
    if (!new RegExp('\\b' + name + '\\b').test(lifecycleExportMatch[1])) {
      problems.push('Renderer Lifecycle module is missing export: ' + name);
    }
  }
}

const phase2ExportMatch = read('renderer/phase2.js').match(/ns\.phase2\s*=\s*\{([\s\S]*?)\};/);
const phase2Exports = [
  'init', 'refresh', 'openWorkbench', 'openAudit', 'permissionFlow',
  'planFlow', 'proposeFlow', 'indexFlow'
];
if (!phase2ExportMatch) problems.push('renderer/phase2.js must export window.PeaBoxRenderer.phase2.');
else {
  for (const name of phase2Exports) {
    if (!new RegExp('\\b' + name + '\\b').test(phase2ExportMatch[1])) {
      problems.push('Renderer Phase 2 module is missing export: ' + name);
    }
  }
}

/* ---- DOM ids ---- */

const ids = new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]));
const usedIds = new Set(Array.from(renderer.matchAll(/(?<!\$)\$\('([^']+)'\)/g), (m) => m[1]));
for (const id of usedIds) {
  if (!ids.has(id)) problems.push('Renderer references missing DOM id: #' + id);
}

/* ---- icon sprite ---- */

const symbols = new Set(Array.from(html.matchAll(/<symbol id="i-([^"]+)"/g), (m) => m[1]));
for (const m of html.matchAll(/href="#i-([^"]+)"/g)) {
  if (!symbols.has(m[1])) problems.push('HTML uses missing icon: #i-' + m[1]);
}
for (const m of renderer.matchAll(/\bicon\('([^']+)'/g)) {
  if (!symbols.has(m[1])) problems.push("Renderer uses missing icon: icon('" + m[1] + "')");
}

/* ---- preload namespaces ---- */

const apiUsed = new Set(Array.from(renderer.matchAll(/\bapi\.([A-Za-z0-9_]+)/g), (m) => m[1]));
const apiExposed = new Set(Array.from(preload.matchAll(/^  ([A-Za-z0-9_]+): \{/gm), (m) => m[1]));
for (const name of apiUsed) {
  if (!apiExposed.has(name)) problems.push('Renderer uses missing preload namespace: api.' + name);
}

/* ---- preload methods (catches api.<ns>.<method> typos) ---- */

const apiMethods = new Map();
let currentNamespace = null;
for (const line of preload.split(/\r?\n/)) {
  const header = line.match(/^  ([A-Za-z0-9_]+): \{/);
  if (header) {
    currentNamespace = header[1];
    apiMethods.set(currentNamespace, new Set());
    continue;
  }
  if (/^  \},?\s*$/.test(line)) {
    currentNamespace = null;
    continue;
  }
  if (currentNamespace) {
    const method = line.match(/^    ([A-Za-z0-9_]+):/);
    if (method) apiMethods.get(currentNamespace).add(method[1]);
  }
}
for (const m of renderer.matchAll(/\bapi\.([A-Za-z0-9_]+)\.([A-Za-z0-9_]+)/g)) {
  const ns = m[1];
  const method = m[2];
  if (apiMethods.has(ns) && !apiMethods.get(ns).has(method)) {
    problems.push('Renderer calls missing preload method: api.' + ns + '.' + method);
  }
}

/* ---- duplicate command palette ids ---- */

const cmdStart = renderer.indexOf('function commandList()');
if (cmdStart >= 0) {
  const after = renderer.slice(cmdStart + 1);
  const nextFn = after.match(/\n(?:async )?function /);
  const cmdEnd = nextFn ? cmdStart + 1 + nextFn.index : renderer.length;
  const cmdSource = renderer.slice(cmdStart, cmdEnd);
  const seenCommandIds = new Set();
  for (const m of cmdSource.matchAll(/\{\s*id:\s*'([^']+)'/g)) {
    if (seenCommandIds.has(m[1])) problems.push('Duplicate command id: ' + m[1]);
    seenCommandIds.add(m[1]);
  }
}

/* ---- IPC channels ---- */

const mainHandles = new Set([
  ...Array.from(mainContracts.matchAll(/ipcMain\.(?:handle|on)\('([^']+)'/g), (m) => m[1])
]);
const mainSends = new Set(Array.from(mainContracts.matchAll(/\bsend\('([^']+)'/g), (m) => m[1]));
const preloadInvokes = new Set([
  ...Array.from(preload.matchAll(/\binvoke\('([^']+)'/g), (m) => m[1]),
  ...Array.from(preload.matchAll(/\bsend\('([^']+)'/g), (m) => m[1])
]);
const preloadSubscribes = new Set(Array.from(preload.matchAll(/\bsubscribe\('([^']+)'/g), (m) => m[1]));

for (const channel of preloadInvokes) {
  if (!mainHandles.has(channel)) problems.push('Preload invokes unknown IPC channel: ' + channel);
}
for (const channel of preloadSubscribes) {
  if (!mainSends.has(channel)) problems.push('Preload subscribes to channel main never sends: ' + channel);
}

const requiredSettingsChannels = [
  'settings:exportFile', 'settings:importFile',
  'settings:gitChooseRepo', 'settings:gitStatus', 'settings:gitPush', 'settings:gitPull'
];
for (const channel of requiredSettingsChannels) {
  if (!mainHandles.has(channel)) problems.push('Missing settings sync IPC channel: ' + channel);
}
for (const method of ['exportFile', 'importFile', 'gitChooseRepo', 'gitStatus', 'gitPush', 'gitPull']) {
  if (!apiMethods.get('settings') || !apiMethods.get('settings').has(method)) {
    problems.push('Missing preload settings method: api.settings.' + method);
  }
}
if (!/registerSettingsSyncIpc\(/.test(main)) {
  problems.push('main.js must register the settings-sync IPC module.');
}
if (!/module\.exports[\s\S]*registerSettingsSyncIpc/.test(mainSettingsSync)) {
  problems.push('main/settings-sync.js must export registerSettingsSyncIpc.');
}

for (const channel of teamPolicyModule.POLICY_CHANNELS) {
  if (!mainHandles.has(channel)) problems.push('Missing team policy IPC channel: ' + channel);
}
if (!apiMethods.get('policy') || !apiMethods.get('policy').has('load')) {
  problems.push('Missing preload policy method: api.policy.load');
}
if (!/registerTeamPolicyIpc\(/.test(main)) {
  problems.push('main.js must register the team-policy IPC module.');
}
if (!/module\.exports[\s\S]*POLICY_CHANNELS[\s\S]*registerTeamPolicyIpc/.test(teamPolicySource)) {
  problems.push('main/team-policy.js must export POLICY_CHANNELS and registerTeamPolicyIpc.');
}
for (const token of [
  'TEAM_POLICY_FILE', 'MAX_TEAM_POLICY_BYTES', 'parseTeamPolicy', 'teamPolicyAllowsKit'
]) {
  if (!read('shared.js').includes(token)) problems.push('shared.js is missing team policy token: ' + token);
}
for (const token of ['Team Policy', 'refreshTeamPolicy', 'PB.teamPolicyFile()']) {
  if (!read('renderer/settings.js').includes(token)) {
    problems.push('renderer/settings.js is missing team policy display token: ' + token);
  }
}
if (!read('renderer/phase2.js').includes('api.agent.list()')) {
  problems.push('renderer/phase2.js must include agent checkpoints in the unified audit.');
}

const phase2ChannelGroups = {
  'main/mcp-client.js': [
    'mcp:listServers', 'mcp:listTools', 'mcp:callTool', 'mcp:permission',
    'mcp:audit', 'mcp:clearAudit', 'mcp:configure'
  ],
  'main/agent.js': [
    'agent:plan', 'agent:propose', 'agent:apply', 'agent:reject', 'agent:list', 'agent:revert'
  ],
  'main/local-context.js': ['context:build', 'context:brief', 'context:skills', 'context:clear'],
  'main/cost.js': ['cost:estimate', 'cost:status', 'cost:setCap', 'cost:record', 'cost:clear'],
  'main/multimodal.js': ['media:chooseImage', 'media:captureWindow']
};
const phase2Registrations = {
  'main/mcp-client.js': 'registerMcpIpc',
  'main/agent.js': 'registerAgentIpc',
  'main/local-context.js': 'registerContextIpc',
  'main/cost.js': 'registerCostIpc',
  'main/multimodal.js': 'registerMediaIpc'
};
for (const [file, channels] of Object.entries(phase2ChannelGroups)) {
  const source = read(file);
  for (const channel of channels) {
    if (!mainHandles.has(channel)) problems.push('Missing Phase 2 IPC channel: ' + channel);
  }
  const registration = phase2Registrations[file];
  if (!new RegExp('register' + registration.replace('register', '') + '\\(').test(main)) {
    problems.push('main.js must register ' + file + ' via ' + registration + '.');
  }
  if (!new RegExp('module\\.exports[\\s\\S]*' + registration).test(source)) {
    problems.push(file + ' must export ' + registration + '.');
  }
  if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes(file)) {
    problems.push('electron-builder files must include ' + file + '.');
  }
}

/* ---- security checks ---- */

if (/window\.(prompt|confirm)\s*\(/.test(renderer)) problems.push('Renderer uses unsupported window.prompt/window.confirm.');
if (/nodeIntegration\s*:\s*true/.test(mainContracts)) problems.push('nodeIntegration must not be enabled.');
if (/contextIsolation\s*:\s*false/.test(mainContracts)) problems.push('contextIsolation must stay enabled.');
if (/sandbox\s*:\s*false/.test(mainContracts)) problems.push('sandbox must stay enabled.');
if (/shell\s*:\s*true/.test(mainContracts)) problems.push('Child processes must not use shell: true.');
if (/'unsafe-inline'[^;]*script-src|script-src[^;]*'unsafe-inline'/.test(html)) {
  problems.push('CSP must not allow unsafe-inline scripts.');
}

/* ---- version consistency ---- */

if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) problems.push('package.json version is not semver.');
if (!read('README.md').includes('# PeaBox IDE v' + pkg.version)) {
  problems.push('README title must match package.json version (v' + pkg.version + ').');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('shared.js')) {
  problems.push('electron-builder files must include shared.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('renderer/**/*')) {
  problems.push('electron-builder files must include renderer/**/*.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/settings-sync.js')) {
  problems.push('electron-builder files must include main/settings-sync.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/terminal-support.js')) {
  problems.push('electron-builder files must include main/terminal-support.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/release-channel.js')) {
  problems.push('electron-builder files must include main/release-channel.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/plugin-host.js')) {
  problems.push('electron-builder files must include main/plugin-host.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/plugin-registry.js')) {
  problems.push('electron-builder files must include main/plugin-registry.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/first-party-plugins.js')) {
  problems.push('electron-builder files must include main/first-party-plugins.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/registry-key.js')) {
  problems.push('electron-builder files must include main/registry-key.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/kit-host.js')) {
  problems.push('electron-builder files must include main/kit-host.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/first-party-kits.js')) {
  problems.push('electron-builder files must include main/first-party-kits.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/kit-export.js')) {
  problems.push('electron-builder files must include main/kit-export.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/kit-install.js')) {
  problems.push('electron-builder files must include main/kit-install.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/kit-catalog.js')) {
  problems.push('electron-builder files must include main/kit-catalog.js.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('main/kit-landing.js')) {
  problems.push('electron-builder files must include main/kit-landing.js.');
}
for (const script of ['kit:validate', 'kit:smoke', 'kit:check', 'kit:pins', 'kit:landing']) {
  if (!pkg.scripts || !pkg.scripts[script]) {
    problems.push('package.json must define the ' + script + ' script.');
  }
}
if (!pkg.scripts || !pkg.scripts.postinstall) {
  problems.push('package.json needs a postinstall script for electron-builder install-app-deps.');
}
if (!pkg.scripts || !pkg.scripts['signing:check']) {
  problems.push('package.json needs a signing:check script.');
}
if (!pkg.build || !pkg.build.win || !pkg.build.mac || !pkg.build.linux) {
  problems.push('electron-builder config must cover win, mac and linux targets.');
}
const signtool = pkg.build && pkg.build.win && pkg.build.win.signtoolOptions
  ? pkg.build.win.signtoolOptions : {};
const signingHashes = Array.isArray(signtool.signingHashAlgorithms)
  ? signtool.signingHashAlgorithms : [];
if (signingHashes.indexOf('sha256') < 0) {
  problems.push('Windows signing must use SHA-256.');
}
if (!pkg.build || !pkg.build.mac || pkg.build.mac.hardenedRuntime !== true || pkg.build.mac.notarize !== true) {
  problems.push('macOS builds need hardenedRuntime and notarization enabled.');
}
if (!pkg.build || pkg.build.afterAllArtifactBuild !== 'tools/sign-artifacts.js') {
  problems.push('Linux package signing hook must be registered.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('SIGNING.md')) {
  problems.push('electron-builder files must include SIGNING.md.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('docs/**/*')) {
  problems.push('electron-builder files must include docs/**/*.');
}

/* ---- release matrix, installer and marketing contract ---- */

if (!pkg.scripts || !pkg.scripts['build:win-installer']) {
  problems.push('package.json needs a build:win-installer script.');
}
if (!pkg.scripts || !pkg.scripts.build || !pkg.scripts.build.includes('nsis')) {
  problems.push('The default Windows build must include the NSIS installer target.');
}
if (!pkg.scripts || !pkg.scripts['build:mac-unsigned']) {
  problems.push('package.json needs a build:mac-unsigned verification script.');
}
const winNsis = pkg.build && pkg.build.nsis ? pkg.build.nsis : {};
const winTargets = pkg.build && pkg.build.win && Array.isArray(pkg.build.win.target)
  ? pkg.build.win.target.map((t) => t.target) : [];
if (winNsis.oneClick !== false || !winTargets.includes('nsis')) {
  problems.push('Windows config must include a per-user NSIS installer target.');
}
if (!pkg.scripts || !pkg.scripts['demo:capture']) {
  problems.push('package.json needs a demo:capture script.');
}

const workflow = read('.github/workflows/ci.yml');
for (const runner of ['windows-latest', 'macos-latest', 'ubuntu-latest']) {
  if (!workflow.includes(runner)) problems.push('CI matrix is missing runner: ' + runner);
}
for (const step of [
  'npm test', 'npm run lint', 'npm run test:e2e', 'npm run signing:check',
  'build:mac-unsigned'
]) {
  if (!workflow.includes(step)) problems.push('CI workflow is missing step: ' + step);
}

/* ---- cross-platform portable parity ---- */

const sharedSource = read('shared.js');
if (!/\bportableDataDir\s*:/.test(sharedSource)) {
  problems.push('shared.js must export portableDataDir for portable mode resolution.');
}
if (!main.includes('PB.portableDataDir(')) {
  problems.push('main.js must resolve portable mode through PB.portableDataDir.');
}
if (!main.includes('fs.accessSync(') || !main.includes('portable.fallback')) {
  problems.push('main.js must verify portable data-dir writability and keep a read-only fallback.');
}
for (const field of ['portable:', 'portableDir:', 'portableRequested:', 'portableFallback:']) {
  if (!main.includes(field)) problems.push('app:info is missing portable field: ' + field);
}
const readmeSource = read('README.md');
if (!/Windows[\s\S]*macOS[\s\S]*Linux/.test(readmeSource) ||
    !readmeSource.includes('PeaBox-IDE-Data')) {
  problems.push('README must document portable data parity across Windows, macOS and Linux.');
}

/* ---- accessibility and i18n scaffolding ---- */

if (!/\bcreateTranslator\s*:/.test(sharedSource)) {
  problems.push('shared.js must export createTranslator for locale bundles.');
}
const localeSource = read('locales/en.js');
if (!localeSource.includes('locales.en =') || !localeSource.includes("'app.skipToEditor'")) {
  problems.push('locales/en.js must register the English dictionary.');
}
const i18nSource = read('renderer/i18n.js');
for (const token of ['PB.createTranslator', 'ns.i18n = {', 'setLocale', 'apply', 'data-locale']) {
  if (!i18nSource.includes(token)) problems.push('renderer/i18n.js is missing: ' + token);
}
if (!html.includes('data-i18n=') || !html.includes('data-i18n-aria=')) {
  problems.push('index.html must mark static text and ARIA labels for localization.');
}
if (!read('renderer/search.js').includes("tr('search.prompt'")) {
  problems.push('renderer/search.js must translate its dynamic status strings.');
}
if (!read('renderer/lifecycle.js').includes("tr('status.ready'")) {
  problems.push('renderer/lifecycle.js must translate the ready status.');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('locales/**/*')) {
  problems.push('electron-builder files must include locales/**/*.');
}

/* ---- terminal prebuild reporting and graceful degradation ---- */

if (!/\bterminalGuidance\s*:/.test(sharedSource)) {
  problems.push('shared.js must export terminalGuidance for platform-specific help.');
}
const terminalSupport = read('main/terminal-support.js');
for (const token of ['prebuildFound', 'require(\'node-pty\')', 'PB.terminalGuidance']) {
  if (!terminalSupport.includes(token)) problems.push('main/terminal-support.js is missing: ' + token);
}
if (!main.includes("ipcMain.handle('terminal:status'")) {
  problems.push('main.js must expose the terminal:status channel.');
}
if (!main.includes('terminalSupport.status()')) {
  problems.push('app:info must report terminal support status.');
}
if (!read('preload.js').includes("status: () => invoke('terminal:status')")) {
  problems.push('preload.js must expose terminal.status.');
}
if (!read('tools/postinstall.js').includes('PB.terminalGuidance(')) {
  problems.push('postinstall must use the shared platform-aware terminal guidance.');
}
const troubleshooting = read('README.md');
for (const hint of ['Xcode Command Line Tools', 'build-essential', 'Visual Studio Build Tools']) {
  if (!troubleshooting.includes(hint)) problems.push('README troubleshooting is missing: ' + hint);
}

/* ---- plugin SDK foundation and worker sandbox ---- */

if (!/\bparsePluginManifest\s*:/.test(sharedSource) || !/\bPLUGIN_PERMISSIONS\s*:/.test(sharedSource) ||
    !/\bbuildPluginWorkerSource\s*:/.test(sharedSource)) {
  problems.push('shared.js must export the plugin manifest parser, permission allowlist and worker bootstrap.');
}
if (!sharedSource.includes('apiVersion')) {
  problems.push('shared.js must export apiVersion for Plugin SDK v2.');
}
if (!sharedSource.includes('PLUGIN_V2_PERMISSIONS')) {
  problems.push('shared.js must export PLUGIN_V2_PERMISSIONS for Plugin SDK v2.');
}
const pluginHostSource = read('main/plugin-host.js');
for (const token of ['PB.parsePluginManifest(', 'PLUGINS_DIR', 'MANIFEST', 'function source(', 'MAX_SOURCE_BYTES']) {
  if (!pluginHostSource.includes(token)) problems.push('main/plugin-host.js is missing: ' + token);
}
if (!main.includes("ipcMain.handle('plugin:list'")) {
  problems.push('main.js must expose the plugin:list channel.');
}
if (!main.includes("ipcMain.handle('plugin:source'")) {
  problems.push('main.js must expose the path-confined plugin:source channel.');
}
const preloadSource = read('preload.js');
if (!preloadSource.includes("invoke('plugin:list'") || !preloadSource.includes("invoke('plugin:source'")) {
  problems.push('preload.js must expose plugins.list and plugins.source.');
}
if (!html.includes("worker-src 'self' blob:")) {
  problems.push('index.html CSP must allow blob workers for the plugin sandbox.');
}
const pluginRuntimeSource = read('renderer/plugin-runtime.js');
for (const token of ['buildPluginWorkerSource(', 'new Worker(url)', 'ns.pluginRuntime =']) {
  if (!pluginRuntimeSource.includes(token)) problems.push('renderer/plugin-runtime.js is missing: ' + token);
}
const lifecycleSource = read('renderer/lifecycle.js');
if (!lifecycleSource.includes('async function loadPlugins()') ||
    !lifecycleSource.includes('runTaskFlow') || !lifecycleSource.includes('loadPlugins')) {
  problems.push('renderer/lifecycle.js must register manifest-declared plugin contributions.');
}
if (!lifecycleSource.includes('RendererPluginRuntime.activate(') ||
    !lifecycleSource.includes('RendererPluginRuntime.invoke(')) {
  problems.push('renderer/lifecycle.js must activate and invoke sandboxed plugin workers.');
}
if (!read('renderer/workspace.js').includes('await bridge().loadPlugins()')) {
  problems.push('renderer/workspace.js must load plugins whenever a workspace is opened.');
}
const fixtureManifest = read('tests/fixture/.peabox/plugins/demo/peabox-plugin.json');
if (!fixtureManifest.includes('"id": "demo.hello"') || !fixtureManifest.includes('"main": "hello.js"')) {
  problems.push('Plugin fixture manifest is missing the demo plugin id or worker entry.');
}
const fixtureWorker = read('tests/fixture/.peabox/plugins/demo/hello.js');
if (!fixtureWorker.includes("registerHandler('demo.hello.say'")) {
  problems.push('Plugin fixture worker is missing the declared command handler.');
}

/* ---- local registry and scaffolding CLI ---- */

if (!/\bparsePluginRegistry\s*:/.test(sharedSource)) {
  problems.push('shared.js must export the static plugin registry parser.');
}
const pluginRegistrySource = read('main/plugin-registry.js');
for (const token of [
  'PB.parsePluginRegistry(', 'createHash', 'pluginHost.source(', 'REGISTRY_FILE',
  'signaturePayload', 'verifySignature(', 'signingConfigured'
]) {
  if (!pluginRegistrySource.includes(token)) problems.push('main/plugin-registry.js is missing: ' + token);
}
if (!main.includes("ipcMain.handle('plugin:registry'")) {
  problems.push('main.js must expose the path-confined plugin:registry channel.');
}
if (!preloadSource.includes("invoke('plugin:registry'")) {
  problems.push('preload.js must expose plugins.registry.');
}
if (!lifecycleSource.includes('async function openPluginRegistry()') ||
    !lifecycleSource.includes("'plugins.registry': () => openPluginRegistry()")) {
  problems.push('renderer/lifecycle.js must expose the plugin registry browser.');
}
if (!read('renderer/commands.js').includes("id: 'plugins.registry'")) {
  problems.push('renderer/commands.js must list the plugin registry command.');
}
const pluginCliSource = read('tools/plugin-cli.js');
for (const token of ["command === 'init'", "command === 'validate'", 'createHash', 'pluginHost.source(']) {
  if (!pluginCliSource.includes(token)) problems.push('tools/plugin-cli.js is missing: ' + token);
}
if (!pkg.bin || pkg.bin['peabox-plugin'] !== 'tools/plugin-cli.js') {
  problems.push('package.json must expose the peabox-plugin CLI binary.');
}
if (!pkg.scripts || !pkg.scripts['plugin:init'] || !pkg.scripts['plugin:validate']) {
  problems.push('package.json needs plugin:init and plugin:validate scripts.');
}
if (!pkg.scripts || !pkg.scripts['team:init'] || !pkg.scripts['team:status']) {
  problems.push('package.json needs team:init and team:status scripts.');
}
const fixtureRegistry = read('tests/fixture/.peabox/registry.json');
if (!fixtureRegistry.includes('"id": "demo.hello"') || !fixtureRegistry.includes('"sha256"')) {
  problems.push('Plugin registry fixture is missing the demo entry or hash.');
}

/* ---- registry signatures and first-party manifests ---- */

const registryKeySource = read('main/registry-key.js');
for (const token of [
  'PB_REGISTRY_PUBLIC_KEY', 'PB_REGISTRY_PUBLIC_KEY_PATH',
  'registry-public-key.pem', 'readFileSync'
]) {
  if (!registryKeySource.includes(token)) problems.push('main/registry-key.js is missing: ' + token);
}
if (/PRIVATE KEY/i.test(registryKeySource)) {
  problems.push('main/registry-key.js must never load a private signing key.');
}
if (!sharedSource.includes('signature: signature')) {
  problems.push('shared.js must preserve registry signature metadata for verification.');
}

const firstPartySource = read('main/first-party-plugins.js');
for (const token of ['parsePluginManifest(', 'firstParty: true']) {
  if (!firstPartySource.includes(token)) problems.push('main/first-party-plugins.js is missing: ' + token);
}
for (const id of ['peabox.vim', 'peabox.notes', 'peabox.deploy', 'peabox.ssh', 'peabox.themes']) {
  if (!firstPartySource.includes("id: '" + id + "'")) {
    problems.push('main/first-party-plugins.js is missing first-party plugin: ' + id);
  }
}
for (const command of ['view.vim', 'notes.open', 'deploy.run', 'remote.ssh', 'view.themePicker']) {
  if (!firstPartySource.includes("id: '" + command + "'")) {
    problems.push('main/first-party-plugins.js is missing stable command: ' + command);
  }
}
if (!main.includes("ipcMain.handle('plugin:firstParty'")) {
  problems.push('main.js must expose the first-party plugin manifest channel.');
}
if (!preloadSource.includes("invoke('plugin:firstParty'")) {
  problems.push('preload.js must expose plugins.firstParty.');
}
if (!lifecycleSource.includes('api.plugins.firstParty') || !lifecycleSource.includes('FIRST_PARTY_RUNNERS')) {
  problems.push('renderer/lifecycle.js must register first-party command runners.');
}
if (!read('renderer/commands.js').includes('command.firstParty')) {
  problems.push('renderer/commands.js must dedupe first-party command contributions.');
}

/* ---- role kit manifests and local discovery ---- */

for (const token of [
  'parseKitManifest:', 'applyKitSettings:', 'KIT_SETTING_KEYS', 'kitSettingsPatch(',
  'sanitizeKitActivation:', 'restoreKitSettings:', 'serializeKitManifest:'
]) {
  if (!sharedSource.includes(token)) problems.push('shared.js is missing kit contract: ' + token);
}
const kitHostSource = read('main/kit-host.js');
for (const token of ['KITS_DIR', 'MANIFEST', 'PB.parseKitManifest(']) {
  if (!kitHostSource.includes(token)) problems.push('main/kit-host.js is missing: ' + token);
}
const firstPartyKitSource = read('main/first-party-kits.js');
for (const id of [
  'peabox.web', 'peabox.python', 'peabox.go', 'peabox.rust', 'peabox.java',
  'peabox.php', 'peabox.mobile', 'peabox.devops', 'peabox.education'
]) {
  if (!firstPartyKitSource.includes("kit('" + id + "'")) {
    problems.push('main/first-party-kits.js is missing role kit: ' + id);
  }
}
if (!main.includes("ipcMain.handle('kit:firstParty'")) {
  problems.push('main.js must expose the kit:firstParty channel.');
}
if (!main.includes("ipcMain.handle('kit:list'")) {
  problems.push('main.js must expose the path-confined kit:list channel.');
}
if (!preloadSource.includes("invoke('kit:firstParty'") || !preloadSource.includes("invoke('kit:list'")) {
  problems.push('preload.js must expose the kits API.');
}
if (!main.includes("ipcMain.handle('kit:catalog'")) {
  problems.push('main.js must expose the curated kit catalog channel.');
}
if (!preloadSource.includes("invoke('kit:catalog'")) {
  problems.push('preload.js must expose kits.catalog.');
}
const kitCatalogSource = read('main/kit-catalog.js');
for (const token of [
  'CATALOG_VERSION', 'reviewed: true', 'serializeKitManifest(', "createHash('sha256')"
]) {
  if (!kitCatalogSource.includes(token)) {
    problems.push('main/kit-catalog.js is missing catalog token: ' + token);
  }
}
const sharedKitSource = read('shared.js');
for (const token of [
  'kitOnboarding:', 'sanitizeKitOnboarding', 'kitRoles', 'suggestKitForRole'
]) {
  if (!sharedKitSource.includes(token)) {
    problems.push('shared.js is missing onboarding token: ' + token);
  }
}
if (!main.includes('testMode: TEST_MODE')) {
  problems.push('main.js must report testMode so onboarding can stay non-blocking in E2E.');
}
const kitLandingSource = read('main/kit-landing.js');
for (const token of ['LANDING_VERSION', 'seoTitle', 'metaDescription', 'keywords', 'sha256']) {
  if (!kitLandingSource.includes(token)) {
    problems.push('main/kit-landing.js is missing landing token: ' + token);
  }
}
const kitCliSource = read('tools/kit-cli.js');
for (const token of [
  'validateManifestFile', 'checkCatalog', 'smoke', 'restoreKitSettings', 'kit:check'
]) {
  if (!kitCliSource.includes(token)) {
    problems.push('tools/kit-cli.js is missing quality gate token: ' + token);
  }
}
for (const doc of ['docs/kits/index.md', 'docs/education/pilot-guide.md']) {
  if (!read(doc).includes('PeaBox')) problems.push(doc + ' must describe the offline kit workflow.');
}
if (!mainContracts.includes("KIT_EXPORT_CHANNEL = 'kit:exportFile'")) {
  problems.push('main/kit-export.js must own the kit:exportFile channel.');
}
if (!preloadSource.includes("invoke('kit:exportFile'")) {
  problems.push('preload.js must expose kits.exportFile.');
}
if (!mainContracts.includes("KIT_INSTALL_CHANNEL = 'kit:installFile'")) {
  problems.push('main/kit-install.js must own the kit:installFile channel.');
}
if (!preloadSource.includes("invoke('kit:installFile'")) {
  problems.push('preload.js must expose kits.installFile.');
}
const kitInstallSource = read('main/kit-install.js');
for (const token of [
  'showOpenDialog', 'assertWorkspaceDir(', 'parseKitManifest(', 'serializeKitManifest(',
  'MAX_MANIFEST_BYTES', 'isInside(', 'addAllowed(', 'expectedSha256',
  'SHA256_PATTERN', "createHash('sha256')"
]) {
  if (!kitInstallSource.includes(token)) {
    problems.push('main/kit-install.js is missing confinement token: ' + token);
  }
}
if (!main.includes('kitInstall.registerKitInstallIpc(')) {
  problems.push('main.js must register the kit install IPC module.');
}
const commandsSource = read('renderer/commands.js');
if (!commandsSource.includes("id: 'kits.browse'") || !commandsSource.includes("id: 'kits.task'") ||
    !commandsSource.includes("id: 'kits.install'") || !commandsSource.includes("id: 'kits.catalog'") ||
    !commandsSource.includes("id: 'kits.onboarding'")) {
  problems.push('renderer/commands.js must list the kit browser, task, install, catalog and onboarding commands.');
}
if (!lifecycleSource.includes('async function openKitBrowser()') ||
    !lifecycleSource.includes('async function openKitCatalog()') ||
    !lifecycleSource.includes('async function openKitOnboarding(') ||
    !lifecycleSource.includes('async function maybeOfferKitOnboarding(') ||
    !lifecycleSource.includes('recordKitOnboarding(') ||
    !lifecycleSource.includes('function switchKit(') ||
    !lifecycleSource.includes('function restoreActiveKit(') ||
    !lifecycleSource.includes('async function installKitFlow(') ||
    !lifecycleSource.includes('async function runKitTaskFlow()') ||
    !lifecycleSource.includes('PB.applyKitSettings(')) {
  problems.push('renderer/lifecycle.js must expose the kit browser and reversible switch flow.');
}
if (!read('renderer/editor-tools.js').includes('activeKit()')) {
  problems.push('renderer/editor-tools.js must offer snippets from the active kit.');
}
const fixtureKit = read('tests/fixture/.peabox/kits/fixture/peabox-kit.json');
if (!fixtureKit.includes('"schema": 1') || !fixtureKit.includes('"id": "fixture.local"')) {
  problems.push('Kit fixture is missing the schema or local kit id.');
}

/* ---- release channels and package-manager templates ---- */

const releaseSource = read('main/release-channel.js');
for (const token of ['channelForVersion', 'PB_UPDATE_FEED', 'PB_AUTO_UPDATE']) {
  if (!releaseSource.includes(token)) problems.push('main/release-channel.js is missing: ' + token);
}
if (!main.includes("ipcMain.handle('release:info'")) {
  problems.push('main.js must expose the release:info channel.');
}
if (!main.includes('releaseChannel.info(')) {
  problems.push('main.js must report release channel metadata.');
}
if (!read('preload.js').includes("info: () => invoke('release:info')")) {
  problems.push('preload.js must expose release.info.');
}
for (const template of [
  'packaging/winget/PeaBox.PeaBox-IDE.yaml',
  'packaging/chocolatey/peabox-ide.nuspec',
  'packaging/chocolatey/tools/chocolateyinstall.ps1',
  'packaging/homebrew/peabox-ide.rb'
]) {
  const text = read(template);
  if (!text.includes('VERSION')) problems.push('Release template is missing VERSION token: ' + template);
  if (!text.includes('SHA256') && !text.includes('sha256')) {
    problems.push('Release template is missing SHA256 token: ' + template);
  }
}

const zeroSetupDoc = read('docs/zero-setup.md');
for (const asset of ['peabox-zero-setup.gif', 'peabox-zero-setup.mp4']) {
  if (!zeroSetupDoc.includes(asset)) problems.push('Zero-setup page is missing demo link: ' + asset);
}

function fail() {
  console.error('PeaBox validation failed:\n- ' + problems.join('\n- '));
  process.exit(1);
}

if (problems.length) fail();

console.log('PeaBox v' + pkg.version + ' validation passed (' +
  ids.size + ' DOM ids, ' + symbols.size + ' icons, ' + mainHandles.size + ' IPC handlers).');
