'use strict';

/* Reads local plugin manifests from an authorized workspace. Plugin code is
   never executed here: main only returns validated source for the renderer's
   Web Worker sandbox. */

const fs = require('fs');
const path = require('path');
const PB = require('../shared');

const PLUGINS_DIR = '.peabox/plugins';
const MANIFEST = 'peabox-plugin.json';
const MAX_SOURCE_BYTES = 262144;

function safeFolder(folder) {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(String(folder || ''));
}

function safeMain(main) {
  const value = String(main || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (!value || value.length > 200 || !/\.js$/i.test(value) || value.charAt(0) === '/' ||
      /^[A-Za-z]:/.test(value)) return null;
  const parts = value.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) return null;
  return parts;
}

function list(root, options) {
  const source = options && typeof options === 'object' ? options : {};
  const io = source.fs || fs;
  const paths = source.path || path;
  if (!root || typeof root !== 'string') return { plugins: [] };
  const dir = paths.join(root, PLUGINS_DIR);
  if (!io.existsSync(dir) || !io.statSync(dir).isDirectory()) return { plugins: [] };

  const plugins = [];
  const folders = io.readdirSync(dir).sort();
  for (const folder of folders) {
    const file = paths.join(dir, folder, MANIFEST);
    if (!io.existsSync(file)) continue;
    try {
      const parsed = PB.parsePluginManifest(io.readFileSync(file, 'utf8'));
      if (parsed.ok) plugins.push(Object.assign(parsed.plugin, { folder: folder }));
      else plugins.push({ id: folder, error: parsed.error });
    } catch (err) {
      plugins.push({ id: folder, error: String(err && err.message || err) });
    }
    if (plugins.length >= 100) break;
  }
  return { plugins: plugins };
}

function source(root, id, options) {
  const request = options && typeof options === 'object' ? options : {};
  const io = request.fs || fs;
  const paths = request.path || path;
  if (!root || typeof root !== 'string' || !id) {
    return { ok: false, error: 'Invalid plugin request.' };
  }

  const plugin = list(root, { fs: io, path: paths }).plugins.find((entry) =>
    entry.id === id && !entry.error && safeFolder(entry.folder));
  if (!plugin) return { ok: false, error: 'Plugin not found.' };
  const segments = safeMain(plugin.main);
  if (!segments) return { ok: false, error: 'Plugin has no valid worker entry.' };

  const base = paths.resolve(root, PLUGINS_DIR, plugin.folder);
  const file = paths.resolve.apply(paths, [root, PLUGINS_DIR, plugin.folder].concat(segments));
  if (!PB.isSubPath(base, file)) return { ok: false, error: 'Worker entry is outside the plugin folder.' };

  if (io.realpathSync) {
    try {
      const realRoot = io.realpathSync(root);
      const realBase = io.realpathSync(base);
      const realFile = io.realpathSync(file);
      if (!PB.isSubPath(realRoot, realBase) || !PB.isSubPath(realBase, realFile)) {
        return { ok: false, error: 'Worker entry is outside the open workspace.' };
      }
    } catch (err) {
      return { ok: false, error: 'Worker entry could not be verified.' };
    }
  }

  let stat;
  try {
    if (!io.existsSync(file) || !io.statSync(file).isFile()) {
      return { ok: false, error: 'Worker entry was not found.' };
    }
    stat = io.statSync(file);
    if (stat.size > MAX_SOURCE_BYTES) return { ok: false, error: 'Worker entry is too large.' };
    return { ok: true, plugin: Object.assign({}, plugin), source: io.readFileSync(file, 'utf8') };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err).slice(0, 300) };
  }
}

module.exports = {
  list: list,
  source: source,
  PLUGINS_DIR: PLUGINS_DIR,
  MANIFEST: MANIFEST,
  MAX_SOURCE_BYTES: MAX_SOURCE_BYTES
};
