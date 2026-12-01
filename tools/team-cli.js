#!/usr/bin/env node
'use strict';

/* Offline team CLI for PeaBox workspaces. Validates workspace-local
   `.peabox/team-policy.json` and `.peabox/pairing.json` files, checks role
   allow/deny lists for consistency, and reports pairing status — all local and
   dependency-free. Never reaches outside the authorized workspace root. */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PB = require('../shared');

const ROOT = path.resolve(__dirname, '..');
const TEAM_POLICY_FILE = PB.TEAM_POLICY_FILE || '.peabox/team-policy.json';
const PAIRING_FILE = '.peabox/pairing.json';
const MAX_TEAM_FILE_BYTES = PB.MAX_TEAM_POLICY_BYTES || 64 * 1024;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function emit(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}

function abort(message) {
  emit({ ok: false, error: message });
  process.exitCode = 1;
}

function parseArgs(argv) {
  const args = argv.slice(2);
  return {
    command: args[0] || 'help',
    positional: args.slice(1).filter((arg) => !arg.startsWith('--')),
    root: args.includes('--root') ? args[args.indexOf('--root') + 1] : undefined,
    all: args.includes('--all')
  };
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function canonicalTeamPolicyHash(policy) {
  const text = PB.serializeTeamPolicy(Object.assign({ schema: 1 }, policy));
  return text ? sha256(text) : '';
}

function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function isInside(authorized, target) {
  const rel = path.relative(authorized, target);
  return !!rel && rel.indexOf('..') !== 0 && !rel.startsWith(path.sep);
}

function collectTeamFiles(target) {
  const absolute = path.resolve(target || ROOT);
  const stat = fs.statSync(absolute);
  if (!stat.isDirectory()) throw new Error('Team workspace root must be a directory.');
  const teamRoot = path.join(absolute, '.peabox');
  if (!fs.existsSync(teamRoot) || !fs.statSync(teamRoot).isDirectory()) {
    throw new Error('No `.peabox` directory under ' + relative(absolute));
  }
  const found = [];
  const candidates = [TEAM_POLICY_FILE, PAIRING_FILE];
  for (const name of candidates) {
    const file = path.join(teamRoot, name);
    if (fs.existsSync(file) && fs.statSync(file).isFile()) found.push(file);
  }
  if (found.length === 0) throw new Error('No team policy or pairing file under ' + relative(teamRoot));
  return found;
}

function validateTeamPolicyFile(file, options) {
  const request = options || {};
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return { ok: false, file: relative(file), error: 'Not a policy file.' };
    if (stat.size > MAX_TEAM_FILE_BYTES) {
      return { ok: false, file: relative(file), error: 'Policy exceeds 64 KB.' };
    }
    const parsed = PB.parseTeamPolicy(fs.readFileSync(file, 'utf8'));
    if (!parsed.ok) return { ok: false, file: relative(file), error: parsed.error };

    const digest = canonicalTeamPolicyHash(Object.assign({ schema: 1 }, parsed.policy));
    const result = {
      ok: true,
      file: relative(file),
      name: parsed.policy.name || '',
      kitAllowlist: parsed.policy.kitAllowlist || [],
      kitDenylist: parsed.policy.kitDenylist || [],
      actionAllowlist: parsed.policy.actionAllowlist || [],
      actionDenylist: parsed.policy.actionDenylist || [],
      roles: parsed.policy.roles || [],
      sha256: digest || ''
    };
    return result;
  } catch (err) {
    return { ok: false, file: relative(file), error: String(err && err.message || err).slice(0, 300) };
  }
}

function validatePairingFile(file, options) {
  const request = options || {};
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return { ok: false, file: relative(file), error: 'Not a pairing file.' };
    if (stat.size > MAX_TEAM_FILE_BYTES) {
      return { ok: false, file: relative(file), error: 'Pairing descriptor exceeds 64 KB.' };
    }
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const violations = [];
    if (raw.schemas !== 1) violations.push('Pairing descriptor must be schema 1.');
    if (raw.pairingId && typeof raw.pairingId !== 'string') violations.push('pairingId must be a string.');
    if (!Array.isArray(raw.peers)) violations.push('peers must be an array.');
    const text = JSON.stringify(raw);
    const digest = sha256(text);
    return {
      ok: violations.length === 0,
      file: relative(file),
      pairingId: raw.pairingId || '',
      peers: (raw.peers || []).slice(),
      violations: violations,
      sha256: digest
    };
  } catch (err) {
    return { ok: false, file: relative(file), error: String(err && err.message || err).slice(0, 300) };
  }
}

