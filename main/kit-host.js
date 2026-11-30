'use strict';

/* Reads declarative role kits from the authorized workspace. Kits contain no
   executable code; main only parses their manifests and never runs commands. */

const fs = require('fs');
const path = require('path');
const PB = require('../shared');

const KITS_DIR = '.peabox/kits';
const MANIFEST = 'peabox-kit.json';
const MAX_KITS = 100;

function safeFolder(folder) {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(String(folder || ''));
}

function list(root, options) {
  const request = options && typeof options === 'object' ? options : {};
  const io = request.fs || fs;
  const paths = request.path || path;
  if (!root || typeof root !== 'string') return { kits: [] };
  const dir = paths.join(root, KITS_DIR);
  if (!io.existsSync(dir) || !io.statSync(dir).isDirectory()) return { kits: [] };

  const kits = [];
  const folders = io.readdirSync(dir).sort();
  for (const folder of folders) {
    if (!safeFolder(folder)) continue;
    const file = paths.join(dir, folder, MANIFEST);
    if (!io.existsSync(file)) continue;
    try {
      const parsed = PB.parseKitManifest(io.readFileSync(file, 'utf8'));
      if (parsed.ok) {
        kits.push(Object.assign(parsed.kit, { folder: folder, firstParty: false }));
      } else {
        kits.push({ id: folder, error: parsed.error });
      }
    } catch (err) {
      kits.push({ id: folder, error: String(err && err.message || err) });
    }
    if (kits.length >= MAX_KITS) break;
  }
  return { kits: kits };
}

module.exports = {
  list: list,
  KITS_DIR: KITS_DIR,
  MANIFEST: MANIFEST,
  MAX_KITS: MAX_KITS
};
