'use strict';

/* Installs or updates a declarative kit from a JSON file chosen in a native
   dialog. The renderer supplies only the authorized workspace root; main reads
   and revalidates the manifest and writes one confined file. */

const crypto = require('crypto');

const KIT_INSTALL_CHANNEL = 'kit:installFile';
const MAX_MANIFEST_BYTES = 1024 * 1024;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function registerKitInstallIpc(deps) {
  const {
    ipcMain, dialog, app, fs: io, path: paths, PB: shared,
    writeFileAtomic, getWindow, assertWorkspaceDir, isInside, addAllowed,
    kitsDir, manifestName
  } = deps;
  const hashing = deps.crypto || crypto;

  const sameHash = (left, right) => {
    if (!SHA256_PATTERN.test(left) || !SHA256_PATTERN.test(right)) return false;
    if (typeof hashing.timingSafeEqual !== 'function' || typeof Buffer === 'undefined') {
      return left === right;
    }
    try {
      return hashing.timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
    } catch (err) {
      return false;
    }
  };

  ipcMain.handle('kit:installFile', async (_, payload) => {
    const request = payload && typeof payload === 'object' ? payload : {};
    let root;
    try { root = assertWorkspaceDir(request.root); }
    catch (err) {
      return { ok: false, error: String(err && err.message || err).slice(0, 300) };
    }

    const choice = await dialog.showOpenDialog(getWindow(), {
      title: 'Install PeaBox Kit',
      defaultPath: app.getPath('documents'),
      filters: [{ name: 'PeaBox Kit', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (choice.canceled || !choice.filePaths || !choice.filePaths[0]) {
      return { ok: false, canceled: true };
    }

    const source = paths.resolve(choice.filePaths[0]);
    if (paths.extname(source).toLowerCase() !== '.json') {
      return { ok: false, error: 'Choose a .json kit manifest.' };
    }
    let text;
    try {
      const stat = io.statSync(source);
      if (!stat.isFile() || stat.size > MAX_MANIFEST_BYTES) {
        return { ok: false, error: 'Kit manifest is too large.' };
      }
      text = io.readFileSync(source, 'utf8');
    } catch (err) {
      return { ok: false, error: 'Could not read the selected kit manifest.' };
    }

    const parsed = shared.parseKitManifest(text);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const kit = parsed.kit;
    const expectedId = typeof request.expectedId === 'string' ? request.expectedId.trim() : '';
    if (expectedId && expectedId !== kit.id) {
      return { ok: false, error: 'That manifest is for a different kit.' };
    }
    const expectedSha256 = typeof request.expectedSha256 === 'string'
      ? request.expectedSha256.trim().toLowerCase() : '';
    if (expectedSha256 && !SHA256_PATTERN.test(expectedSha256)) {
      return { ok: false, error: 'Invalid catalog hash.' };
    }

    const canonical = shared.serializeKitManifest(Object.assign({ schema: 1 }, kit));
    if (!canonical) return { ok: false, error: 'Invalid kit manifest.' };
    if (expectedSha256) {
      const actual = hashing.createHash('sha256').update(canonical, 'utf8').digest('hex');
      if (!sameHash(actual, expectedSha256)) {
        return { ok: false, error: 'Manifest hash does not match the curated catalog.' };
      }
    }

    const dir = paths.join(root, kitsDir, kit.id);
    const target = paths.join(dir, manifestName);
    if (!isInside(root, target)) {
      return { ok: false, error: 'Invalid kit location.' };
    }
    const updated = io.existsSync(target);
    io.mkdirSync(dir, { recursive: true });
    try {
      if (!isInside(io.realpathSync.native(root), io.realpathSync.native(dir))) {
        return { ok: false, error: 'Invalid kit location.' };
      }
    } catch (err) {
      return { ok: false, error: 'Invalid kit location.' };
    }
    writeFileAtomic.sync(target, canonical, { encoding: 'utf8', fsync: true });
    addAllowed(target);
    return { ok: true, canceled: false, updated: updated, kit: kit, path: target };
  });

  return { channels: [KIT_INSTALL_CHANNEL] };
}

module.exports = {
  registerKitInstallIpc,
  KIT_INSTALL_CHANNEL,
  MAX_MANIFEST_BYTES
};
