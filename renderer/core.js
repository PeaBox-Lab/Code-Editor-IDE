'use strict';

/* PeaBox renderer core shell: theme, layout, persistence, navigation and
   views. Loaded as a classic script before the boot entry. Editor, terminal
   and Git callbacks are resolved through PeaBoxRenderer.host. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const { $, $$, el, icon, setHidden, toast } = dom;
  const context = ns.context;
  const { S, settings, currentEntry, nameOf } = context;
  const { showModal } = ns.modal;
  const bridge = () => ns.host || {};
/* ---------------- theme / layout ---------------- */

function themeIdForSettings() {
  return PB.sanitizeThemeId(settings().monacoTheme) ||
    (settings().theme === 'light' ? 'peabox-light' : 'peabox-dark');
}

function applyTerminalThemes() {
  for (const session of S.terminals.values()) {
    if (session.term) session.term.options.theme = bridge().terminalTheme();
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
      if (S.activeTerminal) bridge().fitTerminal(S.activeTerminal);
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
  bridge().openFile(target.path, target.line, target.column).finally(() => { S.navNavigating = false; });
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
  bridge().activateEntry(keys[nextIndex]);
}

function reopenClosedEditor() {
  if (!S.recentlyClosed || !S.recentlyClosed.length) { toast('No recently closed editors.', 'info', 1800); return; }
  const path = S.recentlyClosed.pop();
  bridge().openFile(path).catch(() => toast('Could not reopen ' + nameOf(path), 'warn'));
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
  const map = {
    explorer: 'explorerView', search: 'searchView', git: 'gitView',
    outline: 'outlineView', agent: 'agentView'
  };
  Object.values(map).forEach((id) => setHidden($(id), true));
  setHidden($(map[view] || 'explorerView'), false);
  $$('.activity[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  if (view === 'git') bridge().refreshGit();
  if (view === 'search') setTimeout(() => $('searchInput').focus(), 20);
  if (view === 'agent' && win.PeaBoxRenderer.phase2) win.PeaBoxRenderer.phase2.refresh();
}

function toggleSidebar(force) {
  const s = settings();
  s.showSidebar = force === undefined ? !s.showSidebar : !!force;
  applyLayout();
  persistSoon();
  if (S.activeTerminal) bridge().fitTerminal(S.activeTerminal);
}


  ns.core = {
    themeIdForSettings, applyTerminalThemes, chooseThemeFlow, resolvedTheme,
    resolvedMonacoTheme, applyTheme, applyLayout, applyEditorOptions,
    bindResizers, persistSoon, captureCurrentPosition, pushNav, navJump,
    navBack, navForward, cycleTabs, reopenClosedEditor, collectSession,
    sessionSoon, sessionNow, persistNow, showView, toggleSidebar
  };
})(window);
