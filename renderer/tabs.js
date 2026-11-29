'use strict';

/* PeaBox renderer editor tabs and file-entry lifecycle. Loaded as a classic
   script before the boot entry. Compare, outline, command, recovery and
   context-menu callbacks are resolved through PeaBoxRenderer.host. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const { $, $$, el, icon, badgeFor, setHidden, toast } = dom;
  const context = ns.context;
  const { S, settings, currentEntry, nameOf } = context;
  const { relativeToRoot } = ns.paths;
  const { showModal, modalChoice } = ns.modal;
  const {
    showView, captureCurrentPosition, pushNav, persistSoon, sessionSoon
  } = ns.core;
  const { updateStatus, syncWelcome, updateDirtyStatus } = ns.workspace;
  const { copyText, loadChildren, renderExplorer } = ns.explorer;
  const { maybeRefreshGit } = ns.git;
  const { scheduleGitGutter, wireBlameHover, scheduleBlameFetch, applyInlineBlame } = ns.gitGutter;
  const { applyBreakpointDecorations } = ns.debug;
  const bridge = () => ns.host || {};
/* ---------------- tabs / editor entries ---------------- */

function reorderTabs(fromKey, toKey) {
  const keys = PB.reorderKeys(Array.from(S.models.keys()), fromKey, toKey);
  const next = new Map();
  for (const key of keys) next.set(key, S.models.get(key));
  S.models = next;
  renderTabs();
  persistSoon();
  sessionSoon();
}

function renderTabs() {
  const host = $('tabs');
  host.replaceChildren();
  for (const entry of S.models.values()) {
    const tab = el('div', 'tab' + (entry.key === S.current ? ' active' : '') + (entry.dirty ? ' dirty' : ''));
    tab.tabIndex = 0;
    tab.title = entry.virtual ? entry.label : entry.path;
    tab.appendChild(entry.virtual ? icon('diff', 'file-badge') : badgeFor(entry.path));
    tab.appendChild(el('span', 'tab-name', entry.virtual ? entry.label : nameOf(entry.path)));
    tab.appendChild(el('span', 'tab-dot'));
    const close = el('button', 'tab-close');
    close.appendChild(icon('close'));
    close.title = 'Close';
    close.setAttribute('aria-label', 'Close ' + (entry.virtual ? entry.label : nameOf(entry.path)));
    close.onclick = (e) => { e.stopPropagation(); closeEntry(entry); };
    tab.appendChild(close);
    tab.draggable = true;
    tab.dataset.key = entry.key;
    tab.ondragstart = (e) => { S.dragKey = entry.key; e.dataTransfer.effectAllowed = 'move'; };
    tab.ondragover = (e) => { e.preventDefault(); tab.classList.add('drop-target'); };
    tab.ondragleave = () => tab.classList.remove('drop-target');
    tab.ondrop = (e) => {
      e.preventDefault();
      tab.classList.remove('drop-target');
      if (S.dragKey && S.dragKey !== entry.key) reorderTabs(S.dragKey, entry.key);
      S.dragKey = null;
    };
    tab.ondragend = () => {
      S.dragKey = null;
      $$('.tab').forEach(t => t.classList.remove('drop-target'));
    };
    tab.onclick = () => activateEntry(entry.key);
    tab.onauxclick = (e) => { if (e.button === 1) { e.preventDefault(); closeEntry(entry); } };
    tab.oncontextmenu = (e) => {
      e.preventDefault();
      bridge().showContextMenu(e.clientX, e.clientY, [
        { label: 'Close', icon: 'close', run: () => closeEntry(entry) },
        { label: 'Close Others', icon: 'close', run: () => closeOthers(entry) },
        { label: 'Close All', icon: 'close', run: () => closeAll() },
        { separator: true },
        { label: 'Copy Path', icon: 'copy', disabled: entry.virtual, run: () => copyText(entry.path) },
        { label: 'Reveal in File Explorer', icon: 'external', disabled: entry.virtual, run: () => api.file.reveal(entry.path).catch((err) => toast(err.message, 'error')) }
      ]);
    };
    entry.tabEl = tab;
    host.appendChild(tab);
    if (entry.key === S.current) setTimeout(() => tab.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 0);
  }
  updateDirtyStatus();
}

