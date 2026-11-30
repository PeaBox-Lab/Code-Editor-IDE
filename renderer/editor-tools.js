'use strict';

/* PeaBox renderer editor tools. Loaded as a classic script before the boot
   entry. Compare, snippets, transforms, split editor and view toggles are
   consumed from earlier renderer modules. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const { $, el, setHidden, toast } = ns.dom;
  const { S, settings, activeKit, currentEntry, nameOf } = ns.context;
  const {
    resolvedTheme, resolvedMonacoTheme, applyTheme, applyTerminalThemes,
    applyEditorOptions, persistSoon
  } = ns.core;
  const { languageLabel } = ns.workspace;
  const { showModal } = ns.modal;
  const { createTerminal, showPanel } = ns.runtime;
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
  const activation = activeKit();
  const kitSnippets = activation && activation.snippets ? activation.snippets : [];
  const fromKit = kitSnippets.map((snippet) => ({
    name: snippet.prefix + ' · ' + (activation.name || 'Kit'),
    body: snippet.body
  }));
  snippets = fromKit.concat(snippets);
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


  ns.editorTools = {
    toggleFormatOnSave, toggleWordWrap, toggleStickyScroll, editorOptions,
    toggleSplit, syncSplitModel, compareFilesFlow, compareBranchesFlow,
    openCompare, exitCompare, applyTextTransform, insertSnippetFlow,
    insertSnippet, editorAction, toggleTheme, zoomEditor, terminalToggle
  };
})(window);
