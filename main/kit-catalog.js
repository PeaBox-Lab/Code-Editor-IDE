'use strict';

/* Curated offline kit catalog. Maintainer-reviewed first-party kits are pinned
   to the SHA-256 of their canonical manifest, so a locally exported file can be
   checked before it is installed. No network, account or cloud is involved. */

const crypto = require('crypto');
const PB = require('../shared');
const firstPartyKits = require('./first-party-kits');

const CATALOG_VERSION = 1;

function manifestHash(hashing, kit) {
  const text = PB.serializeKitManifest(Object.assign({ schema: 1 }, kit));
  if (!text) return '';
  return hashing.createHash('sha256').update(text, 'utf8').digest('hex');
}

function list(options) {
  const request = options && typeof options === 'object' ? options : {};
  const hashing = request.crypto || crypto;
  const source = request.kits || firstPartyKits.list();
  const kits = [];
  for (const kit of (source.kits || [])) {
    if (!kit || kit.error || !kit.id) continue;
    const sha256 = manifestHash(hashing, kit);
    if (!sha256) continue;
    kits.push({
      id: kit.id,
      version: kit.version,
      name: kit.name,
      description: kit.description || '',
      author: kit.author || 'PeaBox',
      firstParty: true,
      reviewed: true,
      sha256: sha256,
      signing: 'maintainer-reviewed'
    });
  }
  return { catalog: { version: CATALOG_VERSION, kits: kits } };
}

module.exports = {
  list: list,
  manifestHash: manifestHash,
  CATALOG_VERSION: CATALOG_VERSION
};
