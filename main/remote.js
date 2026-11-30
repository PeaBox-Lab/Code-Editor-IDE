'use strict';

const REMOTE_CHANNELS = Object.freeze(['remote:list']);

function registerRemoteIpc(deps) {
  const { ipcMain, fs, path, PB, assertWorkspaceDir } = deps;

  function load(root) {
    const result = { configured: false, policy: null, remotes: [], violations: [], error: '', file: PB.remoteWorkspaceFile() };
    if (!root) return result;
    const authorized = assertWorkspaceDir(root);
    const target = path.join(authorized, PB.remoteWorkspaceFile());
    try {
      if (!fs.existsSync(target)) return result;
      result.configured = true;
      const st = fs.statSync(target);
      if (!st.isFile()) { result.violations.push('Remote workspace must be a regular file.'); return result; }
      if (st.size > PB.REMOTE_WORKSPACE_LIMIT_BYTES) {
        result.violations.push('Remote workspace exceeds ' + Math.floor(PB.REMOTE_WORKSPACE_LIMIT_BYTES / 1024) + ' KB.');
        return result;
      }
      const parsed = PB.parseRemoteWorkspace(fs.readFileSync(target, 'utf8'));
      if (parsed.policy) result.remotes = parsed.policy.remotes;
      result.violations = parsed.violations || [];
      result.error = parsed.error || '';
      return result;
    } catch (err) {
      result.violations.push(String(err && err.message || err).slice(0, 200));
      return result;
    }
  }

  ipcMain.handle('remote:list', (_, payload) => load(payload && payload.root));

  return { channels: REMOTE_CHANNELS.slice(), load };
}

module.exports = {
  REMOTE_CHANNELS,
  registerRemoteIpc
};