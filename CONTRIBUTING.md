# Contributing to PeaBox IDE

Thanks for helping build a portable, private IDE that works for every developer.

## Before you start

- Read `ROADMAP.md` to see which phase a change belongs to.
- Open an issue first for anything larger than a small fix so the approach can be agreed.
- Core is MIT and stays genuinely useful standalone. Please do not introduce a
  mandatory account, telemetry, or cloud dependency.

## Setup

```bat
npm install
npm start
```

Windows users can also run `START_SOURCE.bat`. Node 20+ and npm 10+ are required.

## Ground rules

1. **Keep the sandbox intact.** No `nodeIntegration`, no `contextIsolation: false`,
   no `sandbox: false`, no `shell: true`, no inline scripts, no `window.prompt`.
2. **Keep the bridge narrow.** Renderer code reaches privileged work only through
   `window.api` from `preload.js`. Add channels in `main.js`, methods in `preload.js`,
   and keep `tools/validate.js` green.
3. **Confine every path.** Renderer-supplied paths must pass `assertAllowed` /
   workspace-root checks. Process working directories must stay inside roots.
4. **Write atomically.** Use `write-file-atomic` for state, session, recovery and
   user files.
5. **Keep portable mode working.** Data must stay next to the executable when
   running portable; no assumption that `%APPDATA%` exists.
6. **Be precise about privacy.** If a feature sends data anywhere, say so in the
   README and in the UI.

## Where to make changes

| Change | Files |
|---|---|
| New IPC channel | `main.js`, `preload.js`, `renderer.js`, `tools/validate.js` |
| Command palette action | `renderer.js` → `commandList()`; `onKeyDown()` for shortcuts |
| UI view or control | `index.html`, `style.css`, `renderer.js` |
| Pure helper logic | `shared.js`, `tests/unit.test.js` |
| Persistence fields | `shared.js` (`defaultState`/`sanitizeState`, session), `main.js`, `renderer.js` |
| Packaging | `package.json`, `tools/postinstall.js`, `.github/workflows/*` |

## Checks

Run all of these before opening a PR:

```bat
npm run validate
npm run test:unit
npm run test:e2e
npm run lint
npm run build
```

`validate` is the architectural contract: it checks syntax, DOM ids, icons,
preload namespaces and methods, IPC parity, duplicate command ids, required docs
and the security invariants. If it fails, fix the cause rather than weakening the
check.

## Commit and PR style

- Small, focused commits; reference the phase and issue where relevant.
- Include a short demo GIF or screenshot for UI changes.
- Update `README.md` and `CHANGELOG.md` when behavior or version changes.
- Keep `package.json` version and README version in sync.

## Reporting bugs

Include PeaBox version, OS, steps to reproduce, expected vs actual behavior,
and whether portable mode was used. For AI issues, list the provider (never the
key). For terminal issues, include the `node-pty` status message if present.
