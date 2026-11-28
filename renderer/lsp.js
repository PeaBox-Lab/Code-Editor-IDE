'use strict';

/* PeaBox renderer LSP UI and navigation. Loaded as a classic script before
   the boot entry. Monaco providers and LSP commands live here; explorer,
   terminal and output callbacks are resolved through PeaBoxRenderer.host. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const context = ns.context;
  const modal = ns.modal;
  const { S, settings, currentEntry } = context;
  const { showModal } = modal;
  const host = () => ns.host || {};
/* ---------------- language server (LSP) UI ---------------- */

function lspRow(server) {
  const row = dom.el('div', 'lsp-row');
  const name = dom.el('span', 'lsp-name', server.id + ' · ' + server.command);
  name.title = (server.args || []).join(' ');
  row.appendChild(name);
  const state = dom.el('span', 'lsp-state ' + (server.alive ? 'alive' : 'dead'), server.alive ? 'running' : 'stopped');
  row.appendChild(state);
  return row;
}

async function showLspServers() {
  try {
    const res = await api.lsp.list();
    const body = dom.el('div', 'lsp-list');
    const servers = (res && res.servers) || [];
    if (!servers.length) body.appendChild(dom.el('div', 'lsp-empty', 'No language servers running.'));
    for (const s of servers) body.appendChild(lspRow(s));
    await showModal({ title: 'Language Servers', body, actions: [{ label: 'Close', value: null }] });
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function showLanguageProfiles() {
  if (!S.root) { dom.toast('Open a workspace folder first.', 'warn'); return; }
  try {
    const files = await host().ensureFileIndex();
    const profiles = PB.detectLanguageProfiles(files);
    const body = dom.el('div', 'lsp-list');
    body.appendChild(dom.el('div', 'lsp-hint',
      'Detected from workspace files. Built-in Monaco services need no setup. Check a runtime, or place an install command in the terminal for review before running it.'
    ));
    for (const profile of profiles) {
      const row = dom.el('div', 'lsp-row');
      row.dataset.profile = profile.id;
      const name = dom.el('span', 'lsp-name', profile.label + (profile.builtin ? ' · built-in' : ''));
      name.title = profile.lsp ? profile.lsp.install : '';
      if (profile.matched.length) name.title += (name.title ? ' · ' : '') + profile.matched.join(', ');
      const state = dom.el('span', 'lsp-state ' + (profile.detected ? 'alive' : 'dead'),
        profile.detected ? 'detected' : 'available');
      const controls = dom.el('div', 'inline');
      const check = dom.el('button', 'mini-btn', 'Check');
      const install = dom.el('button', 'mini-btn', 'Install…');
      const start = dom.el('button', 'mini-btn', 'Start LSP');
      const status = dom.el('div', 'runtime-status');
      const runnableInstall = profile.lsp && profile.lsp.install && !profile.lsp.install.startsWith('Install ');
      check.disabled = !profile.runtime;
      check.title = profile.runtime ? 'Check ' + profile.runtime + ' version' : '';
      install.disabled = !runnableInstall;
      install.title = profile.lsp ? profile.lsp.install : '';
      start.disabled = !profile.lsp;

      check.onclick = async () => {
        check.disabled = true;
        status.textContent = 'Checking ' + profile.runtime + '…';
        status.style.color = 'var(--faint)';
        try {
          const res = await api.runtime.detect({
            name: profile.runtime,
            path: settings().runtimes[profile.runtime] || profile.runtime
          });
          status.textContent = res.ok ? (res.text.split('\n')[0] || 'Available') : (res.text || 'Not found');
          status.style.color = res.ok ? 'var(--green)' : 'var(--red)';
        } catch (err) { status.textContent = err.message; status.style.color = 'var(--red)'; }
        finally { check.disabled = false; }
      };

      install.onclick = async () => {
        if (!runnableInstall) return;
        install.disabled = true;
        status.textContent = 'Opening terminal…';
        status.style.color = 'var(--faint)';
        try {
          await host().createTerminal();
          const session = S.activeTerminal;
          if (!session || !session.serverId) throw new Error('Terminal is not ready.');
          host().showPanel('terminalPane');
          api.terminal.input({ id: session.serverId, data: profile.lsp.install });
          status.textContent = 'Command ready — press Enter in the terminal.';
          status.style.color = 'var(--accent)';
          dom.toast('Install command placed in the terminal. Review it, then press Enter.', 'info', 5000);
        } catch (err) { status.textContent = err.message; status.style.color = 'var(--red)'; }
        finally { install.disabled = false; }
      };

      start.onclick = async () => {
        if (!profile.lsp) return;
        start.disabled = true;
        status.textContent = 'Starting…';
        status.style.color = 'var(--faint)';
        try {
          const result = await api.lsp.start({
            id: 'profile-' + profile.id,
            command: profile.lsp.command,
            args: profile.lsp.args,
            cwd: S.root
          });
          if (!result || !result.ok) throw new Error((result && result.error) || 'Failed to start language server.');
          const caps = result.capabilities || {};
          const editorLang = S.editor && S.editor.getModel() ? S.editor.getModel().getLanguageId() : '';
          const activeProfile = PB.profileForLanguage(editorLang);
          if (activeProfile && activeProfile.id === profile.id) await wireLspToEditor(result.id);
          state.textContent = 'running';
          state.className = 'lsp-state alive';
          status.textContent = result.alreadyRunning ? 'Already running' : 'Running · ' + Object.keys(caps).length + ' capabilities';
          status.style.color = 'var(--green)';
          start.textContent = 'Restart';
        } catch (err) {
          const hint = profile.lsp.install ? ' · ' + profile.lsp.install : '';
          status.textContent = err.message + hint;
          status.style.color = 'var(--red)';
        } finally {
          start.disabled = false;
        }
      };

      controls.append(check, install, start);
      row.append(name, state, controls, status);
      body.appendChild(row);
    }
    await showModal({ title: 'Language Profiles', body, actions: [{ label: 'Close', value: null }] });
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function openLspStart() {
  const body = dom.el('div', 'lsp-form');
  body.appendChild(dom.el('div', 'lsp-hint', 'Start a language server that speaks LSP over stdio.'));
  const mkField = (label, placeholder, value) => {
    const wrap = dom.el('div', 'lsp-field');
    wrap.appendChild(dom.el('label', 'lsp-label', label));
    const input = dom.el('input', 'lsp-input');
    input.placeholder = placeholder;
    input.value = value || '';
    wrap.appendChild(input);
    return wrap;
  };
  const idField = mkField('Server id', 'e.g. ts-lsp');
  const cmdField = mkField('Command', 'e.g. typescript-language-server --stdio');
  const argsField = mkField('Args (comma separated)', 'e.g. --stdio', '');
  body.append(idField, cmdField, argsField);
  const res = await showModal({
    title: 'Start Language Server',
    body,
    actions: [{ label: 'Start', value: true, class: 'primary' }, { label: 'Cancel', value: null }]
  });
  if (!res) return;
  const id = idField.querySelector('input').value.trim();
  const command = cmdField.querySelector('input').value.trim();
  const argsRaw = argsField.querySelector('input').value.trim();
  if (!command) { dom.toast('Command is required.', 'warn'); return; }
  const args = argsRaw ? argsRaw.split(',').map((x) => x.trim()).filter(Boolean) : [];
  try {
    const start = await api.lsp.start({ id: id || undefined, command, args, cwd: S.root || undefined });
    if (start && start.ok) {
      dom.toast('Language server ' + (start.alreadyRunning ? 'already running' : 'started') + ': ' + start.id, 'success', 2500);
    } else {
      dom.toast((start && start.error) || 'Failed to start language server.', 'error', 4000);
    }
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function wireLspToEditor(preferredId) {
  const entry = currentEntry();
  const editor = S.editor;
  if (!entry || !editor || !editor.getModel()) { dom.toast('Open a file first.', 'warn'); return; }
  const model = editor.getModel();
  const lang = model.getLanguageId();
  try {
    const res = await api.lsp.list();
    const servers = (res && res.servers) || [];
    const alive = servers.filter((s) => s.alive);
    if (!alive.length) { dom.toast('No running language servers.', 'warn'); return; }
    let server = alive[0];
    if (preferredId) {
      server = alive.find((s) => s.id === preferredId);
      if (!server) { dom.toast('Language server ' + preferredId + ' is not running.', 'warn'); return; }
    }
    const wireKey = server.id + '|' + lang;
    if (S.wiredLspIds.has(wireKey)) {
      dom.toast('LSP ' + server.id + ' is already wired for ' + lang + '.', 'info', 1800);
      return;
    }
    S.wiredLspIds.add(wireKey);
    const caps = server.capabilities || {};
    const lsp = api.lsp;
    // Wire completion provider if supported.
    if (PB.lspMethodCapable(caps, 'textDocument/completion')) {
      monaco.languages.registerCompletionItemProvider(lang, {
        provideCompletionItems: async (model, position) => {
          const pos = PB.monacoPositionToLSP({ line: position.lineNumber - 1, column: position.column - 1 });
          const result = await lsp.request({ id: server.id, method: 'textDocument/completion', params: {
            textDocument: { uri: model.uri.toString() }, position: pos
          } });
          if (!result || !result.ok || !result.result) return { suggestions: [] };
          const items = (result.result.items || result.result).map(PB.toMonacoCompletionItem).filter(Boolean);
          return { suggestions: items };
        }
      });
    }
    // Wire hover provider if supported.
    if (PB.lspMethodCapable(caps, 'textDocument/hover')) {
      monaco.languages.registerHoverProvider(lang, {
        provideHover: async (model, position) => {
          const pos = PB.monacoPositionToLSP({ line: position.lineNumber - 1, column: position.column - 1 });
          const result = await lsp.request({ id: server.id, method: 'textDocument/hover', params: {
            textDocument: { uri: model.uri.toString() }, position: pos
          } });
          if (!result || !result.ok || !result.result) return null;
          return PB.toMonacoHover(result.result);
        }
      });
    }
    // Wire signature help if supported.
    if (PB.lspMethodCapable(caps, 'textDocument/signatureHelp')) {
      monaco.languages.registerSignatureHelpProvider(lang, {
        provideSignatureHelp: async (model, position) => {
          const pos = PB.monacoPositionToLSP({ line: position.lineNumber - 1, column: position.column - 1 });
          const result = await lsp.request({ id: server.id, method: 'textDocument/signatureHelp', params: {
            textDocument: { uri: model.uri.toString() }, position: pos
          } });
          if (!result || !result.ok || !result.result) return null;
          return PB.toMonacoSignatureHelp(result.result);
        }
      });
    }
    // Wire code actions if supported.
    if (PB.lspMethodCapable(caps, 'textDocument/codeAction')) {
      monaco.languages.registerCodeActionProvider(lang, {
        provideCodeActions: async (model, range) => {
          const pos = PB.monacoPositionToLSP({ line: range.start.lineNumber - 1, column: range.start.column - 1 });
          const endPos = PB.monacoPositionToLSP({ line: range.end.lineNumber - 1, column: range.end.column - 1 });
          const result = await lsp.request({ id: server.id, method: 'textDocument/codeAction', params: {
            textDocument: { uri: model.uri.toString() },
            range: { start: pos, end: endPos },
            context: { diagnostics: [] }
          } });
          if (!result || !result.ok || !result.result) return { actions: [] };
          return { actions: (result.result || []).map((a) => ({
            title: a.title,
            kind: a.kind,
            edit: a.edit ? { edits: [] } : undefined
          })) };
        }
      });
    }
    // Wire inlay hints if supported.
    if (PB.lspMethodCapable(caps, 'textDocument/inlayHint') && typeof monaco.languages.registerInlayHintsProvider === 'function') {
      monaco.languages.registerInlayHintsProvider(lang, {
        provideInlayHints: async (model, range) => {
          const start = PB.monacoPositionToLSP({ line: range.start.lineNumber - 1, column: range.start.column - 1 });
          const end = PB.monacoPositionToLSP({ line: range.end.lineNumber - 1, column: range.end.column - 1 });
          const result = await lsp.request({ id: server.id, method: 'textDocument/inlayHint', params: {
            textDocument: { uri: model.uri.toString() },
            range: { start: start, end: end }
          } });
          if (!result || !result.ok || !result.result) return { hints: [], dispose: () => {} };
          const hints = (result.result || []).map((h) => ({
            position: { lineNumber: (h.position.line || 0) + 1, column: (h.position.character || 0) + 1 },
            label: typeof h.label === 'string' ? h.label : (h.label || []).map((l) => l.value || '').join(''),
            kind: h.kind === 1 ? 1 : 2,
            paddingLeft: !!h.paddingLeft,
            paddingRight: !!h.paddingRight
          }));
          return { hints, dispose: () => {} };
        }
      });
    }
    dom.toast('Wired LSP (' + server.id + ') for ' + lang + '.', 'success', 2500);
  } catch (err) { dom.toast(err.message, 'error'); }
}

/* ---------------- LSP navigation commands ---------------- */

async function activeLspServer() {
  const entry = currentEntry();
  if (!entry || entry.virtual) return null;
  try {
    const res = await api.lsp.list();
    const servers = (res && res.servers) || [];
    return servers.find((s) => s.alive) || null;
  } catch { return null; }
}

function currentLspParams(model) {
  const entry = currentEntry();
  const pos = S.editor.getPosition();
  return {
    entry,
    uri: model.uri.toString(),
    position: { line: Math.max(0, pos.lineNumber - 1), character: Math.max(0, pos.column - 1) }
  };
}

function openLspLocation(loc) {
  if (!loc) return;
  const uri = String(loc.uri || '');
  if (!uri.startsWith('file://')) return;
  const filePath = decodeURIComponent(uri.replace(/^file:\/\//, '').replace(/^\/([A-Za-z]:)/, '$1'));
  const line = ((loc.range && loc.range.start && loc.range.start.line) || 0) + 1;
  const col = ((loc.range && loc.range.start && loc.range.start.character) || 0) + 1;
  host().openFile(filePath, line, col);
}

async function goToDefinition() {
  const entry = currentEntry();
  if (!entry || !S.editor || !S.editor.getModel()) { dom.toast('Open a file first.', 'warn'); return; }
  const server = await activeLspServer();
  if (!server) { dom.toast('No running language server. Start one from the palette.', 'warn', 3000); return; }
  const model = S.editor.getModel();
  const params = currentLspParams(model);
  try {
    const res = await api.lsp.definition({ id: server.id, uri: params.uri, position: params.position });
    if (!res || !res.ok) { dom.toast((res && res.error) || 'Definition lookup failed.', 'error', 3500); return; }
    const result = res.result;
    if (!result) { dom.toast('No definition found.', 'info', 1800); return; }
    const loc = Array.isArray(result) ? result[0] : result;
    openLspLocation(loc);
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function findLspReferences() {
  const entry = currentEntry();
  if (!entry || !S.editor || !S.editor.getModel()) { dom.toast('Open a file first.', 'warn'); return; }
  const server = await activeLspServer();
  if (!server) { dom.toast('No running language server. Start one from the palette.', 'warn', 3000); return; }
  const model = S.editor.getModel();
  const params = currentLspParams(model);
  try {
    const res = await api.lsp.references({ id: server.id, uri: params.uri, position: params.position });
    if (!res || !res.ok) { dom.toast((res && res.error) || 'References lookup failed.', 'error', 3500); return; }
    const refs = res.result || [];
    if (!refs.length) { dom.toast('No references found.', 'info', 1800); return; }
    // Show references in the output panel with clickable lines.
    host().showPanel('outputPane');
    dom.$('output').textContent = 'References (' + refs.length + '):\n\n';
    for (const loc of refs) {
      dom.$('output').textContent += String(loc.snippet || (loc.uri + ':' + loc.line)) + '\n';
    }
    dom.toast(refs.length + ' reference(s) found (see Output panel).', 'info', 3000);
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function renameSymbolLsp() {
  const entry = currentEntry();
  if (!entry || !S.editor || !S.editor.getModel()) { dom.toast('Open a file first.', 'warn'); return; }
  const server = await activeLspServer();
  if (!server) { dom.toast('No running language server. Start one from the palette.', 'warn', 3000); return; }
  const model = S.editor.getModel();
  const params = currentLspParams(model);
  // Derive the current word as the default name.
  const pos = S.editor.getPosition();
  const wordAtPos = model.getWordAtPosition(pos);
  const defaultName = wordAtPos ? wordAtPos.word : '';
  const body = dom.el('div');
  body.appendChild(dom.el('p', null, 'Rename the symbol under the cursor. Changes will be applied across the project.'));
  const input = dom.el('input', null, defaultName);
  input.placeholder = 'New name';
  input.style.cssText = 'width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 5px; background: var(--bg-2); color: var(--fg); margin-top: 8px;';
  body.appendChild(input);
  const result = await showModal({
    title: 'Rename Symbol',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Rename', value: 'ok', class: 'primary' }]
  });
  if (result !== 'ok') return;
  const newName = input.value.trim();
  if (!newName) { dom.toast('Enter a new name.', 'warn'); return; }
  try {
    const res = await api.lsp.rename({ id: server.id, uri: params.uri, position: params.position, newName });
    if (!res || !res.ok) { dom.toast((res && res.error) || 'Rename failed.', 'error', 4000); return; }
    const edits = res.result;
    if (!edits || !edits.changes) { dom.toast('No edits returned by the language server.', 'info', 2500); return; }
    // Apply changes to open models.
    let count = 0;
    for (const [rawUri, changes] of Object.entries(edits.changes)) {
      const filePath = decodeURIComponent(rawUri.replace(/^file:\/\//, '').replace(/^\/([A-Za-z]:)/, '$1'));
      const openEntry = S.models.get(filePath);
      if (openEntry && openEntry.model) {
        // Sort edits descending by position to keep offsets stable.
        const sorted = changes.slice().sort((a, b) => {
          if (b.range.start.line !== a.range.start.line) return b.range.start.line - a.range.start.line;
          return b.range.start.character - a.range.start.character;
        });
        openEntry.model.pushStackElement();
        for (const edit of sorted) {
          const range = new monaco.Range(edit.range.start.line + 1, edit.range.start.character + 1, edit.range.end.line + 1, edit.range.end.character + 1);
          openEntry.model.pushEditOperations([], [{ range, text: edit.newText }], () => null);
          count++;
        }
        openEntry.model.pushStackElement();
      }
    }
    if (count) {
      dom.toast('Renamed via language server (' + count + ' edit(s) applied).', 'success', 2500);
    } else {
      dom.toast('Rename edits returned, but no matching open buffers (open the files first).', 'info', 4000);
    }
  } catch (err) { dom.toast(err.message, 'error'); }
}


  ns.lsp = {
    lspRow, showLspServers, showLanguageProfiles, openLspStart, wireLspToEditor,
    activeLspServer, currentLspParams, openLspLocation, goToDefinition,
    findLspReferences, renameSymbolLsp
  };
})(window);
