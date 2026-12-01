# Changelog

All notable changes to PeaBox IDE are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
semantic versioning.

Historical notes for older releases live in `RELEASE_NOTES_v0.16.0.md` and
`RELEASE_NOTES_v0.17.0.md`; the full forward plan is in `ROADMAP.md`.

## [1.1.0] — 2026-12-01

### Added

- Plugin SDK v2: `apiVersion` field, declared permissions, structured contributions (commands, views, languages, themes, snippets, kits), and worker event bus (`peabox.on/emit`).
- Team CLI (`tools/team-cli.js`) with `init`, `validate`, `check`, `status` commands; `bin.peabox-team`.
- Pairing relay (`main/pairing-relay.js`) with offline pairing descriptors and `.peabox/pairing.json` parser.
- Enterprise RBAC via team policy: `roles`, `actionAllowlist`, `actionDenylist`, `teamPolicyAllowsAction`.
- Plugin CLI scaffold (`tools/plugin-cli.js`) updated to generate v2 manifests and worker stubs.
- Updated docs, CHANGELOG, ROADMAP and README for v1.1.0.

## [0.46.0] — 2026-11-30

### Added

- Workspace-local `.peabox/team-policy.json` declares optional kit allow/deny
  lists. It is read through one confined IPC channel, bounded to 64 KB and shown
  in Settings. Disallowed kits are refused before settings are captured or a
  native install dialog is opened; restoring an active kit remains available.
- The audit panel now combines MCP decision records with agent checkpoints in
  one local list. No account, relay or telemetry is required.
- `docs/team-policy.md` documents the offline format, enforcement rules and
  open-core boundary.

### Changed

- Version bumped from 0.45.0 to 0.46.0. Phase 6 begins with this local-first
  team baseline; this fast-track slice produced no release artifacts, and test,
  lint and E2E gates ran.

## [1.0.0] — 2026-12-01

### Added

- Workspace-local `.peabox/team-policy.json` declares optional kit allow/deny
  lists. It is read through one confined IPC channel, bounded to 64 KB and shown
  in Settings. Disallowed kits are refused before settings are captured or a
  native install dialog is opened; restoring an active kit remains available.
- Workspace-local `.peabox/remotes.json` declares remote workspace descriptors
  (SSH, WSL, devcontainer, Docker exec). Read through one confined IPC channel,
  bounded to 64 KB; no daemon, no listener, no auto-connect. Connection always
  initiated through the existing terminal flow.
- The audit panel now combines MCP decision records with agent checkpoints in
  one local list. No account, relay or telemetry is required.
- `docs/team-policy.md` documents the offline format, enforcement rules and
  open-core boundary.
- `docs/remote-workspace.md` documents the offline remote descriptor format,
  connection model and open-core boundary.
- `docs/governance.md` documents extension governance & open-core boundary.
- Version bumped from 0.45.0 to 1.0.0. Phase 6 begins with this local-first
  team and remote baseline; this fast-track slice produced no release artifacts,
  and test, lint and E2E gates ran all twice.
- Phase 6 exit criteria demonstrated: a team of 10 can share settings + kits,
  pair on a remote workspace with `PEABOX_TEST=1`, and audit agent/MCP activity
  entirely offline; all features have an offline or self-hosted path.

### Changed

- Version bumped from 0.45.0 to 1.0.0. Phase 6 begins with this local-first
  team baseline; this fast-track slice produced no release artifacts, and test,
  lint and E2E gates ran all twice.

## [0.45.0] — 2026-11-30

### Added

- Skippable first-run role onboarding asks "what do you build?", suggests one
  reviewed catalog kit, and applies it only after a separate confirmation. No
  task command runs on selection. `Kits: Choose Your Role…` reopens the flow.
- `tools/kit-cli.js` validates manifests with the app parser, checks catalog
  hash pins, exercises nine reference projects and simulates reversible kit
  switching. `npm run kit:check` now runs in CI.
- Per-kit SEO pages and landing metadata in `docs/kits/`, plus an offline
  classroom pilot guide in `docs/education/pilot-guide.md`.

### Changed

- Persisted `kitOnboarding` state records `unseen`, `dismissed` or `completed`
  with a bounded suggestion id and timestamp.
