'use strict';

/* Phase 2 MCP client. Four local tool servers ship enabled; optional stdio
   and streamable-HTTP servers are configured through the renderer. Every tool
   call needs an explicit permission decision unless that server has been
   allow-listed. The audit log is the "what left the machine" record. */

const MCP_CHANNELS = Object.freeze([
  'mcp:listServers', 'mcp:listTools', 'mcp:callTool',
  'mcp:permission', 'mcp:audit', 'mcp:clearAudit', 'mcp:configure'
]);

const BUILTIN_SERVERS = Object.freeze([
  { id: 'workspace', label: 'Workspace (local)', transport: 'builtin', enabled: true, builtin: true, tools: ['files', 'read'] },
  { id: 'search', label: 'Search (local)', transport: 'builtin', enabled: true, builtin: true, tools: ['find'] },
  { id: 'git', label: 'Git (local)', transport: 'builtin', enabled: true, builtin: true, tools: ['status'] },
  { id: 'docs', label: 'Docs (local)', transport: 'builtin', enabled: true, builtin: true, tools: ['readme'] }
]);

function registerMcpIpc(deps) {
  const {
    ipcMain, fs, fsp, path, PB, writeFileAtomic, userDir, send,
    registeredRoot, assertAllowed, git, spawn, httpSend
  } = deps;

  const serversFile = () => path.join(userDir(), 'mcp-servers.json');
  const allowFile = () => path.join(userDir(), 'mcp-allowlist.json');
  const auditFile = () => path.join(userDir(), 'mcp-audit.json');

  function readJson(file, fallback) {
    try {
      const raw = JSON.parse(fs.readFileSync(file(), 'utf8'));
      return raw && typeof raw === 'object' ? raw : fallback;
    } catch { return fallback; }
  }

  function writeJson(file, value) {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    writeFileAtomic.sync(file(), JSON.stringify(value, null, 2), { encoding: 'utf8', fsync: true });
  }

  let configured = [];
  try {
    const saved = readJson(serversFile, { servers: [] });
    configured = PB.sanitizeMcpServers(saved.servers || []);
  } catch { configured = []; }
  let allowed = readJson(allowFile, {});
  let audit = Array.isArray(readJson(auditFile, { entries: [] }).entries)
    ? readJson(auditFile, { entries: [] }).entries.slice(0, 500) : [];

  const pending = new Map();
  let seq = 0;

  function allServers() {
    return BUILTIN_SERVERS.concat(configured.map((s) => Object.assign({}, s, {
      tools: ['call'],
      label: s.label || s.id
    })));
  }

  function findServer(id) {
    return allServers().find((s) => s.id === String(id || '')) || null;
  }

  function destination(server) {
    if (!server) return 'unknown';
    if (server.transport === 'http') return String(server.url || '');
    if (server.transport === 'builtin') return 'local';
    return String(server.command || '') + ' ' + (server.args || []).join(' ');
  }

  function redact(value) {
    if (Array.isArray(value)) return value.map(redact);
    if (value && typeof value === 'object') {
      const out = {};
      Object.keys(value).forEach((key) => {
        out[key] = /key|token|secret|password|authorization/i.test(key) ? '[redacted]' : redact(value[key]);
      });
      return out;
    }
    return value;
  }

  function addAudit(entry) {
    audit.unshift(Object.assign({
      id: 'audit-' + (++seq), at: new Date().toISOString()
    }, redact(entry)));
    audit = audit.slice(0, 500);
    try { writeJson(auditFile, { entries: audit }); } catch { /* audit is best effort */ }
  }

  function prompt(server, tool, argsText) {
    return new Promise((resolve, reject) => {
      const id = 'mcp-perm-' + (++seq);
      const timer = setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        reject(new Error('MCP permission prompt timed out.'));
      }, 60000);
      pending.set(id, { resolve, reject, timer, server: server.id, tool, argsText });
      send('mcp:permission-request', {
        id, server: server.id, label: server.label, tool,
        args: argsText, destination: destination(server),
        builtin: !!server.builtin
      });
    });
  }

  async function ensurePermission(server, tool, argsText) {
    if (allowed[server.id]) {
      addAudit({ kind: 'allow-list', server: server.id, tool, destination: destination(server) });
      return true;
    }
    const decision = await prompt(server, tool, argsText);
    addAudit({ kind: 'permission', server: server.id, tool, decision, destination: destination(server) });
    if (decision === 'deny') return false;
    if (decision === 'server') {
      allowed[server.id] = true;
      try { writeJson(allowFile, allowed); } catch { /* keep in-memory grant */ }
    }
    return true;
  }

  async function walk(root, maxFiles) {
    const files = [];
    const stack = [root];
    const excludes = new Set(PB.DEFAULT_EXCLUDES.map((x) => String(x).toLowerCase()));
    while (stack.length && files.length < maxFiles) {
      const dir = stack.pop();
      let entries;
      try { entries = await fsp.readdir(dir, { withFileTypes: true }); }
      catch { continue; }
      for (const entry of entries) {
        if (excludes.has(entry.name.toLowerCase())) continue;
        const full = path.join(dir, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) stack.push(full);
        else if (entry.isFile()) files.push(full);
        if (files.length >= maxFiles) break;
      }
    }
    return files;
  }

  function readText(file, maxBytes) {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error('File is too large or not a text file.');
    return fs.readFileSync(file, 'utf8');
  }

  async function executeBuiltin(server, tool, args) {
    if (server.id === 'workspace' && tool === 'files') {
      const root = registeredRoot(args.root);
      const files = await walk(root, 500);
      return { count: files.length, files: files.map((f) => PB.normalizePath(path.relative(root, f))) };
    }
    if (server.id === 'workspace' && tool === 'read') {
      return { path: PB.normalizePath(args.path || ''), content: readText(assertAllowed(args.path), 2 * 1024 * 1024) };
    }
    if (server.id === 'search' && tool === 'find') {
      const root = registeredRoot(args.root);
      const query = String(args.query || '').toLowerCase();
      if (!query) throw new Error('Search query is required.');
      const hits = [];
      for (const file of await walk(root, 400)) {
        let text;
        try { text = readText(file, 1024 * 1024); } catch { continue; }
        const index = text.toLowerCase().indexOf(query);
        if (index >= 0) {
          hits.push({
            path: PB.normalizePath(path.relative(root, file)),
            preview: text.slice(Math.max(0, index - 60), index + 200).replace(/\s+/g, ' ').trim()
          });
        }
        if (hits.length >= 50) break;
      }
      return { count: hits.length, hits };
    }
    if (server.id === 'git' && tool === 'status') {
      const root = registeredRoot(args.root);
      const result = await git(root, ['status', '--porcelain=v1', '-b'], 10000);
      return { ok: result.ok, text: result.text };
    }
    if (server.id === 'docs' && tool === 'readme') {
      const root = registeredRoot(args.root);
      const candidates = ['README.md', 'readme.md', 'README.txt', 'docs/README.md'];
      for (const name of candidates) {
        const full = path.join(root, name);
        try { return { path: name, content: readText(assertAllowed(full), 2 * 1024 * 1024) }; }
        catch { /* try next */ }
      }
      return { path: '', content: '' };
    }
    throw new Error('Unknown local tool: ' + server.id + '.' + tool);
  }

  function executeStdio(server, tool, args) {
    return new Promise((resolve, reject) => {
      let child;
      try {
        child = spawn(server.command, (server.args || []).map(String), {
          cwd: undefined, shell: false, windowsHide: true,
          env: process.env, stdio: ['pipe', 'pipe', 'pipe']
        });
      } catch (err) { return reject(err); }
      const id = ++seq;
      let buffer = '', stdout = '', stderr = '', done = false;
      const finish = (err, value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { child.kill('SIGTERM'); } catch { /* ignore */ }
        if (err) reject(err); else resolve(value);
      };
      const timer = setTimeout(() => finish(new Error('MCP server timed out.')), 30000);
      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString();
        buffer += chunk.toString();
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          const msg = PB.parseMcpMessages(line + '\n')[0];
          if (!msg || msg.id !== id) continue;
          if (msg.error) finish(new Error(String(msg.error.message || msg.error)));
          else finish(null, msg.result);
        }
      });
      child.stderr.on('data', (chunk) => { stderr += chunk.toString().slice(0, 4096); });
      child.on('error', (err) => finish(err));
      child.on('close', () => finish(new Error(stderr || 'MCP server closed before replying.')));
      try {
        child.stdin.write(PB.encodeMcpMessage({
          jsonrpc: '2.0', id, method: 'tools/call', params: { name: tool, arguments: args }
        }));
      } catch (err) { finish(err); }
    });
  }

  async function executeHttp(server, tool, args) {
    const payload = PB.encodeMcpMessage({
      jsonrpc: '2.0', id: ++seq, method: 'tools/call', params: { name: tool, arguments: args }
    });
    const res = await httpSend({
      url: server.url, method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: payload, timeoutMs: 30000
    });
    const messages = PB.parseMcpMessages(res.text);
    const reply = messages.find((m) => m && m.result !== undefined) || messages.find((m) => m && m.error);
    if (reply && reply.error) throw new Error(String(reply.error.message || reply.error));
    if (!reply) return { status: res.status, text: String(res.text || '').slice(0, 200000) };
    return reply.result;
  }

  async function execute(server, tool, args) {
    if (server.transport === 'builtin') return executeBuiltin(server, tool, args);
    if (server.transport === 'http') return executeHttp(server, tool, args);
    return executeStdio(server, tool, args);
  }

  ipcMain.handle('mcp:listServers', () => ({ servers: allServers().map((s) => ({
    id: s.id, label: s.label, transport: s.transport, enabled: !!s.enabled,
    builtin: !!s.builtin, tools: s.tools || [], url: s.url || '',
    command: s.command || '', args: s.args || [], allowed: !!allowed[s.id]
  })) }));

  ipcMain.handle('mcp:listTools', () => {
    const tools = [];
    for (const server of allServers()) {
      if (!server.enabled) continue;
      for (const name of server.tools || ['call']) {
        tools.push({ id: server.id + '.' + name, server: server.id, name, label: server.label, builtin: !!server.builtin });
      }
    }
    return { tools };
  });

  ipcMain.handle('mcp:callTool', async (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    const server = findServer(src.server);
    if (!server) throw new Error('Unknown MCP server: ' + String(src.server || ''));
    if (!server.enabled) throw new Error('MCP server is disabled: ' + server.label);
    const tool = String(src.tool || '');
    if (!(server.tools || ['call']).includes(tool)) throw new Error('Tool is not offered by ' + server.label + '.');
    const args = src.args && typeof src.args === 'object' && !Array.isArray(src.args) ? src.args : {};
    const argsText = PB.summarizeMcpArgs(redact(args));
    if (!await ensurePermission(server, tool, argsText)) throw new Error('Tool call denied.');
    addAudit({ kind: 'tool-call', server: server.id, tool, args: argsText, destination: destination(server) });
    const result = await execute(server, tool, args);
    addAudit({ kind: 'tool-result', server: server.id, tool, ok: true, destination: destination(server) });
    return { ok: true, server: server.id, tool, result };
  });

  ipcMain.handle('mcp:permission', (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    const id = String(src.id || '');
    const entry = pending.get(id);
    if (!entry) return { ok: false, error: 'Permission request is no longer active.' };
    const decision = ['once', 'server', 'deny'].includes(src.decision) ? src.decision : 'deny';
    pending.delete(id);
    clearTimeout(entry.timer);
    entry.resolve(decision);
    return { ok: true, decision };
  });

  ipcMain.handle('mcp:audit', () => ({ entries: audit.slice() }));
  ipcMain.handle('mcp:clearAudit', () => {
    audit = [];
    try { writeJson(auditFile, { entries: [] }); } catch { /* ignore */ }
    return { ok: true };
  });
  ipcMain.handle('mcp:configure', (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    configured = PB.sanitizeMcpServers(src.servers || []);
    writeJson(serversFile, { servers: configured });
    addAudit({ kind: 'configure', servers: configured.map((s) => ({ id: s.id, transport: s.transport, destination: destination(s) })) });
    return { servers: configured };
  });

  return { channels: MCP_CHANNELS.slice() };
}

module.exports = {
  channels: MCP_CHANNELS.slice(), MCP_CHANNELS, BUILTIN_SERVERS, registerMcpIpc
};
