#!/usr/bin/env node
'use strict';

/* Dependency-free quality gate for role kits. It validates manifests with the
   same parser as the app, checks catalog pins, exercises reference projects and
   simulates reversible switching without touching a user's settings. The
   combined CI command is `npm run kit:check`. */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PB = require('../shared');
const kitCatalog = require('../main/kit-catalog');
const firstPartyKits = require('../main/first-party-kits');
const kitLanding = require('../main/kit-landing');

const ROOT = path.resolve(__dirname, '..');
const PINS_FILE = path.join(ROOT, 'docs', 'kit-catalog-pins.json');
const REFERENCES_FILE = path.join(ROOT, 'docs', 'kit-reference-projects.json');
const MANIFEST = 'peabox-kit.json';
const MAX_MANIFEST_BYTES = 1024 * 1024;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function emit(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}

function abort(message) {
  emit({ ok: false, error: message });
  process.exitCode = 1;
}

function parseArgs(argv) {
  const args = argv.slice(2);
  return {
    command: args[0] || 'help',
    positional: args.slice(1).filter((arg) => !arg.startsWith('--')),
    catalog: args.includes('--catalog'),
    write: args.includes('--write')
  };
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function canonicalHash(kit) {
  const text = PB.serializeKitManifest(Object.assign({ schema: 1 }, kit));
  return text ? sha256(text) : '';
}

function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function collectManifests(target) {
  const absolute = path.resolve(target || ROOT);
  const stat = fs.statSync(absolute);
  if (stat.isFile()) return [absolute];

  const direct = path.join(absolute, MANIFEST);
  if (fs.existsSync(direct)) return [direct];

  const kitsRoot = path.join(absolute, '.peabox', 'kits');
  if (fs.existsSync(kitsRoot) && fs.statSync(kitsRoot).isDirectory()) {
    const found = [];
    for (const entry of fs.readdirSync(kitsRoot).sort()) {
      const manifest = path.join(kitsRoot, entry, MANIFEST);
      if (fs.existsSync(manifest)) found.push(manifest);
    }
    if (found.length) return found;
  }
  throw new Error('No PeaBox kit manifests found under ' + relative(absolute));
}

function validateManifestFile(file, options) {
  const request = options || {};
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return { ok: false, file: relative(file), error: 'Not a manifest file.' };
    if (stat.size > MAX_MANIFEST_BYTES) {
      return { ok: false, file: relative(file), error: 'Manifest exceeds 1 MB.' };
    }
    const parsed = PB.parseKitManifest(fs.readFileSync(file, 'utf8'));
    if (!parsed.ok) return { ok: false, file: relative(file), error: parsed.error };

    const canonical = PB.serializeKitManifest(Object.assign({ schema: 1 }, parsed.kit));
    const digest = canonical ? sha256(canonical) : '';
    if (!digest) return { ok: false, file: relative(file), error: 'Manifest could not be canonicalized.' };

    const result = {
      ok: true,
      file: relative(file),
      id: parsed.kit.id,
      version: parsed.kit.version,
      sha256: digest,
      settingsKeys: Object.keys(PB.kitSettingsPatch(parsed.kit.settings)).sort(),
      snippets: (parsed.kit.snippets || []).map((item) => item.prefix),
      tasks: (parsed.kit.tasks || []).map((item) => item.id),
      pluginRefs: (parsed.kit.plugins || []).slice()
    };

    if (request.catalog) {
      const entry = kitCatalog.list().catalog.kits.find((item) => item.id === parsed.kit.id);
      if (!entry) {
        return Object.assign(result, { ok: false, error: 'Kit is not in the curated catalog.' });
      }
      if (entry.version !== parsed.kit.version || !SHA256_PATTERN.test(digest) ||
          entry.sha256 !== digest) {
        return Object.assign(result, {
          ok: false,
          error: 'Manifest hash or version does not match the curated catalog pin.'
        });
      }
      result.catalogPin = entry.sha256;
    }
    return result;
  } catch (err) {
    return { ok: false, file: relative(file), error: String(err && err.message || err).slice(0, 300) };
  }
}

function validate(options) {
  const request = options || {};
  try {
    const manifests = collectManifests(request.target).map((file) =>
      validateManifestFile(file, { catalog: request.catalog }));
    return {
      ok: manifests.length > 0 && manifests.every((item) => item.ok),
      catalogChecked: !!request.catalog,
      manifests: manifests
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err).slice(0, 300) };
  }
}

function checkCatalog() {
  const problems = [];
  const pins = readJson(PINS_FILE);
  const live = kitCatalog.list().catalog.kits;

  if (pins.version !== kitCatalog.CATALOG_VERSION) {
    problems.push('Catalog pin version does not match the runtime catalog version.');
  }
  if (!Array.isArray(pins.entries) || pins.entries.length !== live.length) {
    problems.push('Catalog pin count does not match the runtime catalog count.');
  }
  const byId = new Map((pins.entries || []).map((entry) => [entry.id, entry]));
  for (const kit of live) {
    const pin = byId.get(kit.id);
    if (!pin) { problems.push('Missing catalog pin for ' + kit.id + '.'); continue; }
    if (pin.version !== kit.version || pin.sha256 !== kit.sha256 ||
        !SHA256_PATTERN.test(pin.sha256)) {
      problems.push('Stale catalog pin for ' + kit.id + '.');
    }
    const recomputed = canonicalHash(firstPartyKits.list().kits.find((item) => item.id === kit.id));
    if (recomputed !== kit.sha256) problems.push('Runtime hash drift for ' + kit.id + '.');
  }
  return {
    ok: problems.length === 0,
    count: live.length,
    problems: problems,
    entries: live.map((entry) => ({ id: entry.id, version: entry.version, sha256: entry.sha256 }))
  };
}

