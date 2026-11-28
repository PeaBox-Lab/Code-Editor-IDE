'use strict';

/* PeaBox renderer DAP debugging and breakpoints. Loaded as a classic script
   before the boot entry. Monaco decorations, the debug pane and DAP event
   handling live here; file opening and panel callbacks are resolved through
   PeaBoxRenderer.host. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const context = ns.context;
  const modal = ns.modal;
  const { S, currentEntry } = context;
  const { showModal } = modal;
  const bridge = () => ns.host || {};
/* ---------------- debugging (DAP) ---------------- */

const DEBUG_PRESETS = [
  {
    id: 'python-debugpy',
    label: 'Python (debugpy adapter)',
    command: 'python',
    args: '-m debugpy.adapter',
    launch: { request: 'launch', program: '${program}', cwd: '${cwd}', console: 'internalConsole', justMyCode: false, stopOnEntry: false }
  },
  {
    id: 'node-js-debug',
    label: 'Node.js (js-debug adapter — npm i @vscode/js-debug)',
    command: 'node',
    args: '${jsDebugPath}/src/debugServerMain.js',
    launch: { type: 'pwa-node', request: 'launch', name: 'PeaBox Debug', program: '${program}', cwd: '${cwd}', console: 'internalConsole', stopOnEntry: false }
  },
  {
    id: 'custom',
    label: 'Custom adapter…',
    command: '',
    args: '',
    launch: { request: 'launch', program: '${program}', cwd: '${cwd}', stopOnEntry: false }
  }
];

async function startDebugFlow() {
  if (!S.root) { dom.toast('Open a folder first.', 'warn'); return; }
  if (S.debug) { dom.toast('A debug session is already running. Stop it first.', 'warn', 3000); return; }
  const entry = currentEntry();
  const body = dom.el('div');
  const presetLabel = dom.el('label', 'modal-note', 'Adapter');
  const presetSelect = dom.el('select', 'modal-input');
  for (const preset of DEBUG_PRESETS) {
    const opt = dom.el('option', null, preset.label);
    opt.value = preset.id;
    presetSelect.appendChild(opt);
  }
  const programLabel = dom.el('label', 'modal-note', 'Program to debug');
  const programInput = dom.el('input', 'modal-input');
  programInput.type = 'text';
  programInput.spellcheck = false;
  if (entry && entry.path) programInput.value = entry.path;
  const cmdLabel = dom.el('label', 'modal-note', 'Adapter command');
  const cmdInput = dom.el('input', 'modal-input');
  cmdInput.type = 'text';
  cmdInput.value = DEBUG_PRESETS[0].command;
  const argsLabel = dom.el('label', 'modal-note', 'Adapter arguments (comma separated)');
  const argsInput = dom.el('input', 'modal-input');
  argsInput.type = 'text';
  argsInput.value = DEBUG_PRESETS[0].args;
  const launchLabel = dom.el('label', 'modal-note', 'Launch configuration (JSON)');
  const launchInput = dom.el('textarea', 'modal-input');
  launchInput.rows = 6;
  launchInput.spellcheck = false;
  const syncPreset = () => {
    const preset = DEBUG_PRESETS.find((p) => p.id === presetSelect.value) || DEBUG_PRESETS[0];
    cmdInput.value = preset.command;
    argsInput.value = preset.args;
    const launch = Object.assign({}, preset.launch, { program: programInput.value || '', cwd: S.root });
    launchInput.value = JSON.stringify(launch, null, 2);
  };
  presetSelect.onchange = syncPreset;
  programInput.addEventListener('change', syncPreset);
  syncPreset();
  body.append(presetLabel, presetSelect, programLabel, programInput, cmdLabel, cmdInput, argsLabel, argsInput, launchLabel, launchInput);

  const answer = await showModal({
    title: 'Start Debugging',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Start', value: 'start', class: 'primary' }]
  });
  if (answer !== 'start') return;
  let launch;
  try { launch = JSON.parse(launchInput.value || '{}'); }
  catch (err) { dom.toast('Launch configuration is not valid JSON: ' + err.message, 'error', 6000); return; }
  const command = cmdInput.value.trim();
  if (!command) { dom.toast('Adapter command is required.', 'warn'); return; }
  const args = argsInput.value.split(',').map((x) => x.trim()).filter(Boolean);
  await startDebugSession({ command, args, launch, adapterId: presetSelect.value });
}

