'use strict';

/* Reads a static plugin registry from the authorized workspace and verifies
   installed worker sources against its hashes. No network or credentials. */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PB = require('../shared');
const pluginHost = require('./plugin-host');

const REGISTRY_FILE = 'registry.json';

function inspect(root, options) {
  const request = options && typeof options === 'object' ? options : {};
  const io = request.fs || fs;
  const paths = request.path || path;
  const hashing = request.crypto || crypto;
  if (!root || typeof root !== 'string') {
    return { configured: false, plugins: [], error: 'Invalid registry request.' };
  }

  const file = paths.join(root, '.peabox', REGISTRY_FILE);
  if (!io.existsSync(file) || !io.statSync(file).isFile()) {
    return { configured: false, plugins: [], error: '' };
  }
  if (io.realpathSync) {
    try {
      if (!PB.isSubPath(io.realpathSync(root), io.realpathSync(file))) {
        return { configured: true, plugins: [], error: 'Registry is outside the open workspace.' };
      }
    } catch (err) {
      return { configured: true, plugins: [], error: 'Registry could not be verified.' };
    }
  }

  let parsed;
  try { parsed = PB.parsePluginRegistry(io.readFileSync(file, 'utf8')); }
  catch (err) {
    return { configured: true, plugins: [], error: String(err && err.message || err).slice(0, 300) };
  }
  if (!parsed.ok) return { configured: true, plugins: [], error: parsed.error };

  const installed = pluginHost.list(root, { fs: io, path: paths }).plugins
    .filter((entry) => !entry.error);
  const plugins = parsed.registry.plugins.map((entry) => {
    const item = Object.assign({}, entry, { installed: false, verified: false, error: '' });
    const local = installed.find((plugin) => plugin.id === entry.id);
    if (!local) { item.error = 'Not installed in this workspace.'; return item; }
    item.installed = true;
    if (local.version !== entry.version) { item.error = 'Installed version does not match.'; return item; }
    if (local.main !== entry.main) { item.error = 'Installed worker entry does not match.'; return item; }

    const source = pluginHost.source(root, entry.id, { fs: io, path: paths });
    if (!source.ok) { item.error = source.error; return item; }
    const digest = hashing.createHash('sha256').update(source.source, 'utf8').digest('hex');
    item.verified = digest === entry.sha256;
    if (!item.verified) item.error = 'Worker hash does not match the registry.';
    return item;
  });

  return { configured: true, plugins: plugins, error: '' };
}

module.exports = { inspect: inspect, REGISTRY_FILE: REGISTRY_FILE };