function pins(options) {
  const catalog = kitCatalog.list().catalog;
  const text = JSON.stringify({
    version: catalog.version,
    entries: catalog.kits.map((entry) => ({
      id: entry.id,
      name: entry.name,
      version: entry.version,
      sha256: entry.sha256
    }))
  }, null, 2) + '\n';
  const write = !!(options && options.write);
  if (write) fs.writeFileSync(PINS_FILE, text, 'utf8');
  return { ok: true, written: write, file: relative(PINS_FILE), count: catalog.kits.length };
}

function smoke() {
  const problems = [];
  const projects = readJson(REFERENCES_FILE).projects || [];
  const kits = firstPartyKits.list().kits;
  const byId = new Map(projects.map((project) => [project.id, project]));
  const results = [];

  for (const kit of kits) {
    const project = byId.get(kit.id);
    if (!project) { problems.push('No reference project mapped to ' + kit.id + '.'); continue; }

    const files = [];
    for (const file of project.files || []) {
      const absolute = path.join(ROOT, project.root, file);
      if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
        problems.push('Missing reference file for ' + kit.id + ': ' + project.root + '/' + file);
      } else {
        files.push(relative(absolute));
      }
    }

    const settingsKeys = Object.keys(PB.kitSettingsPatch(kit.settings)).sort();
    const snippetPrefixes = (kit.snippets || []).map((item) => item.prefix).sort();
    const taskIds = (kit.tasks || []).map((item) => item.id).sort();
    const same = (a, b) => JSON.stringify((a || []).slice().sort()) === JSON.stringify((b || []).slice().sort());
    if (!same(settingsKeys, project.settingsKeys)) {
      problems.push('Reference settings keys drifted for ' + kit.id + '.');
    }
    if (!same(snippetPrefixes, project.snippets)) {
      problems.push('Reference snippet prefixes drifted for ' + kit.id + '.');
    }
    if (!same(taskIds, project.tasks)) {
      problems.push('Reference task ids drifted for ' + kit.id + '.');
    }
    if (!snippetPrefixes.length || !taskIds.length) {
      problems.push('Kit contributes no snippets or tasks: ' + kit.id + '.');
    }
    results.push({
      id: kit.id,
      files: files,
      settingsKeys: settingsKeys,
      snippets: snippetPrefixes,
      tasks: taskIds
    });
  }

  // Switch through every kit, then restore. Unrelated values and profile
  // snapshots must survive; no task command is executed by this simulation.
  const state = PB.defaultState();
  const s = state.settings;
  s.fontFamily = 'Quality Gate Font';
  const defaults = PB.defaultSettings();
  for (const kit of kits) {
    const profileId = 'default';
    let base = PB.sanitizeSettings(s);
    const previous = state.activeKits[profileId];
    if (previous) base = PB.restoreKitSettings(s, previous);
    const patch = PB.kitSettingsPatch(kit.settings);
    const baseline = {};
    Object.keys(patch).forEach((key) => { baseline[key] = base[key]; });
    Object.assign(s, base);
    Object.assign(s, PB.applyKitSettings(s, kit));
    s.profiles[profileId] = PB.snapshotSettings(s);
    state.activeKits[profileId] = PB.sanitizeKitActivation({
      kitId: kit.id,
      version: kit.version,
      name: kit.name,
      baseline: baseline,
      snippets: kit.snippets,
      tasks: kit.tasks
    });
  }
  const active = state.activeKits.default;
  Object.assign(s, PB.restoreKitSettings(s, active));
  delete state.activeKits.default;
  s.profiles.default = PB.snapshotSettings(s);

  if (s.fontFamily !== 'Quality Gate Font') problems.push('Switching corrupted an unrelated setting.');
  if (state.activeKits.default) problems.push('Restore left an active kit record behind.');
  for (const key of Object.keys(PB.kitSettingsPatch(kits[0].settings))) {
    if (s[key] !== defaults[key]) problems.push('Restore left ' + key + ' changed.');
  }
  if (!s.profiles.default || s.profiles.default.fontFamily !== 'Quality Gate Font') {
    problems.push('Profile snapshot did not survive kit switching.');
  }

  return {
    ok: problems.length === 0,
    problems: problems,
    results: results,
    settingsRestored: problems.length === 0
  };
}

function landing() {
  return kitLanding.list();
}

function help() {
  return {
    ok: true,
    usage: [
      'peabox-kit validate [target] [--catalog]',
      'peabox-kit check',
      'peabox-kit pins [--write]',
      'peabox-kit smoke',
      'peabox-kit landing'
    ]
  };
}

function main(argv) {
  const args = parseArgs(argv || process.argv);
  let result;
  if (args.command === 'validate') result = validate({ target: args.positional[0], catalog: args.catalog });
  else if (args.command === 'check') result = checkCatalog();
  else if (args.command === 'pins') result = pins({ write: args.write });
  else if (args.command === 'smoke') result = smoke();
  else if (args.command === 'landing') result = landing();
  else result = help();
  emit(result);
  if (result.ok === false) process.exitCode = 1;
}

if (require.main === module) main(process.argv);

module.exports = {
  canonicalHash: canonicalHash,
  validate: validate,
  validateManifestFile: validateManifestFile,
  checkCatalog: checkCatalog,
  pins: pins,
  smoke: smoke,
  landing: landing,
  main: main,
  MAX_MANIFEST_BYTES: MAX_MANIFEST_BYTES
};
