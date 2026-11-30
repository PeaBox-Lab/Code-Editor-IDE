# PeaBox classroom pilot guide

PeaBox is a portable, offline, no-account IDE. A teacher can copy the unpacked
build and the course folder onto a USB stick, hand it out, and students can edit,
run, search and commit without installing anything or signing in.

## Pilot goals

- Students start coding in under two minutes on school machines.
- Work and settings stay on the student's own removable drive or folder.
- No telemetry, no hosted account and no extension marketplace are required.
- Kit selection is explicit and reversible; task commands are never auto-run.

## Prepare the image

1. Copy a PeaBox portable build to the root of a USB stick.
2. Add a `portable` marker beside the executable on Windows, or set
   `PB_PORTABLE=1` on macOS/Linux. PeaBox stores data in `PeaBox-IDE-Data`.
3. Put the course folder next to the build. Keep it writable; `.peabox/kits/`
   inside a workspace is where local kit manifests are discovered.
4. Optionally export a reviewed kit with `Kits: Export…` and distribute the JSON
   alongside the course. Students import it with
   `Kits: Install Or Update From File…`, which only writes inside the opened
   workspace after a native file choice.

## First class

1. Launch PeaBox and open the course folder.
2. First-run onboarding asks "What do you build?" and suggests one kit. Students
   may skip it or choose **Not now**; nothing is applied without confirmation.
3. Choose **Student / Teacher** for note-heavy classes, or the language role that
   matches the course. Confirm the reviewed kit only when ready.
4. Show that `Kits: Browse Local Kits` reports the active kit, offers Restore,
   and that switching preserves unrelated settings and other profiles.

## Safety and assessment

- Task templates are data. They appear only in `Kits: Run Active Kit Task…` and
  require a second confirmation before anything is typed into the terminal.
- Plugin references are declarations. Built-in runners execute only known
  commands; workspace plugin workers remain sandboxed and permission-gated.
- Use Git in the integrated panel for checkpoints. Students can commit locally
  with no remote and no identity stored in the cloud.
- Collect work as a folder or Git bundle, not through an account service.

## Troubleshooting

- If the USB stick is read-only, PeaBox falls back to the normal user profile and
  `app:info` reports the fallback. Use a writable drive for portable mode.
- If `node-pty` has no prebuild for the machine, editing, Git and search still
  work; the terminal panel reports platform-specific guidance.
- Run `npm run kit:smoke` before distributing a custom kit to verify reference
  projects and reversible switching.

## Feedback

Record which role students picked, whether onboarding was skipped, and any task
command they explicitly ran. Keep feedback files local and share them only with
consent.
