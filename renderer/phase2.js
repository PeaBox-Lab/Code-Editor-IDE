'use strict';

/* PeaBox Phase 2 workbench: MCP permissions and audit, reviewable agent
   checkpoints, local context/skills and multimodal cost controls. Loaded as a
   classic script before lifecycle.js; all work goes through window.api. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const modal = ns.modal;
  const context = ns.context;
  if (!PB || !api || !dom || !modal || !context) throw new Error('PeaBox Phase 2 dependencies are missing.');
  const { $, el, setHidden, toast } = dom;
  const { S } = context;

  let bound = false;
  let attachedImage = null;

  const host = () => ns.host || {};
  const root = () => (S.state && (S.state.lastFolder || (S.state.roots || [])[0])) || '';
  const goal = () => ($('phase2Goal') && $('phase2Goal').value.trim()) || 'Improve this workspace';

  function showError(label, err) {
    toast(label + ': ' + (err && err.message || err), 'error', 6000);
  }

  function clear(node) { if (node) node.replaceChildren(); }

  function textRow(labelText, value) {
    const row = el('div', 'phase2-row');
    row.append(el('span', 'phase2-key', labelText), el('span', 'phase2-value', String(value == null ? '' : value)));
    return row;
  }

  function actionButton(label, action, dataset) {
    const button = el('button', 'small-btn', label);
    button.type = 'button';
    button.dataset.action = action;
    Object.keys(dataset || {}).forEach((key) => { button.dataset[key] = String(dataset[key]); });
    return button;
  }

  function rootPayload() {
    const folder = root();
    if (!folder) throw new Error('Open a folder first.');
    return { root: folder };
  }

  /* ---------------- rendering ---------------- */

  async function refreshCost() {
    const target = $('phase2CostStatus');
    if (!target) return;
    try {
      const status = await api.cost.status();
      target.replaceChildren(
        textRow('Spend cap', '$' + Number(status.capUsd || 0).toFixed(2)),
        textRow('Estimated spend', '$' + Number(status.spentUsd || 0).toFixed(4)),
        textRow('Requests', (status.records || []).length),
        textRow('Local-first', status.localFirst ? 'enabled' : 'off')
      );
    } catch (err) { showError('Cost status', err); }
  }

  async function refreshMcp() {
    try {
      const [serversResult, toolsResult] = await Promise.all([api.mcp.listServers(), api.mcp.listTools()]);
      const serverHost = $('phase2Servers');
      const toolHost = $('phase2Tools');
      if (serverHost) {
        serverHost.replaceChildren();
        for (const server of serversResult.servers || []) {
          const row = el('div', 'phase2-card');
          row.append(
            el('div', 'phase2-card-title', server.label || server.id),
            el('div', 'phase2-card-detail', server.transport + ' · ' + (server.allowed ? 'allowed' : 'ask every call')),
            el('div', 'phase2-card-detail', (server.tools || []).join(', '))
          );
          serverHost.appendChild(row);
        }
      }
      if (toolHost) {
        toolHost.replaceChildren();
        for (const tool of toolsResult.tools || []) {
          const button = actionButton(tool.name, 'tool', { server: tool.server, tool: tool.name });
          button.title = tool.label + ' · ' + tool.server;
          toolHost.appendChild(button);
        }
      }
    } catch (err) { showError('MCP servers', err); }
  }

  async function refreshContext() {
    const target = $('phase2ContextBrief');
    if (!target) return;
    try {
      const folder = root();
      if (!folder) {
        target.textContent = 'Open a folder to index local context.';
        return;
      }
      const [brief, skills] = await Promise.all([
        api.context.brief({ root: folder }), api.context.skills({ root: folder })
      ]);
      target.replaceChildren();
      if (brief.available) {
        target.append(
          textRow('Indexed files', brief.fileCount),
          textRow('Built', String(brief.builtAt || '').slice(0, 19).replace('T', ' ')),
          textRow('Skills', (skills.skills || []).length)
        );
        Object.keys((brief.brief && brief.brief.languages) || {}).forEach((language) => {
          target.appendChild(textRow(language, brief.brief.languages[language]));
        });
        for (const skill of skills.skills || []) {
          target.appendChild(el('div', 'phase2-card-detail', skill.name + ' — ' + skill.description));
        }
      } else {
        target.textContent = brief.message || 'Index an open folder first.';
      }
    } catch (err) { showError('Local context', err); }
  }

  async function refreshAgents() {
    const target = $('phase2Checkpoints');
    if (!target) return;
    try {
      const result = await api.agent.list();
      target.replaceChildren();
      const checkpoints = result.checkpoints || [];
      if (!checkpoints.length) {
        target.appendChild(el('div', 'phase2-card-detail', 'No proposals yet. Plan, then propose a diff.'));
        return;
      }
      for (const cp of checkpoints) {
        const card = el('div', 'phase2-card');
        card.appendChild(el('div', 'phase2-card-title', cp.goal));
        card.appendChild(el('div', 'phase2-card-detail', String(cp.createdAt || '').slice(0, 19).replace('T', ' ')));
        const buttons = el('div', 'phase2-card-actions');
        for (const file of cp.files || []) {
          buttons.append(
            actionButton(file.path + ' · diff', 'diff', { id: cp.id, path: file.path }),
            actionButton(file.applied ? 'applied' : 'Apply', 'apply', { id: cp.id, path: file.path }),
            actionButton(file.rejected ? 'rejected' : 'Reject', 'reject', { id: cp.id, path: file.path }),
            actionButton(file.reverted ? 'reverted' : 'Revert', 'revert', { id: cp.id, path: file.path })
          );
        }
        card.appendChild(buttons);
        target.appendChild(card);
      }
    } catch (err) { showError('Agent checkpoints', err); }
  }

  async function refreshAudit() {
    const target = $('auditList');
    if (!target) return;
    try {
      const [mcpResult, agentResult] = await Promise.allSettled([
        api.mcp.audit(), api.agent.list()
      ]);
      target.replaceChildren();
      const rows = [];

      if (mcpResult.status === 'fulfilled') {
        for (const entry of mcpResult.value.entries || []) {
          rows.push({
            at: entry.at,
            kind: entry.kind || 'mcp',
            detail: [entry.server, entry.tool, entry.decision, entry.destination, entry.args]
              .filter(Boolean).join(' · ')
          });
        }
      } else {
        rows.push({ kind: 'error', detail: 'MCP audit is unavailable in this build.' });
      }

      if (agentResult.status === 'fulfilled') {
        for (const checkpoint of agentResult.value.checkpoints || []) {
          const paths = (checkpoint.files || []).map((file) => file.path).filter(Boolean).slice(0, 4);
          rows.push({
            at: checkpoint.createdAt,
            kind: 'agent',
            detail: [checkpoint.id, checkpoint.goal, paths.join(', ')].filter(Boolean).join(' · ')
          });
        }
      } else {
        rows.push({ kind: 'error', detail: 'Agent checkpoint audit is unavailable in this build.' });
      }

      if (!rows.length) {
        target.textContent = 'No MCP calls, prompts, external destinations or agent checkpoints recorded yet.';
        return;
      }
      for (const row of rows) {
        const node = el('div', 'audit-row');
        node.append(
          el('span', 'audit-time', String(row.at || '').slice(0, 19).replace('T', ' ')),
          el('span', 'audit-kind', row.kind || ''),
          el('span', 'audit-detail', row.detail || '')
        );
        target.appendChild(node);
      }
    } catch (err) { showError('Unified audit', err); }
  }

  async function refresh() {
    await Promise.allSettled([refreshCost(), refreshMcp(), refreshContext(), refreshAgents(), refreshAudit()]);
  }

  function showResult(value) {
    const target = $('phase2Preview');
    if (!target) return;
    target.replaceChildren();
    if (attachedImage) {
      const image = document.createElement('img');
      image.className = 'phase2-image';
      image.src = attachedImage.dataUrl;
      image.alt = attachedImage.path || 'Captured screenshot';
      target.appendChild(image);
    }
    const pre = el('pre', 'phase2-preview-text');
    pre.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    target.appendChild(pre);
  }

  /* ---------------- flows ---------------- */

  function jsonModal(title, note, initial) {
    const body = el('div');
    body.appendChild(el('div', 'modal-note', note));
    const input = el('textarea', 'modal-input phase2-json');
    input.rows = 12;
    input.spellcheck = false;
    input.value = initial;
    body.appendChild(input);
    return modal.showModal({
      title, body,
      actions: [{ label: 'Cancel', value: null }, { label: 'Continue', value: '__ok', class: 'primary' }]
    }).then((value) => {
      if (value !== '__ok') return null;
      try { return JSON.parse(input.value); }
      catch (err) { toast('Invalid JSON: ' + err.message, 'error'); return null; }
    });
  }

  async function permissionFlow(request) {
    const body = el('div');
    body.append(
      el('p', null, request.label + ' wants to run ' + request.tool + '.'),
      el('div', 'modal-note', 'Destination: ' + (request.destination || 'local')),
      el('pre', 'phase2-preview-text', request.args || '{}')
    );
    const decision = await modal.showModal({
      title: 'MCP permission', body,
      actions: [
        { label: 'Deny', value: 'deny' },
        { label: 'Allow once', value: 'once' },
        { label: 'Allow server', value: 'server', class: 'primary' }
      ]
    });
    const chosen = decision || 'deny';
    try { await api.mcp.respondPermission({ id: request.id, decision: chosen }); }
    catch (err) { showError('Permission response', err); }
    await refresh();
  }

  async function toolFlow(server, tool) {
    let args;
    const folder = root();
    if (server === 'workspace' && tool === 'read') args = { path: S.current || '' };
    else args = { root: folder, query: '' };
    const parsed = await jsonModal(
      'Call ' + server + '.' + tool,
      'Arguments are shown before any tool runs. Keys and tokens are redacted from the audit log.',
      JSON.stringify(args, null, 2)
    );
    if (!parsed) return;
    try {
      const result = await api.mcp.callTool({ server, tool, args: parsed });
      showResult(result);
      toast(tool + ' completed.', 'success');
    } catch (err) { showError('MCP tool', err); }
    await refresh();
  }

  async function configureFlow() {
    const servers = await api.mcp.listServers();
    const editable = (servers.servers || []).filter((s) => !s.builtin).map((s) => ({
      id: s.id, label: s.label, transport: s.transport, enabled: s.enabled,
      url: s.url || '', command: s.command || '', args: s.args || []
    }));
    const parsed = await jsonModal(
      'MCP servers',
      'Built-in servers are always local. Add stdio or http servers here; nothing is enabled until you save.',
      JSON.stringify(editable, null, 2)
    );
    if (!parsed) return;
    try {
      await api.mcp.configure({ servers: parsed });
      toast('MCP server configuration saved.', 'success');
    } catch (err) { showError('MCP configuration', err); }
    await refresh();
  }

  async function capFlow() {
    const status = await api.cost.status().catch(() => ({ capUsd: 2 }));
    const value = await modal.modalInput(
      'AI spend cap',
      'Spend cap in USD (0 disables paid calls):',
      String(status.capUsd || 2),
      'Save cap',
      'Local providers such as Ollama never spend money.'
    );
    if (!value || !Number.isFinite(Number(value))) return;
    try {
      await api.cost.setCap({ capUsd: Number(value) });
      toast('Spend cap updated.', 'success');
    } catch (err) { showError('Spend cap', err); }
    await refreshCost();
  }

  async function indexFlow() {
    try {
      const payload = rootPayload();
      const result = await api.context.build(payload);
      showResult(result);
      toast('Local context indexed (' + result.fileCount + ' files).', 'success');
    } catch (err) { showError('Local context', err); }
    await refreshContext();
  }

  async function skillsFlow() {
    try {
      const result = await api.context.skills(rootPayload());
      showResult(result);
      toast((result.skills || []).length + ' skill(s) found.', 'info');
    } catch (err) { showError('Skills', err); }
  }

  async function clearContextFlow() {
    try {
      const result = await api.context.clear(rootPayload());
      toast(result.ok ? 'Local context deleted.' : (result.error || 'Nothing to clear.'), result.ok ? 'success' : 'info');
    } catch (err) { showError('Local context', err); }
    await refreshContext();
  }

  async function planFlow() {
    try {
      const result = await api.agent.plan(Object.assign(rootPayload(), { goal: goal() }));
      showResult(result);
      toast('Agent plan ready.', 'success');
    } catch (err) { showError('Agent plan', err); }
  }

  function defaultChanges() {
    const entry = S.current && S.models && S.models.get(S.current);
    if (!entry || !entry.model) return [];
    return [{
      path: entry.path || S.current,
      after: entry.model.getValue() + '\n<!-- Agent: ' + goal().replace(/-->/g, '') + ' -->\n'
    }];
  }

  async function proposeFlow() {
    const parsed = await jsonModal(
      'Reviewable agent proposal',
      'One or more { "path", "after" } changes. Nothing is written until you apply the checkpoint.',
      JSON.stringify(defaultChanges(), null, 2)
    );
    if (!parsed) return;
    try {
      const result = await api.agent.propose(Object.assign(rootPayload(), { goal: goal(), changes: parsed }));
      showResult(result);
      toast('Proposal ready for review (' + result.files.length + ' file(s)).', 'success');
    } catch (err) { showError('Agent proposal', err); }
    await refreshAgents();
  }

  async function checkpointAction(action, id, filePath) {
    try {
      const payload = { id, paths: filePath ? [filePath] : undefined };
      let result;
      if (action === 'apply') result = await api.agent.apply(payload);
      else if (action === 'reject') result = await api.agent.reject(payload);
      else if (action === 'revert') result = await api.agent.revert(payload);
      else {
        const list = await api.agent.list();
        const cp = (list.checkpoints || []).find((c) => c.id === id);
        const file = cp && (cp.files || []).find((f) => f.path === filePath);
        result = file ? file.diff : 'Diff is no longer available.';
      }
      showResult(result);
      toast(action + ' completed.', 'success');
    } catch (err) { showError('Agent ' + action, err); }
    await refreshAgents();
    host().refreshExplorer && host().refreshExplorer();
  }

  async function attachFlow(capture) {
    try {
      const result = capture ? await api.media.captureWindow() : await api.media.chooseImage();
      if (!result) return;
      attachedImage = result;
      showResult({ attached: result.path || 'Screenshot', mime: result.mime, size: result.size });
      toast('Image attached to this request.', 'success');
    } catch (err) { showError('Attach image', err); }
  }

  async function estimateAttached() {
    const status = await api.cost.status().catch(() => ({}));
    const estimate = await api.cost.estimate({
      provider: (S.state && S.state.settings && S.state.settings.ai && S.state.settings.ai.provider) || 'ollama',
      model: (S.state && S.state.settings && S.state.settings.ai && S.state.settings.ai.model) || '',
      text: goal() + (attachedImage ? '\n[image ' + attachedImage.size + ' bytes]' : '')
    });
    showResult({ estimate, capUsd: status.capUsd, spentUsd: status.spentUsd });
  }

  function bind() {
    if (bound) return;
    bound = true;
    const bindings = [
      ['phase2CapBtn', capFlow], ['phase2ClearCost', async () => {
        await api.cost.clear().catch((err) => showError('Clear cost', err));
        await refreshCost();
      }],
      ['phase2Configure', configureFlow], ['phase2AuditBtn', () => host().showPanel && host().showPanel('auditPane')],
      ['phase2ClearAudit', async () => {
        await api.mcp.clearAudit().catch((err) => showError('Clear audit', err));
        await refreshAudit();
      }],
      ['phase2IndexBtn', indexFlow], ['phase2SkillsBtn', skillsFlow],
      ['phase2ClearContext', clearContextFlow], ['phase2PlanBtn', planFlow],
      ['phase2ProposeBtn', proposeFlow], ['phase2AttachBtn', () => attachFlow(false)],
      ['phase2ScreenshotBtn', () => attachFlow(true)], ['phase2EstimateBtn', estimateAttached]
    ];
    for (const [id, fn] of bindings) {
      const node = $(id);
      if (node) node.onclick = () => Promise.resolve(fn()).catch((err) => showError(id, err));
    }
    const tools = $('phase2Tools');
    if (tools) tools.onclick = (event) => {
      const button = event.target.closest('button[data-action="tool"]');
      if (button) toolFlow(button.dataset.server, button.dataset.tool);
    };
    const checkpoints = $('phase2Checkpoints');
    if (checkpoints) checkpoints.onclick = (event) => {
      const button = event.target.closest('button[data-action]');
      if (button) checkpointAction(button.dataset.action, button.dataset.id, button.dataset.path);
    };
  }

  function init() {
    bind();
    api.on.mcpPermission((request) => { permissionFlow(request).catch((err) => showError('Permission prompt', err)); });
    api.on.agentChanged(() => { refresh().catch(() => {}); });
    refresh().catch(() => {});
  }

  function openWorkbench() {
    host().showView && host().showView('agent');
    refresh().catch(() => {});
  }

  function openAudit() {
    host().showPanel && host().showPanel('auditPane');
    refreshAudit().catch(() => {});
  }

  ns.phase2 = {
    init, refresh, openWorkbench, openAudit, permissionFlow,
    refreshCost, refreshMcp, refreshContext, refreshAgents, refreshAudit,
    planFlow, proposeFlow, toolFlow, indexFlow
  };
})(window);
