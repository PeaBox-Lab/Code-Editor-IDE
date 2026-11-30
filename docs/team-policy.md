# Offline team policy

PeaBox does not need an account, relay or cloud service to apply a team's basic
rules. A workspace can include a declarative policy file at
`.peabox/team-policy.json`. It is read-only from PeaBox's perspective: the app
never writes it, never asks for a remote policy service, and never lets the
renderer choose a policy destination.

## Format

```json
{
  "schema": 1,
  "name": "Example Lab Policy",
  "kitAllowlist": ["peabox.web", "peabox.python"],
  "kitDenylist": ["peabox.rust"]
}
```

- `schema` must be `1`.
- `name` is an optional label of at most 80 characters.
- `kitAllowlist` and `kitDenylist` are arrays of at most 100 canonical kit ids
  each. Invalid or duplicate ids are reported as violations and ignored.
- The file is limited to 64 KB. A missing, malformed or oversized policy does
  not brick the workspace: PeaBox reports the problem in Settings and keeps the
  normal local-first behavior.

## Enforcement

- Applying or installing a known kit is refused when the id is denied, or when
  a non-empty allowlist does not include it. Restoring an active kit is never
  blocked, so a policy change cannot strand a user's previous settings.
- First-run onboarding respects the same rule before it offers to apply a
  suggested kit.
- Kit task commands remain data. A policy never auto-runs them; the existing
  explicit confirmation step is unchanged.

## Unified local audit

The audit panel combines MCP call records with agent checkpoint activity in one
list. Both sources stay on the machine: MCP decisions are written by the local
MCP client, and checkpoints are the reviewable diffs already produced by the
reviewable agent. PeaBox does not upload or relay either record.

## Open-core boundary

This baseline is intentionally offline and self-hosted-friendly. It is not an
RBAC/SSO control plane: hosted policy distribution, team relay, signed catalogs
for organizations and enterprise audit export are additive commercial services
that can build on the same local file format without changing the MIT core.