function validate(options) {
  const request = options || {};
  try {
    const files = collectTeamFiles(request.root || ROOT);
    const results = [];
    for (const file of files) {
      if (file.indexOf(TEAM_POLICY_FILE) >= 0) {
        results.push(validateTeamPolicyFile(file, request));
      } else {
        results.push(validatePairingFile(file, request));
      }
    }
    return {
      ok: results.length > 0 && results.every((item) => item.ok),
      root: relative(path.resolve(request.root || ROOT)),
      results: results
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err).slice(0, 300) };
  }
}

function check() {
  const problems = [];
  try {
    const files = collectTeamFiles(ROOT);
    for (const file of files) {
      const stat = fs.statSync(file);
      if (stat.size > MAX_TEAM_FILE_BYTES) {
        problems.push(file.replace(ROOT, '') + ' exceeds 64 KB.');
        continue;
      }
      if (file.indexOf(TEAM_POLICY_FILE) >= 0) {
        const parsed = PB.parseTeamPolicy(fs.readFileSync(file, 'utf8'));
        if (!parsed.ok) {
          problems.push(file.replace(ROOT, '') + ': ' + parsed.error);
          continue;
        }
        const kitIds = Array.isArray(parsed.policy.kitAllowlist) ? parsed.policy.kitAllowlist.slice() : [];
        const denylist = Array.isArray(parsed.policy.kitDenylist) ? parsed.policy.kitDenylist : [];
        const overlap = kitIds.filter((id) => denylist.indexOf(id) >= 0);
        if (overlap.length) {
          problems.push('Kit ids in both allow/deny lists: ' + overlap.join(', '));
        }
        const actions = Array.isArray(parsed.policy.actionAllowlist) ? parsed.policy.actionAllowlist.slice() : [];
        const actionDeny = Array.isArray(parsed.policy.actionDenylist) ? parsed.policy.actionDenylist : [];
        const actionOverlap = actions.filter((id) => actionDeny.indexOf(id) >= 0);
        if (actionOverlap.length) {
          problems.push('Action ids in both allow/deny lists: ' + actionOverlap.join(', '));
        }
      }
    }
  } catch (err) {
    problems.push(String(err && err.message || err));
  }
  return { ok: problems.length === 0, problems: problems };
}

function pairingStatus(root) {
  try {
    const absolute = path.resolve(root || ROOT);
    const file = path.join(absolute, '.peabox', PAIRING_FILE);
    if (!fs.existsSync(file)) return { configured: false, peers: [], violations: [] };
    const parsed = validatePairingFile(file);
    return {
      configured: parsed.ok,
      pairingId: parsed.pairingId,
      peers: parsed.peers,
      violations: parsed.violations,
      file: relative(file)
    };
  } catch (err) {
    return { configured: false, peers: [], violations: [String(err && err.message || err)] };
  }
}

function help() {
  return {
    ok: true,
    usage: [
      'peabox-team validate [root] [--all]',
      'peabox-team check [root]',
      'peabox-team status [root]',
      'peabox-team help'
    ]
  };
}

function main(argv) {
  const args = parseArgs(argv || process.argv);
  let result;
  if (args.command === 'validate') result = validate({ root: args.root });
  else if (args.command === 'check') result = check({ root: args.root });
  else if (args.command === 'status') result = pairingStatus(args.root || ROOT);
  else result = help();
  emit(result);
  if (result.ok === false) process.exitCode = 1;
}

if (require.main === module) main(process.argv);

module.exports = {
  validate: validate,
  validateTeamPolicyFile: validateTeamPolicyFile,
  validatePairingFile: validatePairingFile,
  check: check,
  pairingStatus: pairingStatus,
  main: main,
  MAX_TEAM_FILE_BYTES: MAX_TEAM_FILE_BYTES,
  TEAM_POLICY_FILE: TEAM_POLICY_FILE,
  PAIRING_FILE: PAIRING_FILE
};
