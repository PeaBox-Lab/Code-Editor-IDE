'use strict';

/* Phase 2 local context index. Opt-in, on-device, and stored under userData
   so a portable install keeps the index beside the app. No renderer-supplied
   path is trusted; every read goes through the workspace guards. */

const CONTEXT_CHANNELS = Object.freeze([
  'context:build', 'context:brief', 'context:skills', 'context:clear'
]);

function registerContextIpc(deps) {
  const { ipcMain, fs, fsp, path, crypto, PB, writeFileAtomic, userDir, registeredRoot, assertAllowed } = deps;
  const indexDir = () => path.join(userDir(), 'local-context');
  const indexPath = (root) => path.join(indexDir(), crypto.createHash('sha1').update(PB.normalizePath(root)).digest('hex') + '.json');
  const SKILLS_DIR = '.peabox/skills';

  function readIndex(root) {
    try {
      const value = JSON.parse(fs.readFileSync(indexPath(root), 'utf8'));
      return value && typeof value === 'object' && Array.isArray(value.files) ? value : null;
    } catch { return null; }
  }

  function saveIndex(root, value) {
    fs.mkdirSync(indexDir(), { recursive: true });
    writeFileAtomic.sync(indexPath(root), JSON.stringify(value, null, 2), { encoding: 'utf8', fsync: true });
  }

  async function walk(root, maxFiles) {
    const files = [];
    const stack = [root];
    const excludes = new Set(PB.DEFAULT_EXCLUDES.map((x) => String(x).toLowerCase()));
    excludes.add('.peabox');
    while (stack.length && files.length < maxFiles) {
      const dir = stack.pop();
      let entries;
      try { entries = await fsp.readdir(dir, { withFileTypes: true }); }
      catch { continue; }
      for (const entry of entries) {
        if (excludes.has(entry.name.toLowerCase())) continue;
        const full = path.join(dir, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) stack.push(full);
        else if (entry.isFile()) files.push(full);
        if (files.length >= maxFiles) break;
      }
    }
    return files;
  }

  function readText(file, maxBytes) {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error('File is too large or not text.');
    return fs.readFileSync(file, 'utf8');
  }

  function briefFor(root, files) {
    const notes = [];
    for (const name of ['README.md', 'readme.md', 'package.json', 'pyproject.toml', 'go.mod', 'Cargo.toml']) {
      const full = path.join(root, name);
      try {
        const text = readText(assertAllowed(full), 512 * 1024);
        notes.push({ file: name, excerpt: text.replace(/\s+/g, ' ').trim().slice(0, 600) });
      } catch { /* optional file */ }
    }
    const languages = {};
    files.forEach((f) => {
      const lang = PB.normalizeLanguage(path.extname(f.full).replace(/^\./, ''));
      languages[lang] = (languages[lang] || 0) + 1;
    });
    return { notes, languages, fileCount: files.length };
  }

  ipcMain.handle('context:build', async (_, payload) => {
    const root = registeredRoot(payload && payload.root);
    const files = [];
    for (const full of await walk(root, 2000)) {
      const rel = PB.normalizePath(path.relative(root, full));
      let symbols = [];
      try {
        const text = readText(full, 1024 * 1024);
        symbols = PB.extractDocumentSymbols(text, path.extname(full)).slice(0, 60);
      } catch { /* skip binary or oversized files */ }
      files.push({
        full, path: rel, language: PB.normalizeLanguage(path.extname(full).replace(/^\./, '')),
        symbols: symbols.map((s) => ({ name: s.name, kind: s.kind, line: s.line }))
      });
      if (files.length >= 2000) break;
    }
    const value = {
      root, builtAt: new Date().toISOString(),
      brief: briefFor(root, files),
      files: files.map((f) => ({ path: f.path, language: f.language, symbols: f.symbols }))
    };
    saveIndex(root, value);
    return { ok: true, root, builtAt: value.builtAt, fileCount: files.length, brief: value.brief };
  });

  ipcMain.handle('context:brief', (_, payload) => {
    let root;
    try { root = registeredRoot(payload && payload.root); }
    catch { return { available: false, message: 'Index an open folder first.' }; }
    const index = readIndex(root);
    if (!index) return { available: false, message: 'Index an open folder first.', root };
    return {
      available: true, root, builtAt: index.builtAt,
      fileCount: index.files.length, brief: index.brief,
      files: index.files.slice(0, 200)
    };
  });

  ipcMain.handle('context:skills', async (_, payload) => {
    const root = registeredRoot(payload && payload.root);
    const dir = path.join(root, SKILLS_DIR.replace('/', path.sep));
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return { skills: [] };
    const skills = [];
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== '.md') continue;
      const full = assertAllowed(path.join(dir, entry.name));
      try {
        const skill = PB.parseSkillFile(readText(full, 512 * 1024));
        skills.push(Object.assign(skill, { file: PB.normalizePath(path.relative(root, full)) }));
      } catch { /* skip unreadable skill */ }
      if (skills.length >= 100) break;
    }
    return { skills };
  });

  ipcMain.handle('context:clear', (_, payload) => {
    let root;
    try { root = registeredRoot(payload && payload.root); }
    catch { return { ok: false, error: 'Folder is not open.' }; }
    try { fs.rmSync(indexPath(root), { force: true }); }
    catch (err) { return { ok: false, error: String(err && err.message || err) }; }
    return { ok: true };
  });

  return { channels: CONTEXT_CHANNELS.slice() };
}

module.exports = { channels: CONTEXT_CHANNELS.slice(), CONTEXT_CHANNELS, registerContextIpc };
