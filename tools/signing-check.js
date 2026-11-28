'use strict';

/* Reports which release platforms have signing credentials configured.
   Secret values are never printed or logged. */

function present(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function first(env, names) {
  for (const name of names) {
    if (present(env[name])) return env[name];
  }
  return '';
}

function signingStatus(env) {
  const source = env && typeof env === 'object' ? env : process.env;
  const windowsCertificate = first(source, ['WIN_CSC_LINK', 'CSC_LINK']);
  const windowsPassword = first(source, ['WIN_CSC_KEY_PASSWORD', 'CSC_KEY_PASSWORD']);

  const appleCertificate = first(source, ['CSC_LINK']);
  const applePassword = first(source, ['CSC_KEY_PASSWORD']);
  const apiKey = present(source.APPLE_API_KEY)
    && present(source.APPLE_API_KEY_ID)
    && present(source.APPLE_API_ISSUER);
  const appPassword = present(source.APPLE_ID)
    && present(first(source, ['APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_PASSWORD']))
    && present(source.APPLE_TEAM_ID);
  const keychain = present(source.APPLE_KEYCHAIN)
    && present(source.APPLE_KEYCHAIN_PROFILE);

  return {
    windows: present(windowsCertificate) && present(windowsPassword),
    mac: present(appleCertificate) && present(applePassword) && (apiKey || appPassword || keychain),
    linux: present(source.PB_LINUX_SIGNING_KEY)
  };
}

function formatStatus(status) {
  const mark = (ok) => ok ? 'ready' : 'not configured';
  return [
    'Windows Authenticode: ' + mark(status.windows),
    'macOS notarization:   ' + mark(status.mac),
    'Linux GPG signatures: ' + mark(status.linux)
  ].join('\n');
}

function main() {
  const status = signingStatus(process.env);
  console.log('PeaBox signing status');
  console.log(formatStatus(status));
  console.log('See SIGNING.md for the environment variables and release workflow.');
  process.exitCode = 0;
}

if (require.main === module) main();

module.exports = { signingStatus, formatStatus };