function updateTab(entry) {
  if (!entry.tabEl) return;
  entry.tabEl.classList.toggle('active', entry.key === S.current);
  entry.tabEl.classList.toggle('dirty', !!entry.dirty);
  entry.tabEl.title = entry.virtual ? entry.label : entry.path;
  if (entry.virtual) return;
  const name = entry.tabEl.querySelector('.tab-name');
  if (name) name.textContent = nameOf(entry.path) + (entry.deleted ? ' (deleted)' : '');
}

function renderBreadcrumb() {
  const host = $('breadcrumb');
  const entry = currentEntry();
  if (!entry) { setHidden(host, true); host.replaceChildren(); return; }
  setHidden(host, false);
  host.replaceChildren();
  if (entry.virtual) {
    host.appendChild(el('span', 'crumb', entry.label));
    return;
  }
  const rel = relativeToRoot(entry.path);
  const parts = rel.split('/');
  const acc = [];
  parts.forEach((part, index) => {
    if (index) host.appendChild(el('span', 'sep', '›'));
    acc.push(part);
    const target = PB.normalizePath(S.root + '/' + acc.join('/'));
    const crumb = el('span', 'crumb', part);
    crumb.title = 'Reveal in Explorer';
    crumb.onclick = () => revealInExplorer(target);
    host.appendChild(crumb);
  });
}

async function revealInExplorer(path) {
  if (!S.root || !path) return;
  showView('explorer');
  const norm = PB.normalizePath(path).toLowerCase();
  const rootNorm = PB.normalizePath(S.root).toLowerCase();
  if (norm === rootNorm) { S.selectedPath = S.root; renderExplorer(); return; }
  const rel = PB.normalizePath(path).slice(PB.normalizePath(S.root).length + 1);
  const segments = rel.split('/');
  // Expand every ancestor folder, then select the final node.
  let acc = PB.normalizePath(S.root);
  for (let i = 0; i < segments.length - 1; i++) {
    acc = PB.normalizePath(acc + '/' + segments[i]);
    if (!S.expanded.has(acc)) {
      S.expanded.add(acc);
      if (!S.treeCache.has(acc)) {
        try { await loadChildren(acc); } catch { /* skip missing */ }
      }
    }
  }
  S.selectedPath = PB.normalizePath(path);
  renderExplorer();
  const row = $$('#tree .tree-row').find((r) => PB.normalizePath(r.dataset.path || '').toLowerCase() === norm);
  if (row) {
    $$('.tree-row.selected').forEach((n) => n.classList.remove('selected'));
    row.classList.add('selected');
    row.scrollIntoView({ block: 'nearest' });
  }
}

function syncEditorState() {
  const entry = currentEntry();
  if (!S.editor) return;
  S.editor.updateOptions({ readOnly: !!(entry && entry.virtual) });
  if (entry) S.editor.setModel(entry.model);
  else S.editor.setModel(null);
  renderTabs();
  renderBreadcrumb();
  updateStatus();
  syncWelcome();
}

function activateEntry(key) {
  const entry = S.models.get(key);
  if (!entry) return;
  if (S.compare) bridge().exitCompare();
  captureCurrentPosition();
  S.current = key;
  bridge().hideContextMenu();
  S.editor.updateOptions({ readOnly: !!entry.virtual });
  S.editor.setModel(entry.model);
  if (S.editor2) bridge().syncSplitModel();
  if (!entry.virtual) {
    const line = PB.clamp(entry.cursorLine || 1, 1, Math.max(1, entry.model.getLineCount()));
    const column = PB.clamp(entry.cursorColumn || 1, 1, 100000);
    S.editor.setPosition({ lineNumber: line, column: column });
    S.editor.setScrollTop(entry.scrollTop || 0);
  }
  renderTabs();
  renderBreadcrumb();
  updateStatus();
  syncWelcome();
  S.editor.focus();
  persistSoon();
  bridge().refreshOutline();
  sessionSoon();
  scheduleGitGutter(entry);
  wireBlameHover(entry.model.getLanguageId());
  scheduleBlameFetch(entry);
  if (S.inlineBlame) applyInlineBlame(entry);
}

function openVirtual(label, content) {
  const key = 'virtual:' + label + ':' + Date.now();
  const model = monaco.editor.createModel(content, 'plaintext', monaco.Uri.parse('peabox-diff://' + encodeURIComponent(label) + '/' + Date.now()));
  const entry = {
    key, path: null, model, label, dirty: false, deleted: false, virtual: true,
    mtime: 0, saving: false, reloading: false, pendingSave: false
  };
  S.models.set(key, entry);
  activateEntry(key);
}

