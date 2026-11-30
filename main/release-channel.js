'use strict';

/* Release channel metadata. Auto-update stays opt-in and is never enabled by
   the renderer; a feed must be supplied by the build/release environment. */

function str(value) { return value === null || value === undefined ? '' : String(value); }

function channelForVersion(version) {
  const match = str(version).match(/^\d+\.\d+\.\d+(?:-([0-9A-Za-z.-]+))?/);
  return match && match[1] ? String(match[1]).split('.')[0] : 'stable';
}

function info(version, env, platform, arch) {
  const source = env && typeof env === 'object' ? env : {};
  const feed = str(source.PB_UPDATE_FEED).trim();
  return {
    version: str(version),
    channel: channelForVersion(version),
    platform: str(platform),
    arch: str(arch),
    autoUpdate: str(source.PB_AUTO_UPDATE) === '1',
    feed: feed,
    configured: !!feed
  };
}

module.exports = { channelForVersion: channelForVersion, info: info };
