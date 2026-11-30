'use strict';

/* PeaBox renderer run, problems, output and terminal panels. Loaded as a
   classic script before the boot entry. Editor and theme callbacks are
   consumed from earlier renderer modules. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const { $, $$, el, icon, setHidden, toast } = ns.dom;
  const { S, settings, currentEntry } = ns.context;
  const { resolvedTheme } = ns.core;
  const { openFile, saveFile } = ns.tabs;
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
  setHidden($('auditPane'), S.panel !== 'auditPane');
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


  ns.runtime = {
    bindRun, updateRunInput, focusRunInput, sendRunInput, runSpecFor,
    runCurrent, stopRun, onRunOutput, renderProblems, runProblemsCheck,
    clearProblems, onRunExit, appendOutput, showOutput, showPanel,
    togglePanel, terminalTheme, createTerminal, addTerminalTab,
    activateTerminal, fitTerminal, closeTerminal, showTerminalError,
    onTerminalData, onTerminalExit
  };
})(window);