async function startDebugSession(config) {
  debugLogClear();
  debugLog('Starting adapter: ' + config.command + ' ' + (config.args || []).join(' '));
  let res;
  try { res = await api.dap.start({ id: 'peabox-debug', command: config.command, args: config.args, cwd: S.root }); }
  catch (err) { dom.toast('Could not start adapter: ' + err.message, 'error', 6000); return false; }
  if (!res || !res.ok) { dom.toast((res && res.error) || 'Adapter failed to start.', 'error', 6000); return false; }

  const session = {
    id: res.id,
    threadId: null,
    frames: [],
    stoppedLocation: null
  };
  S.debug = session;
  debugState('starting…');

  const initialized = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Adapter did not initialize within 10s.')), 10000);
    debugInitializedResolve = () => { clearTimeout(timer); resolve(); };
    debugInitializedReject = (err) => { clearTimeout(timer); reject(err); };
  });

  try {
    await api.dap.request({ id: session.id, method: 'initialize', params: {
      adapterID: config.adapterId || 'peabox',
      pathFormat: 'path',
      linesStartAt1: true,
      columnsStartAt1: true,
      supportsVariableType: true,
      supportsVariablePaging: false,
      supportsRunInTerminalRequest: false,
      locale: 'en'
    } });
    sendBreakpointsToAdapter();
    await initialized;
    await api.dap.request({ id: session.id, method: 'launch', params: config.launch || {} });
    await api.dap.request({ id: session.id, method: 'configurationDone', params: {} });
    debugState('running');
    debugLog('Session started.');
    bridge().showPanel('debugPane');
    dom.toast('Debug session started.', 'success', 2200);
    updateDebugToolbar();
    return true;
  } catch (err) {
    dom.toast('Debug startup failed: ' + err.message, 'error', 7000);
    debugLog('Startup failed: ' + err.message);
    await stopDebugSession(true);
    return false;
  }
}

let debugInitializedResolve = null;
let debugInitializedReject = null;

async function stopDebugSession(silent) {
  const session = S.debug;
  clearPausedHighlight();
  S.debug = null;
  if (!session) return;
  try { await api.dap.stop({ id: session.id }); } catch { /* already gone */ }
  if (!silent) { debugState(''); dom.toast('Debug session ended.', 'info', 1800); }
  debugState('');
  updateDebugToolbar();
}

async function debugCommand(method, params) {
  const session = S.debug;
  if (!session) { dom.toast('No debug session running.', 'warn', 2000); return; }
  try {
    const res = await api.dap.request({ id: session.id, method, params: params || {} });
    if (!res || !res.ok) { dom.toast((res && res.error) || (method + ' failed.'), 'error', 4000); }
  } catch (err) { dom.toast(err.message, 'error', 4000); }
}

async function debugContinue() { if (S.debug) await debugCommand('continue', { threadId: S.debug.threadId || 0 }); }
async function debugPause() { if (S.debug) await debugCommand('pause', { threadId: S.debug.threadId || 0 }); }
async function debugStepOver() { if (S.debug) await debugCommand('next', { threadId: S.debug.threadId || 0 }); }
async function debugStepIn() { if (S.debug) await debugCommand('stepIn', { threadId: S.debug.threadId || 0 }); }
async function debugStepOut() { if (S.debug) await debugCommand('stepOut', { threadId: S.debug.threadId || 0 }); }

