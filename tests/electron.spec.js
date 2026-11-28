'use strict';

/* Playwright Electron smoke test.
   Run with: npm run test:e2e
   Requires Electron + Playwright to be installed locally. */

const { _electron: electron } = require('playwright');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const fixture = path.resolve(__dirname, 'fixture');
const pkg = require('../package.json');
const createdPath = path.join(fixture, 'src', 'created-by-test.js');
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
    assert.equal((await win.evaluate(() => window.api.app.info())).version, pkg.version);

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
      await win.fill('#searchInput', from);
      await win.press('#searchInput', 'Enter');
      await win.waitForFunction(
        (query) => document.getElementById('searchInput').value === query &&
          document.getElementById('searchSummary').textContent === '1 result in 1 file',
        from,
        { timeout: 10000 }
      );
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

    assert.deepEqual(pageErrors, [], 'renderer threw uncaught errors');
    console.log('E2E PASS: boot, skip link, nested folder, editor, Monaco worker, language profiles, search, replace, theme picker, settings, profiles, git sync controls, git stage/commit, LSP rename, breakpoints, profile formatters, keybinding editor, palette, quick open, workspace switching, multi-root, symbol jump, file create/save, open file, interactive run input, live terminal, run task');
  } finally {
    await app.close();
    try { fs.rmSync(createdPath, { force: true }); } catch { /* ignore */ }
    try { fs.rmSync(multiRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(gitFixture, { recursive: true, force: true }); } catch { /* ignore */ }
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