async function openImagePreview(filePath) {
  const body = el('div', 'binary-preview');
  const img = document.createElement('img');
  img.src = 'file://' + encodeURI(filePath.replace(/\\/g, '/'));
  img.style.maxWidth = '100%';
  img.style.maxHeight = '60vh';
  img.alt = PB.basename(filePath);
  body.appendChild(img);
  body.appendChild(el('div', 'modal-note', PB.basename(filePath)));
  await showModal({ title: 'Image Preview', body, actions: [{ label: 'Close', value: null }] });
}

async function openBinaryPreview(filePath) {
  let size = 0;
  let base64 = '';
  try {
    const res = await api.file.readBinary(filePath);
    size = (res && res.size) || 0;
    base64 = (res && res.base64) || '';
  } catch (err) { toast(err.message, 'error'); return; }
  // Decode base64 to bytes.
  let bytes;
  try { bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)); }
  catch { bytes = new Uint8Array(0); }
  const lines = [];
  const CHUNK = 16;
  for (let off = 0; off < bytes.length; off += CHUNK) {
    const slice = bytes.slice(off, off + CHUNK);
    const hex = Array.from(slice).map((b) => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = Array.from(slice).map((b) => (b >= 32 && b < 127) ? String.fromCharCode(b) : '.').join('');
    lines.push(off.toString(16).padStart(8, '0') + '  ' + hex.padEnd(CHUNK * 3 - 1, ' ') + '  |' + ascii + '|');
  }
  const body = el('div', 'binary-preview');
  const pre = el('pre', 'hex-view');
  pre.textContent = lines.join('\\n') || '(empty file)';
  body.appendChild(pre);
  body.appendChild(el('div', 'modal-note', PB.basename(filePath) + '  (' + PB.formatBytes(size) + ')'));
  await showModal({ title: 'Hex View', body, actions: [{ label: 'Close', value: null }] });
}

async function openFile(filePath, line, column) {
  if (!filePath) return;
  const ext = PB.extname(filePath).toLowerCase();
  const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'bmp']);
  const BINARY_EXTS = new Set(['exe', 'dll', 'bin', 'zip', 'tar', 'gz', '7z', 'rar', 'pdf', 'woff', 'woff2', 'ttf', 'otf', 'mp3', 'mp4', 'wav', 'ogg']);
  if (IMAGE_EXTS.has(ext)) { await openImagePreview(filePath); return; }
  if (BINARY_EXTS.has(ext)) { await openBinaryPreview(filePath); return; }
  let entry = S.models.get(filePath);
  if (!entry) {
    let stat;
    try { stat = await api.file.stat(filePath); } catch { stat = null; }
    const size = stat && (stat.size !== undefined ? stat.size : stat.size);
    const LARGE_FILE = 5 * 1024 * 1024;
    if (stat && size > LARGE_FILE) {
      const answer = await showModal({
        title: 'Large file',
        body: 'This file is ' + PB.formatBytes(size) + '. Opening it in the editor may be slow.',
        actions: [
          { label: 'Cancel', value: null },
          { label: 'Open in viewer', value: 'viewer' },
          { label: 'Open in editor', value: 'open', class: 'primary' }
        ]
      });
      if (answer === null) return;
      if (answer === 'viewer') { await bridge().openLargeFileViewer(filePath, size); return; }
    }
    try {
      const res = await api.file.read(filePath);
      const model = monaco.editor.createModel(res.content, PB.normalizeLanguage(filePath), monaco.Uri.file(filePath));
      entry = {
        key: filePath, path: filePath, model, dirty: false, deleted: false, virtual: false,
        mtime: res.mtimeMs !== undefined ? res.mtimeMs : res.mtime, size: res.size,
        cursorLine: 1, cursorColumn: 1, scrollTop: 0,
        saving: false, reloading: false, pendingSave: false,
        recoveryTimer: null, autosaveTimer: null
      };
      S.models.set(filePath, entry);
      bindModel(entry);
      applyBreakpointDecorations(entry);
      api.file.watchStart(filePath).catch(() => {});
    } catch (err) {
      toast('Could not open ' + nameOf(filePath) + ': ' + err.message, 'error', 6000);
      return;
    }
  }
  activateEntry(entry.key);
  if (line) {
    const pos = { lineNumber: PB.clamp(line, 1, Math.max(1, entry.model.getLineCount())), column: PB.clamp(column || 1, 1, 100000) };
    entry.cursorLine = pos.lineNumber;
    entry.cursorColumn = pos.column;
    S.editor.setPosition(pos);
    S.editor.revealPositionInCenter(pos);
  } else if (entry.scrollTop) {
    S.editor.setScrollTop(entry.scrollTop);
  }
  if (!S.navNavigating) pushNav(filePath, entry.cursorLine, entry.cursorColumn);
  S.editor.focus();
}

