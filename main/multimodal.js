'use strict';

/* Phase 2 multimodal input. The renderer never touches the filesystem or
   desktop capturer: images come from a native dialog or from the app window,
   then arrive as capped data URLs that the CSP already permits for images. */

const MEDIA_CHANNELS = Object.freeze(['media:chooseImage', 'media:captureWindow']);

function registerMediaIpc(deps) {
  const { ipcMain, dialog, fs, path, addAllowed, getWindow } = deps;
  const MIME = Object.freeze({
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp'
  });

  function dataUrl(file, buffer, ext) {
    const mime = MIME[String(ext || '').toLowerCase()] || 'application/octet-stream';
    return {
      ok: true, path: file, mime, size: buffer.length,
      dataUrl: 'data:' + mime + ';base64,' + buffer.toString('base64')
    };
  }

  ipcMain.handle('media:chooseImage', async () => {
    const win = getWindow();
    const result = await dialog.showOpenDialog(win, {
      title: 'Attach an image',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }]
    });
    if (result.canceled || !result.filePaths[0]) return null;
    let file;
    try { file = path.resolve(String(result.filePaths[0])); }
    catch { throw new Error('Invalid image path.'); }
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw new Error('Image must be a file under 8 MB.');
    const buffer = fs.readFileSync(file);
    addAllowed(file);
    return dataUrl(file, buffer, path.extname(file));
  });

  ipcMain.handle('media:captureWindow', async () => {
    const win = getWindow();
    if (!win || win.isDestroyed()) throw new Error('No window to capture.');
    const image = await win.capturePage();
    const buffer = image.toPNG();
    if (buffer.length > 8 * 1024 * 1024) throw new Error('Screenshot is too large.');
    return dataUrl('', buffer, '.png');
  });

  return { channels: MEDIA_CHANNELS.slice() };
}

module.exports = { channels: MEDIA_CHANNELS.slice(), MEDIA_CHANNELS, registerMediaIpc };
