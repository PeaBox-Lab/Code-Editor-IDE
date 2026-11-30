# Extension governance & open-core boundary

PeaBox remains an open-core project under MIT. The core ships with zero
telemetry, no required account, and no cloud dependency. All built-in features
work entirely offline. Commercial layers are additive and documented here.

## Governance principles

1. **Core is complete.** Every feature in `main/`, `renderer/`, `shared.js`,
   `tools/validate.js`, `tools/kit-cli.js`, `tools/plugin-cli.js`,
   `tests/` runs without internet. A fresh `npm install` + `npm start` on a
   portable USB image works on Windows, macOS, and Linux.
2. **Additive layers only.** Hosted services (team relay, signed releases,
   priority support, enterprise SSO/RBAC) are opt-in and never retroactively
   gate existing functionality.
3. **Stable contracts.** The validator enforces:
   - Preload IPC surface (`api.*` methods) → exact main-handler parity.
   - DOM ids/icons → exact HTML/style parity.
   - Required files in `package.json` `build.files` → no runtime missing modules.
   - Version/docs/changelog sync → no silent drift.
4. **Release cadence.** Minor bumps for fast-track slices; major bump when
   Phase 6 exit criteria are met and all CI gates pass twice.
5. **Community entry.** `peabox-plugin init/validate` scaffolds extensions
   locally. Contributions follow `CONTRIBUTING.md`. No CLA required for MIT
   patches.

## Open-core boundary map

| Feature | Local path (MIT core) | Hosted additive path |
|---|---|---|
| Settings sync | Local Git repo (`settings:gitPush/Pull`) | Managed team sync service |
| Team policy | Workspace `.peabox/team-policy.json` | Central policy distribution + RBAC |
| Remote workspaces | Workspace `.peabox/remotes.json` + terminal | Self-hosted relay / pairing |
| Plugin registry | Local `.peabox/registry.json` (signed) | Hosted catalog + curation |
| AI | BYOK + Ollama/local | Managed key vault / cost analytics |
| Agent | Local reviewable diffs + checkpoints | Team collaboration / audit export |

## Version guarantees

- Patch: bug fixes, security, docs.
- Minor: new offline feature slice (validated by `npm test` × 2).
- Major: Phase exit criteria met, all CI green, marketing artifact published.