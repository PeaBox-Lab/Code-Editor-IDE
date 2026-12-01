# Offline pairing relay

PeaBox can discover and pair with nearby peers without a cloud service. A workspace can include a local pairing descriptor at `.peabox/pairing.json`. The app reads this file through a confined IPC channel, shows status in Settings, and never starts a listener, never opens a socket, and never requires an account.

## Format

```json
{
  "schema": 1,
  "pairingId": "lab-42",
  "peers": [
    { "id": "peer-a", "host": "192.168.1.10", "port": 22, "type": "ssh" },
    { "id": "peer-b", "host": "ws://collab.example", "port": 8080, "type": "websocket" }
  ]
}
```

- `schema` must be `1`.
- `pairingId` is an optional label of at most 40 characters.
- `peers` holds up to 50 entries. Each entry needs a unique `id`, a `host`, a valid `port` (`1`–`65535`), and one of the types `ssh`, `wsl`, `devcontainer`, `docker`, or `websocket`. Invalid or duplicate ids are reported as violations and ignored.
- The file is limited to 32 KB. A missing, malformed or oversized policy does not brick the workspace: PeaBox reports the problem in Settings and keeps the normal local-first behavior.

## Enforcement

- Pairing status is shown in Settings → Pairing. Peers that are unreachable or violate the format are listed as violations.
- Pairing descriptors are read-only: PeaBox never writes them, never asks for a remote policy service, and never lets the renderer choose a policy destination.
- First-run onboarding respects the same rule before it offers to connect to a suggested peer.

## Open-core boundary

This baseline is intentionally offline and self-hosted-friendly. It is not an RBAC/SSO control plane: hosted pairing relay, team sync, signed catalogs for organizations and enterprise audit export are additive commercial services that can build on the same local format without changing the MIT core.