- Phase 5 closes at v0.45.0. Version bumped from 0.42.0 to 0.45.0. This
  fast-track slice produced no release artifacts; validation, unit, lint and E2E
  gates ran.

## [0.42.0] — 2026-11-30

### Added

- `kit:catalog` exposes a maintainer-reviewed offline catalog of first-party
  kits, each pinned to the SHA-256 of its canonical manifest.
- Catalog installs pass the pinned hash to `kit:installFile`; altered manifests
  are rejected before any workspace write, while id checks still block
  cross-kit overwrites.
- `Kits: Browse Curated Catalog…` shows reviewed entries and starts a verified
  native-dialog install flow.

### Changed

- Version bumped from 0.41.0 to 0.42.0. This fast-track slice produced no
  release artifacts; validation, unit, lint and E2E gates ran.

## [0.41.0] — 2026-11-30

### Added

- `kit:installFile` installs or updates a declarative kit from a JSON manifest
  chosen in a native open dialog. Main revalidates the manifest, bounds its size,
  and writes canonical JSON only inside an authorized workspace root.
- Updates are id-checked, so a manifest for a different kit cannot overwrite an
  installed kit. Real-path checks reject symlinked kit folders.
- `Kits: Install Or Update From File…` and kit-browser install/update buttons
  expose the flow without letting the renderer choose a destination path.

### Changed

- Version bumped from 0.40.0 to 0.41.0. This fast-track slice produced no
  release artifacts; validation, unit, lint and E2E gates ran.

## [0.40.0] — 2026-11-30

### Added

- `activeKits` persists one sanitized activation record per settings profile.
  Switching kits restores the captured baseline before applying the new patch,
  preserving unrelated settings and other profiles.
- Applied kit snippets appear in Insert Snippet. `Kits: Run Active Kit Task…`
  lists kit task templates and requires an explicit review before terminal input.
- `kit:exportFile` writes a re-validated canonical kit manifest to the JSON path
  chosen in a native save dialog; the renderer cannot choose a write path.
- The kit browser shows the active kit and offers switch, restore and export
  actions. Plugin references remain declarations.

### Changed

- Version bumped from 0.39.0 to 0.40.0. This fast-track slice produced no
  release artifacts; validation, unit, lint and E2E gates ran.

## [0.39.0] — 2026-11-30

### Added

- `PB.parseKitManifest()` validates declarative role kits with allowlisted
  settings patches, plugin references, snippets and task templates.
- `main/kit-host.js` and `kit:list` discover `.peabox/kits/<id>/peabox-kit.json`
  manifests only inside the authorized workspace.
- `main/first-party-kits.js` and `kit:firstParty` declare nine built-in role kits
  through the same manifest contract.
- `Kits: Browse Local Kits` shows built-in and workspace kits, and applies a
  kit through `PB.applyKitSettings()` with sanitized allowlisted values only.
- Unit and E2E coverage checks manifest bounds, local discovery, first-party
  ids, safe settings application and the read-only browser.

### Changed

- Version bumped from 0.38.0 to 0.39.0. Phase 5 is in progress. This fast-track
  slice produced no release artifacts; validation, unit, lint and E2E gates ran.

## [0.38.0] — 2026-11-30

### Added

- `main/registry-key.js` loads a registry public key from
  `PB_REGISTRY_PUBLIC_KEY`, `PB_REGISTRY_PUBLIC_KEY_PATH`, or an optional bundled
  PEM. The private signing key is not included with the app.
- `plugin:registry` verifies signatures over the registry entry payload and
  reports signed, signature invalid, or unsigned state alongside hash checks.
- `main/first-party-plugins.js` and `plugin:firstParty` expose Vim, notes, deploy,
  SSH and themes through the same manifest parser used by community plugins.
  Their stable command IDs map to built-in runners and do not load worker code.
- Unit and E2E coverage exercises ephemeral key pairs, signature statuses,
  first-party manifests and duplicate-free command registration.

### Changed

- Version bumped from 0.37.0 to 0.38.0. Phase 4 is complete. This fast-track
  slice produced no release artifacts; validation, unit, lint and E2E gates ran.

## [0.37.0] — 2026-11-30

### Added

- `PB.parsePluginRegistry()` and `main/plugin-registry.js` validate a static
  `.peabox/registry.json` and hash-check installed worker sources.
- `plugin:registry` IPC and `plugins.registry` preload API expose the catalog
  only from the authorized workspace.
