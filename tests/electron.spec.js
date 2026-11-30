'use strict';

/* Playwright Electron smoke test.
   Run with: npm run test:e2e
   Requires Electron + Playwright to be installed locally. */

const { _electron: electron } = require('playwright');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const fixture = path.resolve(__dirname, 'fixture');
const pkg = require('../package.json');
const createdPath = path.join(fixture, 'src', 'created-by-test.js');
const installSource = path.join(os.tmpdir(), 'peabox-kit-install-e2e.json');
const catalogSource = path.join(os.tmpdir(), 'peabox-kit-catalog-e2e.json');
const installedKitDir = path.join(fixture, '.peabox', 'kits', 'e2e.installed');
const catalogKitDir = path.join(fixture, '.peabox', 'kits', 'peabox.go');
const multiRoot = path.resolve(__dirname, 'multi-root-fixture');
const multiRootFile = path.join(multiRoot, 'multi-root-only.js');
const gitFixture = fs.mkdtempSync(path.join(os.tmpdir(), 'peabox-git-fixture-'));
const gitFixtureName = path.basename(gitFixture);
const gitRun = (args) => execFileSync('git', args, {
  cwd: gitFixture, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
});

fs.mkdirSync(multiRoot, { recursive: true });
fs.writeFileSync(multiRootFile, 'const onlyInExtraRoot = true;\nmodule.exports = { onlyInExtraRoot };\n');
fs.writeFileSync(path.join(gitFixture, 'tracked.txt'), 'initial content\n');
gitRun(['init', '-q']);
gitRun(['config', 'user.name', 'PeaBox Test']);
gitRun(['config', 'user.email', 'test@peabox.local']);
gitRun(['add', 'tracked.txt']);
gitRun(['commit', '-q', '-m', 'Initial commit']);
fs.writeFileSync(path.join(gitFixture, 'staged-by-test.txt'), 'added by E2E\n');

