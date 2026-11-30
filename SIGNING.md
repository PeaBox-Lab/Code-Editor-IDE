# Release signing

PeaBox is a portable, open-core IDE. Unsigned local builds are expected and are
still fully usable. Official release artifacts should be signed and, on macOS,
notarized. Credentials are supplied through environment variables; they are
never stored in the repository or in the portable app.

Run `npm run signing:check` to see which platforms are ready. It reports only
readiness, never secret values.

## Windows (Authenticode)

`build.win.signtoolOptions.signingHashAlgorithms` is set to SHA-256.
electron-builder signs the portable `.exe` and every signed nested executable
when these are present:

| Variable | Value |
|---|---|
| `WIN_CSC_LINK` | Base64-encoded PFX, or a path to the PFX file |
| `WIN_CSC_KEY_PASSWORD` | PFX password |

Generic `CSC_LINK` / `CSC_KEY_PASSWORD` also work, but the `WIN_` pair is
preferred so Windows and macOS credentials cannot be confused.

Build:

```powershell
npm run build:win
```

Verify:

```powershell
Get-AuthenticodeSignature .\dist\PeaBox-IDE-<version>-Windows-x64.exe | Format-List Status, SignerCertificate
```

### NSIS installer

The optional per-user installer is built separately:

```powershell
npm run build:win-installer
```

It produces `PeaBox-IDE-<version>-Windows-x64-Installer.exe`. The installer uses
the same Authenticode certificate as the portable executable and does not delete
`PeaBox-IDE-Data` on uninstall, so portable settings are not destroyed.

## macOS (Developer ID + notarization)

Build on macOS. Hardened runtime and the bundled entitlements are configured in
`package.json` and `build/entitlements.mac.plist`.

Signing:

| Variable | Value |
|---|---|
| `CSC_LINK` | Base64-encoded `.p12`, or a path to it |
| `CSC_KEY_PASSWORD` | Certificate password |

Notarization uses one of these sets:

| Method | Variables |
|---|---|
| API key (recommended) | `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` |
| App-specific password | `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` |
| Keychain profile | `APPLE_KEYCHAIN`, `APPLE_KEYCHAIN_PROFILE` |

Build:

```bash
npm run build:mac
```

Verify:

```bash
spctl -a -vvv -t install dist/PeaBox-IDE-<version>-macOS-x64.dmg
xcrun stapler validate dist/PeaBox-IDE-<version>-macOS-x64.dmg
```

## Linux (detached GPG signatures)

electron-builder does not provide OS-level signing for AppImage/deb. The
`tools/sign-artifacts.js` hook adds an ASCII-armored detached `.asc` signature
to Linux packages when this variable is present:

| Variable | Value |
|---|---|
| `PB_LINUX_SIGNING_KEY` | GPG key ID or fingerprint available to the build agent |

`gpg` must be installed. When the variable is absent the hook is a no-op, so
ordinary local builds are unaffected.

Build:

```bash
npm run build:linux
```

Verify:

```bash
gpg --verify dist/PeaBox-IDE-<version>-Linux-x64.AppImage.asc \
         dist/PeaBox-IDE-<version>-Linux-x64.AppImage
```

Publish the `.asc` file beside its artifact. Package managers should also sign
their repository metadata (Release/InRelease) with the same key.

## Portable data parity

Portable data resolution is the same on every OS. The Windows portable build sets
`PORTABLE_EXECUTABLE_DIR`; macOS/Linux users can set `PB_PORTABLE=1` when running
from writable removable media, set `PB_PORTABLE_DIR` explicitly, or place a
`.peabox-portable` marker beside the executable or `.app` bundle. The resolved
directory must pass a write probe before PeaBox uses it. On a read-only USB
volume the app falls back to the normal user profile and reports
`portableFallback` through `app:info` instead of failing to start.

## Release channels

`app:info` and `release:info` report the channel derived from the version, plus
`autoUpdate` and `configured` flags. Auto-update stays off unless `PB_AUTO_UPDATE=1`
and a release environment supplies `PB_UPDATE_FEED`; the renderer cannot enable
it on its own. Optional winget, Chocolatey and Homebrew Cask templates live in
`packaging/` with `VERSION` and `SHA256` tokens. Fill those from a signed,
published release only.

## CI secrets

Store each credential as a protected CI secret and inject it only into the
matching release job. Do not print environment dumps in build logs.
`.github/workflows/ci.yml` runs test and build jobs on Windows, macOS and Linux,
and calls `npm run signing:check` in every build job. The macOS verification job
uses `npm run build:mac-unsigned`, which disables notarization and hardened
runtime so CI can build without secrets. Signed release jobs should use
`npm run build:mac`, `npm run build:win` and `npm run build:linux` after checking
that the matching credentials are configured.

The core remains MIT and unsigned local builds remain first-class; signing is a
release-channel concern, not a requirement to develop or run PeaBox.