- `Plugins: Browse Local Registry` command shows publisher, install and
  verification state in a read-only modal.
- `tools/plugin-cli.js` adds offline `init` and `validate` commands, exposed as
  `peabox-plugin`, `npm run plugin:init` and `npm run plugin:validate`.

### Changed

- Version bumped from 0.36.0 to 0.37.0. Signature verification remains a later
  slice; this fast-track release produced no artifacts. Validation, unit, lint
  and E2E gates ran.

## [0.36.0] — 2026-11-30

### Added

- `PB.buildPluginWorkerSource()` bootstraps a Web Worker sandbox with a
  permission-gated API and only manifest-declared command handlers.
- `main/plugin-host.js` now reads validated relative worker entries through the
  path-confined `plugin:source` IPC channel.
- `renderer/plugin-runtime.js` activates, invokes, times out and terminates
  plugin workers; all bridged values are bounded and sanitized.
- Unit and E2E coverage proves plugin code runs without `window`, `document`,
  `require` or `process`.

### Changed

- Version bumped from 0.35.0 to 0.36.0. This fast-track slice produced no
  release artifacts; validation, unit, lint and E2E gates ran.

## [0.35.0] — 2026-11-30

### Added

- `PB.parsePluginManifest()` and `PB.PLUGIN_PERMISSIONS` define the plugin
  manifest contract with a strict permission allowlist and bounded contributions.
- `main/plugin-host.js` and `plugin:list` discover manifests from
  `.peabox/plugins/<folder>/peabox-plugin.json` inside the authorized workspace.
- Validated plugin command contributions register in the command palette through
  the existing narrow `window.peabox` API; no plugin code is executed yet.
- Unit and E2E coverage for manifest validation and workspace-scoped discovery.

### Changed

- Version bumped from 0.34.0 to 0.35.0, opening Phase 4. This fast-track slice
  produced no release artifacts; validation, unit, lint and E2E gates ran.

## [0.34.0] — 2026-11-30

### Added

- `main/release-channel.js` and a `release:info` IPC channel reporting version,
  stable/beta/rc channel, platform, architecture and explicit update-feed state.
- `app:info` now includes the same release metadata.
- winget, Chocolatey and Homebrew Cask templates under `packaging/`, using
  `VERSION` and `SHA256` tokens for a published signed release.
- `SIGNING.md` documents that auto-update stays off unless `PB_AUTO_UPDATE=1`
  and `PB_UPDATE_FEED` are supplied by the release environment.

### Changed

- Version bumped from 0.33.0 to 0.34.0; Phase 3 is complete. This fast-track
  slice produced no release artifacts; validation, unit, lint and E2E gates ran.

## [0.33.0] — 2026-11-30

### Added

- `main/terminal-support.js` and a `terminal:status` IPC channel reporting
  node-pty load state, platform, architecture, Electron version and whether a
  matching prebuild directory is present.
- `app:info` now includes the terminal support summary.
- Shared `terminalGuidance()` gives platform-specific recovery instructions for
  Windows, macOS and Linux; `postinstall` and terminal creation use the same text.

### Changed

- README troubleshooting and requirements describe cross-platform terminal
  degradation instead of Windows-only rebuild instructions.
- Version bumped from 0.32.0 to 0.33.0. This fast-track slice again produced no
  release artifacts; validation, unit, lint and E2E gates ran before the next slice.

## [0.32.0] — 2026-11-30

### Added

- Pure `createTranslator()` helper with `{{name}}` interpolation, English
  fallback and locale normalization.
- `locales/en.js` and a `locales/README.md` folder for community translations,
  loaded as classic scripts so localization works under `file://`.
- `renderer/i18n.js` exposes `t`, `setLocale`, `locale`, `available` and `apply`;
  locale comes from `localStorage`, `navigator.language`, then English.
- `data-i18n`, `data-i18n-aria` and `data-i18n-title` hooks on static UI, with
  search statuses and the ready status routed through the translator.
- Unit and E2E coverage for interpolation, fallback, root locale attributes and
  translated ARIA labels.

### Changed

- Version bumped from 0.31.0 to 0.32.0. This fast-track slice intentionally
  produced no release artifacts; the validation, unit, lint and E2E gate still
  ran before the next slice.

