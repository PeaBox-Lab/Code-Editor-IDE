'use strict';

/* Reads a static plugin registry from the authorized workspace, verifies
   installed worker sources against hashes and checks optional signatures.
   No network or credentials are involved. */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PB = require('../shared');
const pluginHost = require('./plugin-host');

const REGISTRY_FILE = 'registry.json';

function signaturePayload(entry) {
  return [entry.id, entry.version, entry.main, entry.sha256].join('\n');
}

function verifySignature(entry, publicKey, hashing) {
  if (!entry.signature) return { verified: false, signing: 'unsigned', error: '' };
  if (!publicKey) return { verified: false, signing: 'no-key', error: '' };
  try {
    const ok = hashing.verify(
      'sha256',
      Buffer.from(signaturePayload(entry), 'utf8'),
      publicKey,
      Buffer.from(entry.signature, 'base64')
    );
    return {
      verified: !!ok,
      signing: ok ? 'verified' : 'invalid',
      error: ok ? '' : 'Registry signature is invalid.'
    };
  } catch (err) {
    return { verified: false, signing: 'invalid', error: 'Registry signature could not be verified.' };
  }
}

function inspect(root, options) {
  const request = options && typeof options === 'object' ? options : {};
  const io = request.fs || fs;
  const paths = request.path || path;
  const hashing = request.crypto || crypto;
  const publicKey = typeof request.publicKey === 'string' ? request.publicKey : '';
  const empty = (configured, error) => ({
    configured: !!configured,
    signingConfigured: !!publicKey,
    plugins: [],
    error: error || ''
  });

  if (!root || typeof root !== 'string') return empty(false, 'Invalid registry request.');

  const file = paths.join(root, '.peabox', REGISTRY_FILE);
  if (!io.existsSync(file) || !io.statSync(file).isFile()) return empty(false, '');
  if (io.realpathSync) {
    try {
      if (!PB.isSubPath(io.realpathSync(root), io.realpathSync(file))) {
        return empty(true, 'Registry is outside the open workspace.');
      }
    } catch (err) {
      return empty(true, 'Registry could not be verified.');
    }
  }

  let parsed;
  try { parsed = PB.parsePluginRegistry(io.readFileSync(file, 'utf8')); }
  catch (err) { return empty(true, String(err && err.message || err).slice(0, 300)); }
  if (!parsed.ok) return empty(true, parsed.error);

  const installed = pluginHost.list(root, { fs: io, path: paths }).plugins
    .filter((entry) => !entry.error);
  const plugins = parsed.registry.plugins.map((entry) => {
    const signature = verifySignature(entry, publicKey, hashing);
    const item = Object.assign({}, entry, {
      installed: false,
      verified: false,
      signatureVerified: signature.verified,
      signing: signature.signing,
      error: ''
    });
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
    else if (signature.error) item.error = signature.error;
    return item;
  });

  return {
    configured: true,
    signingConfigured: !!publicKey,
    plugins: plugins,
    error: ''
  };
}

module.exports = {
  inspect: inspect,
  signaturePayload: signaturePayload,
  verifySignature: verifySignature,
  REGISTRY_FILE: REGISTRY_FILE
};