function bindModel(entry) {
  entry.model.onDidChangeContent(() => {
    if (entry.reloading || entry.virtual) return;
    if (!entry.dirty) {
      entry.dirty = true;
      updateTab(entry);
      updateDirtyStatus();
    }
    const s = settings();
    if (s.autoSave) {
      clearTimeout(entry.autosaveTimer);
      entry.autosaveTimer = setTimeout(() => saveFile(entry), s.autoSaveDelay);
    }
    clearTimeout(entry.recoveryTimer);
    entry.recoveryTimer = setTimeout(() => {
      if (!entry.dirty || entry.virtual) return;
      api.recovery.save({ file: entry.path, content: entry.model.getValue() }).catch(() => {});
    }, 650);
    scheduleGitGutter(entry);
  });
}

async function detectSaveConflict(entry) {
  if (!entry || !entry.path) return 0;
  let st;
  try { st = await api.file.stat(entry.path); } catch { return 0; }
  if (!st || !st.exists) return 0;
  const actual = st.mtimeMs !== undefined ? st.mtimeMs : st.mtime;
  if (!entry.mtime || !actual) return 0;
  if (Math.abs(actual - entry.mtime) < 1.5) return 0;
  if (entry.ignoredMtime && Math.abs(actual - entry.ignoredMtime) < 1.5) return 0;
  return actual;
}