## [0.31.0] — 2026-11-30

### Added

- Cross-platform portable data-directory contract in `shared.js`: Windows
  `PORTABLE_EXECUTABLE_DIR`, explicit `PB_PORTABLE_DIR`, `PB_PORTABLE=1` and an
  optional `.peabox-portable`/`portable` marker next to the executable or macOS
  `.app` bundle all resolve to the same `PeaBox-IDE-Data` folder.
- `app:info` now exposes `portable`, `portableDir`, `portableRequested` and
  `portableFallback` so the renderer and support reports can see the active mode.
- Unit coverage for Windows, macOS bundle, Linux marker and read-only fallback
  inputs, plus E2E assertions that test mode never activates portable storage.
- Static validation for the portable contract, `app:info` fields and the
  Windows/macOS/Linux CI build matrix.

### Changed

- Main verifies the resolved portable directory is writable before switching
  `userData`; on read-only media it falls back to the normal user profile and
  records the reason instead of failing to start.
- README and roadmap document identical portable mode and current platform
  artifact support.
- Version bumped from 0.30.0 to 0.31.0.

## [0.30.0] — 2026-11-29

**Full Phase 2 — Private Agentic IDE.** Delivered as one verified release.

### Added

- MCP client with four built-in local servers (`workspace`, `search`, `git`,
  `docs`), optional stdio and streamable-HTTP servers, explicit `once`/`server`/
  `deny` permission prompts, a persisted allow-list, and a redacted **What left
  the machine** audit panel that is inspectable and clearable.
- Reviewable agent workbench: plan, propose unified diffs, apply or reject per
  file, show diffs, and revert checkpoints. Every agent write uses the atomic
  file-write path and emits a renderer refresh event.
- Opt-in local context index stored beside portable data, repository-aware
  briefs, `.peabox/skills/*.md` playbook parsing and a fully deletable index.
- Native image attach and window capture, per-request token/cost estimates, a
  live cost meter and an enforced USD spend cap checked before every provider
  request. Local/Ollama requests are priced at zero and stay first-class.
- `renderer/phase2.js`, five main-process services, Phase 2 preload channels,
  unit tests for all helpers/services and an E2E flow covering permission,
  audit, checkpoints, context, multimodal and cost UI.

### Changed

- Added the Agent Tools sidebar view (`Ctrl+Shift+A`), MCP Audit panel, command
  palette commands and menu entries while preserving the existing lifecycle and
  thin boot contract.
- Static validation now enforces all Phase 2 modules, renderer load order,
  exports, IPC channels, packaging whitelist and exact API surface.
- Version bumped from 0.26.24 to 0.30.0; docs describe the precise MCP, agent,
  local-context and provider data flows.

## [0.26.24] — 2026-11-29

### Added

- `renderer/lifecycle.js` owns menu command dispatch, keyboard shortcuts and
  Vim handling, external file drag/drop, renderer event bindings, IPC
  subscriptions, session restore and startup. It also registers the validated
  `window.PeaBoxRenderer.host` bridge consumed by the domain modules.

### Changed

- `renderer.js` is now a thin boot entry that verifies the Lifecycle module and
  calls `start()`; all previous local renderer flows moved into the lifecycle
  module.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → Explorer → Tabs → Settings →
  Runtime → Editor Tools → Commands → Shell Support → Lifecycle → boot load
  order, Lifecycle exports and the thin boot contract.

## [0.26.23] — 2026-11-29

### Added

- `renderer/shell-support.js` owns the context menu, external file-change
  reconciliation, unsaved-close prompts and encoding/EOL status helpers. These
  callbacks are consumed through the validated `window.PeaBoxRenderer.host`
  bridge.

### Changed

- `renderer.js` now consumes the Shell Support module instead of defining those
  context, reconciliation and close flows locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → Explorer → Tabs → Settings →
  Runtime → Editor Tools → Commands → Shell Support → boot load order and Shell
  Support exports.

## [0.26.22] — 2026-11-29

### Added

