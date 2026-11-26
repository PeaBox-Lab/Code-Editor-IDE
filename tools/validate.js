'use strict';

/* Static validation for PeaBox IDE. No dependencies, safe to run in CI.
   Checks syntax, DOM ids, preload API surface, IPC channels and icon names. */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const problems = [];
const rel = (p) => path.relative(root, p) || p;
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

const REQUIRED = [
  'main.js', 'preload.js', 'renderer.js', 'shared.js',
  'index.html', 'style.css', 'package.json'
];

for (const file of REQUIRED) {
  if (!exists(file)) problems.push('Missing required file: ' + file);
}
for (const doc of ['LICENSE', 'ROADMAP.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'eslint.config.js']) {
  if (!exists(doc)) problems.push('Missing required document/config: ' + doc);
}

const SCRIPTS = ['main.js', 'preload.js', 'renderer.js', 'shared.js', 'tools/validate.js', 'tools/postinstall.js'];
for (const file of SCRIPTS) {
  if (!exists(file)) continue;
  const res = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
  if (res.status !== 0) {
    problems.push('Syntax error in ' + file + ':\n' + (res.stderr || res.stdout || '').trim());
  }
}

if (problems.length) {
  fail();
}

const html = read('index.html');
const renderer = read('renderer.js');
const preload = read('preload.js');
const main = read('main.js');
const pkg = JSON.parse(read('package.json'));

/* ---- DOM ids ---- */

const ids = new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]));
const usedIds = new Set(Array.from(renderer.matchAll(/(?<!\$)\$\('([^']+)'\)/g), (m) => m[1]));
for (const id of usedIds) {
  if (!ids.has(id)) problems.push('Renderer references missing DOM id: #' + id);
}

/* ---- icon sprite ---- */

const symbols = new Set(Array.from(html.matchAll(/<symbol id="i-([^"]+)"/g), (m) => m[1]));
for (const m of html.matchAll(/href="#i-([^"]+)"/g)) {
  if (!symbols.has(m[1])) problems.push('HTML uses missing icon: #i-' + m[1]);
}
for (const m of renderer.matchAll(/\bicon\('([^']+)'/g)) {
  if (!symbols.has(m[1])) problems.push("Renderer uses missing icon: icon('" + m[1] + "')");
}

/* ---- preload namespaces ---- */

const apiUsed = new Set(Array.from(renderer.matchAll(/\bapi\.([A-Za-z0-9_]+)/g), (m) => m[1]));
const apiExposed = new Set(Array.from(preload.matchAll(/^  ([A-Za-z0-9_]+): \{/gm), (m) => m[1]));
for (const name of apiUsed) {
  if (!apiExposed.has(name)) problems.push('Renderer uses missing preload namespace: api.' + name);
}

/* ---- preload methods (catches api.<ns>.<method> typos) ---- */

const apiMethods = new Map();
let currentNamespace = null;
for (const line of preload.split(/\r?\n/)) {
  const header = line.match(/^  ([A-Za-z0-9_]+): \{/);
  if (header) {
    currentNamespace = header[1];
    apiMethods.set(currentNamespace, new Set());
    continue;
  }
  if (/^  \},?\s*$/.test(line)) {
    currentNamespace = null;
    continue;
  }
  if (currentNamespace) {
    const method = line.match(/^    ([A-Za-z0-9_]+):/);
    if (method) apiMethods.get(currentNamespace).add(method[1]);
  }
}
for (const m of renderer.matchAll(/\bapi\.([A-Za-z0-9_]+)\.([A-Za-z0-9_]+)/g)) {
  const ns = m[1];
  const method = m[2];
  if (apiMethods.has(ns) && !apiMethods.get(ns).has(method)) {
    problems.push('Renderer calls missing preload method: api.' + ns + '.' + method);
  }
}

/* ---- duplicate command palette ids ---- */

const cmdStart = renderer.indexOf('function commandList()');
if (cmdStart >= 0) {
  const after = renderer.slice(cmdStart + 1);
  const nextFn = after.match(/\n(?:async )?function /);
  const cmdEnd = nextFn ? cmdStart + 1 + nextFn.index : renderer.length;
  const cmdSource = renderer.slice(cmdStart, cmdEnd);
  const seenCommandIds = new Set();
  for (const m of cmdSource.matchAll(/\{\s*id:\s*'([^']+)'/g)) {
    if (seenCommandIds.has(m[1])) problems.push('Duplicate command id: ' + m[1]);
    seenCommandIds.add(m[1]);
  }
}

/* ---- IPC channels ---- */

const mainHandles = new Set([
  ...Array.from(main.matchAll(/ipcMain\.(?:handle|on)\('([^']+)'/g), (m) => m[1])
]);
const mainSends = new Set(Array.from(main.matchAll(/\bsend\('([^']+)'/g), (m) => m[1]));
const preloadInvokes = new Set([
  ...Array.from(preload.matchAll(/\binvoke\('([^']+)'/g), (m) => m[1]),
  ...Array.from(preload.matchAll(/\bsend\('([^']+)'/g), (m) => m[1])
]);
const preloadSubscribes = new Set(Array.from(preload.matchAll(/\bsubscribe\('([^']+)'/g), (m) => m[1]));

for (const channel of preloadInvokes) {
  if (!mainHandles.has(channel)) problems.push('Preload invokes unknown IPC channel: ' + channel);
}
for (const channel of preloadSubscribes) {
  if (!mainSends.has(channel)) problems.push('Preload subscribes to channel main never sends: ' + channel);
}

/* ---- security checks ---- */

if (/window\.(prompt|confirm)\s*\(/.test(renderer)) problems.push('Renderer uses unsupported window.prompt/window.confirm.');
if (/nodeIntegration\s*:\s*true/.test(main)) problems.push('nodeIntegration must not be enabled.');
if (/contextIsolation\s*:\s*false/.test(main)) problems.push('contextIsolation must stay enabled.');
if (/sandbox\s*:\s*false/.test(main)) problems.push('sandbox must stay enabled.');
if (/shell\s*:\s*true/.test(main)) problems.push('Child processes must not use shell: true.');
if (/'unsafe-inline'[^;]*script-src|script-src[^;]*'unsafe-inline'/.test(html)) {
  problems.push('CSP must not allow unsafe-inline scripts.');
}

/* ---- version consistency ---- */

if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) problems.push('package.json version is not semver.');
if (!read('README.md').includes('# PeaBox IDE v' + pkg.version)) {
  problems.push('README title must match package.json version (v' + pkg.version + ').');
}
if (!pkg.build || !Array.isArray(pkg.build.files) || !pkg.build.files.includes('shared.js')) {
  problems.push('electron-builder files must include shared.js.');
}
if (!pkg.scripts || !pkg.scripts.postinstall) {
  problems.push('package.json needs a postinstall script for electron-builder install-app-deps.');
}

function fail() {
  console.error('PeaBox validation failed:\n- ' + problems.join('\n- '));
  process.exit(1);
}

if (problems.length) fail();

console.log('PeaBox v' + pkg.version + ' validation passed (' +
  ids.size + ' DOM ids, ' + symbols.size + ' icons, ' + mainHandles.size + ' IPC handlers).');
