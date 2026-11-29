'use strict';

/* PeaBox renderer explorer tree and file-entry actions. Loaded as a classic
   script before the boot entry. File open/save/close and context-menu
   callbacks are resolved through PeaBoxRenderer.host. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const { $, $$, el, icon, badgeFor, toast } = dom;
  const context = ns.context;
  const { S } = context;
  const { relativeToRoot, samePath } = ns.paths;
  const { gitCodeFor, maybeRefreshGit } = ns.git;
  const { modalChoice, modalInput } = ns.modal;
  const { removeRoot } = ns.workspace;
  const bridge = () => ns.host || {};
/* ---------------- explorer ---------------- */

function renderExplorer() {
  const host = $('tree');
  host.replaceChildren();
  if (!S.roots || !S.roots.length) { host.textContent = S.root ? 'This folder is empty.' : 'Open a folder to begin.'; host.classList.toggle('empty', true); return; }
  host.classList.toggle('empty', false);
  for (const root of S.roots) {
    const header = el('div', 'tree-root-header');
    header.appendChild(el('span', 'root-name', PB.basename(root)));
    header.title = root;
    if (!samePath(root, S.root)) {
      const remove = el('button', 'mini-btn root-remove', '');
      remove.appendChild(icon('close'));
      remove.title = 'Remove ' + PB.basename(root) + ' from workspace';
      remove.setAttribute('aria-label', remove.title);
      remove.onclick = (e) => { e.stopPropagation(); removeRoot(root); };
      header.appendChild(remove);
    }
    host.appendChild(header);
    const kids = S.treeCache.get(root);
    const childHost = el('div', 'tree-children');
    host.appendChild(childHost);
    if (kids) {
      appendNodes(kids, childHost, 0, root);
    } else {
      childHost.classList.add('loading');
      childHost.textContent = 'Loading…';
      loadChildren(root).then(() => renderExplorer());
    }
  }
}

function appendNodes(nodes, host, depth) {
  for (const node of nodes) {
    const row = createTreeRow(node, depth);
    host.appendChild(row);
    if (node.dir && S.expanded.has(node.path)) {
      const kids = S.treeCache.get(node.path);
      const childHost = el('div', 'tree-children');
      host.appendChild(childHost);
      if (kids) appendNodes(kids, childHost, depth + 1);
      else {
        childHost.classList.add('loading');
        childHost.textContent = 'Loading…';
        loadChildren(node.path).then(() => renderExplorer());
      }
    }
  }
}

function createTreeRow(node, depth) {
  const row = el('div', 'tree-row ' + (node.dir ? 'dir' : 'file'));
  row.style.setProperty('--depth', depth);
  row.dataset.path = node.path;
  row.tabIndex = 0;
  row.setAttribute('role', 'treeitem');
  row.setAttribute('aria-level', String(depth + 1));
  row.classList.toggle('selected', S.selectedPath === node.path);
  row.title = node.path;

  if (node.dir) {
    const open = S.expanded.has(node.path);
    row.setAttribute('aria-expanded', String(open));
    row.appendChild(icon(open ? 'chevron-down' : 'chevron-right', 'icon chevron'));
    row.appendChild(icon(open ? 'folder-open' : 'folder', 'icon folder-icon'));
  } else {
    row.appendChild(el('span', 'spacer'));
    row.appendChild(badgeFor(node.path));
  }
  row.appendChild(el('span', 'tree-name', node.name));
  if (!node.dir) {
    const code = gitCodeFor(node.path);
    if (code) row.appendChild(el('span', 'tree-git git-' + code, code));
  }

  row.onclick = (e) => {
    e.stopPropagation();
    S.selectedPath = node.path;
    $$('.tree-row.selected').forEach((n) => n.classList.remove('selected'));
    row.classList.add('selected');
    if (node.dir) toggleFolder(node);
    else bridge().openFile(node.path);
  };

  row.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (node.dir) toggleFolder(node); else bridge().openFile(node.path);
    } else if (e.key === 'ArrowRight' && node.dir && !S.expanded.has(node.path)) {
      e.preventDefault(); toggleFolder(node);
    } else if (e.key === 'ArrowLeft' && node.dir && S.expanded.has(node.path)) {
      e.preventDefault(); toggleFolder(node);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const rows = $$('.tree-row', $('tree'));
      const index = rows.indexOf(row);
      const next = rows[index + (e.key === 'ArrowDown' ? 1 : -1)];
      if (next) next.focus();
    }
  };

  row.oncontextmenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    S.selectedPath = node.path;
    $$('.tree-row.selected').forEach((n) => n.classList.remove('selected'));
    row.classList.add('selected');
    showTreeMenu(e.clientX, e.clientY, node);
  };

  return row;
}

