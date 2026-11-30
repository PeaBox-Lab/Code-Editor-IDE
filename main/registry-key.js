'use strict';

/* Resolves the public key used to verify signed plugin registry entries.
   The renderer never supplies this path; it comes from the launcher or the
   bundled app resource. The private signing key is not part of the app. */

const fs = require('fs');
const path = require('path');

const BUNDLED_PATH = 'build/registry-public-key.pem';

function load(options) {
  const request = options && typeof options === 'object' ? options : {};
  const env = request.env || process.env;
  const io = request.fs || fs;
  const paths = request.path || path;

  const inline = String(env.PB_REGISTRY_PUBLIC_KEY || '').replace(/\\n/g, '\n').trim();
  if (inline) return inline;

  const selected = String(env.PB_REGISTRY_PUBLIC_KEY_PATH || '').trim();
  if (selected) {
    try { return io.readFileSync(selected, 'utf8'); }
    catch { return ''; }
  }

  try { return io.readFileSync(paths.join(__dirname, '..', BUNDLED_PATH), 'utf8'); }
  catch { return ''; }
}

module.exports = { load: load, BUNDLED_PATH: BUNDLED_PATH };