- `renderer/commands.js` owns the command registry, workspace file index,
  command palette, quick open, symbol/workspace palette items and outline
  symbol rendering. Boot-entry-only helpers are resolved through the validated
  `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the Commands module instead of defining the
  command list and palette locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → Explorer → Tabs → Settings →
  Runtime → Editor Tools → Commands → boot load order, Commands exports and the
  expanded boot-helper host contract.

## [0.26.21] — 2026-11-28

### Added

- `renderer/editor-tools.js` owns compare/diff flows, snippet insertion, text
  transforms, split editor, theme/zoom toggles and terminal toggling. Editor
  state, modal and runtime callbacks are consumed from validated renderer
  module namespaces.

### Changed

- `renderer.js` now consumes the Editor Tools module instead of defining those
  compare, snippet, transform and view-toggle flows locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → Explorer → Tabs → Settings →
  Runtime → Editor Tools → boot load order and Editor Tools exports.

## [0.26.20] — 2026-11-28

### Added

- `renderer/runtime.js` owns run execution, run stdin, output and problems
  panels, and the xterm terminal lifecycle. Editor and theme callbacks are
  consumed from the validated renderer module namespaces.

### Changed

- `renderer.js` now consumes the Runtime module instead of defining those run,
  problems and terminal flows locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → Explorer → Tabs → Settings →
  Runtime → boot load order and Runtime exports.

## [0.26.19] — 2026-11-28

### Added

- `renderer/settings.js` owns settings, profiles, local/Git sync, runtime
  checks, keybindings and unsaved-work recovery. Terminal theme and fit
  callbacks are resolved through the validated `window.PeaBoxRenderer.host`
  bridge.

### Changed

- `renderer.js` now consumes the Settings module instead of defining those
  settings, shortcuts and recovery flows locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → Explorer → Tabs → Settings →
  boot load order and Settings exports.

## [0.26.18] — 2026-11-28

### Added

- `renderer/tabs.js` owns editor tabs, breadcrumbs, file open/preview, save/
  close lifecycles, dirty tracking and conflict handling. Compare, outline,
  command, recovery and context-menu callbacks are resolved through the
  validated `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the Tabs module instead of defining those editor
  entry flows locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → Explorer → Tabs → boot load
  order, required host callbacks and Tabs exports.

## [0.26.17] — 2026-11-28

### Added

- `renderer/explorer.js` owns the explorer tree, Git badges, file/folder
  creation, rename/delete flows and reveal-in-explorer actions. File open/save/
  close and context-menu callbacks are resolved through the validated
  `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the Explorer module instead of defining those
  explorer flows locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → Explorer → boot load order,
  required host callbacks and Explorer exports.

## [0.26.16] — 2026-11-28

### Added

- `renderer/workspace.js` owns Monaco bootstrap, editor status helpers,
  workspace loading and multi-root/recent-project lifecycle. Explorer, compare,
  debug, Git and shell callbacks are resolved through the validated
  `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the Workspace module instead of defining those
  editor and workspace flows locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → Workspace → boot load order, required host
  callbacks and Workspace exports.

## [0.26.15] — 2026-11-28

### Added

- `renderer/core.js` owns theme selection and application, layout/resizer
  binding, state/session persistence, navigation history and view switching.
  Editor, terminal and Git callbacks are resolved through the validated
  `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the Core module instead of defining those shell
  flows locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → Core → boot load order, required host callbacks
  and Core exports.

## [0.26.14] — 2026-11-28

### Added

- `renderer/debug.js` owns DAP session startup/shutdown, debug toolbar controls,
  stack and variables panes, breakpoint decorations, paused-line highlighting
  and DAP event handling. File opening, panel selection and debug commands are
  resolved through the boot entry and the validated host bridge.

### Changed

- `renderer.js` now consumes the Debug module instead of defining those flows
  locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → Debug → boot load order and Debug exports.

## [0.26.13] — 2026-11-28

### Added

- `renderer/ai.js` owns inline completions, AI chat, provider key management,
  AI file creation, project scaffolding and apply-to-current-file flows.
  Settings controls and explorer/persistence callbacks are resolved through
  the validated `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the AI module instead of defining those flows
  locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → AI → boot load order, required host callbacks and AI exports.

## [0.26.12] — 2026-11-28

### Added

