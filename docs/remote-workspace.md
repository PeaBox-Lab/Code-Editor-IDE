# Offline remote workspace descriptors

PeaBox can connect to remote workspaces without a cloud service. A workspace can
keep a local JSON file at `.peabox/remotes.json` describing available remote
endpoints (SSH, WSL, devcontainer, Docker exec). The app reads this file through
one confined IPC channel (`remote:list`). It never starts a listener, never
auto-connects, and never requires an account.

## Format

```json
{
  "schemas": 1,
  "name": "Lab Remote Workspaces",
  "remotes": [
    { "id": "dev-ssh", "type": "ssh", "host": "user@dev.example", "port": 22 },
    { "id": "local-docker", "type": "docker", "host": "peabox-devcontainer", "port": 22 }
  ]
}
```

- `schemas` must be `1`.
- `name` is an optional label up to 80 characters.
- `remotes` holds up to 50 entries. Each entry needs a unique `id`, one of the
  types `ssh`, `wsl`, `devcontainer`, `docker`, a `host`, and a valid port
  (`1`–`65535`). Invalid or duplicate entries are reported as violations.
- Bounded to 64 KB. Missing or malformed files do not brick the workspace;
  Settings shows the violation and keeps normal offline behavior.

## Connection model

There is no daemon or listening socket. To use a descriptor:

1. Open `Settings → Remote Workspaces` to confirm the descriptors parse locally.
2. Open a terminal and run the connection command — PeaBox builds it with quoted
   arguments (`PB.sshCommand`, `PB.dockerCommand`), keeping `shell: false`.
3. Terminal flows are opt-in and user-initiated.

Both remote descriptors and team policy files are entirely local, offline, and
read-only to PeaBox. The open-core boundary is unchanged: hosted pairing/relay
and SSO/RBAC remain additive commercial services that can build on the same
local formats.
