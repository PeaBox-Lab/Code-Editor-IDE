'use strict';

/* Workspace-local team policy. The renderer only reads this declarative file;
   it cannot choose a destination, write it, or reach outside an authorized
   workspace root. Enforcement happens in renderer actions that already require
   a user gesture, and an absent policy keeps the default local-first behavior. */

const POLICY_CHANNELS = Object.freeze(['policy:load']);

function registerTeamPolicyIpc(deps) {
  const { ipcMain, fs, path, PB, assertWorkspaceDir, isInside } = deps;
  const MAX_BYTES = PB.MAX_TEAM_POLICY_BYTES || 64 * 1024;

  function policyTarget(root) {
    const authorized = assertWorkspaceDir(root);
    const target = path.join(authorized, PB.TEAM_POLICY_FILE);
    if (!isInside(authorized, target)) throw new Error('Invalid team policy path.');
    return { root: authorized, target, file: PB.TEAM_POLICY_FILE.replace(/\\/g, '/') };
  }

  function load(payload) {
    const { target, file } = policyTarget(payload && payload.root);
    const result = { configured: false, policy: null, violations: [], error: '', file };
    try {
      if (!fs.existsSync(target)) return result;
      result.configured = true;
      const stat = fs.statSync(target);
      if (!stat.isFile()) {
        result.violations.push('Team policy is not a regular file.');
        return result;
      }
      if (stat.size > MAX_BYTES) {
        result.violations.push('Team policy exceeds ' + Math.floor(MAX_BYTES / 1024) + ' KB.');
        return result;
      }
      const parsed = PB.parseTeamPolicy(fs.readFileSync(target, 'utf8'));
      result.policy = parsed.policy;
      result.violations = parsed.violations || [];
      result.error = parsed.error || '';
      return result;
    } catch (err) {
      result.violations.push(String(err && err.message || err).slice(0, 200));
      return result;
    }
  }

  ipcMain.handle('policy:load', (_, payload) => load(payload));

  return { channels: POLICY_CHANNELS.slice(), load };
}

module.exports = {
  POLICY_CHANNELS,
  registerTeamPolicyIpc
};
