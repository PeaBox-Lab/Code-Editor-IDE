'use strict';

/* Reads local plugin manifests from an authorized workspace. No plugin code is
   executed here: the first SDK slice only registers declared contributions. */

const fs = require('fs');
const path = require('path');
const PB = require('../shared');

const PLUGINS_DIR = '.peabox/plugins';
const MANIFEST = 'peabox-plugin.json';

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

module.exports = { list: list, PLUGINS_DIR: PLUGINS_DIR, MANIFEST: MANIFEST };
