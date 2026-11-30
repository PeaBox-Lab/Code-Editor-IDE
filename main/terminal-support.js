'use strict';

/* Reports whether node-pty can load in this runtime and where to look for a
   bundled prebuild. Native module loading stays lazy so a missing binary never
   prevents the editor from booting. */

const fs = require('fs');
const path = require('path');
const PB = require('../shared');

const ROOT = path.resolve(__dirname, '..');

function prebuildDirs() {
  const dirs = [
    path.join(ROOT, 'node_modules', 'node-pty', 'prebuilds')
  ];
  if (process.resourcesPath) {
    dirs.push(path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'node-pty', 'prebuilds'));
  }
  return dirs;
}

function hasPrebuild(platform, arch) {
  return prebuildDirs().some((dir) => {
    try { return fs.existsSync(path.join(dir, platform + '-' + arch)); }
    catch { return false; }
  });
}

function status() {
  const platform = process.platform;
  const arch = process.arch;
  let loaded = false;
  let error = '';
  try {
    const pty = require('node-pty');
    loaded = typeof pty.spawn === 'function';
  } catch (err) {
    error = String(err && err.message || err);
  }
  return {
    loaded,
    platform,
    arch,
    electron: process.versions.electron || '',
    prebuildFound: hasPrebuild(platform, arch),
    guidance: loaded ? '' : PB.terminalGuidance(platform, error)
  };
}

module.exports = { status: status, guidance: PB.terminalGuidance, prebuildDirs: prebuildDirs };