async function loadChildren(dir) {
  try {
    const kids = await api.workspace.children(dir);
    S.treeCache.set(dir, kids);
    return kids;
  } catch (err) {
    S.expanded.delete(dir);
    toast('Could not read folder: ' + err.message, 'error');
    return [];
  }
}

async function toggleFolder(node) {
  if (S.expanded.has(node.path)) {
    S.expanded.delete(node.path);
    renderExplorer();
    return;
  }
  S.expanded.add(node.path);
  if (!S.treeCache.has(node.path)) await loadChildren(node.path);
  renderExplorer();
}

async function refreshExplorer() {
  if (!S.root) return;
  const expanded = Array.from(S.expanded);
  try {
    const tree = await api.workspace.refresh(S.root);
    S.rootChildren = tree.children || [];
    S.treeCache.clear();
    for (const dir of expanded) {
      try { S.treeCache.set(dir, await api.workspace.children(dir)); } catch { S.expanded.delete(dir); }
    }
    renderExplorer();
    S.fileIndex = null;
    S.fileIndexRoot = null;
  } catch (err) { toast('Refresh failed: ' + err.message, 'error'); }
}

function targetDir() {
  if (!S.selectedPath) return S.root;
  if (S.selectedPath === S.root) return S.root;
  const node = findNode(S.selectedPath);
  if (node && node.dir) return node.path;
  return PB.dirname(S.selectedPath);
}

function findNode(target, nodes) {
  nodes = nodes || S.rootChildren;
  for (const node of nodes) {
    if (node.path === target) return node;
    if (node.dir) {
      const kids = S.treeCache.get(node.path);
      if (kids) {
        const hit = findNode(target, kids);
        if (hit) return hit;
      }
    }
  }
  return null;
}

function showTreeMenu(x, y, node) {
  const items = [];
  if (!node.dir) items.push({ label: 'Open', icon: 'file', run: () => bridge().openFile(node.path) });
  items.push(
    { label: 'New File…', icon: 'file-plus', run: () => createFileFlow(node.dir ? node.path : PB.dirname(node.path)) },
    { label: 'New Folder…', icon: 'folder-plus', run: () => createFolderFlow(node.dir ? node.path : PB.dirname(node.path)) },
    { separator: true },
    { label: 'Rename…', icon: 'edit', run: () => renameNode(node) },
    { label: 'Delete', icon: 'trash', danger: true, run: () => deleteNode(node) },
    { separator: true },
    { label: 'Copy Path', icon: 'copy', run: () => copyText(node.path) },
    { label: 'Copy Relative Path', icon: 'copy', run: () => copyText(relativeToRoot(node.path)) },
    { label: 'Reveal in File Explorer', icon: 'external', run: () => api.file.reveal(node.path).catch((e) => toast(e.message, 'error')) }
  );
  bridge().showContextMenu(x, y, items);
}

async function copyText(text) {
  try { await api.app.copy(text); toast('Copied to clipboard', 'success', 1400); }
  catch (err) { toast(err.message, 'error'); }
}

async function createFileFlow(dir) {
  if (!S.root) return fileNewFlow();
  dir = dir || targetDir();
  const rel = relativeToRoot(dir);
  const name = await modalInput('New File', 'File name', '', 'Create', 'Created in ' + rel);
  if (!name) return;
  const check = PB.validateEntryName(name);
  if (!check.ok) { toast(check.error, 'error'); return; }
  try {
    const file = await api.workspace.createFile({ dir, name });
    await refreshExplorer();
    await bridge().openFile(file);
    maybeRefreshGit();
  } catch (err) { toast(err.message, 'error'); }
}