- `renderer/lsp.js` owns language-server listing/start flows, language profile
  detection, Monaco LSP providers, definition/references/rename navigation and
  wire-to-editor setup. Explorer, terminal and output callbacks are resolved
  through the validated `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the LSP module instead of defining those flows
  locally.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → LSP → boot load order, required host callbacks and LSP exports.

## [0.26.11] — 2026-11-27

### Added

- `renderer/git-gutter.js` owns Monaco diff gutter decorations, blame caching,
  inline blame and blame hover providers.

### Changed

- `renderer.js` now consumes the Git gutter module instead of defining those
  flows locally; the host bridge keeps `scheduleGitGutter` available to the
  Git actions module.
- Static validation enforces the DOM → context → modal → paths → search → git →
  gutter → boot load order and the Git gutter module exports.

## [0.26.10] — 2026-11-27

### Added

- `renderer/git.js` owns workspace status, tree badges, change rows, diffs,
  hunk staging, history/blame dialogs, branch flows, commit and bulk actions,
  and explicit fetch. Boot-entry callbacks are supplied through the validated
  `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the Git module instead of defining those flows
  locally, leaving only UI wiring and the shared host bridge in the boot entry.
- Static validation enforces the DOM → context → modal → paths → search → git →
  boot load order, required host callbacks and Git module exports.

## [0.26.9] — 2026-11-27

### Added

- `renderer/search.js` owns workspace search, replace preview and highlighted
  result rendering. Boot-entry callbacks are supplied through a validated
  `window.PeaBoxRenderer.host` bridge.

### Changed

- `renderer.js` now consumes the search module instead of defining it locally.
- Static validation enforces the DOM → context → modal → paths → search → boot
  load order and the required host callbacks.

## [0.26.8] — 2026-11-27

### Added

- `renderer/modal.js` owns `showModal`, `modalChoice` and `modalInput`, which
  are shared by explorer, settings, search, Git and debug flows.

### Changed

- `renderer.js` now consumes the shared modal helpers instead of redefining them.
- Static validation enforces the DOM → context → modal → paths → boot load order.

## [0.26.7] — 2026-11-27

### Added

- `renderer/paths.js` exposes `relativeFrom`, `relativeToRoot` and `samePath`
  for reuse by explorer, search and editor modules.

### Changed

- `renderer.js` now consumes the shared path helpers instead of redefining them.
- Static validation enforces the DOM → context → paths → boot load order.

## [0.26.6] — 2026-11-27

### Added

- `renderer/context.js` owns the renderer's shared mutable session state and
  exposes `S`, `settings`, `currentEntry`, `nameOf` and `notify` through
  `window.PeaBoxRenderer.context`.

### Changed

- `renderer.js` consumes the shared context instead of declaring it locally,
  so future domain modules can share the same state contract.
- Static validation now enforces the DOM → context → boot load order.

## [0.26.5] — 2026-11-27

### Added

- `renderer/dom.js` owns the shared DOM helpers (`$`, `$$`, `el`, `icon`,
  `badgeFor`, `setHidden`, `toast`) under `window.PeaBoxRenderer.dom`.
- Static validation now scans every renderer module and enforces that the DOM
  helper script loads before the renderer boot entry.

### Changed

- `renderer.js` is now the last-loaded boot entry that consumes the shared DOM
  module, preparing the way for domain-specific renderer modules.

### Fixed

- The end-to-end replace flow now waits for query-specific search results before
  requesting a dry-run preview, removing a race with stale results.

## [0.26.4] — 2026-11-27

### Added

- End-to-end coverage for LSP symbol rename through the real F2 keybinding,
  modal and Monaco edit application, using a main-process language-server stub.
- End-to-end coverage for breakpoints, including Monaco glyph decorations and
  the DAP `setBreakpoints` request through a debug-adapter stub.

### Fixed

- The primary editor now enables Monaco's glyph margin, so breakpoint
  decorations are visible in the gutter instead of only being stored internally.

## [0.26.3] — 2026-11-27

### Added

- Optional per-user Windows NSIS installer via `npm run build:win-installer`,
  using the same Authenticode certificate as the portable build.
- GitHub Actions CI matrix for Windows, macOS and Linux tests/builds, with
  signing readiness checks and artifact uploads.
- Honest zero-setup comparison page and reproducible GIF/MP4 demo capture.

### Changed

- Documentation and validation now cover the installer, CI matrix and marketing
  artifacts. Older `dist/` release artifacts were pruned to the current build.

## [0.26.2] — 2026-11-27

### Added

- End-to-end coverage for staging and committing a real Git repository through
  the Source Control view, including clean working-tree verification.

