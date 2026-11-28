# Zero-setup IDE for every language

PeaBox is built around one promise: **copy a folder to a USB stick, open a
project, and start working**. No installer, no account, no cloud, no settings
hunt before completions, formatting, diagnostics or debugging work.

This comparison describes the *default* experience, not the maximum capability
of each tool. Large ecosystems can be configured to do almost anything; the
question is what works immediately with no setup.

| | PeaBox | VS Code | JetBrains IDEs | Neovim |
| --- | --- | --- | --- | --- |
| Install | None — portable `.exe` | Install required | Install required | Install required |
| Account | Never required | Optional | License account for many editions | Never required |
| Offline by default | Yes | Mostly, marketplace/network features are optional | Mostly, license checks may apply | Yes |
| Language server profiles | Bundled for 11 common language families | Extension-driven | Per-IDE, built in | Config-driven |
| Format on save | Bundled profiles, opt-in per profile | Extension/settings | Built in per language | Plugin/config |
| Debugging | Built in | Built in with extensions | Built in | Plugin/config |
| Settings portability | JSON/Git bundles beside the portable app | Settings Sync/cloud or manual | IDE config directory | Dotfiles |
| Workspace switching | `Ctrl+Alt+P`, multi-root persisted | Built in | Built in | Config/plugin |
| AI | BYOK or local Ollama, no telemetry | Extension-driven | Built-in/cloud options | Plugin-driven |
| Extension ecosystem | Smaller, first-party focused | Very large | Curated plugins | Very large |
| Core license | MIT | Proprietary build, MIT core components | Proprietary | MIT |

## Why it feels zero-setup

- **Language profiles detect the project.** Opening a folder with `package.json`,
  `pyproject.toml`, `go.mod`, `Cargo.toml` or another manifest selects the right
  Monaco worker, formatter and runtime check without editing Settings.
- **Guided install never executes anything.** If a language tool is missing,
  PeaBox places the suggested command in a terminal for review.
- **Everything stays local.** Search, Git, terminal, run/debug and the optional
  local context index operate on your files. AI prompts go only to the provider
  you explicitly configure; Ollama keeps them on your machine.
- **Settings travel with you.** Named themes, keybindings, profiles and safe
  settings bundles export to JSON or a local Git repository, excluding provider
  keys.

## Honest trade-offs

PeaBox does **not** try to out-ecosystem VS Code or JetBrains. It deliberately
ships fewer built-in extensions, no hosted cloud, no marketplace backend and no
team service. Those are features, not omissions: they keep the portable build
small, offline and auditable.

If you need hundreds of third-party extensions, hosted collaboration or a
managed enterprise rollout, a traditional IDE may be a better fit. If you need
a dependable editor on locked-down or roaming machines, PeaBox is designed for
exactly that.

## Demo

The reproducible demo capture lives in [`tools/capture-demo.js`](../tools/capture-demo.js).
Run `npm run demo:capture` to regenerate:

- [`docs/demo/peabox-zero-setup.gif`](demo/peabox-zero-setup.gif)
- [`docs/demo/peabox-zero-setup.mp4`](demo/peabox-zero-setup.mp4)

The capture uses the same Playwright/Electron harness as the E2E suite, so the
footage reflects the real portable app rather than a mockup.
