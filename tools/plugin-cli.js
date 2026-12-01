#!/usr/bin/env node
'use strict';

/* Dependency-free developer CLI for local plugins. It scaffolds manifests and
   worker stubs, and validates worker entries with the same host rules as the
   app. All output is JSON so it can be used in scripts and tests. */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PB = require('../shared');
const pluginHost = require('../main/plugin-host');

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
    force: args.includes('--force')
  };
}

function safeId(value) {
  return String(value || '').trim().toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
}

function validId(id) {
  return /^[a-z0-9][a-z0-9._-]{1,63}$/.test(id);
}

function displayName(id) {
  return id.split(/[._-]+/).filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ') || 'PeaBox Plugin';
}

function manifestFor(id, name) {
  const command = id + '.hello';
  return JSON.stringify({
    id: id,
    apiVersion: 2,
    version: '0.1.0',
    name: name,
    description: 'A local-first PeaBox plugin scaffold (SDK v2).',
    main: 'hello.js',
    permissions: ['commands'],
    activationEvents: ['onCommand:' + command],
    contributions: {
      commands: [{ id: command, label: name + ': Hello', category: 'Demo', icon: 'sparkle' }]
    }
  }, null, 2) + '\n';
}

function workerFor(id, command, name) {
  return [
    "'use strict';",
    "self.peabox.registerHandler(" + JSON.stringify(command) + ", function () {",
    "  self.peabox.showMessage(" + JSON.stringify(name + ' is running in the PeaBox sandbox') + ");",
    "  return { ok: true, plugin: " + JSON.stringify(id) + " };",
    "});",
    "self.peabox.on('pairing:start', function (data) {",
    "  self.peabox.emit('pairing:status', { pairingId: data.id, peers: data.peers });",
    "});",
    ''
  ].join('\n');
}

function writeFile(file, text, force) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
}

function init(args) {
  const target = path.resolve(args.positional[0] || process.cwd());
  const id = safeId(args.positional[1] || path.basename(target));
  if (!validId(id)) return abort('Plugin id must be 2-64 lowercase characters.');

  const name = displayName(id);
  const command = id + '.hello';
  const folder = path.join(target, '.peabox', 'plugins', id);
  const manifestPath = path.join(folder, pluginHost.MANIFEST);
  const workerPath = path.join(folder, 'hello.js');
  if (!args.force && fs.existsSync(manifestPath)) {
    return abort('Plugin already exists. Use --force to overwrite.');
  }

  try {
    writeFile(manifestPath, manifestFor(id, name), args.force);
    writeFile(workerPath, workerFor(id, command, name), args.force);
  } catch (err) {
    return abort(String(err && err.message || err));
  }
  emit({
    ok: true,
    root: target,
    id: id,
    folder: folder,
    files: [path.relative(target, manifestPath), path.relative(target, workerPath)]
  });
}

function validateEntry(target, id) {
  const loaded = pluginHost.source(target, id);
  if (!loaded.ok) return { id: id, ok: false, error: loaded.error };
  const sha256 = crypto.createHash('sha256').update(loaded.source, 'utf8').digest('hex');
  return {
    id: loaded.plugin.id,
    ok: true,
    version: loaded.plugin.version,
    main: loaded.plugin.main,
    sha256: sha256
  };
}

function validate(args) {
  const target = path.resolve(args.positional[0] || process.cwd());
  const id = args.positional[1];
  if (id) {
    const result = validateEntry(target, safeId(id));
    if (!result.ok) return abort(result.error);
    return emit(result);
  }

  const listed = pluginHost.list(target).plugins.filter((plugin) => !plugin.error);
  if (!listed.length) return abort('No valid plugins found in ' + target);
  const plugins = listed.map((plugin) => validateEntry(target, plugin.id));
  const ok = plugins.every((plugin) => plugin.ok);
  if (!ok) process.exitCode = 1;
  emit({ ok: ok, plugins: plugins });
}

function help() {
  emit({
    ok: true,
    usage: [
      'peabox-plugin init [target] [id] [--force]',
      'peabox-plugin validate [target] [id]'
    ]
  });
}

const args = parseArgs(process.argv);
if (args.command === 'init') init(args);
else if (args.command === 'validate') validate(args);
else help();