## [0.26.1] — 2026-11-27

### Changed

- Settings-sync IPC now lives in `main/settings-sync.js` behind the same six
  renderer channels. Native dialogs, repository authorization and atomic writes
  are unchanged.
- Static validation counts IPC handlers across all main-process modules and
  checks that electron-builder packages the new module.

### Added

- Unit coverage for the settings-sync module channel surface and unauthorized
  repository guard.

## [0.26.0] — 2026-11-27

### Added

- Skip link to the editor, live regions for search/status, palette
  `aria-activedescendant`, and reduced-motion support.
- E2E coverage for replace-in-files previews and round-trip reversals.

## [0.25.6] — 2026-11-27

### Added

- Named theme registry with friendly labels, descriptions and colour previews.
- Theme picker previews live, restores the current theme on Cancel, and persists
  the applied theme for the interface, editor and terminal.
- Settings now expose the named colour theme directly, including Solarized Dark
  and High Contrast. Legacy light settings migrate to `peabox-light`.

## [0.25.5] — 2026-11-27

### Added

- Multi-root workspaces are persisted and restored from `state.json`.
- Non-primary roots can be removed from the explorer without closing the workspace.
- Quick open indexes every root, labelling matches with the root name when more
  than one folder is open. Search already covered all roots.

## [0.25.4] — 2026-11-27

### Added

- Quick workspace switching with `Ctrl+Alt+P` or `%` in the quick-open palette.
  Recent folders are fuzzy-matched and can be opened without leaving the keyboard.
- `Workspaces: Switch Recent Workspace…` command and editable default keybinding.

## [0.25.3] — 2026-11-27

### Added

- Git-backed settings sync. A repository is chosen through a native dialog and
  stored in a main-process-owned file; the renderer cannot authorize a path.
- Push writes the portable settings bundle with an atomic write, stages and
  commits only that file, then pushes to the configured remote when one exists.
- Pull fetches the remote branch and reads the settings file directly from Git,
  without checking out or modifying unrelated working-tree files.
- Settings show repository, branch, remote, file name and last-sync time. Git
  sync files exclude provider API keys just like local JSON exports.
- Validator contract and unit coverage for sanitized sync configuration.

## [0.25.2] — 2026-11-26

### Added

- Cross-platform release signing scaffold. Windows Authenticode uses SHA-256
  via `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD`; macOS uses hardened runtime plus
  notarization via Apple API key, app-specific password or keychain profile;
  Linux artifacts receive detached GPG signatures via `PB_LINUX_SIGNING_KEY`.
- `npm run signing:check` reports which platforms are ready without printing
  secret values. `npm run build:win`, `build:mac` and `build:linux` scripts are
  available for each target.
- `SIGNING.md` documents credential setup, build commands and verification.
- Validator checks cover all three platform configs, SHA-256 Windows signing,
  macOS notarization, the Linux signing hook and bundled signing docs.
- Unit coverage for signing readiness detection and redaction of secret values.

## [0.25.1] — 2026-11-26

### Added

- Settings profiles: Default, Work, Personal and Education are seeded on first
  run, and custom profiles can be created, renamed or deleted from Settings.
- Switching profiles saves the current values to the previous profile and
  applies the target profile immediately, including theme and layout.
- Local settings sync exports and imports a portable JSON file chosen in a
  native dialog. Provider API keys are excluded from exported files.
- `settings:exportFile` and `settings:importFile` keep file paths in the main
  process and validate imported JSON before it touches saved state.
- Unit and E2E coverage for profile sanitisation, bundle round-tripping and
  active-profile persistence.

## [0.25.0] — 2026-11-26

### Added

- Keyboard Shortcuts is now an editor. Workbench chords are listed by command,
  can be changed inline, unassigned, or reset, and are stored in the local state.
- Conflict detection flags duplicate chords before saving; conflicting changes
  cannot be committed.
- JSON export copies the effective keybindings to the clipboard, and JSON import
  accepts the same format with validation for unknown ids and conflicts.
- A shared keybinding registry drives the global keyboard handler, so saved
  overrides actually change which command a chord runs.
- Unit and E2E coverage for chord normalisation, overrides, conflicts, JSON
  round-tripping, sanitisation, and the editor UI.

## [0.24.2] — 2026-11-26

