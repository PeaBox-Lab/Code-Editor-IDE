'use strict';

/* Settings-sync IPC is isolated in its own main-process module. The renderer
   channel names, native-dialog authorization and atomic writes stay unchanged. */

const SETTINGS_CHANNELS = Object.freeze([
  'settings:gitChooseRepo',
  'settings:gitStatus',
  'settings:gitPush',
  'settings:gitPull',
  'settings:exportFile',
  'settings:importFile'
]);

function registerSettingsSyncIpc(deps) {
  const {
    ipcMain, dialog, app, fs, path, PB, writeFileAtomic,
    getWindow, userDir, normKey, real, isDir, isFile, isInside,
    addAllowed, git, readState
  } = deps;

  const settingsRepos = new Map();
  const settingsRepoFile = () => path.join(userDir(), 'settings-sync.json');
  let settingsRepoLoaded = false;

  function ensureSettingsRepoLoaded() {
    if (settingsRepoLoaded) return;
    settingsRepoLoaded = true;
    try {
      const saved = JSON.parse(fs.readFileSync(settingsRepoFile(), 'utf8'));
      if (saved && typeof saved.repo === 'string' && saved.repo.length < 4096 && isDir(saved.repo)) {
        const rp = real(saved.repo);
        settingsRepos.set(normKey(rp), rp);
      }
    } catch { /* no saved settings repository */ }
  }

  function saveSettingsRepo(repo) {
    fs.mkdirSync(userDir(), { recursive: true });
    writeFileAtomic.sync(settingsRepoFile(), JSON.stringify({ repo }, null, 2) + '\n',
      { encoding: 'utf8', fsync: true });
  }

  function settingsRepoRoot(input) {
    ensureSettingsRepoLoaded();
    if (typeof input !== 'string' || !path.isAbsolute(input)) {
      throw new Error('Choose a Git repository for settings sync first.');
    }
    const rp = real(input);
    if (!settingsRepos.has(normKey(rp))) {
      throw new Error('That settings repository is no longer authorized. Choose it again.');
    }
    if (!isDir(rp)) throw new Error('Settings repository folder was not found.');
    return rp;
  }

  function settingsSyncTarget(repo, rawFile) {
    const file = PB.sanitizeSettingsSync({ file: rawFile }).file;
    const target = path.join(repo, file);
    if (!isInside(repo, target)) throw new Error('Invalid settings file name.');
    return { file, target };
  }

  async function settingsGitInfo(repo) {
    const [branch, remote] = await Promise.all([
      git(repo, ['rev-parse', '--abbrev-ref', 'HEAD'], 10000),
      git(repo, ['remote'], 10000)
    ]);
    const branchName = branch.ok ? PB.validateBranchName(branch.stdout.trim().split(/\r?\n/)[0]) : { ok: false };
    const remotes = remote.ok ? remote.stdout.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : [];
    return {
      branch: branchName.ok ? branchName.value : 'HEAD',
      remote: remotes[0] || ''
    };
  }

  function settingsRemoteRef(branch) {
    const check = PB.validateBranchName(branch);
    if (!check.ok || check.value === 'HEAD') return '';
    return 'origin/' + check.value;
  }

  ipcMain.handle('settings:gitChooseRepo', async () => {
    const r = await dialog.showOpenDialog(getWindow(), {
      title: 'Choose Settings Sync Repository',
      properties: ['openDirectory']
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const rp = real(r.filePaths[0]);
    const check = await git(rp, ['rev-parse', '--is-inside-work-tree'], 10000);
    if (!check.ok || check.stdout.trim() !== 'true') throw new Error('That folder is not a Git repository.');
    saveSettingsRepo(rp);
    settingsRepos.set(normKey(rp), rp);
    addAllowed(rp);
    return rp;
  });

  ipcMain.handle('settings:gitStatus', async (_, payload) => {
    const repo = settingsRepoRoot(payload && payload.repo);
    const info = await settingsGitInfo(repo);
    const { file, target } = settingsSyncTarget(repo, payload && payload.file);
    return { ok: true, repo, branch: info.branch, remote: info.remote, file, exists: isFile(target) };
  });

  ipcMain.handle('settings:gitPush', async (_, payload) => {
    const repo = settingsRepoRoot(payload && payload.repo);
    const { file, target } = settingsSyncTarget(repo, payload && payload.file);
    const bundle = PB.exportSettingsBundle(readState());
    if (Buffer.byteLength(bundle, 'utf8') > 2 * 1024 * 1024) throw new Error('Settings bundle is too large to sync.');
    writeFileAtomic.sync(target, bundle, { encoding: 'utf8', fsync: true });

    const add = await git(repo, ['add', '--', file], 30000);
    if (!add.ok) throw new Error(add.text || 'git add failed.');
    const staged = await git(repo, ['diff', '--cached', '--quiet', '--', file], 30000);
    if (staged.code !== 0 && staged.code !== 1) throw new Error(staged.text || 'git diff failed.');

    const info = await settingsGitInfo(repo);
    let committed = false;
    if (staged.code === 1) {
      const message = 'PeaBox settings sync ' + new Date().toISOString();
      const commit = await git(repo, ['commit', '-m', message, '--', file], 60000);
      if (!commit.ok) throw new Error(commit.text || 'git commit failed.');
      committed = true;
    }

    let pushed = false;
    let text = committed ? 'Settings committed to ' + info.branch + '.' : 'Settings already up to date in Git.';
    if (info.remote) {
      const push = await git(repo, ['push', info.remote, 'HEAD'], 120000);
      pushed = push.ok;
      text += push.ok ? ' Pushed to ' + info.remote + '.' : ' Push failed: ' + (push.text || 'unknown error');
      if (!push.ok) return { ok: false, committed, pushed, text };
    } else {
      text += ' No remote is configured, so the commit is local only.';
    }
    return { ok: true, committed, pushed, branch: info.branch, file, text };
  });

  ipcMain.handle('settings:gitPull', async (_, payload) => {
    const repo = settingsRepoRoot(payload && payload.repo);
    const { file, target } = settingsSyncTarget(repo, payload && payload.file);
    const info = await settingsGitInfo(repo);
    let source = '';

    if (info.remote) {
      const fetch = await git(repo, ['fetch', info.remote], 120000);
      if (!fetch.ok) return { ok: false, text: fetch.text || 'git fetch failed.' };
      const ref = settingsRemoteRef(info.branch);
      if (ref) {
        const show = await git(repo, ['show', ref + ':' + file], 30000);
        if (show.ok && show.stdout.trim()) source = show.stdout;
      }
    }

    if (!source) {
      if (!isFile(target)) return { ok: false, text: 'No settings file was found in the repository.' };
      source = fs.readFileSync(target, 'utf8');
    }
    if (Buffer.byteLength(source, 'utf8') > 2 * 1024 * 1024) throw new Error('Settings file is larger than 2 MB.');
    const parsed = PB.parseSettingsBundle(source);
    if (!parsed.ok) throw new Error(parsed.error);
    writeFileAtomic.sync(target, source.endsWith('\n') ? source : source + '\n', { encoding: 'utf8', fsync: true });
    return { ok: true, settings: parsed.settings, file, branch: info.branch, text: 'Settings loaded from ' + file + '.' };
  });

  ipcMain.handle('settings:exportFile', async () => {
    const r = await dialog.showSaveDialog(getWindow(), {
      title: 'Export PeaBox Settings',
      defaultPath: path.join(app.getPath('documents'), 'peabox-settings.json'),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (r.canceled || !r.filePath) return null;
    const target = path.resolve(r.filePath);
    if (path.extname(target).toLowerCase() !== '.json') throw new Error('Settings must be exported to a .json file.');
    const bundle = PB.exportSettingsBundle(readState());
    if (Buffer.byteLength(bundle, 'utf8') > 2 * 1024 * 1024) throw new Error('Settings bundle is too large to export.');
    writeFileAtomic.sync(target, bundle, { encoding: 'utf8', fsync: true });
    return target;
  });

  ipcMain.handle('settings:importFile', async () => {
    const r = await dialog.showOpenDialog(getWindow(), {
      title: 'Import PeaBox Settings',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const source = real(r.filePaths[0]);
    if (!isFile(source)) throw new Error('Settings file not found.');
    if (path.extname(source).toLowerCase() !== '.json') throw new Error('Choose a .json settings file.');
    const st = fs.statSync(source);
    if (st.size > 2 * 1024 * 1024) throw new Error('Settings files larger than 2 MB are not imported.');
    const parsed = PB.parseSettingsBundle(fs.readFileSync(source, 'utf8'));
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.settings;
  });

  return { channels: SETTINGS_CHANNELS.slice(), settingsRepos };
}

module.exports = { SETTINGS_CHANNELS, registerSettingsSyncIpc };