async function createFolderFlow(dir) {
  if (!S.root) { toast('Open a folder first.', 'warn'); return; }
  dir = dir || targetDir();
  const rel = relativeToRoot(dir);
  const name = await modalInput('New Folder', 'Folder name', '', 'Create', 'Created in ' + rel);
  if (!name) return;
  const check = PB.validateEntryName(name);
  if (!check.ok) { toast(check.error, 'error'); return; }
  try {
    await api.workspace.createFolder({ dir, name });
    await refreshExplorer();
    maybeRefreshGit();
  } catch (err) { toast(err.message, 'error'); }
}

async function fileNewFlow() {
  try {
    const file = await api.file.newFile(S.root);
    if (!file) return;
    await bridge().openFile(file);
    if (S.root && PB.isSubPath(S.root, file)) await refreshExplorer();
  } catch (err) { toast(err.message, 'error'); }
}

async function openFilesFlow() {
  try {
    const files = await api.file.openDialog();
    if (!files || !files.length) return;
    for (const file of files) await bridge().openFile(file);
  } catch (err) { toast(err.message, 'error'); }
}

async function renameNode(node) {
  if (!node) return;
  const name = await modalInput('Rename', 'New name', node.name, 'Rename', node.path);
  if (!name || name === node.name) return;
  const check = PB.validateEntryName(name);
  if (!check.ok) { toast(check.error, 'error'); return; }
  if (node.dir) {
    const prefix = PB.normalizePath(node.path).toLowerCase() + '/';
    const hasOpen = Array.from(S.models.values()).some((e) => e.path && PB.normalizePath(e.path).toLowerCase().indexOf(prefix) === 0);
    if (hasOpen) { toast('Close files inside this folder before renaming it.', 'warn', 5000); return; }
  }
  const entry = S.models.get(node.path);
  if (entry && entry.dirty) {
    const saved = await bridge().saveFile(entry);
    if (!saved || entry.dirty) return;
  }
  try {
    const newPath = await api.file.rename(node.path, name);
    if (entry) {
      await bridge().closeEntry(entry, true);
      await bridge().openFile(newPath);
    }
    S.selectedPath = newPath;
    await refreshExplorer();
    maybeRefreshGit();
    toast('Renamed to ' + name, 'success', 1600);
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteNode(node) {
  if (!node) return;
  if (node.dir) {
    const prefix = PB.normalizePath(node.path).toLowerCase() + '/';
    const hasOpen = Array.from(S.models.values()).some((e) => e.path && (PB.normalizePath(e.path).toLowerCase() === PB.normalizePath(node.path).toLowerCase() || PB.normalizePath(e.path).toLowerCase().indexOf(prefix) === 0));
    if (hasOpen) { toast('Close files inside this folder before deleting it.', 'warn', 5000); return; }
  }
  const answer = await modalChoice(
    'Delete ' + (node.dir ? 'folder' : 'file') + '?',
    'Permanently delete "' + node.name + '"? This cannot be undone.',
    [{ label: 'Cancel', value: null }, { label: 'Delete', value: 'delete', class: 'danger' }]
  );
  if (answer !== 'delete') return;
  const entry = S.models.get(node.path);
  if (entry) await bridge().closeEntry(entry, true);
  try {
    await api.file.remove(node.path);
    if (S.root && PB.normalizePath(S.selectedPath || '').toLowerCase().indexOf(PB.normalizePath(node.path).toLowerCase()) === 0) S.selectedPath = null;
    await refreshExplorer();
    maybeRefreshGit();
    toast('Deleted ' + node.name, 'success', 1800);
  } catch (err) { toast(err.message, 'error'); }
}


  ns.explorer = {
    renderExplorer, appendNodes, createTreeRow, loadChildren, toggleFolder,
    refreshExplorer, targetDir, findNode, showTreeMenu, copyText,
    createFileFlow, createFolderFlow, fileNewFlow, openFilesFlow,
    renameNode, deleteNode
  };
})(window);
