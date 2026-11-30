# PeaBox IDE — Roadmap

**Baseline:** v0.22.24 (17 Nov 2026) · **Current release:** v0.46.0 · **Updated:** 30 Nov 2026

## Product thesis

PeaBox wins by being the **portable, offline-first, all-language IDE** — one executable you can carry on a USB stick, run without admin rights or an account, and use for Git, search, terminal, debugging and optional AI across any language. It does not try to out-extension VS Code, out-perform Zed, or out-subscribe Cursor.

Positioning line: **A full IDE on a USB stick. No install, no account, no cloud.**

## Guardrails (apply to every phase)

1. **Portability is the moat.** No feature may require a daemon, account, or cloud service to do its job. Optional hosted features must have a fully local path.
2. **Local-first by default.** Core editing works offline. AI is opt-in, BYOK or local, and its data flow is documented precisely.
3. **Built-in over extension-dependent.** Git, search/replace, terminal, run, LSP and DAP stay in the core.
4. **AI proposes, developer disposes.** Multi-file changes must be reviewable as diffs and reversible.
5. **Security is a feature.** Keep context isolation, sandbox, strict CSP, path confinement, atomic writes and `shell: false`. Extend the validator with every new bridge surface.
6. **Open core, decided now.** Core stays MIT and genuinely useful standalone. Any commercial layer is additive (team sync, hosted relay, signed builds, support) — never a retroactive relicense.

## Phase overview

| Phase | Version(s) | Theme | Target | Exit criterion |
|---|---|---|---|---|
| 0 | 0.23.0–0.23.1 | Stabilize & Ship | Weeks 1–4 | Clean release, legal clarity, honest docs, tests green |
| 1 | 0.24–0.26 | Zero-Setup, All-Language | Months 1–3 | Top 10 languages work in under 5 minutes, no manual config |
| 2 | 0.27–0.30 | Private Agentic IDE | Months 3–6 | Reviewable multi-file agent with MCP + checkpoints, fully local-capable |
| 3 | 0.31–0.34 | Cross-Platform | Months 4–7 (parallel) | Windows/macOS/Linux portable builds, signed Windows release |
| 4 | 0.35–0.38 | Ecosystem | Months 7–10 | Plugin SDK + sandboxed workers + signed static registry verification + first-party manifests |
| 5 | 0.39–0.45 | Kits for Every Developer | Months 10–15 | Role kit manifests, reversible switching, snippet/task use, local install/update/export, curated offline catalog, onboarding, quality gate and per-kit landing pages — CLOSED |
| 6 | 0.46–1.0 | Teams & Platform | Months 15–24 | Offline team policy and unified audit shipped in v0.46; remote workspaces, collaboration and enterprise controls remain |

---

## Phase 0 — Stabilize & Ship (v0.23.0–0.23.1) · SHIPPED

**Goal:** make the existing product trustworthy enough to market. No new headline features.

- [x] Add `LICENSE` (MIT, matching `package.json` and README).
- [x] Fix `api.terminal.write` → `api.terminal.input` in task, deploy and SSH flows.
- [x] Extract and unit-test `taskCommand()` / `sshCommand()` builders; quote script name, host and port.
- [x] Remove duplicate `view.theme` command id; add distinct `view.themePicker`.
- [x] Remove duplicated `Ctrl+Enter` / `Alt+Arrow` shortcut handlers.
- [x] Extend `tools/validate.js` to check preload **method names**, duplicate command ids, docs and license.
- [x] Add ESLint 9 flat config foundation.
- [x] Rewrite README for the current feature set with precise AI data-flow wording.
- [x] Add `CHANGELOG.md` and `CONTRIBUTING.md`.
- [x] Bump version to 0.23.0 and produce a current portable build.
- [x] Add E2E regression coverage for the task terminal flow.
- [x] v0.23.1: restore real Monaco TS/JS/JSON/CSS/HTML workers in the portable build and cover them with E2E.

**Exit criteria:** `npm test` green · `npm run build` produces v0.23.1 artifacts · README version matches `package.json` · no known broken bridge calls.

