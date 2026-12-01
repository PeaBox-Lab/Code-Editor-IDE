'use strict';

/* Offline pairing relay module. The renderer registers a local pairing
   descriptor through `.peabox/pairing.json` (workspace-local). The relay
   reports peers and pairing state — no listening socket, no daemon, no
   outbound network from this module beyond the existing terminal flow. */

const PAIRING_CHANNELS = Object.freeze(['pairing:status', 'pairing:list']);

function registerPairingRelayIpc(deps) {
  const { ipcMain, fs, path, PB, assertWorkspaceDir } = deps;

  function load(root) {
    const result = { configured: false, pairingId: '', peers: [], violations: [], error: '', file: PB.pairingFile() };
    if (!root) return result;
    const authorized = assertWorkspaceDir(root);
    const target = path.join(authorized, PB.pairingFile());
    try {
      if (!fs.existsSync(target)) return result;
      result.configured = true;
      const st = fs.statSync(target);
      if (!st.isFile()) { result.violations.push('Pairing descriptor must be a regular file.'); return result; }
      if (st.size > PB.PAIRING_LIMIT_BYTES) {
        result.violations.push('Pairing descriptor exceeds ' + Math.floor(PB.PAIRING_LIMIT_BYTES / 1024) + ' KB.');
        return result;
      }
      const parsed = PB.parsePairing(fs.readFileSync(target, 'utf8'));
      if (parsed.pairing) {
        result.pairingId = parsed.pairing.pairingId || '';
        result.peers = parsed.pairing.peers || [];
      }
      result.violations = parsed.violations || [];
      result.error = parsed.error || '';
      return result;
    } catch (err) {
      result.violations.push(String(err && err.message || err).slice(0, 200));
      return result;
    }
  }

  ipcMain.handle('pairing:status', (_, payload) => load(payload && payload.root));
  ipcMain.handle('pairing:list', (_, payload) => load(payload && payload.root));

  return { channels: PAIRING_CHANNELS.slice(), load };
}

module.exports = {
  PAIRING_CHANNELS,
  registerPairingRelayIpc
};
