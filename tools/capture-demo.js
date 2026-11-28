'use strict';

/* Reproducible marketing capture. Launches the real Electron app through the
   Playwright harness, records a few UI states, then encodes a GIF and MP4.
   Requires ffmpeg on PATH. */

const { _electron: electron } = require('playwright');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const fixture = path.join(root, 'tests', 'fixture');
const outputDir = path.join(root, 'docs', 'demo');
const framesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'peabox-demo-'));

function runFfmpeg(args, output) {
  const res = spawnSync('ffmpeg', ['-y', '-framerate', '1', ...args, output], {
    encoding: 'utf8',
    windowsHide: true
  });
  if (res.status !== 0) {
    throw new Error('ffmpeg failed for ' + path.basename(output) + ':\n' +
      String(res.stderr || res.stdout || '').trim());
  }
}

function encodeDemo() {
  fs.mkdirSync(outputDir, { recursive: true });
  const pattern = path.join(framesDir, 'frame-%02d.png');
  const gifFilter = 'scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse';

  runFfmpeg([
    '-start_number', '1', '-i', pattern,
    '-vf', gifFilter, '-loop', '0'
  ], path.join(outputDir, 'peabox-zero-setup.gif'));

  runFfmpeg([
    '-start_number', '1', '-i', pattern,
    '-vf', 'scale=1280:-2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'
  ], path.join(outputDir, 'peabox-zero-setup.mp4'));
}

(async () => {
  const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8', windowsHide: true });
  if (probe.status !== 0) throw new Error('ffmpeg is required to capture the demo.');

  let app = null;
  try {
    app = await electron.launch({
      args: ['main.js'],
      cwd: root,
      env: { ...process.env, PEABOX_TEST: '1' }
    });
    const win = await app.firstWindow();
    await win.waitForLoadState('domcontentloaded');
    await win.waitForSelector('#welcome', { timeout: 30000 });

    let index = 0;
    const capture = async (label) => {
      index += 1;
      const file = path.join(framesDir, 'frame-' + String(index).padStart(2, '0') + '.png');
      fs.writeFileSync(file, await win.screenshot());
      console.log('Captured ' + label + ' → ' + path.basename(file));
      await win.waitForTimeout(350);
    };

    await capture('welcome');

    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, fixture);
    await win.click('#welcomeOpen');
    await win.waitForFunction(
      () => (document.getElementById('workspace').textContent || '').includes('fixture'),
      null,
      { timeout: 15000 }
    );
    await capture('multi-root explorer');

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
    await capture('monaco editor');

    await win.click('[data-view="search"]');
    await win.fill('#searchInput', 'search marker');
    await win.press('#searchInput', 'Enter');
    await win.waitForSelector('.search-hit', { timeout: 15000 });
    await capture('workspace search');

    await win.keyboard.press('Control+Shift+P');
    await win.waitForSelector('#command-palette-overlay:not(.hidden)');
    await win.fill('#command-palette-input', '>Choose Theme');
    await win.waitForFunction(
      () => Array.from(document.querySelectorAll('#command-palette-results .palette-item'))
        .some((n) => n.textContent.includes('Choose Theme')),
      null,
      { timeout: 10000 }
    );
    await capture('command palette');
    await win.press('#command-palette-input', 'Enter');
    await win.waitForSelector('#modal:not(.hidden)');
    await capture('theme picker');
    await win.locator('#modalFooter button', { hasText: 'Cancel' }).click();

    await win.click('[data-view="explorer"]');
    await capture('ready to code');

    encodeDemo();
    console.log('Demo written to docs/demo/peabox-zero-setup.gif and .mp4');
  } finally {
    if (app) await app.close();
    try { fs.rmSync(framesDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