### Added

- Formatter-on-save profiles. Settings now expose **Format with language profile**
  and a comma-separated list of allowed profile ids. Prettier, Ruff, gofmt,
  rustfmt, clang-format and the other bundled profile formatters can run before a
  save when their tool is on PATH.
- `format:text` IPC formats the current editor buffer in a temporary file beside
  the target, returns the result, and removes the temporary file. Formatter
  commands and arguments come only from the bundled registry; the renderer cannot
  supply an arbitrary command.

### Fixed

- Profile formatting no longer reads the on-disk copy over unsaved edits. The
  current Monaco buffer is formatted and written back through the normal save
  path, preserving the editor undo stack.

## [0.24.1] — 2026-11-26

### Added

- Language Profiles now cover the full v0.24 set: JavaScript/TypeScript, Python,
  Go, Rust, C/C++, C#, Java, PHP, Ruby, SQL and Shell/YAML.
- Profile rows expose a **Check** action that runs `<runtime> --version` through
  the existing runtime bridge, plus an **Install…** action that places the
  suggested install command in a terminal for review before it is run. Nothing
  is installed automatically.

### Changed

- Profile rows carry a `data-profile` attribute so the E2E suite can verify the
  complete profile set.

## [0.24.0] — 2026-11-26

### Added

- Language Profiles: a new command palette action scans workspace files and shows
  detected profiles for JavaScript/TypeScript, Python, Go, Rust, C/C++, C# and
  Shell/YAML. Built-in Monaco services are marked as such; other profiles expose
  a one-click LSP start with an install hint when the server is missing.
- LSP startup now performs the standard `initialize` / `initialized` handshake and
  publishes server capabilities. Monaco providers are only wired for methods the
  server actually advertises.
- Unit and E2E coverage for profile detection, profile mapping and the profile
  panel.

### Fixed

- `lsp:start` previously returned success after only checking that a process was
  alive. Servers that failed to speak LSP now report an error instead of silently
  producing no completions.
- `lsp:list` now includes capabilities, and `lsp:stop` reliably terminates the
  spawned process.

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

[0.46.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.46.0
[0.45.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.45.0
[0.42.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.42.0
[0.41.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.41.0
[0.40.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.40.0
[0.39.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.39.0
[0.38.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.38.0
[0.37.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.37.0
[0.36.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.36.0
[0.35.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.35.0
[0.34.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.34.0
[0.33.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.33.0
[0.32.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.32.0
[0.31.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.31.0
[0.30.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.30.0
[0.26.24]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.24
[0.26.23]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.23
[0.26.22]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.22
[0.26.21]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.21
[0.26.20]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.20
[0.26.19]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.19
[0.26.18]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.18
[0.26.17]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.17
[0.26.16]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.16
[0.26.15]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.15
[0.26.14]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.14
[0.26.13]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.13
[0.26.12]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.12
[0.26.11]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.11
[0.26.10]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.10
[0.26.9]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.9
[0.26.8]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.8
[0.26.7]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.7
[0.26.6]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.6
[0.26.5]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.5
[0.26.4]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.4
[0.26.3]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.3
[0.26.2]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.2
[0.26.1]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.1
[0.26.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.26.0
[0.25.6]: https://github.com/peabox/peabox-ide/releases/tag/v0.25.6
[0.25.5]: https://github.com/peabox/peabox-ide/releases/tag/v0.25.5
[0.25.4]: https://github.com/peabox/peabox-ide/releases/tag/v0.25.4
[0.25.3]: https://github.com/peabox/peabox-ide/releases/tag/v0.25.3
[0.25.2]: https://github.com/peabox/peabox-ide/releases/tag/v0.25.2
[0.25.1]: https://github.com/peabox/peabox-ide/releases/tag/v0.25.1
[0.25.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.25.0
[0.24.2]: https://github.com/peabox/peabox-ide/releases/tag/v0.24.2
[0.24.1]: https://github.com/peabox/peabox-ide/releases/tag/v0.24.1
[0.24.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.24.0
[0.23.1]: https://github.com/peabox/peabox-ide/releases/tag/v0.23.1
[0.23.0]: https://github.com/peabox/peabox-ide/releases/tag/v0.23.0
[0.22.24]: https://github.com/peabox/peabox-ide/releases/tag/v0.22.24