async function handleDapEvent(evt) {
  const event = evt && evt.event;
  const body = evt && evt.body;
  // Events arrive before S.debug exists for adapterError/adapterExit.
  if (event === 'adapterError') { debugLog('adapter: ' + ((body && body.text) || '').trim()); return; }
  if (event === 'adapterExit') { debugLog('adapter exited' + (body && body.code != null ? ' (code ' + body.code + ')' : '') + '.'); if (S.debug) { await stopDebugSession(true); } return; }
  if (!S.debug) return;
  switch (event) {
    case 'initialized':
      if (debugInitializedResolve) { const fn = debugInitializedResolve; debugInitializedResolve = null; fn(); }
      break;
    case 'process':
      debugLog('process: ' + ((body && body.name) || ''));
      break;
    case 'output':
      debugLog(((body && body.output) || '').replace(/\n$/, ''));
      break;
    case 'breakpoint':
      // Adapter may adjust breakpoint lines; accept the verified line.
      if (body && body.breakpoint && body.breakpoint.verified && body.breakpoint.line) {
        debugLog('breakpoint verified at line ' + body.breakpoint.line);
      }
      break;
    case 'stopped': {
      debugState('paused' + (body && body.reason ? ' (' + body.reason + ')' : ''));
      const threadId = body && body.threadId ? body.threadId : null;
      await refreshDebugStopped(threadId);
      break;
    }
    case 'continued':
      debugState('running');
      clearPausedHighlight();
      break;
    case 'exited':
      debugLog('program exited (code ' + ((body && body.exitCode) != null ? body.exitCode : '?') + ').');
      break;
    case 'terminated':
      await stopDebugSession(true);
      break;
    default:
      break;
  }
}

async function refreshDebugStopped(threadId) {
  const session = S.debug;
  if (!session) return;
  try {
    if (threadId) session.threadId = threadId;
    const threadsRes = await api.dap.request({ id: session.id, method: 'threads', params: {} });
    const threads = (threadsRes && threadsRes.ok && threadsRes.result && threadsRes.result.threads) || [];
    if (!session.threadId && threads.length) session.threadId = threads[0].id;
    const stackRes = await api.dap.request({ id: session.id, method: 'stackTrace', params: { threadId: session.threadId || (threads[0] && threads[0].id) || 0, levels: 20 } });
    const frames = (stackRes && stackRes.ok && stackRes.result && stackRes.result.stackFrames) || [];
    session.frames = frames;
    renderDebugStack(frames);
    if (frames.length) {
      const top = frames[0];
      if (top.source && top.source.path) {
        await bridge().openFile(top.source.path, top.line, top.column || 1);
        highlightPausedLine(top.source.path, top.line);
      }
    }
    const topFrame = frames[0];
    if (topFrame) await refreshDebugVariables(topFrame.id);
    bridge().showPanel('debugPane');
  } catch (err) {
    debugLog('Could not refresh stack: ' + err.message);
  }
}

async function refreshDebugVariables(frameId) {
  const session = S.debug;
  if (!session) return;
  const host = dom.$('debugVariables');
  host.replaceChildren();
  try {
    const scopesRes = await api.dap.request({ id: session.id, method: 'scopes', params: { frameId } });
    const scopes = (scopesRes && scopesRes.ok && scopesRes.result && scopesRes.result.scopes) || [];
    for (const scope of scopes.slice(0, 6)) {
      const scopeRow = dom.el('div', 'debug-scope', scope.name);
      host.appendChild(scopeRow);
      const varsRes = await api.dap.request({ id: session.id, method: 'variables', params: { variablesReference: scope.variablesReference, start: 0, count: 80 } });
      const vars = (varsRes && varsRes.ok && varsRes.result && varsRes.result.variables) || [];
      for (const v of vars) host.appendChild(debugVariableRow(v, 1));
    }
    if (!scopes.length) host.appendChild(dom.el('div', 'debug-empty', 'No variables in scope.'));
  } catch (err) {
    host.replaceChildren(dom.el('div', 'debug-empty', err.message));
  }
}

