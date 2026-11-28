'use strict';

/* electron-builder afterAllArtifactBuild hook.
   Windows Authenticode and macOS notarization are handled by electron-builder.
   This hook adds detached GPG signatures for Linux packages when
   PB_LINUX_SIGNING_KEY is set; without it the hook is a no-op. */

const { spawnSync } = require('child_process');

function linuxArtifacts(paths) {
  return (Array.isArray(paths) ? paths : []).filter(function (file) {
    return typeof file === 'string' && /\.(appimage|deb|rpm|tar\.gz)$/i.test(file);
  });
}

function signArtifacts(buildResult, env) {
  const source = env && typeof env === 'object' ? env : process.env;
  const key = typeof source.PB_LINUX_SIGNING_KEY === 'string'
    ? source.PB_LINUX_SIGNING_KEY.trim()
    : '';
  if (!key || process.platform !== 'linux') return [];

  const files = linuxArtifacts(buildResult && buildResult.artifactPaths);
  const signatures = [];
  for (const file of files) {
    const output = file + '.asc';
    const result = spawnSync('gpg', [
      '--batch', '--yes', '--armor', '--detach-sign',
      '--local-user', key,
      '--output', output,
      file
    ], { encoding: 'utf8', windowsHide: true });
    if (result.status !== 0) {
      throw new Error('GPG signing failed for ' + file + ': '
        + String(result.stderr || result.stdout || '').trim());
    }
    signatures.push(output);
  }
  return signatures;
}

module.exports = { signArtifacts, linuxArtifacts };
module.exports.default = signArtifacts;
