# Changelog

All notable changes to PeaBox IDE are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
semantic versioning.

Historical notes for older releases live in `RELEASE_NOTES_v0.16.0.md` and
`RELEASE_NOTES_v0.17.0.md`; the full forward plan is in `ROADMAP.md`.

## [0.23.1] — 2026-11-26

### Added

- Real Monaco language workers now load in the portable `file://` build. JS/TS,
  JSON, CSS and HTML get built-in completions and diagnostics without LSP setup.
- E2E regression that asks the JavaScript worker for completions and verifies it
  responds.

### Fixed

- The inert Monaco worker placeholder (introduced to avoid `file://` worker
  errors) prevented all built-in language services from starting. Monaco's
  `workerMain.js` is now loaded through a blob proxy with absolute URLs, which
  works from both source mode and asar-packaged builds.
- Language service contributions are loaded after `editor.main`, so the AMD
  loader can register TS/JS/JSON/CSS/HTML features reliably.

## [0.23.0] — 2026-11-26

### Fixed

- Task, deploy and SSH flows called a non-existent `api.terminal.write` bridge
  method and passed the wrong id property. They now use `api.terminal.input`
  with `serverId`, which is what `preload.js` and `main.js` expect.
- Task, deploy and SSH commands appended a literal `\r` instead of a carriage
  return, so the command was typed but never executed.
- AI inline completion, provider diagnostics, code generation, scaffolding,
  editing and file/folder creation called seven bridge methods that did not
  exist. They are now implemented in `main.js` and exposed through `preload.js`,
  with the same workspace path confinement as ordinary file operations.
- AI-generated directory names are validated before folders are created, so a
  malformed plan cannot walk outside the workspace root.
- Duplicate `view.theme` command id in the command palette. The theme chooser
  is now `view.themePicker`; the native menu command toggles the theme.
- Duplicated `Ctrl+Enter`, `Alt+ArrowDown` and `Alt+ArrowUp` shortcut handlers.
- SSH host and port values are now quoted before being typed into the terminal,
  and the port is validated as numeric. npm script names used by Run Task are
  quoted as well.

### Added

- `PB.taskCommand(name)` and `PB.sshCommand(host, port)` helpers in `shared.js`,
  with unit tests.
- `LICENSE` (MIT), `ROADMAP.md`, `CHANGELOG.md`, `CONTRIBUTING.md`.
- ESLint 9 flat-config foundation (`eslint.config.js`, `npm run lint`).
- Static validation now catches missing preload **methods**, duplicate command
  ids, missing docs/license, and keeps checking IPC channels, DOM ids, icons
  and security invariants.
- E2E regression coverage for the task terminal flow.

### Changed

- `README.md` rewritten for v0.23.0 with the full current feature set, accurate
  platform notes and a precise description of which data AI features send.
- Version bumped from 0.22.24 to 0.23.0.

## [0.22.24] — 2026-11-17

- Basic Vim mode: normal/insert, `hjkl`, `dd`/`yy`/`p`, `:w`/`:q`, `/search`.

[0.23.1]: https://github.com/peabox/peabox-ide/releases/tag/v0.23.1
[0.23.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.23.0
[0.22.24]: https://github.com/peabox/peabox-ide/releases/tag/v0.22.24