function debugVariableRow(variable, depth) {
  const row = dom.el('div', 'debug-var');
  row.style.paddingLeft = (depth * 14) + 'px';
  const name = dom.el('span', 'debug-var-name', variable.name);
  const value = dom.el('span', 'debug-var-value', variable.value || '');
  row.append(name, value);
  row.title = variable.value || '';
  if (variable.variablesReference > 0 && depth < 4) {
    row.appendChild(dom.el('span', 'debug-var-expand', '▸'));
    row.classList.add('expandable');
    let expanded = false;
    row.onclick = async () => {
      if (expanded) return;
      expanded = true;
      row.querySelector('.debug-var-expand').textContent = '▾';
      const session = S.debug;
      if (!session) return;
      try {
        const res = await api.dap.request({ id: session.id, method: 'variables', params: { variablesReference: variable.variablesReference, start: 0, count: 80 } });
        const vars = (res && res.ok && res.result && res.result.variables) || [];
        for (const v of vars) row.parentNode.insertBefore(debugVariableRow(v, depth + 1), row.nextSibling);
        if (!vars.length) row.parentNode.insertBefore(dom.el('div', 'debug-empty', '(empty)'), row.nextSibling);
      } catch (err) { debugLog('variables: ' + err.message); }
    };
  }
  return row;
}

function renderDebugStack(frames) {
  const host = dom.$('debugStack');
  host.replaceChildren();
  if (!frames || !frames.length) { host.appendChild(dom.el('div', 'debug-empty', 'No frames.')); return; }
  frames.forEach((frame, index) => {
    const row = dom.el('div', 'debug-frame' + (index === 0 ? ' top' : ''));
    const name = dom.el('div', 'debug-frame-name', frame.name || '(anonymous)');
    const loc = dom.el('div', 'debug-frame-loc', (frame.source && frame.source.name ? frame.source.name + ':' : '') + frame.line);
    row.append(name, loc);
    row.onclick = async () => {
      if (frame.source && frame.source.path) {
        await bridge().openFile(frame.source.path, frame.line, frame.column || 1);
        highlightPausedLine(frame.source.path, frame.line);
      }
    };
    host.appendChild(row);
  });
}

/* ---------------- breakpoints ---------------- */

function breakpointKey(path) {
  return PB.normalizePath(path || '').toLowerCase();
}

function toggleBreakpoint(path, line) {
  const key = breakpointKey(path);
  const lines = S.breakpoints.get(key) || [];
  const index = lines.indexOf(line);
  if (index >= 0) lines.splice(index, 1);
  else { lines.push(line); lines.sort((a, b) => a - b); }
  S.breakpoints.set(key, lines);
  renderBreakpoints();
  if (S.debug) sendBreakpointsToAdapter();
  return index < 0;
}

function renderBreakpoints() {
  for (const entry of S.models.values()) {
    if (entry.virtual || !entry.path) continue;
    applyBreakpointDecorations(entry);
  }
}

function applyBreakpointDecorations(entry) {
  if (!entry || !entry.model) return;
  const key = breakpointKey(entry.path);
  const lines = S.breakpoints.get(key) || [];
  const decorations = lines.map((line) => ({
    range: new monaco.Range(line, 1, line, 1),
    options: {
      isWholeLine: false,
      glyphMarginClassName: 'peabox-breakpoint',
      stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
      overviewRuler: { color: 'rgba(229,83,75,0.8)', position: monaco.editor.OverviewRulerLane.Right }
    }
  }));
  const old = entry.bpIds || [];
  try { entry.bpIds = entry.model.deltaDecorations(old, decorations); } catch { entry.bpIds = []; }
}