**Marketing milestone:** publish the repo as the activation surface; write "What we learned" post; prepare Show HN assets (45-second demo, honest maker's comment).

---

## Phase 1 — Zero-Setup, All-Language (v0.24–0.26)

**Goal:** a developer can open a project in any common language and get completions, diagnostics, formatting and debugging without typing a path into Settings.

### v0.24 — Language profiles (v0.24.2 complete)
- [x] Build on the v0.23.1 Monaco workers with language-profile detection and one-click LSP start; keep LSP for deeper analysis.
- [x] Complete the LSP `initialize` handshake and publish capabilities so wired providers match server support.
- [x] Bundled profiles for the full v0.24 set: JS/TS, Python, Go, Rust, C/C++, C#, Java, PHP, Ruby, SQL and Shell/YAML.
- [x] Runtime version check and guided install command (placed in a terminal for review; never auto-executed).
- [x] Formatter-on-save profiles: Prettier, Ruff, gofmt, rustfmt, clang-format and the other bundled profile tools.

### v0.25 — Daily-driver ergonomics (v0.25.6 complete)
- [x] Keybinding editor with conflict detection and JSON import/export.
- [x] Settings profiles (work/personal/education) and local JSON file sync.
- [x] Cross-platform release signing scaffold (Windows, macOS, Linux).
- [x] Settings sync through a local Git repo.
- [x] Quick-open workspace switching (`Ctrl+Alt+P`, `%` prefix).
- [x] Multi-root persistence, root removal and cross-root quick-open indexing.
- [x] Named theme registry and live-preview theme picker.
- Replace non-core extras (Vim, notes, deploy, SSH) with bundled first-party plugins once the SDK exists (Phase 4).

### v0.26 — Safety net & modularization (v0.26.24 in progress)
- Split `renderer.js` into `renderer/core`, `renderer/workspace`, `renderer/explorer`, `renderer/tabs`, `renderer/settings`, `renderer/runtime`, `renderer/editor-tools`, `renderer/commands`, `renderer/shell-support`, `renderer/lifecycle`, `renderer/git`, `renderer/search`, `renderer/lsp`, `renderer/ai`, `renderer/debug` while keeping the validator as the contract.
- [x] Classic-script renderer namespace, DOM helper module and load-order contract.
- [x] Shared renderer context for session state and core accessors.
- [x] Shared renderer modal and path helper modules.
- [x] Search and replace domain module behind a boot-entry host bridge.
- [x] Git status and actions module behind a boot-entry host bridge.
- [x] Git gutter and inline-blame module behind a boot-entry host bridge.
- [x] LSP server, language profile and symbol navigation module behind a boot-entry host bridge.
- [x] AI completions, chat, key management and file generation module behind a boot-entry host bridge.
- [x] DAP debugging, debugger controls and Monaco breakpoints module behind a boot-entry host bridge.
- [x] Core shell module for theme, layout, persistence, navigation and view switching.
- [x] Monaco bootstrap, editor status helpers and workspace lifecycle module behind a boot-entry host bridge.
- [x] Explorer tree and file-entry actions module behind a boot-entry host bridge.
- [x] Editor tabs, breadcrumbs and file open/save/close lifecycle module behind a boot-entry host bridge.
- [x] Settings, profiles, keybindings and unsaved-work recovery module behind a boot-entry host bridge.
- [x] Run, output/problems and terminal panels module behind a boot-entry host bridge.
- [x] Compare/diff, snippets, transforms, split editor and view toggles module behind a boot-entry host bridge.
- [x] Command registry, file index, palette and outline symbols module behind a boot-entry host bridge.
- [x] Context menu, external-change reconciliation, close prompts and status helpers module behind a boot-entry host bridge.
- [x] Menu dispatch, keyboard, drag/drop and startup lifecycle module; `renderer.js` is now a thin boot entry.
- Split `main.js` IPC handlers into modules behind the same channel surface: settings sync done.
- [x] Settings-sync IPC module with the same six channels and dialog authorization.
- [x] E2E: search/replace, Git stage/commit, run with stdin, task flow.
- [x] E2E: LSP rename and breakpoints with main-process stubs.
- [x] Accessibility: skip link, keyboard tree/palette navigation, ARIA labels, reduced motion.
- [x] Cross-platform CI matrix, signing readiness checks and artifact uploads.
- [x] Optional NSIS installer alongside the portable build.
- [x] Zero-setup comparison page and reproducible demo capture.
- [x] Documentation cleanup and old `dist/` artifact pruning.

**Exit criteria:** fresh install + open a repo in each of 4 test languages → IntelliSense and format-on-save work in under 5 minutes, no settings edits · `npm test` green with expanded E2E.

**Marketing milestone:** "Zero setup IDE for every language" comparison article; language-specific demo GIFs.

---

## Phase 2 — Private Agentic IDE (v0.27–0.30) · SHIPPED

**Goal:** agentic multi-file work with the trust model the market is missing — every change visible, reversible, and local by default. Delivered as one verified v0.30.0 release.

### v0.27 — MCP client
- Stdio + streamable HTTP transports, 3–5 servers enabled by default.
- Permission prompts before tool calls; explicit allow-list; tool-call audit panel.
- "What left the machine" log: every prompt, file and endpoint, inspectable and clearable.

### v0.28 — Reviewable agent
- Plan → propose unified diff → apply/reject per file → checkpoint rollback.
- No silent writes; all agent edits go through the same atomic file-write path as human edits.
- Conversation threaded to files, with "open changed file" and "revert checkpoint" actions.

### v0.29 — Local context
- On-device symbol/semantic index, opt-in, stored next to the portable data folder, fully deletable.
- Repository-aware prompts: tests, style, README and git history as context — no embeddings leave the device unless chosen.
- Skills/tasks: `.peabox/skills/` playbooks combining prompt + tools (tests, migration, docs, review).

### v0.30 — Multimodal & cost control
- Attach screenshots of bugs/mockups to supported providers.
- Per-request token/cost meter, spend cap, key rotation, Ollama/local provider first-class.

**Exit criteria:** agent can add a feature across 5 files, show one reviewable diff, pass tests, and roll back — entirely offline with Ollama · MCP permission audit shows every external call.

**Marketing milestone:** "AI that shows its work" demo; honest security/data-flow page; BYOK/zero-markup pricing promise.

---

## Phase 3 — Cross-Platform (v0.31–0.34) · COMPLETE

**Goal:** "all developers" starts with all operating systems.

### v0.31 — Portable parity · SHIPPED

- One portable data-directory contract on Windows, macOS and Linux.
- `PB_PORTABLE`, `PB_PORTABLE_DIR`, `PORTABLE_EXECUTABLE_DIR` and marker-file support.
- Writability probe with read-only USB fallback to the normal user profile.
- `app:info` reports portable state; validator enforces the cross-platform contract and CI matrix.

### v0.32 — Accessibility & i18n scaffolding · SHIPPED

- Pure `createTranslator()` helper with `{{name}}` interpolation and English fallback.
- `locales/en.js` plus a community translation folder; classic-script loading works under `file://`.
- `data-i18n`, `data-i18n-aria` and `data-i18n-title` hooks for incremental UI translation.
- Locale chosen from `localStorage`, `navigator.language`, then English; `lang`/`data-locale` update on the root element.

### v0.33 — Terminal resilience · SHIPPED

- `terminal:status` reports whether node-pty loads, target platform/arch, Electron version and prebuild presence.
- Platform-specific recovery guidance for Windows, macOS and Linux, shared by the main process and `postinstall`.
- Terminal creation failures surface actionable steps instead of a Windows-only message; app boot is unaffected when node-pty is missing.

### v0.34 — Release channels · SHIPPED

- `main/release-channel.js` derives stable/beta/rc channels and reports opt-in auto-update state.
- `release:info` and `app:info` expose channel metadata; updates require `PB_AUTO_UPDATE=1` and an explicit `PB_UPDATE_FEED`.
- winget, Chocolatey and Homebrew Cask templates added under `packaging/` with `VERSION`/`SHA256` tokens.
- Phase 3 closes here; optional installers stay secondary to the portable artifact.

- macOS (Intel + Apple Silicon) and Linux (AppImage + deb) builds; CI matrix expanded.
- Identical portable mode on every OS: data folder next to the executable.
- Windows code signing, auto-update channel, winget/Chocolatey; Homebrew cask for macOS.
- Installers are optional — portable remains the primary artifact.
- Accessibility and i18n scaffolding (English first, community translations via a repo folder).
- node-pty prebuild coverage for all targets; graceful terminal degradation documented.

**Exit criteria:** same smoke suite passes on Windows, macOS and Linux · portable artifact works from a read-only USB volume on each.

**Marketing milestone:** "Download for your OS" landing page; USB-stick demo video.

---

## Phase 4 — Ecosystem (v0.35–0.38) · SHIPPED

**Goal:** let others extend PeaBox without weakening the sandbox.

### v0.35 — Plugin SDK foundation · SHIPPED

- Pure `parsePluginManifest()` contract for `id`, semver `version`, permissions,
  activation events and command/view/language/theme/snippet/kit contributions.
- Local discovery from `.peabox/plugins/<folder>/peabox-plugin.json` via the
  path-confined `plugin:list` IPC channel.
- Validated command contributions register in the palette; no plugin code runs
  and plugins receive no Node or raw IPC access.

### v0.36 — Sandboxed plugin workers · SHIPPED

- `buildPluginWorkerSource()` bootstraps a Web Worker with a permission-gated
  `self.peabox` API; only manifest-declared commands can register handlers.
- `plugin:source` reads a validated relative worker entry from the authorized
  workspace; no renderer-supplied path is trusted.
- `renderer/plugin-runtime.js` activates, invokes, times out and terminates
  workers; plugin results and API arguments are size-bounded and sanitized.
- Unit and E2E coverage confirms the worker has no `window`, `document`,
  `require` or `process`.

### v0.37 — Local registry and CLI · SHIPPED

- `PB.parsePluginRegistry()` validates a versioned static catalog with bounded
  entries, SHA-256 hashes and optional signature metadata.
- `main/plugin-registry.js` and `plugin:registry` inspect `.peabox/registry.json`
  inside the authorized workspace; installed worker sources are hash-verified.
- `Plugins: Browse Local Registry` opens a read-only modal showing publisher,
  install state and verification state.
- `tools/plugin-cli.js` provides offline `init` and `validate` commands via
  `peabox-plugin`, `npm run plugin:init` and `npm run plugin:validate`.

### v0.38 — Signed registry and first-party manifests · SHIPPED

- `main/registry-key.js` resolves a launcher-provided public key from
  `PB_REGISTRY_PUBLIC_KEY`, `PB_REGISTRY_PUBLIC_KEY_PATH`, or an optional bundled
  PEM; no private signing key ships in the app.
- `plugin:registry` verifies RSA signatures over `id`, `version`, `main` and
  `sha256`, reports signed / signature invalid / unsigned, and never marks an
  invalid signature as verified.
- First-party extras (Vim, notes, deploy, SSH, themes) declare manifests through
  `plugin:firstParty`; stable command IDs map to built-in runners, and no
  first-party worker source is loaded.
- The command palette deduplicates first-party contributions so saved keybinding
  IDs keep working.

- [x] Plugin manifest: `id`, `version`, `permissions`, `activationEvents`, contributions (commands, views, languages, themes, snippets, kits).
- [x] Out-of-process/worker plugins with a narrow API; no Node access in the renderer.
- [x] Signed static registry verification — no backend required initially.
- [x] `npx peabox-plugin init` scaffolding CLI and a local dev/reload loop.
- [x] Migrate first-party extras (Vim, notes, deploy, SSH, themes) onto the manifest contract.
- [ ] Contributor funnel: 48-hour issue triage, labelled good-first-issues, plugin bounty.

**Exit criteria:** plugin SDK and signed static registry verification shipped · third-party plugin installs and runs sandboxed · zero plugin has raw IPC or Node access · community catalog growth tracked separately.

**Marketing milestone:** plugin showcase, "build an extension in 10 minutes" tutorial, contributor spotlight series.

---

## Phase 5 — Kits for Every Developer (v0.39–0.45) · CLOSED

**Goal:** tailored tooling for every kind of developer without bloating the core.

### v0.39 — Kit manifest foundation · SHIPPED

- `PB.parseKitManifest()` validates a versioned declarative kit schema with
  allowlisted settings patches, plugin references, snippets and task templates.
- `main/kit-host.js` reads `.peabox/kits/<id>/peabox-kit.json` only from the
  authorized workspace; nine first-party role kits use the same contract.
- `kit:firstParty` / `kit:list` and `Kits: Browse Local Kits` show built-in and
  workspace kits in a read-only browser with an explicit apply action.
- `PB.applyKitSettings()` applies only sanitized allowlisted values to the active
  profile; plugin, snippet and task declarations are not executed in this slice.

### v0.40 — Reversible kit switching · SHIPPED

- `activeKits` state stores a per-profile activation record with the exact
  allowlisted values captured before a kit was applied. Switching restores that
  baseline first, so unrelated settings and other profiles survive.
- Applied kit snippets are available from Insert Snippet. Kit task templates are
  available from `Kits: Run Active Kit Task…` only after an explicit review step;
  nothing runs merely because a kit was selected.
- `kit:exportFile` writes a re-validated canonical kit manifest to a JSON path
  chosen through a native save dialog. The renderer never supplies a write path.
- The kit browser shows the active kit, offers switch/restore/export, and keeps
  plugin references as declarations.

### v0.41 — Local kit install and update · SHIPPED

- `kit:installFile` reads a JSON manifest chosen in a native open dialog,
  revalidates it with `PB.parseKitManifest()`, and writes canonical JSON only to
  `.peabox/kits/<id>/peabox-kit.json` inside an authorized workspace root.
- Updates require an expected kit id, so choosing a manifest for another kit
  cannot overwrite an installed kit. Source size is bounded and symlinked kit
  folders are rejected by a real-path confinement check.
- `Kits: Install Or Update From File…` and the kit browser toolbar expose the
  native-dialog flow; no renderer-supplied destination path is ever trusted.

### v0.42 — Curated offline kit catalog · SHIPPED

- `kit:catalog` exposes a maintainer-reviewed, offline catalog of first-party
  kits. Each entry pins the SHA-256 of its canonical manifest; no network,
  account or cloud service is involved.
- Catalog installs pass the pinned hash to `kit:installFile`, which revalidates
  the locally chosen manifest and rejects altered content before any write.
  Id checks still prevent cross-kit overwrites.
- `Kits: Browse Curated Catalog…` shows reviewed entries and offers a verified
  install flow that always begins with a native file dialog.

One-click kits bundle config + plugins + snippets + tasks:

| Kit | Contents |
|---|---|
| Web / JS | TS worker, Prettier, ESLint, Vitest/Jest tasks, React/Vue snippets |
| Python / Data | Ruff, pytest, venv detection, notebook viewer, pandas snippets |
| Go / Cloud | gofmt, go vet, Delve config, Docker/K8s YAML, task templates |
| Rust / Systems | rust-analyzer, rustfmt, clippy, cargo tasks |
| Java / Enterprise | JDT LS, Maven/Gradle tasks, Spring templates |
| PHP / Web | intelephense, Pint, Composer tasks, Laravel snippets |
| Mobile | Flutter/Dart, React Native, simulator run configs |
| DevOps / SRE | Shell/YAML/TOML, Terraform LSP, SSH profiles, log viewer |
| Student / Teacher | Portfolio mode, Zen, classroom portable image, auto-save everywhere |

### v0.43 — Role-based onboarding · SHIPPED

- First-run asks "what do you build?" with nine role choices, then offers one
  reviewed catalog kit. It is skippable, non-blocking and suppressed in E2E.
- Applying a suggestion requires a separate confirmation. `activeKits` still
  captures only the allowlisted baseline, and no task command runs on selection.
- `kitOnboarding` state persists `unseen`, `dismissed` or `completed` with a
  bounded suggestion id and timestamp; `Kits: Choose Your Role…` can reopen it.

### v0.44 — Kit quality gate · SHIPPED

- `tools/kit-cli.js` validates workspace manifests with the app parser, checks
  catalog pins against `docs/kit-catalog-pins.json`, and runs per-kit reference
  projects from `docs/kit-reference-projects.json`.
- The smoke harness switches through every role kit with shared helpers and
  verifies unrelated settings, profile snapshots and restore records survive.
  `npm run kit:check` is part of the CI test matrix.

### v0.45 — Phase 5 closeout · SHIPPED

- Per-kit SEO pages and machine-readable landing snippets live in `docs/kits/`;
  `main/kit-landing.js` derives them from reviewed manifests.
- `docs/education/pilot-guide.md` covers a portable classroom image, first class,
  safety, assessment and troubleshooting.
- Validator contracts and E2E coverage include onboarding, catalog pins,
  reference projects and reversible switching. Phase 5 closes at `v0.45.0`.

- Kit manager UI: install/switch/update/export as a repo file — shipped in v0.39–0.41.
- Curated offline catalog with maintainer security review — shipped in v0.42; hosted marketplace remains out of scope for the local-first core.
- Role-based onboarding — shipped in v0.43; skippable and confirmation-only.

**Exit criteria:** each kit passes a reference-project smoke test · switching kits does not corrupt settings, profiles or workspace state — demonstrated by `npm run kit:smoke`, unit tests and E2E.

**Marketing milestone:** per-kit landing snippets and SEO pages ("portable Python IDE", "portable Rust IDE", …) — shipped in `docs/kits/`; educator outreach and classroom pilots supported by `docs/education/pilot-guide.md`.

---

## Phase 6 — Teams & Platform (v1.0.0) · SHIPPED

**Goal:** scale from individual to team without abandoning local-first.

### v0.46 — Offline team policy and unified audit · SHIPPED

- A workspace-local `.peabox/team-policy.json` file declares optional kit
  allow/deny lists. It is read-only to PeaBox, confined to the authorized
  workspace, bounded to 64 KB and reported in Settings; invalid files never
  brick the workspace.
- Applying or installing a disallowed kit is refused before settings are
  captured. Restoring an active kit remains available, and task commands still
  require their existing explicit confirmation.
- The audit panel merges MCP decision records with agent checkpoints into one
  local list. No account, cloud relay or telemetry is introduced.

- First-class remote **workspaces**: SSH, WSL, devcontainers, local Docker exec with the same UI as local.
- Collaboration: LAN/VPN peer pairing first, self-hosted relay second; no consumer cloud required.
- Team features: settings sync via git repo, shared kits, policy files, SSO/RBAC/audit for enterprise.
- Optional hosted convenience: signed builds, update service, team relay, priority support — documented open-core boundary.
- Plugin SDK v2, stable API guarantees, and a public extension governance process.

**Exit criteria:** a team of 10 can share settings + kits, pair on a remote workspace, and audit agent/MCP activity · all features have an offline or self-hosted path.

**Marketing milestone:** case studies from locked-down enterprises and education; sponsor/conference talks; 1.0 launch.

---

## Explicit non-goals

- Cloning the VS Code extension marketplace.
- Rewriting in Rust/GPUI purely for benchmark wins.
- A mandatory account, telemetry, or cloud service.
- Autonomous writes to production without human review.
- Supporting every language deeply on day one — kits solve this progressively.

## How phases are gated

A phase closes only when: (1) its exit criteria are demonstrated in a release, (2) `npm test` and the platform CI matrix are green, (3) docs and the version in `package.json` are updated, and (4) the marketing artifact for that phase is published. Phases 2 and 3 intentionally overlap; phases 4–6 depend on the modularization in v0.26 and the SDK in v0.35.

## Version to feature map (quick reference)

```
0.22.24  baseline — Vim mode
0.23.0   Phase 0 — trust, stability, docs
0.23.1   real Monaco workers for JS/TS/JSON/CSS/HTML
0.24.0   language profile detection + LSP handshake
0.24.1   full profile set + runtime check + guided install
0.24.2   formatter-on-save profiles (v0.24 complete)
0.25.0   editable keybindings with conflict detection + JSON import/export
0.25.1   settings profiles and local JSON file sync
0.25.2   cross-platform signing scaffold
0.25.3   git-backed settings sync
0.25.4   quick-open workspace switching
0.25.5   multi-root workspace improvements
0.25.6   named themes and live-preview theme picker
0.26.0   accessibility pass and expanded search/replace E2E
0.26.1   settings-sync IPC module
0.26.2   Git stage/commit E2E coverage
0.26.3   distribution readiness: installer, CI, signing docs, marketing
0.26.4   LSP rename and breakpoint E2E coverage
0.26.5   renderer namespace and DOM helper module
0.26.6   shared renderer context
0.26.7   shared renderer path helpers
0.26.8   shared renderer modal helpers
0.26.9   search and replace renderer module
0.26.10  Git status and actions renderer module
0.26.11  Git gutter and inline-blame renderer module
0.26.12  LSP and language-profile renderer module
0.26.13  AI renderer module
0.26.14  Debug/DAP renderer module
0.26.15  Core shell renderer module
0.26.16  Editor/workspace renderer module
0.26.17  Explorer renderer module
0.26.18  Tabs/editor-entry renderer module
0.26.19  Settings/recovery renderer module
0.26.20  Runtime panels renderer module
0.26.21  Editor tools renderer module
0.26.22  Commands and palette renderer module
0.26.23  Shell support renderer module
0.26.24  Thin boot lifecycle renderer module
0.26     safety net and modularization
0.26     modularization + expanded E2E + a11y
0.27     MCP client (shipped in 0.30.0)
0.28     reviewable agent + checkpoints (shipped in 0.30.0)
0.29     local context index + skills (shipped in 0.30.0)
0.30     multimodal + cost controls (shipped)
0.31     cross-platform portable parity (shipped)
0.32     accessibility and i18n scaffolding (shipped)
0.33     terminal prebuild reporting and graceful degradation (shipped)
0.34     release channels and package-manager templates (shipped)
0.35     plugin SDK foundation (shipped)
0.36–38  sandboxed worker plugins, registry, CLI and first-party migrations
0.39–45  kits for every developer — shipped in v0.45.0
0.46     offline team policy + unified MCP/agent audit (shipped)
1.0.0     offline team policy + remote descriptors + unified audit (shipped)
```