(async () => {
  const app = await electron.launch({
    args: ['main.js'],
    cwd: projectRoot,
    env: { ...process.env, PEABOX_TEST: '1' }
  });

  const pageErrors = [];

  try {
    const win = await app.firstWindow();
    win.on('pageerror', (err) => pageErrors.push(err.message));
    await win.waitForLoadState('domcontentloaded');

    assert.equal(await win.title(), 'PeaBox IDE');
    await win.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 30000 });
    await win.waitForSelector('#welcome');
    const appInfo = await win.evaluate(() => window.api.app.info());
    assert.equal(appInfo.version, pkg.version);
    assert.equal(appInfo.portable, false, 'TEST_MODE must not activate portable data mode');
    assert.equal(appInfo.portableDir, '');
    assert.equal(typeof appInfo.portableRequested, 'boolean');
    assert.equal(typeof appInfo.portableFallback, 'string');
    assert.equal(appInfo.testMode, true, 'E2E must suppress automatic onboarding');

    const localization = await win.evaluate(() => ({
      locale: document.documentElement.getAttribute('data-locale'),
      lang: document.documentElement.lang,
      skip: document.querySelector('.skip-link').textContent,
      explorerAria: document.querySelector('[data-view="explorer"]').getAttribute('aria-label'),
      available: window.PeaBoxRenderer.i18n.available()
    }));
    assert.equal(localization.locale, 'en');
    assert.equal(localization.lang, 'en');
    assert.equal(localization.skip, 'Skip to editor');
    assert.equal(localization.explorerAria, 'Explorer');
    assert.ok(localization.available.includes('en'));

    const terminalStatus = await win.evaluate(() => window.api.terminal.status());
    assert.equal(typeof terminalStatus.loaded, 'boolean');
    assert.equal(terminalStatus.platform, process.platform);
    assert.equal(typeof terminalStatus.prebuildFound, 'boolean');
    assert.equal(typeof terminalStatus.guidance, 'string');

    const releaseInfo = await win.evaluate(() => window.api.release.info());
    assert.equal(releaseInfo.version, pkg.version);
    assert.equal(releaseInfo.channel, 'stable');
    assert.equal(releaseInfo.autoUpdate, false);
    assert.equal(releaseInfo.configured, false);

    // A skip link moves keyboard focus straight to the editor.
    assert.equal(await win.locator('.skip-link').count(), 1);
    await win.locator('.skip-link').focus();
    await win.keyboard.press('Enter');
    await win.waitForFunction(() => document.activeElement && document.activeElement.id === 'editor');

    // Route the native folder picker to test folders without touching the OS dialog.
    const dialogRoots = [fixture, multiRoot];
    await app.evaluate(({ dialog }, roots) => {
      let index = 0;
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [roots[Math.min(index++, roots.length - 1)]]
      });
    }, dialogRoots);

    await win.click('#welcomeOpen');
    await win.waitForFunction(
      () => (document.getElementById('workspace').textContent || '').includes('fixture'),
      null,
      { timeout: 15000 }
    );

    // Plugin manifests are discovered from the authorized workspace and only
    // their declared contributions are registered; no plugin code is executed.
    await win.waitForFunction(
      () => window.PeaBoxRenderer.context.S.pluginCommands.some((c) => c.id === 'plugin.demo.hello.say'),
      null,
      { timeout: 5000 }
    );
    const pluginState = await win.evaluate(async () => {
      const root = window.PeaBoxRenderer.context.S.root;
      const result = await window.api.plugins.list(root);
      return {
        found: (result.plugins || []).some((p) => p.id === 'demo.hello' && !p.error),
        command: window.PeaBoxRenderer.context.S.pluginCommands.some((c) => c.id === 'plugin.demo.hello.say')
      };
    });
    assert.equal(pluginState.found, true);
    assert.equal(pluginState.command, true);

    // First-party extras use the same manifest channel but keep stable command
    // IDs, and the palette must not show duplicate rows for migrated commands.
    const firstParty = await win.evaluate(async () => {
      const result = await window.api.plugins.firstParty();
      const S = window.PeaBoxRenderer.context.S;
      const commandIds = window.PeaBoxRenderer.commands.commandList().map((c) => c.id);
      return {
        ids: (result.plugins || []).map((plugin) => plugin.id),
        registered: (S.pluginCommands || []).filter((c) => c.firstParty).map((c) => c.id),
        commandIds: commandIds
      };
    });
    assert.deepEqual(firstParty.ids, [
      'peabox.vim', 'peabox.notes', 'peabox.deploy', 'peabox.ssh', 'peabox.themes'
    ]);
    for (const id of ['view.vim', 'notes.open', 'deploy.run', 'remote.ssh', 'view.themePicker']) {
      assert.ok(firstParty.registered.includes(id), 'missing first-party runner: ' + id);
      assert.ok(firstParty.commandIds.includes(id), 'missing palette command: ' + id);
    }
    assert.equal(new Set(firstParty.commandIds).size, firstParty.commandIds.length);
    assert.ok(firstParty.commandIds.includes('kits.browse'));
    assert.ok(firstParty.commandIds.includes('kits.task'));
    assert.ok(firstParty.commandIds.includes('kits.catalog'));
    assert.ok(firstParty.commandIds.includes('kits.onboarding'));

    // Role kits are declarative: nine built-ins plus a workspace-local fixture.
    const kits = await win.evaluate(async () => {
      const S = window.PeaBoxRenderer.context.S;
      const builtIn = await window.api.kits.firstParty();
      const local = await window.api.kits.list(S.root);
      return {
        builtIn: (builtIn.kits || []).map((kit) => kit.id),
        local: (local.kits || []).map((kit) => kit.id)
      };
    });
    assert.deepEqual(kits.builtIn, [
      'peabox.web', 'peabox.python', 'peabox.go', 'peabox.rust', 'peabox.java',
      'peabox.php', 'peabox.mobile', 'peabox.devops', 'peabox.education'
    ]);
    assert.ok(kits.local.includes('fixture.local'));

    const sandbox = await win.evaluate(async () => {
      const ns = window.PeaBoxRenderer;
      const command = ns.context.S.pluginCommands.find((c) => c.id === 'plugin.demo.hello.say');
      const result = command ? await command.run({}) : null;
      return { result, status: ns.pluginRuntime.status() };
    });
    assert.deepEqual(sandbox.result, {
      ok: true,
      message: 'sandboxed-ok',
      noNode: true,
      noDom: true
    });
    assert.equal(sandbox.status.sandboxed, true);
    assert.ok(sandbox.status.active.includes('demo.hello'));

    const registry = await win.evaluate(
      () => window.api.plugins.registry(window.PeaBoxRenderer.context.S.root)
    );
    assert.equal(registry.configured, true);
    assert.equal(registry.signingConfigured, false);
    const registryEntry = (registry.plugins || []).find((p) => p.id === 'demo.hello');
    assert.ok(registryEntry);
    assert.equal(registryEntry.installed, true);
    assert.equal(registryEntry.verified, true);
    assert.equal(registryEntry.signatureVerified, false);
    assert.equal(registryEntry.signing, 'unsigned');

    await win.evaluate(() => { window.PeaBoxRenderer.lifecycle.openPluginRegistry(); });
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.textContent('#modalBody'), /Demo Plugin/);
    assert.match(await win.textContent('#modalBody'), /unsigned/);
    await win.locator('#modalFooter button').first().click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    // First-run onboarding is visible once, suggests one reviewed kit, and
    // applies only after a second explicit confirmation. E2E suppresses the
    // automatic prompt, so the command is invoked directly here.
    const onboardingRoles = await win.evaluate(() => ({
      roles: window.PeaBoxShared.kitRoles().map((role) => role.id),
      suggestion: window.PeaBoxShared.suggestKitForRole('python').kitId,
      status: window.PeaBoxRenderer.context.S.state.kitOnboarding.status
    }));
    assert.equal(onboardingRoles.roles.length, 9);
    assert.equal(onboardingRoles.suggestion, 'peabox.python');
    assert.equal(onboardingRoles.status, 'unseen');

    await win.evaluate(() => { window.PeaBoxRenderer.lifecycle.openKitOnboarding(); });
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.textContent('#modalBody'), /What do you build/);
    await win.locator('#modalBody div[data-role="python"]').click();
    await win.waitForFunction(() => document.getElementById('modalTitle').textContent.includes('Recommended Kit'));
    assert.match(await win.textContent('#modalBody'), /Python \/ Data/);
    assert.match(await win.textContent('#modalBody'), /Task commands stay inert/);
    await win.locator('#modalFooter button.primary').click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    const onboarded = await win.evaluate(() => {
      const ns = window.PeaBoxRenderer;
      const active = ns.context.activeKit();
      return {
        status: ns.context.S.state.kitOnboarding.status,
        suggestion: ns.context.S.state.kitOnboarding.suggestion,
        active: active && active.kitId
      };
    });
    assert.equal(onboarded.status, 'completed');
    assert.equal(onboarded.suggestion, 'peabox.python');
    assert.equal(onboarded.active, 'peabox.python');
    await win.waitForTimeout(400);
    const persistedOnboarding = await win.evaluate(() => window.api.app.loadState());
    assert.equal(persistedOnboarding.kitOnboarding.status, 'completed');
    await win.evaluate(() => { window.PeaBoxRenderer.lifecycle.restoreActiveKit(); });

    await win.evaluate(() => {
      const S = window.PeaBoxRenderer.context.S;
      S.state.kitOnboarding = { status: 'unseen', suggestion: '', updatedAt: '' };
      window.PeaBoxRenderer.lifecycle.openKitOnboarding();
    });
    await win.waitForSelector('#modal:not(.hidden)');
    await win.locator('#modalFooter button').first().click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));
    const skipped = await win.evaluate(() => ({
      status: window.PeaBoxRenderer.context.S.state.kitOnboarding.status,
      active: window.PeaBoxRenderer.context.activeKit()
    }));
    assert.equal(skipped.status, 'dismissed');
    assert.equal(skipped.active, null);

    await win.evaluate(() => { window.PeaBoxRenderer.lifecycle.openKitBrowser(); });
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.textContent('#modalBody'), /Fixture Kit/);
    assert.match(await win.textContent('#modalBody'), /Web \/ JS/);
    assert.match(await win.textContent('#modalBody'), /Switching captures only the values/);
    await win.locator('#modalFooter button').first().click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    // Switching kits restores the captured baseline before applying the next
    // patch. Unrelated settings and the profile snapshot must survive.
    const switched = await win.evaluate(async () => {
      const ns = window.PeaBoxRenderer;
      const s = ns.context.settings();
      s.fontFamily = 'Switch Test Font';
      const before = { tabSize: s.tabSize, formatOnSave: s.formatOnSave, fontFamily: s.fontFamily };
      const builtIn = await window.api.kits.firstParty();
      const local = await window.api.kits.list(ns.context.S.root);
      const web = builtIn.kits.find((kit) => kit.id === 'peabox.web');
      const python = builtIn.kits.find((kit) => kit.id === 'peabox.python');
      const fixture = local.kits.find((kit) => kit.id === 'fixture.local');
      ns.lifecycle.switchKit(web);
      const afterWeb = { tabSize: s.tabSize, formatOnSave: s.formatOnSave, fontFamily: s.fontFamily };
      ns.lifecycle.switchKit(python);
      const afterPython = { tabSize: s.tabSize, formatOnSaveLanguages: s.formatOnSaveLanguages, fontFamily: s.fontFamily };
      ns.lifecycle.switchKit(fixture);
      const activation = ns.context.activeKit();
      return {
        before,
        afterWeb,
        afterPython,
        activeId: activation && activation.kitId,
        snippets: activation ? activation.snippets.map((item) => item.prefix) : [],
        tasks: activation ? activation.tasks.map((item) => item.id) : [],
        profileMatches: s.profiles[s.activeProfileId].tabSize === s.tabSize
      };
    });
    assert.equal(switched.afterWeb.tabSize, 2);
    assert.equal(switched.afterWeb.formatOnSave, true);
    assert.equal(switched.afterWeb.fontFamily, 'Switch Test Font');
    assert.equal(switched.afterPython.tabSize, 4);
    assert.match(switched.afterPython.formatOnSaveLanguages, /python/);
    assert.equal(switched.activeId, 'fixture.local');
    assert.deepEqual(switched.snippets, ['fixture']);
    assert.deepEqual(switched.tasks, ['fixture.check']);
    assert.equal(switched.profileMatches, true);

    // Kit tasks are data: the browser lists them, but terminal input requires
    // a second explicit confirmation.
    await win.evaluate(() => { window.PeaBoxRenderer.lifecycle.runKitTaskFlow(); });
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.textContent('#modalBody'), /Fixture: Check/);
    assert.match(await win.textContent('#modalBody'), /npm test/);
    await win.locator('#modalFooter button').first().click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    const exportPath = path.join(os.tmpdir(), 'peabox-kit-export-e2e.json');
    await app.evaluate(({ dialog }, target) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
    }, exportPath);
    const exported = await win.evaluate(async () => {
      const ns = window.PeaBoxRenderer;
      const local = await window.api.kits.list(ns.context.S.root);
      const kit = (local.kits || []).find((item) => item.id === 'fixture.local');
      return window.api.kits.exportFile(kit);
    });
    assert.equal(exported, exportPath);
    const exportedKit = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
    assert.equal(exportedKit.schema, 1);
    assert.equal(exportedKit.id, 'fixture.local');
    assert.equal(exportedKit.settings.tabSize, 4);

    const restored = await win.evaluate(() => {
      const ns = window.PeaBoxRenderer;
      const s = ns.context.settings();
      ns.lifecycle.restoreActiveKit();
      return {
        tabSize: s.tabSize,
        formatOnSave: s.formatOnSave,
        fontFamily: s.fontFamily,
        active: ns.context.activeKit()
      };
    });
    assert.equal(restored.tabSize, switched.before.tabSize);
    assert.equal(restored.formatOnSave, switched.before.formatOnSave);
    assert.equal(restored.fontFamily, switched.before.fontFamily);
    assert.equal(restored.active, null);

    // Local kit install/update uses a native file picker, but main writes only
    // canonical JSON inside the authorized workspace.
    const installManifest = {
      schema: 1,
      id: 'e2e.installed',
      version: '1.0.0',
      name: 'E2E Installed Kit',
      description: 'Installed through a native dialog.',
      settings: { tabSize: 8, theme: 'dark' },
      plugins: [],
      snippets: [{ language: 'markdown', prefix: 'e2e', body: 'ok' }],
      tasks: [{ id: 'e2e.check', label: 'E2E Check', command: 'npm test' }]
    };
    fs.writeFileSync(installSource, JSON.stringify(installManifest));
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, installSource);
    const installed = await win.evaluate(async () => {
      const ns = window.PeaBoxRenderer;
      const result = await window.api.kits.installFile({ root: ns.context.S.root });
      const local = await window.api.kits.list(ns.context.S.root);
      return {
        result,
        found: (local.kits || []).some((kit) => kit.id === 'e2e.installed')
      };
    });
    assert.equal(installed.result.ok, true);
    assert.equal(installed.result.updated, false);
    assert.equal(installed.found, true);
    assert.equal(installed.result.path, path.join(installedKitDir, 'peabox-kit.json'));
    const installedKit = JSON.parse(fs.readFileSync(installed.result.path, 'utf8'));
    assert.equal(installedKit.schema, 1);
    assert.equal(installedKit.version, '1.0.0');
    assert.equal(installedKit.settings.tabSize, 8);

    fs.writeFileSync(installSource, JSON.stringify(Object.assign({}, installManifest, { version: '1.1.0' })));
    const updated = await win.evaluate(async () => {
      return window.api.kits.installFile({
        root: window.PeaBoxRenderer.context.S.root,
        expectedId: 'e2e.installed'
      });
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.updated, true);
    assert.equal(JSON.parse(fs.readFileSync(updated.path, 'utf8')).version, '1.1.0');

    const mismatched = await win.evaluate(async () => {
      return window.api.kits.installFile({
        root: window.PeaBoxRenderer.context.S.root,
        expectedId: 'fixture.local'
      });
    });
    assert.equal(mismatched.ok, false);
    assert.match(mismatched.error, /different kit/);
    assert.equal(JSON.parse(fs.readFileSync(updated.path, 'utf8')).version, '1.1.0');

    const rejectedRoot = await win.evaluate(
      (outside) => window.api.kits.installFile({ root: outside }),
      os.tmpdir()
    );
    assert.equal(rejectedRoot.ok, false);
    assert.match(rejectedRoot.error, /workspace/i);

    await win.evaluate(() => { window.PeaBoxRenderer.lifecycle.openKitBrowser(); });
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.textContent('#modalBody'), /Install from File…/);
    assert.match(await win.textContent('#modalBody'), /Update…/);
    await win.locator('#modalFooter button').first().click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    // The curated catalog pins canonical manifest hashes. An exported entry
    // installs only when its locally chosen file still matches that hash.
    const catalogEntry = await win.evaluate(async () => {
      const result = await window.api.kits.catalog();
      return (result.catalog.kits || []).find((kit) => kit.id === 'peabox.go');
    });
    assert.ok(catalogEntry);
    assert.equal(catalogEntry.reviewed, true);
    assert.match(catalogEntry.sha256, /^[a-f0-9]{64}$/);
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, catalogSource);
    const exportTarget = await win.evaluate(async (id) => {
      const result = await window.api.kits.firstParty();
      const kit = (result.kits || []).find((item) => item.id === id);
      return window.api.kits.exportFile(kit);
    }, catalogEntry.id);
    assert.equal(exportTarget, catalogSource);
    assert.equal(
      crypto.createHash('sha256').update(fs.readFileSync(catalogSource, 'utf8')).digest('hex'),
      catalogEntry.sha256
    );

    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, catalogSource);
    const catalogInstall = await win.evaluate(async (entry) => {
      return window.api.kits.installFile({
        root: window.PeaBoxRenderer.context.S.root,
        expectedId: entry.id,
        expectedSha256: entry.sha256
      });
    }, catalogEntry);
    assert.equal(catalogInstall.ok, true);
    assert.equal(catalogInstall.path, path.join(catalogKitDir, 'peabox-kit.json'));
    assert.equal(
      crypto.createHash('sha256').update(fs.readFileSync(catalogInstall.path, 'utf8')).digest('hex'),
      catalogEntry.sha256
    );

    const tampered = JSON.parse(fs.readFileSync(catalogSource, 'utf8'));
    tampered.name = 'Tampered Go Kit';
    fs.writeFileSync(catalogSource, JSON.stringify(tampered));
    const rejectedHash = await win.evaluate(async (entry) => {
      return window.api.kits.installFile({
        root: window.PeaBoxRenderer.context.S.root,
        expectedId: entry.id,
        expectedSha256: entry.sha256
      });
    }, catalogEntry);
    assert.equal(rejectedHash.ok, false);
    assert.match(rejectedHash.error, /hash/i);
    assert.equal(
      crypto.createHash('sha256').update(fs.readFileSync(catalogInstall.path, 'utf8')).digest('hex'),
      catalogEntry.sha256
    );

    await win.evaluate(() => { window.PeaBoxRenderer.lifecycle.openKitCatalog(); });
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.textContent('#modalBody'), /Maintainer-reviewed offline catalog/);
    assert.match(await win.textContent('#modalBody'), /Go \/ Cloud/);
    await win.locator('#modalFooter button').first().click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    // A workspace-local team policy stays read-only and blocks disallowed kits
    // before any settings baseline is captured. No account or network is used.
    const policyProbe = await win.evaluate(async () => {
      const ns = window.PeaBoxRenderer;
      const loaded = ns.context.S.teamPolicy;
      const builtIn = await window.api.kits.firstParty();
      const blocked = (builtIn.kits || []).find((kit) => kit.id === 'peabox.rust');
      const before = ns.context.settings().fontFamily;
      const switched = ns.lifecycle.switchKit(blocked);
      return {
        configured: loaded && loaded.configured,
        name: loaded && loaded.policy && loaded.policy.name,
        file: loaded && loaded.file,
        allow: loaded && loaded.policy && loaded.policy.kitAllowlist.length,
        deny: loaded && loaded.policy && loaded.policy.kitDenylist.length,
        switched,
        unchanged: ns.context.settings().fontFamily === before,
        active: ns.context.activeKit()
      };
    });
    assert.equal(policyProbe.configured, true);
    assert.equal(policyProbe.name, 'PeaBox E2E Policy');
    assert.equal(policyProbe.file, '.peabox/team-policy.json');
    assert.equal(policyProbe.allow, 4);
    assert.equal(policyProbe.deny, 1);
    assert.equal(policyProbe.switched, false);
    assert.equal(policyProbe.unchanged, true);

    await win.click('#settingsBtn');
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.textContent('#modalBody'), /Team Policy/);
    assert.match(await win.textContent('#modalBody'), /PeaBox E2E Policy/);
    assert.match(await win.textContent('#modalBody'), /allow 4 · deny 1/);
    await win.locator('#modalFooter button').first().click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    // Regression: a nested folder must render instead of crashing.
    await win.waitForSelector('.tree-row');
    await win.locator('.tree-row', { hasText: 'src' }).first().click();
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('.tree-row')).some((n) => n.textContent.includes('deep')),
      null,
      { timeout: 10000 }
    );
    await win.locator('.tree-row', { hasText: 'deep' }).first().click();
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('.tree-row')).some((n) => n.textContent.includes('leaf.js')),
      null,
      { timeout: 10000 }
    );
    await win.locator('.tree-row', { hasText: 'leaf.js' }).first().click();
    await win.waitForFunction(() => document.querySelectorAll('.tab').length === 1);
    assert.ok(await win.evaluate(() => !!window.monaco && !!document.querySelector('.monaco-editor')), 'Monaco did not initialize');

    // Applied kit snippets join the built-in Insert Snippet picker.
    const snippetKit = await win.evaluate(async () => {
      const ns = window.PeaBoxRenderer;
      const local = await window.api.kits.list(ns.context.S.root);
      const kit = (local.kits || []).find((item) => item.id === 'fixture.local');
      ns.lifecycle.switchKit(kit);
      return ns.context.activeKit().kitId;
    });
    assert.equal(snippetKit, 'fixture.local');
    await win.evaluate(() => { window.PeaBoxRenderer.editorTools.insertSnippetFlow(); });
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.textContent('#modalBody'), /fixture · Fixture Kit/);
    await win.locator('#modalFooter button').first().click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));
    await win.evaluate(() => { window.PeaBoxRenderer.lifecycle.restoreActiveKit(); });

    // Regression: real Monaco language workers must load from the portable
    // file:// build. The inert placeholder used before v0.23.1 returned no
    // TypeScript completions.
    const tsWorkerReady = await win.evaluate(async () => {
      const check = async () => {
        const model = window.monaco.editor.getModels().find((m) => m.uri.path.endsWith('leaf.js'));
        const tsApi = window.monaco.languages.typescript;
        if (!model || !tsApi || typeof tsApi.getJavaScriptWorker !== 'function') return false;
        const getWorker = await tsApi.getJavaScriptWorker();
        const worker = await getWorker(model.uri);
        const result = await worker.getCompletionsAtPosition(
          model.uri.toString(),
          Math.max(0, model.getValue().length - 1)
        );
        return !!(result && Array.isArray(result.entries));
      };
      return await Promise.race([
        check(),
        new Promise((resolve) => setTimeout(() => resolve(false), 15000))
      ]);
    });
    assert.ok(tsWorkerReady, 'Monaco TypeScript worker did not respond');

    // Language profiles must detect workspace markers without any setup.
    await win.keyboard.press('Control+Shift+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', '>Language Profiles');
    await win.waitForFunction(
      () => (document.getElementById('command-palette-results').textContent || '').includes('Language Profiles'),
      null,
      { timeout: 10000 }
    );
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('Language Profiles')),
      null,
      { timeout: 10000 }
    );
    await win.press('#command-palette-input', 'Enter');
    await win.waitForSelector('#modal:not(.hidden)');
    await win.waitForFunction(
      () => {
        const text = document.getElementById('modalBody').textContent || '';
        const ids = ['javascript', 'python', 'go', 'rust', 'cpp', 'csharp', 'java', 'php', 'ruby', 'sql', 'shell'];
        return text.includes('JavaScript / TypeScript') && text.includes('detected') && text.includes('built-in') &&
          ids.every((id) => !!document.querySelector('#modalBody [data-profile="' + id + '"]'));
      },
      null,
      { timeout: 10000 }
    );
    await win.keyboard.press('Escape');
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    // Open a top-level file as well.
    await win.locator('.tree-row', { hasText: 'app.py' }).first().click();
    await win.waitForFunction(() => document.querySelectorAll('.tab').length === 2);

    // Quick open: Ctrl+P filters the workspace file list and opens on Enter.
    await win.keyboard.press('Control+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', 'leaf.js');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('leaf.js')),
      null,
      { timeout: 10000 }
    );
    assert.match(
      await win.getAttribute('#command-palette-input', 'aria-activedescendant'),
      /^palette-option-\d+$/
    );
    await win.press('#command-palette-input', 'Enter');
    await win.waitForFunction(
      () => document.getElementById('command-palette-overlay').classList.contains('hidden') &&
        document.querySelector('.tab.active') &&
        document.querySelector('.tab.active').textContent.includes('leaf.js'),
      null,
      { timeout: 10000 }
    );

    // Go to symbol: Ctrl+Shift+O jumps inside the active document.
    await win.locator('.tree-row', { hasText: 'app.py' }).first().click();
    await win.waitForFunction(
      () => document.querySelector('.tab.active') &&
        document.querySelector('.tab.active').textContent.includes('app.py')
    );
    await win.keyboard.press('Control+Shift+O');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', '@greet');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('greet')),
      null,
      { timeout: 10000 }
    );
    await win.press('#command-palette-input', 'Enter');
    await win.waitForFunction(
      () => document.getElementById('position').textContent === 'Ln 4, Col 5',
      null,
      { timeout: 10000 }
    );
    assert.equal(
      await win.evaluate(() => document.getElementById('command-palette-overlay').classList.contains('hidden')),
      true,
      'symbol palette did not close after jumping'
    );

    // Search across files, including the nested fixture.
    await win.click('[data-view="search"]');
    assert.equal(await win.getAttribute('#searchSummary', 'aria-live'), 'polite');
    assert.equal(await win.getAttribute('#status', 'aria-live'), 'polite');
    await win.fill('#searchInput', 'search marker');
    await win.press('#searchInput', 'Enter');
    await win.waitForSelector('.search-hit', { timeout: 15000 });
    assert.ok((await win.locator('.search-hit').count()) >= 1, 'expected search hits');

    // Ctrl+= adjusts and persists the editor font size.
    const fontBefore = await win.evaluate(async () => (await window.api.app.loadState()).settings.fontSize);
    await win.keyboard.press('Control+=');
    await win.waitForFunction(
      async (before) => (await window.api.app.loadState()).settings.fontSize === before + 1,
      fontBefore,
      { timeout: 8000 }
    );

    // Theme toggle flips the document root.
    await win.click('#themeBtn');
    assert.equal(await win.evaluate(() => document.documentElement.dataset.theme), 'light');
    await win.waitForFunction(
      async () => (await window.api.app.loadState()).settings.monacoTheme === 'peabox-light',
      null,
      { timeout: 8000 }
    );

    // The named theme picker previews live, cancels cleanly and persists Apply.
    const originalThemeId = await win.evaluate(() => document.documentElement.dataset.themeId);
    const openThemePicker = async () => {
      await win.keyboard.press('Control+Shift+P');
      await win.waitForSelector('#command-palette-overlay:not(.hidden)');
      await win.fill('#command-palette-input', '>Choose Theme');
      await win.waitForFunction(
        () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
          .some((n) => n.textContent.includes('Choose Theme')),
        null,
        { timeout: 10000 }
      );
      await win.press('#command-palette-input', 'Enter');
      await win.waitForSelector('#modal:not(.hidden)');
    };
    await openThemePicker();
    const pickerText = await win.textContent('#modalBody');
    assert.ok(pickerText.includes('PeaBox Dark') && pickerText.includes('Solarized Dark') && pickerText.includes('High Contrast'));
    await win.locator('.theme-item[data-theme-id="peabox-solarized-dark"]').click();
    await win.waitForFunction(
      () => document.documentElement.dataset.themeId === 'peabox-solarized-dark' &&
        document.documentElement.dataset.theme === 'dark'
    );
    assert.equal(await win.locator('.theme-item.selected').getAttribute('data-theme-id'), 'peabox-solarized-dark');
    await win.locator('#modalFooter button', { hasText: 'Cancel' }).click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));
    await win.waitForFunction(
      (id) => document.documentElement.dataset.themeId === id,
      originalThemeId
    );

    await openThemePicker();
    await win.locator('.theme-item[data-theme-id="peabox-solarized-dark"]').click();
    await win.locator('#modalFooter button.primary', { hasText: 'Apply' }).click();
    await win.waitForFunction(
      () => document.getElementById('modal').classList.contains('hidden') &&
        document.documentElement.dataset.themeId === 'peabox-solarized-dark'
    );
    await win.waitForFunction(
      async () => (await window.api.app.loadState()).settings.monacoTheme === 'peabox-solarized-dark',
      null,
      { timeout: 8000 }
    );

    await openThemePicker();
    await win.locator(`.theme-item[data-theme-id="${originalThemeId}"]`).click();
    await win.locator('#modalFooter button.primary', { hasText: 'Apply' }).click();
    await win.waitForFunction(
      async (id) => (await window.api.app.loadState()).settings.monacoTheme === id,
      originalThemeId,
      { timeout: 8000 }
    );

    // Settings modal opens and closes.
    await win.click('#settingsBtn');
    await win.waitForSelector('#modal:not(.hidden)');
    await win.click('#modalFooter button.primary');
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    // Command palette opens.
    await win.click('#commandButton');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.press('#command-palette-input', 'Escape');
    await win.waitForFunction(() => document.getElementById('command-palette-overlay').classList.contains('hidden'));

    // Create a file through the explorer context menu (custom modal + Enter).
    await win.click('[data-view="explorer"]');
    await win.waitForSelector('.tree-row');
    await win.locator('.tree-row', { hasText: 'src' }).first().click({ button: 'right' });
    await win.waitForSelector('#contextMenu:not(.hidden)');
    await win.locator('#contextMenu .context-item', { hasText: 'New File' }).click();
    await win.waitForSelector('#modal:not(.hidden)');
    await win.fill('#modalBody input', 'created-by-test.js');
    await win.press('#modalBody input', 'Enter');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('.tree-row')).some((n) => n.textContent.includes('created-by-test.js')),
      null,
      { timeout: 10000 }
    );
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('.tab')).some((t) => t.textContent.includes('created-by-test.js')),
      null,
      { timeout: 10000 }
    );
    await win.keyboard.type('const createdByTest = true;', { delay: 15 });
    await win.keyboard.press('Control+S');
    await win.waitForFunction(
      () => !document.querySelector('.tab.active').classList.contains('dirty'),
      null,
      { timeout: 10000 }
    );

    // Open File dialog adds a file tab straight from disk.
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, path.join(fixture, 'notes.txt'));
    await win.keyboard.press('Control+Alt+O');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('.tab')).some((t) => t.textContent.includes('notes.txt')),
      null,
      { timeout: 10000 }
    );

    // The Run panel forwards stdin so interactive programs can read input.
    await win.keyboard.press('Control+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', 'run-input.js');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('run-input.js')),
      null,
      { timeout: 10000 }
    );
    await win.press('#command-palette-input', 'Enter');
    await win.waitForFunction(
      () => document.querySelector('.tab.active') &&
        document.querySelector('.tab.active').textContent.includes('run-input.js'),
      null,
      { timeout: 10000 }
    );
    await win.keyboard.press('F5');
    await win.waitForSelector('#runInputRow:not(.hidden)', { timeout: 15000 });
    await win.waitForFunction(
      () => document.getElementById('output').textContent.includes('Name? '),
      null,
      { timeout: 15000 }
    );
    await win.fill('#runInput', 'PeaBox');
    await win.press('#runInput', 'Enter');
    await win.waitForFunction(
      () => document.getElementById('output').textContent.includes('Hello, PeaBox! Interactive input works.'),
      null,
      { timeout: 15000 }
    );
    await win.waitForFunction(
      () => document.getElementById('runStatus').textContent === 'Finished',
      null,
      { timeout: 15000 }
    );

    // Terminal: a live xterm backed by node-pty must accept keyboard input.
    if (!(await win.isVisible('#panel'))) await win.click('#panelBtn');
    await win.waitForSelector('#panel:not(.hidden)');
    await win.click('#newTerminal');
    await win.waitForSelector('.xterm', { timeout: 20000 });
    assert.ok(
      await win.evaluate(() => document.getElementById('terminalError').classList.contains('hidden')),
      'terminal reported an error instead of starting'
    );

    await win.click('.terminal-pane.active .xterm');
    await win.keyboard.type('echo PEABOX_TERMINAL_OK', { delay: 25 });
    await win.keyboard.press('Enter');
    await win.waitForFunction(
      () => (document.querySelector('.terminal-pane.active .xterm-rows') || {}).textContent?.includes('PEABOX_TERMINAL_OK'),
      null,
      { timeout: 20000 }
    );

    // Regression: Run Task must reach the terminal through api.terminal.input.
    await win.keyboard.press('Control+Shift+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', '>npm script');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('Task: Run npm script')),
      null,
      { timeout: 10000 }
    );
    await win.locator('#command-palette-results .palette-item', { hasText: 'Task: Run npm script' }).first().click();
    await win.waitForSelector('#modal:not(.hidden)', { timeout: 10000 });
    await win.locator('#modalBody .modal-item', { hasText: 'peabox-task-check' }).first().click();
    await win.waitForFunction(
      () => (document.querySelector('.terminal-pane.active .xterm-rows') || {}).textContent?.includes('PEABOX_TASK_OK'),
      null,
      { timeout: 25000 }
    );

    await win.keyboard.press('Escape');
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    assert.equal(
      fs.readFileSync(createdPath, 'utf8').trim(),
      'const createdByTest = true;',
      'created file was not saved to disk'
    );

    // Replace in files previews the edit, writes it atomically and can be reversed.
    await win.click('[data-view="search"]');
    if (await win.locator('#searchReplaceRow').evaluate((n) => n.classList.contains('hidden'))) {
      await win.click('#searchReplaceToggle');
    }
    const replaceText = async (from, to) => {
      let querySet = false;
      for (let attempt = 0; attempt < 3 && !querySet; attempt++) {
        // A previous search can still be rendered; clear it so the summary we
        // wait on can only come from this query, even if a focus timer fires.
        await win.click('#searchClear');
        await win.fill('#searchInput', from);
        try {
          await win.waitForFunction(
            (query) => document.getElementById('searchInput').value === query,
            from,
            { timeout: 2000 }
          );
          querySet = true;
        } catch { /* reapply the query if a focus handler restored stale text */ }
      }
      assert.ok(querySet, 'search query was not applied before replace');
      let matched = false;
      // The newly created file can arrive through the watcher a beat after the
      // save; re-run the same query if the first pass raced that refresh.
      for (let attempt = 0; attempt < 3 && !matched; attempt++) {
        await win.press('#searchInput', 'Enter');
        try {
          await win.waitForFunction(
            (query) => document.getElementById('searchInput').value === query &&
              document.getElementById('searchSummary').textContent === '1 result in 1 file',
            from,
            { timeout: 4000 }
          );
          matched = true;
        } catch { /* retry the identical query */ }
      }
      if (!matched) {
        const diag = await win.evaluate(() => ({
          input: document.getElementById('searchInput').value,
          summary: document.getElementById('searchSummary').textContent,
          results: Array.from(document.querySelectorAll('.search-file, .search-result')).slice(0, 5).map((n) => n.textContent)
        }));
        throw new Error('Search summary did not stabilize: ' + JSON.stringify(diag));
      }
      await win.fill('#replaceInput', to);
      await win.click('#replaceAllBtn');
      await win.waitForSelector('#modal:not(.hidden)');
      assert.match(await win.textContent('#modalBody'), /1 match in 1 file/);
      await win.locator('#modalFooter button.primary').click();
      await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));
    };
    await replaceText('createdByTest', 'createdByTestRenamed');
    await win.waitForFunction(
      async (p) => (await window.api.file.read(p)).content.includes('createdByTestRenamed'),
      createdPath,
      { timeout: 10000 }
    );
    await replaceText('createdByTestRenamed', 'createdByTest');
    await win.waitForFunction(
      async (p) => (await window.api.file.read(p)).content.includes('const createdByTest = true;'),
      createdPath,
      { timeout: 10000 }
    );

    // Profile formatter settings are visible and persist. Checked last so the
    // rest of the suite is not affected by an external formatter on save.
    await win.click('#settingsBtn');
    await win.waitForSelector('#modal:not(.hidden)');
    assert.ok((await win.textContent('#modalBody')).includes('Profile Formatters'));
    await win.locator('.settings-row', { hasText: 'Format with language profile' }).locator('input').check();
    await win.click('#modalFooter button.primary');
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));
    await win.waitForFunction(
      async () => (await window.api.app.loadState()).settings.profileFormatOnSave === true,
      null,
      { timeout: 8000 }
    );

    // Formatter commands come only from the bundled registry, never from renderer input.
    const formatGuard = await win.evaluate(() => window.api.format.text({ profileId: 'not-a-profile', file: '', text: '' }));
    assert.strictEqual(formatGuard.ok, false);
    assert.match(formatGuard.error, /No formatter is bundled/);

    // Keybinding editor renders the full registry and flags conflicting chords.
    await win.keyboard.press('Control+Shift+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', '>Keyboard Shortcuts');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('Edit Keyboard Shortcuts')),
      null,
      { timeout: 10000 }
    );
    await win.locator('#command-palette-results .palette-item', { hasText: 'Edit Keyboard Shortcuts' }).first().click();
    await win.waitForSelector('#modal:not(.hidden)');
    await win.waitForSelector('#modalBody [data-binding="file.save"]');
    assert.ok((await win.locator('#modalBody .key-row').count()) >= 50, 'expected full keybinding registry');
    await win.fill('#modalBody [data-binding="palette.files"] input', 'Ctrl+Shift+P');
    await win.waitForFunction(
      () => (document.querySelector('#modalBody .key-conflict') || {}).textContent?.includes('Conflicts'),
      null,
      { timeout: 8000 }
    );
    assert.equal(await win.locator('#modalBody [data-binding="palette.files"].conflict').count(), 1);
    await win.locator('#modalFooter button', { hasText: 'Cancel' }).click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));
    const savedBindings = await win.evaluate(async () => (await window.api.app.loadState()).settings.keybindings || {});
    assert.ok(!Object.prototype.hasOwnProperty.call(savedBindings, 'palette.files'));

    // Settings profiles are listed and switching persists the active profile.
    await win.click('#settingsBtn');
    await win.waitForSelector('#modal:not(.hidden)');
    assert.ok((await win.textContent('#modalBody')).includes('Profiles & Sync'));
    assert.ok((await win.textContent('#modalBody')).includes('Git Sync'));
    assert.equal(await win.locator('.settings-row', { hasText: 'Local repository' }).locator('button').count(), 3);
    assert.equal(await win.locator('.settings-row', { hasText: 'Local repository' }).locator('button', { hasText: 'Push to Git…' }).isDisabled(), true);
    const profileOptions = await win.locator('#modalBody select').first().locator('option').allTextContents();
    assert.ok(profileOptions.includes('Work'), 'work profile is missing');
    assert.ok(profileOptions.includes('Personal'), 'personal profile is missing');
    assert.ok(profileOptions.includes('Education'), 'education profile is missing');
    await win.locator('#modalBody select').first().selectOption('work');
    await win.waitForFunction(
      async () => (await window.api.app.loadState()).settings.activeProfileId === 'work',
      null,
      { timeout: 8000 }
    );
    await win.waitForSelector('#modal:not(.hidden)');
    await win.locator('#modalFooter button', { hasText: 'Cancel' }).click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));

    // Quick workspace switching is reachable from the keyboard and lists recents.
    await win.keyboard.press('Control+Alt+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    assert.equal(await win.inputValue('#command-palette-input'), '%');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('fixture')),
      null,
      { timeout: 8000 }
    );
    await win.keyboard.press('Escape');
    await win.waitForFunction(() => document.getElementById('command-palette-overlay').classList.contains('hidden'));

    // LSP rename and breakpoints use main-process stubs so the real renderer
    // flows (F2 modal, Monaco edits, F9 decorations and DAP requests) are tested.
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      globalThis.__peaboxProbe = { renames: [], breakpoints: [] };
      const nativePath = (uri) => {
        let raw = String(uri || '').replace(/^file:\/\//, '');
        try { raw = decodeURIComponent(raw); } catch { /* already decoded */ }
        const normal = raw.replace(/^\/([A-Za-z]:)/, (_, drive) => drive.toUpperCase());
        return process.platform === 'win32' ? normal.replace(/\//g, '\\') : normal;
      };

      ipcMain.removeHandler('lsp:list');
      ipcMain.handle('lsp:list', async () => ({
        servers: [{ id: 'stub-lsp', alive: true, capabilities: {} }]
      }));

      ipcMain.removeHandler('lsp:rename');
      ipcMain.handle('lsp:rename', async (_, payload) => {
        globalThis.__peaboxProbe.renames.push(payload);
        const changes = {};
        changes['file://' + nativePath(payload.uri)] = [{
          range: {
            start: payload.position,
            end: {
              line: payload.position.line,
              character: payload.position.character + 5
            }
          },
          newText: payload.newName
        }];
        return { ok: true, id: payload.id, result: { changes } };
      });

      ipcMain.removeHandler('dap:start');
      ipcMain.handle('dap:start', async (_, payload) => ({
        ok: true, id: (payload && payload.id) || 'stub-debug'
      }));
      ipcMain.removeHandler('dap:stop');
      ipcMain.handle('dap:stop', async () => ({ ok: true }));
      ipcMain.removeHandler('dap:request');
      ipcMain.handle('dap:request', async (_, payload) => {
        if (payload.method === 'setBreakpoints') {
          globalThis.__peaboxProbe.breakpoints.push(payload.params);
        }
        if (payload.method === 'initialize') {
          setTimeout(() => {
            const target = BrowserWindow.getAllWindows()[0];
            if (target) target.webContents.send('dap:event', {
              id: payload.id, event: 'initialized', body: {}
            });
          }, 25);
        }
        return { ok: true, id: payload.id, method: payload.method, result: {} };
      });
    });

    await win.keyboard.press('Control+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', 'app.py');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('app.py')),
      null,
      { timeout: 10000 }
    );
    await win.press('#command-palette-input', 'Enter');
    await win.waitForFunction(
      () => document.querySelector('.tab.active') &&
        document.querySelector('.tab.active').textContent.includes('app.py'),
      null,
      { timeout: 10000 }
    );
    const originalAppPy = await win.evaluate(() => {
      const model = window.monaco.editor.getModels().find((m) => m.uri.path.endsWith('app.py'));
      return model ? model.getValue() : '';
    });
    assert.ok(originalAppPy.includes('def greet('), 'app.py fixture was not opened');

    await win.evaluate(() => {
      const editor = window.monaco.editor.getEditors()[0];
      editor.setPosition({ lineNumber: 4, column: 5 });
      editor.focus();
    });
    await win.waitForFunction(
      () => document.getElementById('position').textContent === 'Ln 4, Col 5',
      null,
      { timeout: 8000 }
    );
    await win.keyboard.press('F2');
    await win.waitForSelector('#modal:not(.hidden)', { timeout: 10000 });
    assert.equal(await win.textContent('#modalTitle'), 'Rename Symbol');
    await win.fill('#modalBody input', 'greetRenamed');
    await win.locator('#modalFooter button.primary').click();
    await win.waitForFunction(
      () => window.monaco.editor.getModels()
        .some((m) => m.uri.path.endsWith('app.py') && m.getValue().includes('def greetRenamed(')),
      null,
      { timeout: 10000 }
    );
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#toasts .toast.success'))
        .some((n) => n.textContent.includes('Renamed via language server')),
      null,
      { timeout: 8000 }
    );
    const renameProbe = await app.evaluate(() => globalThis.__peaboxProbe.renames);
    assert.equal(renameProbe.length, 1);
    assert.equal(renameProbe[0].newName, 'greetRenamed');
    assert.deepEqual(renameProbe[0].position, { line: 3, character: 4 });
    await win.evaluate((original) => {
      const model = window.monaco.editor.getModels().find((m) => m.uri.path.endsWith('app.py'));
      if (model) model.setValue(original);
    }, originalAppPy);

    await win.keyboard.press('Control+Shift+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', '>Debug: Start Debugging');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('Debug: Start Debugging')),
      null,
      { timeout: 10000 }
    );
    await win.press('#command-palette-input', 'Enter');
    await win.waitForSelector('#modal:not(.hidden)', { timeout: 10000 });
    await win.locator('#modalFooter button.primary').click();
    await win.waitForFunction(
      () => document.getElementById('debugState').textContent === 'running',
      null,
      { timeout: 15000 }
    );

    await win.evaluate(() => {
      const editor = window.monaco.editor.getEditors()[0];
      editor.setPosition({ lineNumber: 2, column: 1 });
      editor.focus();
    });
    await win.keyboard.press('F9');
    await win.waitForFunction(
      () => document.querySelectorAll('.peabox-breakpoint').length === 1,
      null,
      { timeout: 10000 }
    );
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#toasts .toast.info'))
        .some((n) => n.textContent.includes('Breakpoint set at line 2.')),
      null,
      { timeout: 8000 }
    );
    await win.waitForTimeout(300);
    const breakpointProbe = await app.evaluate(() => globalThis.__peaboxProbe.breakpoints);
    assert.ok(breakpointProbe.length >= 1, 'expected a DAP setBreakpoints request');
    assert.match(breakpointProbe[breakpointProbe.length - 1].source.path, /app\.py$/);
    assert.equal(breakpointProbe[breakpointProbe.length - 1].breakpoints[0].line, 2);
    await win.keyboard.press('F9');
    await win.waitForFunction(
      () => document.querySelectorAll('.peabox-breakpoint').length === 0,
      null,
      { timeout: 8000 }
    );
    await win.click('#debugStop');
    await win.waitForFunction(
      () => document.getElementById('debugState').textContent === '',
      null,
      { timeout: 8000 }
    );
    await win.click('[data-view="explorer"]');
    await win.waitForSelector('#explorerView:not(.hidden)');

    // Multi-root workspaces persist, index every root in quick open and allow removal.
    // The Open File test replaced the dialog stub, so point folder pickers at the extra root.
    await app.evaluate(({ dialog }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
    }, multiRoot);
    await win.keyboard.press('Control+Shift+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', '>Add Folder to Workspace');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('Add Folder to Workspace')),
      null,
      { timeout: 10000 }
    );
    await win.press('#command-palette-input', 'Enter');
    await win.waitForFunction(() => document.querySelectorAll('.tree-root-header').length === 2, null, { timeout: 10000 });
    await win.waitForFunction(
      async () => (await window.api.app.loadState()).roots?.some((p) => p.includes('multi-root-fixture')),
      null,
      { timeout: 8000 }
    );
    await win.keyboard.press('Control+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', 'multi-root-only');
    await win.waitForFunction(
      () => (document.getElementById('command-palette-results').textContent || '').includes('multi-root-only.js'),
      null,
      { timeout: 10000 }
    );
    await win.keyboard.press('Escape');
    await win.click('[data-view="explorer"]');
    await win.waitForSelector('#explorerView:not(.hidden)');
    await win.locator('.tree-root-header .root-remove').click();
    await win.waitForFunction(() => document.querySelectorAll('.tree-root-header').length === 1, null, { timeout: 8000 });
    await win.waitForFunction(
      async () => !(await window.api.app.loadState()).roots?.some((p) => p.includes('multi-root-fixture')),
      null,
      { timeout: 8000 }
    );

    // Source Control stages and commits a real repository without leaving the UI.
    await app.evaluate(({ dialog }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
    }, gitFixture);
    await win.click('#workspaceBtn');
    await win.waitForFunction(
      (name) => (document.getElementById('workspace').textContent || '').includes(name),
      gitFixtureName,
      { timeout: 15000 }
    );
    await win.click('[data-view="git"]');
    await win.waitForSelector('#gitView:not(.hidden)');
    await win.waitForFunction(
      () => (document.getElementById('gitSummary').textContent || '').includes('1 change'),
      null,
      { timeout: 15000 }
    );
    await win.click('#gitStageAll');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('.git-section-title'))
        .some((n) => n.textContent.includes('Staged Changes')),
      null,
      { timeout: 15000 }
    );
    await win.fill('#commitMessage', 'PeaBox E2E commit');
    await win.click('#commitBtn');
    await win.waitForFunction(
      () => (document.getElementById('gitSummary').textContent || '').includes('working tree clean'),
      null,
      { timeout: 20000 }
    );
    assert.equal(gitRun(['log', '-1', '--pretty=%s']).trim(), 'PeaBox E2E commit');
    assert.equal(gitRun(['status', '--porcelain']).trim(), '');

    // Phase 2 workbench. Main-process stubs keep the smoke test read-only while
    // exercising every new preload channel and the permission/agent UI flows.
    await app.evaluate(({ ipcMain }) => {
      const probe = {
        toolCalls: [], permissions: [], proposals: [], applied: [], rejected: [],
        reverted: [], indexed: false, auditCleared: false, capUsd: 2
      };
      const state = { capUsd: 2 };
      globalThis.__peaboxPhase2Probe = probe;
      const handlers = {
        'mcp:listServers': () => ({
          servers: [
            { id: 'workspace', label: 'Workspace (local)', transport: 'builtin', enabled: true, builtin: true, tools: ['files', 'read'], url: '', command: '', args: [], allowed: false },
            { id: 'search', label: 'Search (local)', transport: 'builtin', enabled: true, builtin: true, tools: ['find'], url: '', command: '', args: [], allowed: false }
          ]
        }),
        'mcp:listTools': () => ({ tools: [{ id: 'search.find', server: 'search', name: 'find', label: 'Search (local)', builtin: true }] }),
        'mcp:callTool': (_, payload) => { probe.toolCalls.push(payload); return { ok: true, server: payload.server, tool: payload.tool, result: { count: 1, hits: [{ path: 'note.txt', preview: 'stub hit' }] } }; },
        'mcp:permission': (_, payload) => { probe.permissions.push(payload); return { ok: true, decision: payload.decision }; },
        'mcp:audit': () => ({ entries: [] }),
        'mcp:clearAudit': () => { probe.auditCleared = true; return { ok: true }; },
        'mcp:configure': () => ({ servers: [] }),
        'agent:plan': () => ({ ok: true, steps: [{ title: 'Inspect' }] }),
        'agent:propose': (_, payload) => {
          probe.proposals.push(payload);
          return { id: 'agent-e2e', goal: payload.goal, files: [{ path: 'note.txt', diff: '--- a/note.txt\n+++ b/note.txt\n+stub', applied: false, rejected: false, reverted: false }] };
        },
        'agent:apply': (_, payload) => { probe.applied.push(payload); return { ok: true, id: payload.id, applied: ['note.txt'] }; },
        'agent:reject': (_, payload) => { probe.rejected.push(payload); return { ok: true, id: payload.id, rejected: 1 }; },
        'agent:list': () => ({ checkpoints: [{ id: 'agent-e2e', root: process.cwd(), goal: 'E2E review', createdAt: new Date().toISOString(), files: [{ path: 'note.txt', diff: '--- a/note.txt\n+++ b/note.txt\n+stub', applied: false, rejected: false, reverted: false }] }] }),
        'agent:revert': (_, payload) => { probe.reverted.push(payload); return { ok: true, id: payload.id, reverted: ['note.txt'] }; },
        'context:build': () => { probe.indexed = true; return { ok: true, root: process.cwd(), fileCount: 7, builtAt: new Date().toISOString(), brief: { languages: { JavaScript: 4 } } }; },
        'context:brief': () => ({ available: true, root: process.cwd(), builtAt: new Date().toISOString(), fileCount: 7, brief: { languages: { JavaScript: 4 } }, files: [] }),
        'context:skills': () => ({ skills: [{ id: 'review', name: 'Review', description: 'Always show a diff.', tools: [] }] }),
        'context:clear': () => ({ ok: true }),
        'cost:estimate': () => ({ provider: 'openai', model: 'gpt-4o', tokens: 10, costUsd: 0.001, local: false }),
        'cost:status': () => ({ capUsd: state.capUsd, spentUsd: 0.25, records: [{ costUsd: 0.25 }], localFirst: true }),
        'cost:setCap': (_, payload) => { state.capUsd = Number(payload.capUsd); probe.capUsd = state.capUsd; return { capUsd: state.capUsd }; },
        'cost:record': () => ({ ok: true }),
        'cost:clear': () => ({ ok: true }),
        'media:chooseImage': () => ({ ok: true, path: 'shot.png', mime: 'image/png', size: 12, dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }),
        'media:captureWindow': () => ({ ok: true, path: '', mime: 'image/png', size: 12, dataUrl: 'data:image/png;base64,iVBORw0KGgo=' })
      };
      for (const [channel, handler] of Object.entries(handlers)) {
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, handler);
      }
    });

    await win.click('[data-view="agent"]');
    await win.waitForSelector('#agentView:not(.hidden)');
    await win.waitForFunction(
      () => (document.getElementById('phase2CostStatus').textContent || '').includes('$2.00') &&
        (document.getElementById('phase2Servers').textContent || '').includes('Workspace (local)') &&
        (document.getElementById('phase2ContextBrief').textContent || '').includes('JavaScript') &&
        (document.getElementById('phase2Checkpoints').textContent || '').includes('E2E review'),
      null,
      { timeout: 10000 }
    );

    // MCP call arguments are shown in a modal before the stub records the call.
    await win.click('#phase2Tools button[data-action="tool"]');
    await win.waitForSelector('#modal:not(.hidden)');
    await win.fill('#modalBody .phase2-json', JSON.stringify({ root: 'C:\\demo', query: 'todo' }, null, 2));
    await win.click('#modalFooter button.primary');
    await win.waitForFunction(
      () => (document.getElementById('phase2Preview').textContent || '').includes('stub hit'),
      null,
      { timeout: 10000 }
    );
    assert.equal((await app.evaluate(() => globalThis.__peaboxPhase2Probe)).toolCalls.length, 1);

    // A permission request raised by main must show a reviewable decision modal.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send('mcp:permission-request', {
        id: 'perm-e2e', server: 'search', label: 'Search (local)', tool: 'find',
        args: '{"query":"todo"}', destination: 'local', builtin: true
      });
    });
    await win.waitForSelector('#modal:not(.hidden)');
    assert.match(await win.locator('#modalTitle').textContent(), /MCP permission/);
    await win.locator('#modalFooter button', { hasText: 'Allow once' }).click();
    await win.waitForFunction(() => document.getElementById('modal').classList.contains('hidden'));
    const permissionProbe = await app.evaluate(() => globalThis.__peaboxPhase2Probe);
    assert.deepEqual(permissionProbe.permissions.map((p) => p.decision), ['once']);

    // Agent proposals stay as diffs until an explicit apply/reject action.
    await win.click('#phase2ProposeBtn');
    await win.waitForSelector('#modal:not(.hidden)');
    await win.fill('#modalBody .phase2-json', JSON.stringify([{ path: 'note.txt', after: 'stub\n' }]));
    await win.click('#modalFooter button.primary');
    await win.waitForSelector('#phase2Checkpoints button[data-action="apply"]');
    await win.click('#phase2Checkpoints button[data-action="apply"]');
    await win.waitForFunction(
      () => (document.getElementById('phase2Preview').textContent || '').includes('"applied"'),
      null,
      { timeout: 10000 }
    );

    // Local indexing, skills, images, cost estimates and the spend cap are visible.
    await win.click('#phase2IndexBtn');
    await win.waitForFunction(
      () => (document.getElementById('phase2Preview').textContent || '').includes('"fileCount": 7'),
      null,
      { timeout: 10000 }
    );
    await win.click('#phase2AttachBtn');
    await win.waitForSelector('#phase2Preview img.phase2-image');
    await win.click('#phase2EstimateBtn');
    await win.waitForFunction(
      () => (document.getElementById('phase2Preview').textContent || '').includes('"costUsd"'),
      null,
      { timeout: 10000 }
    );
    await win.click('#phase2CapBtn');
    await win.waitForSelector('#modal:not(.hidden)');
    await win.fill('#modalBody .modal-input', '1.25');
    await win.click('#modalFooter button.primary');
    await win.waitForFunction(
      () => (document.getElementById('phase2CostStatus').textContent || '').includes('$1.25'),
      null,
      { timeout: 10000 }
    );
    await win.click('#phase2ClearAudit');
    await win.click('#phase2AuditBtn');
    await win.waitForSelector('#auditPane:not(.hidden)');
    assert.match(await win.textContent('#auditList'), /agent-e2e/);
    assert.match(await win.textContent('#auditList'), /agent/);

    // A main-process agent event refreshes the workbench without renderer errors.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send('agent:changed', { id: 'agent-e2e', paths: ['note.txt'] });
    });
    const phase2Probe = await app.evaluate(() => globalThis.__peaboxPhase2Probe);
    assert.equal(phase2Probe.proposals.length, 1);
    assert.equal(phase2Probe.applied.length, 1);
    assert.equal(phase2Probe.indexed, true);
    assert.equal(phase2Probe.auditCleared, true);
    assert.equal(phase2Probe.capUsd, 1.25);

    assert.deepEqual(pageErrors, [], 'renderer threw uncaught errors');
    console.log('E2E PASS: boot, skip link, nested folder, editor, Monaco worker, language profiles, search, replace, theme picker, settings, profiles, git sync controls, git stage/commit, LSP rename, breakpoints, profile formatters, keybinding editor, palette, quick open, workspace switching, multi-root, symbol jump, file create/save, open file, interactive run input, live terminal, run task, kit switch/task/export/install/update/curated catalog/onboarding, offline team policy, unified MCP/agent audit, reviewable agent checkpoints, local context/skills, multimodal and cost controls');
  } finally {
    await app.close();
    try { fs.rmSync(createdPath, { force: true }); } catch { /* ignore */ }
    try { fs.rmSync(installSource, { force: true }); } catch { /* ignore */ }
    try { fs.rmSync(catalogSource, { force: true }); } catch { /* ignore */ }
    try { fs.rmSync(installedKitDir, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(catalogKitDir, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(multiRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(gitFixture, { recursive: true, force: true }); } catch { /* ignore */ }
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
