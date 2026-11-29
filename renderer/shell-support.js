'use strict';

/* PeaBox renderer shell support. Loaded as a classic script before the boot
   entry. Context menu, disk-change reconciliation, close prompts and status
   helpers are consumed through the validated boot-entry host bridge. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const api = win.api;
  const { $, el, icon, toast } = ns.dom;
  const { S, currentEntry, nameOf } = ns.context;
  const { modalChoice } = ns.modal;
  const { persistNow, sessionNow } = ns.core;
  const { updateDirtyStatus, updateEol } = ns.workspace;
  const { updateTab, saveAll } = ns.tabs;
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


  ns.shellSupport = {
    hideContextMenu, showContextMenu, reloadEntry, showConflict, onFileChanged,
    checkExternalChangesOnFocus, updateEncodingStatus, handleCloseRequest
  };
})(window);