async function saveFile(entry, options) {
  options = options || {};
  entry = entry || currentEntry();
  if (!entry || entry.virtual) return true;
  if (entry.saving) { entry.pendingSave = true; return false; }
  clearTimeout(entry.autosaveTimer);

  if (!options.force) {
    const conflict = await detectSaveConflict(entry);
    if (conflict) {
      const answer = await modalChoice(
        'File changed on disk',
        '"' + nameOf(entry.path) + '" was modified outside PeaBox. Overwrite the external changes?',
        [
          { label: 'Cancel', value: null },
          { label: 'Reload from Disk', value: 'reload' },
          { label: 'Overwrite', value: 'overwrite', class: 'primary' }
        ]
      );
      if (answer === 'reload') {
        try { await bridge().reloadEntry(entry); } catch (err) { toast(err.message, 'error'); }
        return false;
      }
      if (answer !== 'overwrite') return false;
      entry.ignoredMtime = conflict;
    }
  }

  entry.saving = true;
  const version = entry.model.getVersionId();
  const s = settings();
  let profileFormatted = false;
  if (s.profileFormatOnSave && currentEntry() === entry && !entry.virtual) {
    const ids = String(s.profileFormatOnSaveIds || '')
      .split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const profile = PB.profileForLanguage(entry.model.getLanguageId()) || PB.profileForLanguage(entry.path);
    if (profile && profile.formatter && (!ids.length || ids.includes(profile.id))) {
      try {
        const res = await api.format.text({
          profileId: profile.id,
          file: entry.path,
          cwd: S.root || undefined,
          text: entry.model.getValue()
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Formatter failed.');
        entry.reloading = true;
        entry.model.executeEdits('peabox-profile-formatter', [{
          range: entry.model.getFullModelRange(),
          text: res.text,
          forceMoveMarkers: true
        }]);
        entry.reloading = false;
        profileFormatted = true;
      } catch (err) {
        toast('Formatter failed for ' + profile.label + ': ' + err.message, 'error', 5000);
      }
    }
  }
  if (!profileFormatted && s.formatOnSave && currentEntry() === entry && !entry.virtual) {
    const langs = String(s.formatOnSaveLanguages || '')
      .split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const langId = String(entry.model.getLanguageId() || '').toLowerCase();
    if (!langs.length || langs.includes(langId)) {
      try { bridge().editorAction('editor.action.formatDocument'); } catch { /* formatter unavailable */ }
    }
  }
  try {
    const res = await api.file.write(entry.path, entry.model.getValue());
    entry.mtime = res.mtimeMs !== undefined ? res.mtimeMs : res.mtime;
    entry.ignoredMtime = null;
    entry.deleted = false;
    if (entry.model.getVersionId() === version) entry.dirty = false;
    await api.recovery.clear(entry.path).catch(() => {});
    updateTab(entry);
    updateDirtyStatus();
    persistSoon();
    sessionSoon();
    maybeRefreshGit();
    if (entry.model.getVersionId() !== version) {
      const s = settings();
      if (s.autoSave) setTimeout(() => saveFile(entry), s.autoSaveDelay);
    }
    return true;
  } catch (err) {
    toast('Save failed: ' + err.message, 'error', 7000);
    return false;
  } finally {
    entry.saving = false;
    if (entry.pendingSave) {
      entry.pendingSave = false;
      if (entry.dirty) setTimeout(() => saveFile(entry), 30);
    }
  }
}

async function saveAll() {
  const dirty = Array.from(S.models.values()).filter((e) => e.dirty && !e.virtual);
  let failures = 0;
  for (const entry of dirty) {
    const ok = await saveFile(entry);
    if (!ok && entry.dirty) failures++;
  }
  if (!failures && dirty.length) toast('Saved ' + dirty.length + ' file' + (dirty.length === 1 ? '' : 's'), 'success', 1600);
  else if (failures) toast(failures + ' file(s) could not be saved.', 'error', 6000);
  return failures === 0;
}

async function closeEntry(entry, force) {
  if (!entry) return false;
  if (entry.saving) { toast('Wait for the save to finish.', 'warn', 2200); return false; }
  if (entry.dirty && !force) {
    const answer = await modalChoice(
      'Unsaved changes',
      '"' + (entry.virtual ? entry.label : nameOf(entry.path)) + '" has unsaved changes.',
      [{ label: 'Cancel', value: null }, { label: "Don't Save", value: 'discard' }, { label: 'Save', value: 'save', class: 'primary' }]
    );
    if (!answer) return false;
    if (answer === 'save') {
      const ok = await saveFile(entry);
      if (!ok || entry.dirty) return false;
    } else if (answer === 'discard' && !entry.virtual) {
      await api.recovery.clear(entry.path).catch(() => {});
    }
  }
  clearTimeout(entry.recoveryTimer);
  clearTimeout(entry.autosaveTimer);
  if (!entry.virtual) {
    api.file.watchStop(entry.path).catch(() => {});
    S.recentlyClosed = S.recentlyClosed.filter((p) => p !== entry.path);
    S.recentlyClosed.push(entry.path);
    if (S.recentlyClosed.length > 12) S.recentlyClosed.shift();
  }
  if (S.editor2 && S.current2 === entry.key) { try { S.editor2.setModel(null); } catch { /* ignore */ } S.current2 = null; }
  try { entry.model.dispose(); } catch { /* ignore */ }
  S.models.delete(entry.key);
  if (S.current === entry.key) {
    const keys = Array.from(S.models.keys());
    S.current = keys.length ? keys[keys.length - 1] : null;
    const next = currentEntry();
    if (next) S.editor.setModel(next.model);
    else S.editor.setModel(null);
  }
  if (S.editor2) bridge().syncSplitModel();
  syncEditorState();
  persistSoon();
  return true;
}

async function closeOthers(keep) {
  for (const entry of Array.from(S.models.values())) {
    if (entry.key === keep.key) continue;
    if (entry.dirty) {
      const ok = await closeEntry(entry);
      if (!ok) continue;
    } else {
      await closeEntry(entry, true);
    }
  }
  activateEntry(keep.key);
}

async function closeAll() {
  for (const entry of Array.from(S.models.values())) {
    if (entry.dirty) {
      const ok = await closeEntry(entry);
      if (!ok) continue;
    } else {
      await closeEntry(entry, true);
    }
  }
  syncEditorState();
}


  ns.tabs = {
    reorderTabs, renderTabs, updateTab, renderBreadcrumb, revealInExplorer,
    syncEditorState, activateEntry, openVirtual, openImagePreview,
    openBinaryPreview, openFile, bindModel, detectSaveConflict, saveFile,
    saveAll, closeEntry, closeOthers, closeAll
  };
})(window);
