'use strict';

/* Phase 2 reviewable agent. A plan never writes. Proposals are unified diffs
   kept in memory and under userData; only an explicit apply writes, through
   the same atomic path used for human edits. Revert restores the checkpoint. */

const AGENT_CHANNELS = Object.freeze([
  'agent:plan', 'agent:propose', 'agent:apply', 'agent:reject',
  'agent:list', 'agent:revert'
]);

function registerAgentIpc(deps) {
  const { ipcMain, fs, fsp, path, PB, writeFileAtomic, userDir, registeredRoot, assertAllowed, send } = deps;
  const file = () => path.join(userDir(), 'agent-checkpoints.json');

  function sanitize(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const checkpoints = Array.isArray(src.checkpoints) ? src.checkpoints.slice(0, 50).map((cp) => {
      if (!cp || typeof cp !== 'object') return null;
      const files = Array.isArray(cp.files) ? cp.files.slice(0, 20).map((f) => {
        if (!f || typeof f !== 'object') return null;
        const before = String(f.before || '').slice(0, 2 * 1024 * 1024);
        const after = String(f.after || '').slice(0, 2 * 1024 * 1024);
        return {
          path: String(f.path || ''), before, after,
          diff: String(f.diff || '').slice(0, 4 * 1024 * 1024),
          applied: !!f.applied, rejected: !!f.rejected, reverted: !!f.reverted
        };
      }).filter((f) => f.path) : [];
      return {
        id: String(cp.id || ''), root: String(cp.root || ''), goal: String(cp.goal || '').slice(0, 4000),
        createdAt: String(cp.createdAt || ''), files
      };
    }).filter((cp) => cp.id) : [];
    return { checkpoints };
  }

  function read() {
    try { return sanitize(JSON.parse(fs.readFileSync(file(), 'utf8'))); }
    catch { return sanitize(null); }
  }

  let state = read();
  const byId = () => new Map(state.checkpoints.map((cp) => [cp.id, cp]));

  function write() {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    writeFileAtomic.sync(file(), JSON.stringify(state, null, 2), { encoding: 'utf8', fsync: true });
  }

  function summary(cp) {
    return {
      id: cp.id, root: cp.root, goal: cp.goal, createdAt: cp.createdAt,
      files: cp.files.map((f) => ({
        path: f.path, diff: f.diff, applied: f.applied, rejected: f.rejected, reverted: f.reverted
      }))
    };
  }

  function get(id) {
    const cp = byId().get(String(id || ''));
    if (!cp) throw new Error('Checkpoint not found.');
    return cp;
  }

  ipcMain.handle('agent:plan', async (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    const root = registeredRoot(src.root);
    const goal = String(src.goal || '').trim();
    if (!goal) throw new Error('Describe the change you want first.');
    let entries = [];
    try {
      entries = (await fsp.readdir(root, { withFileTypes: true }))
        .filter((e) => e.isFile() && !/^\./.test(e.name))
        .slice(0, 20).map((e) => e.name);
    } catch { /* workspace may be empty */ }
    return {
      ok: true, root, goal,
      steps: [
        { title: 'Inspect workspace', detail: entries.join(', ') || 'No top-level files yet.' },
        { title: 'Propose unified diff', detail: 'Review every file before anything is written.' },
        { title: 'Apply with checkpoint', detail: 'Writes use the atomic save path and can be reverted.' }
      ]
    };
  });

  ipcMain.handle('agent:propose', (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    const root = registeredRoot(src.root);
    const goal = String(src.goal || '').trim() || 'Agent change';
    const changes = Array.isArray(src.changes) ? src.changes.slice(0, 20) : [];
    if (!changes.length) throw new Error('No file changes were proposed.');
    const files = [];
    for (const change of changes) {
      if (!change || typeof change !== 'object') continue;
      const target = assertAllowed(change.path, true);
      if (!PB.isSubPath(root, target) && PB.normalizePath(target) !== PB.normalizePath(root)) {
        throw new Error('Changes must stay inside the open folder.');
      }
      const after = String(change.after == null ? '' : change.after).slice(0, 2 * 1024 * 1024);
      let before = '';
      try { before = readText(target, 2 * 1024 * 1024); } catch { /* new file */ }
      if (before === after) continue;
      files.push({
        path: PB.normalizePath(path.relative(root, target)),
        before, after,
        diff: PB.unifiedDiff(path.relative(root, target), before, after),
        applied: false, rejected: false, reverted: false
      });
    }
    if (!files.length) throw new Error('Proposed changes match the files on disk.');
    const cp = {
      id: 'agent-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      root, goal, createdAt: new Date().toISOString(), files
    };
    state.checkpoints.unshift(cp);
    state.checkpoints = state.checkpoints.slice(0, 50);
    write();
    return summary(cp);
  });

  function readText(file, maxBytes) {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error('File is too large.');
    return fs.readFileSync(file, 'utf8');
  }

  function writeText(file, content) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomic.sync(file, content, { encoding: 'utf8', fsync: true });
  }

  ipcMain.handle('agent:apply', (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    const cp = get(src.id);
    const wanted = Array.isArray(src.paths) && src.paths.length
      ? new Set(src.paths.map((p) => PB.normalizePath(p))) : null;
    const applied = [];
    for (const item of cp.files) {
      if (item.applied || item.rejected || (wanted && !wanted.has(item.path))) continue;
      const target = assertAllowed(path.join(cp.root, item.path), true);
      writeText(target, item.after);
      item.applied = true;
      applied.push(item.path);
    }
    write();
    if (applied.length) send('agent:changed', { id: cp.id, root: cp.root, paths: applied });
    return { ok: true, id: cp.id, applied };
  });

  ipcMain.handle('agent:reject', (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    const cp = get(src.id);
    const wanted = Array.isArray(src.paths) && src.paths.length
      ? new Set(src.paths.map((p) => PB.normalizePath(p))) : null;
    let count = 0;
    for (const item of cp.files) {
      if (item.applied || item.rejected || (wanted && !wanted.has(item.path))) continue;
      item.rejected = true;
      count++;
    }
    write();
    return { ok: true, id: cp.id, rejected: count };
  });

  ipcMain.handle('agent:list', () => ({
    checkpoints: state.checkpoints.map(summary)
  }));

  ipcMain.handle('agent:revert', (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    const cp = get(src.id);
    const reverted = [];
    for (const item of cp.files) {
      if (!item.applied || item.reverted) continue;
      const target = assertAllowed(path.join(cp.root, item.path), true);
      writeText(target, item.before);
      item.reverted = true;
      reverted.push(item.path);
    }
    write();
    if (reverted.length) send('agent:changed', { id: cp.id, root: cp.root, paths: reverted });
    return { ok: true, id: cp.id, reverted };
  });

  return { channels: AGENT_CHANNELS.slice() };
}

module.exports = { channels: AGENT_CHANNELS.slice(), AGENT_CHANNELS, registerAgentIpc };
