'use strict';

/* Kit export uses a native save dialog chosen by the user. The renderer sends
   a parsed kit object; main revalidates and writes one canonical JSON file. */

const KIT_EXPORT_CHANNEL = 'kit:exportFile';

function registerKitExportIpc(deps) {
  const { ipcMain, dialog, app, path, PB, writeFileAtomic, getWindow } = deps;

  ipcMain.handle('kit:exportFile', async (_, payload) => {
    const kit = payload && payload.kit;
    const text = PB.serializeKitManifest(kit);
    if (!text) throw new Error('Invalid kit manifest.');

    const id = String((kit && kit.id) || 'peabox-kit')
      .replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 64) || 'peabox-kit';
    const result = await dialog.showSaveDialog(getWindow(), {
      title: 'Export PeaBox Kit',
      defaultPath: path.join(app.getPath('documents'), id + '.peabox-kit.json'),
      filters: [{ name: 'PeaBox Kit', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return null;

    const target = path.resolve(result.filePath);
    if (path.extname(target).toLowerCase() !== '.json') {
      throw new Error('Kits must be exported to a .json file.');
    }
    if (Buffer.byteLength(text, 'utf8') > 1024 * 1024) {
      throw new Error('Kit manifest is too large to export.');
    }
    writeFileAtomic.sync(target, text, { encoding: 'utf8', fsync: true });
    return target;
  });

  return { channels: [KIT_EXPORT_CHANNEL] };
}

module.exports = { registerKitExportIpc, KIT_EXPORT_CHANNEL };