async function sendBreakpointsToAdapter() {
  const session = S.debug;
  if (!session) return;
  for (const [key, lines] of S.breakpoints) {
    if (!lines.length) continue;
    const entry = Array.from(S.models.values()).find((e) => e.path && breakpointKey(e.path) === key);
    const path = entry ? entry.path : key;
    try {
      await api.dap.request({ id: session.id, method: 'setBreakpoints', params: {
        source: { path, name: PB.basename(path) },
        breakpoints: lines.map((line) => ({ line })),
        sourceModified: false
      } });
    } catch (err) { debugLog('breakpoints: ' + err.message); }
  }
}

function highlightPausedLine(path, line) {
  clearPausedHighlight();
  const entry = S.models.get(path) || Array.from(S.models.values()).find((e) => e.path && breakpointKey(e.path) === breakpointKey(path));
  if (!entry || !S.editor || S.editor.getModel() !== entry.model) return;
  entry.pausedIds = entry.model.deltaDecorations([], [{
    range: new monaco.Range(line, 1, line, 1),
    options: {
      isWholeLine: true,
      className: 'peabox-paused-line',
      linesDecorationsClassName: 'peabox-paused-arrow',
      overviewRuler: { color: 'rgba(229,175,58,0.9)', position: monaco.editor.OverviewRulerLane.Center }
    }
  }]);
}

function clearPausedHighlight() {
  for (const entry of S.models.values()) {
    if (entry.pausedIds && entry.model) {
      try { entry.model.deltaDecorations(entry.pausedIds, []); } catch { /* ignore */ }
      entry.pausedIds = null;
    }
  }
}

/* ---------------- debug pane UI ---------------- */

function debugState(text) {
  dom.$('debugState').textContent = text || '';
}

function debugLogClear() {
  dom.$('debugLog').textContent = '';
}

function debugLog(message) {
  const host = dom.$('debugLog');
  host.textContent += (host.textContent ? '\n' : '') + message;
  host.scrollTop = host.scrollHeight;
}

function updateDebugToolbar() {
  const active = !!S.debug;
  ['debugContinue', 'debugPause', 'debugStepOver', 'debugStepIn', 'debugStepOut'].forEach((id) => {
    dom.$(id).disabled = !active;
  });
  dom.$('debugStop').disabled = !active;
  if (!active) {
    dom.$('debugStack').replaceChildren(dom.el('div', 'debug-empty', 'No active session.'));
    dom.$('debugVariables').replaceChildren(dom.el('div', 'debug-empty', 'No active session.'));
  }
}

function wireDebugUi() {
  dom.$('debugContinue').onclick = () => debugContinue();
  dom.$('debugPause').onclick = () => debugPause();
  dom.$('debugStepOver').onclick = () => debugStepOver();
  dom.$('debugStepIn').onclick = () => debugStepIn();
  dom.$('debugStepOut').onclick = () => debugStepOut();
  dom.$('debugStop').onclick = () => stopDebugSession();
  updateDebugToolbar();
  api.on.dapEvent((evt) => { handleDapEvent(evt).catch(() => {}); });
}

function debugToggleBreakpointAtCursor() {
  const entry = currentEntry();
  if (!entry || !S.editor) { dom.toast('Open a file first.', 'warn'); return; }
  const pos = S.editor.getPosition();
  if (!pos) return;
  const added = toggleBreakpoint(entry.path, pos.lineNumber);
  dom.toast((added ? 'Breakpoint set at' : 'Breakpoint removed from') + ' line ' + pos.lineNumber + '.', 'info', 1600);
}


  ns.debug = {
    startDebugFlow, startDebugSession, stopDebugSession, debugCommand,
    debugContinue, debugPause, debugStepOver, debugStepIn, debugStepOut,
    handleDapEvent, refreshDebugStopped, refreshDebugVariables,
    debugVariableRow, renderDebugStack, breakpointKey, toggleBreakpoint,
    renderBreakpoints, applyBreakpointDecorations, sendBreakpointsToAdapter,
    highlightPausedLine, clearPausedHighlight, debugState, debugLogClear,
    debugLog, updateDebugToolbar, wireDebugUi, debugToggleBreakpointAtCursor
  };
})(window);
