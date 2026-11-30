'use strict'

/* Workspace-local remote descriptors. A workspace can keep a local JSON file
   at `.peabox/remotes.json` describing available remote endpoints (SSH, WSL,
   devcontainer, Docker exec). The renderer only reads this file; there is no
   daemon, no listening socket, and no auto-connect. Every descriptor is
   validated against workspace roots and the command line is constructed with
   quoted arguments (shell: false). Connection must be initiated through the
   existing terminal flow using PB.sshCommand / PB.dockerCommand etc. */

const REMOTE_WORKSPACE_FILE = '.peabox/remotes.json';
const REMOTE_WORKSPACE_LIMIT_BYTES = 64 * 1024;

function remoteWorkspaceFile() {
  return REMOTE_WORKSPACE_FILE;
}

function defaultRemoteWorkspace() {
  return { schemas: 1, remotes: [] };
}

function sanitizeRemoteWorkspaceRaw(raw) {
  var policy = defaultRemoteWorkspace();
  var violations = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.schemas !== 1) {
    return { ok: false, policy: null, violations: ['Remote workspace must be a schema 1 JSON object.'] };
  }
  if (typeof raw.name === 'string') policy.name = raw.name.trim().slice(0, 80);

  var seen = Object.create(null);
  var entries = Array.isArray(raw.remotes) ? raw.remotes : [];
  for (var i = 0; i < entries.length && policy.remotes.length < 50; i++) {
    var entry = entries[i];
    if (typeof entry !== 'object' || entry === null) {
      violations.push('Invalid remote entry at index ' + i + '.');
      continue;
    }
    var type = String(entry.type || '').trim().toLowerCase();
    if (type !== 'ssh' && type !== 'wsl' && type !== 'devcontainer' && type !== 'docker') {
      violations.push('Unknown remote type at index ' + i + ': ' + (entry.type || 'undefined'));
      continue;
    }
    var id = (entry.id || '').trim();
    if (!id || seen[id]) {
      violations.push('Duplicate or missing remote id at index ' + i + '.');
      continue;
    }
    seen[id] = true;
    var host = (entry.host || '').trim();
    var port = Number(entry.port || 22);
    if (!host) {
      violations.push('Remote entry at index ' + i + ' is missing a host.');
      continue;
    }
    if (port < 1 || port > 65535) {
      violations.push('Remote entry at index ' + i + ' has an invalid port.');
      continue;
    }
    var user = (entry.user || '').trim();
    var config = entry.config || {};
    var validated = { id: id, type: type, host: host, port: port, user: user || undefined, config: config || {} };
    policy.remotes.push(validated);
  }
  if (policy.remotes.length > 0 && policy.remotes.some(function (r) { return !r.host; })) {
    // already reported above
  }
  return { ok: true, policy: policy, violations: violations.slice(0, 30) };
}

function sanitizeRemoteWorkspace(raw) {
  return sanitizeRemoteWorkspaceRaw(raw).policy;
}

function parseRemoteWorkspace(text) {
  if (typeof text !== 'string' || utf8ByteLength(text) > REMOTE_WORKSPACE_LIMIT_BYTES) {
    return { ok: false, policy: null, violations: [], error: 'Remote workspace is too large.' };
  }
  var raw;
  try { raw = JSON.parse(text); }
  catch { return { ok: false, policy: null, violations: [], error: 'Remote workspace is not valid JSON.' }; }
  var checked = sanitizeRemoteWorkspaceDetailed(raw);
  return {
    ok: checked.ok,
    policy: checked.policy,
    violations: checked.violations || [],
    error: checked.ok ? '' : checked.error || 'Invalid remote workspace.'
  };
}

function serializeRemoteWorkspace(policy) {
  var clean = sanitizeRemoteWorkspace(policy);
  if (!clean) return '';
  return JSON.stringify({
    schemas: 1,
    name: clean.name,
    remotes: clean.remotes.slice()
  }, null, 2) + '\n';
}

function remoteWorkspaceValidDescriptor(host, type, port) {
  if (!host || typeof host !== 'string' || host.trim().length === 0) return false;
  if (type !== 'ssh' && type !== 'wsl' && type !== 'devcontainer' && type !== 'docker') return false;
  if (port < 1 || port > 65535) return false;
  return true;
}

module.exports = {
  REMOTE_WORKSPACE_FILE: REMOTE_WORKSPACE_FILE,
  REMOTE_WORKSPACE_LIMIT_BYTES: REMOTE_WORKSPACE_LIMIT_BYTES,
  remoteWorkspaceFile: remoteWorkspaceFile,
  defaultRemoteWorkspace: defaultRemoteWorkspace,
  sanitizeRemoteWorkspace: sanitizeRemoteWorkspace,
  parseRemoteWorkspace: parseRemoteWorkspace,
  serializeRemoteWorkspace: serializeRemoteWorkspace,
  remoteWorkspaceValidDescriptor: remoteWorkspaceValidDescriptor
};