'use strict';

/* PeaBox renderer AI completions, chat, key management and file generation.
   Loaded as a classic script before the boot entry. Settings controls and
   explorer/persistence callbacks are resolved through PeaBoxRenderer.host. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const context = ns.context;
  const modal = ns.modal;
  const { S, settings, currentEntry } = context;
  const { showModal } = modal;
  const host = () => ns.host || {};
/* ---------------- AI: inline completions + chat ---------------- */

let aiInlineWired = new Set();
let aiDebounceTimer = null;

function initAi() {
  // Load providers and key status.
  return api.ai.providers().then((res) => {
    if (res && Array.isArray(res.providers)) S.ai.providers = res.providers;
    return api.ai.keyStatus();
  }).then((res) => {
    if (res && typeof res === 'object') S.ai.keyStatus = res;
    S.ai.enabled = !!settings().ai.enabled;
    S.ai.model = settings().ai.model || '';
    S.ai.endpoint = settings().ai.endpoint || '';
  }).catch(() => {});
}

function hasAiKey(providerId) {
  // Providers that don't require a key (e.g. Ollama local) are always usable.
  const list = (S.ai.providers && S.ai.providers.length) ? S.ai.providers : (PB.aiProviders ? PB.aiProviders() : []);
  const prov = list.find((p) => p.id === providerId);
  if (prov && prov.needsKey === false) return true;
  return S.ai.keyStatus && !!S.ai.keyStatus[providerId];
}

function wireAiCompletion(lang) {
  if (!monaco || aiInlineWired.has(lang)) return;
  if (typeof monaco.languages.registerInlineCompletionsProvider !== 'function') return;
  aiInlineWired.add(lang);
  monaco.languages.registerInlineCompletionsProvider(lang, {
    provideInlineCompletions: async (model, position, context, token) => {
      if (!S.ai || !S.ai.enabled) return { items: [] };
      const provider = settings().ai.provider;
      if (!provider || !hasAiKey(provider)) return { items: [] };
      // Debounce: avoid hammering on every keystroke.
      if (aiDebounceTimer) clearTimeout(aiDebounceTimer);
      await new Promise((resolve) => { aiDebounceTimer = setTimeout(resolve, 300); });
      if (token.isCancellationRequested) return { items: [] };
      // Grab prefix/suffix.
      const totalLines = model.getLineCount();
      const endCol = model.getLineMaxColumn(totalLines);
      const prefix = model.getValueInRange({
        startLineNumber: 1, startColumn: 1,
        endLineNumber: position.lineNumber, endColumn: position.column
      });
      const suffix = model.getValueInRange({
        startLineNumber: position.lineNumber, startColumn: position.column,
        endLineNumber: totalLines, endColumn: endCol
      });
      const language = model.getLanguageId();
      try {
        const res = await api.ai.complete({
          provider: provider,
          language: language,
          prefix: prefix.slice(-8000),
          suffix: suffix.slice(0, 2000)
        });
        const text = (res && res.completion) || '';
        if (!text) return { items: [] };
        return {
          items: [{
            insertText: text,
            range: {
              startLineNumber: position.lineNumber,
              startColumn: position.column,
              endLineNumber: position.lineNumber,
              endColumn: position.column
            }
          }]
        };
      } catch (err) {
        // Silently ignore inline completion errors.
        return { items: [] };
      }
    },
    freeInlineCompletions: () => {}
  });
}

function wireAiLanguages() {
  if (!monaco) return;
  const langs = new Set();
  try { for (const k of Object.keys(PB.LANGUAGES || {})) langs.add(PB.LANGUAGES[k]); } catch { /* ignore */ }
  ['plaintext', 'javascript', 'typescript', 'python', 'json', 'html', 'css', 'markdown'].forEach((l) => langs.add(l));
  for (const lang of langs) wireAiCompletion(lang);
}

async function triggerAiCompletion() {
  const entry = currentEntry();
  if (!entry || !S.editor || !S.editor.getModel()) { dom.toast('Open a file first.', 'warn'); return; }
  if (!S.ai.enabled) { dom.toast('Enable AI in Settings first.', 'warn'); return; }
  const provider = settings().ai.provider;
  if (!provider || !hasAiKey(provider)) { dom.toast('No API key set for ' + provider + '.', 'warn'); return; }
  if (S.editor && S.editor.layout) S.editor.layout();
  const lang = S.editor.getModel().getLanguageId();
  wireAiCompletion(lang);
  try {
    S.editor.focus();
    S.editor.trigger('ai', 'editor.action.inlineSuggest.trigger', {});
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function openAiChat() {
  const s = settings();
  if (!s.ai.enabled) { dom.toast('Enable AI in Settings first.', 'warn'); return; }
  const provider = s.ai.provider;
  if (!provider || !hasAiKey(provider)) { dom.toast('No API key set for ' + provider + '.', 'warn'); return; }
  const body = dom.el('div', 'ai-chat-modal');
  const question = dom.el('textarea', 'ai-chat-question');
  question.placeholder = 'Ask the AI to explain, refactor, or write code…';
  question.rows = 4;
  question.spellcheck = false;
  const contextCheck = dom.el('div', 'inline');
  const includeCtx = dom.el('input', null, '');
  includeCtx.type = 'checkbox';
  includeCtx.checked = true;
  includeCtx.id = 'aiIncludeContext';
  contextCheck.append(includeCtx, dom.el('label', null, 'Include current file context'));
  const response = dom.el('div', 'ai-chat-response');
  response.textContent = 'Ask a question to get started.';
  body.append(question, contextCheck, response);
  await showModal({
    title: 'AI Chat',
    body,
    actions: [{ label: 'Close', value: null }],
    onReady: ({ finish, body, footer }) => {
      const sendBtn = dom.el('button', 'primary', 'Send');
      sendBtn.style.marginTop = '8px';
      footer.appendChild(sendBtn);
      const send = async () => {
        const q = question.value.trim();
        if (!q) return;
        sendBtn.disabled = true;
        sendBtn.textContent = 'Thinking…';
        response.textContent = '';
        let ctx = '';
        if (includeCtx.checked) {
          const entry = currentEntry();
          if (entry && entry.model) ctx = entry.model.getValue().slice(0, 12000);
        }
        try {
          const res = await api.ai.chat({ provider: provider, question: q, context: ctx });
          response.textContent = (res && res.text) || '';
        } catch (err) {
          response.textContent = 'Error: ' + err.message;
        } finally {
          sendBtn.disabled = false;
          sendBtn.textContent = 'Send';
        }
      };
      sendBtn.onclick = send;
      question.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
      });
      question.focus();
    }
  });
}

async function openAiSettings() {
  const s = settings();
  const body = dom.el('div', 'ai-settings-body');
  // Enable AI
  const aiEnabled = host().checkbox(s.ai.enabled);
  body.appendChild(host().settingsRow('Enable AI', 'Turn on AI-powered completions and chat.', aiEnabled));
  // Provider list
  const providers = S.ai.providers.length ? S.ai.providers : (PB.aiProviders ? PB.aiProviders() : []);
  const providerSelect = host().selectInput(providers.map((p) => [p.id, p.label]), s.ai.provider);
  body.appendChild(host().settingsRow('Provider', 'Choose the AI provider.', providerSelect));
  // Model
  const modelInput = host().textInput(s.ai.model || '', 'text');
  modelInput.placeholder = 'e.g. gpt-4o-mini, claude-3-5-sonnet-latest';
  body.appendChild(host().settingsRow('Model', 'Model name (leave blank for default).', modelInput));
  // Endpoint override
  const endpointInput = host().textInput(s.ai.endpoint || '', 'text');
  endpointInput.placeholder = 'Optional custom endpoint URL';
  body.appendChild(host().settingsRow('Endpoint', 'Override default endpoint (advanced).', endpointInput));
  body.appendChild(dom.el('hr'));
  // Per-provider key inputs
  const keyRows = dom.el('div', 'ai-key-rows');
  keyRows.appendChild(dom.el('h4', null, 'API Keys'));
  keyRows.appendChild(dom.el('p', 'desc', 'Keys are stored encrypted locally and never leave this machine.'));
  for (const prov of providers) {
    const row = dom.el('div', 'ai-key-row');
    const label = dom.el('label', null, prov.label + ' (' + prov.id + ')');
    const status = S.ai.keyStatus && S.ai.keyStatus[prov.id] ? dom.el('span', 'ai-key-status', 'Set (' + S.ai.keyStatus[prov.id] + ')') : dom.el('span', 'ai-key-status empty', 'Not set');
    const input = dom.el('input', 'ai-key-input');
    input.type = 'password';
    input.placeholder = 'Enter API key…';
    input.value = '';
    const saveBtn = dom.el('button', 'ai-key-btn', 'Save');
    const clearBtn = dom.el('button', 'ai-key-btn danger', 'Clear');
    const testBtn = dom.el('button', 'ai-key-btn', 'Test connection');
    saveBtn.onclick = async () => {
      const key = input.value.trim();
      if (!key) { dom.toast('Enter a key first.', 'warn'); return; }
      saveBtn.disabled = true;
      try {
        const res = await api.ai.setKey({ provider: prov.id, key: key });
        if (res.ok) {
          status.textContent = 'Set (' + res.masked + ')';
          status.className = 'ai-key-status';
          input.value = '';
          // Refresh cached key status so the rest of the app sees the key immediately.
          try {
            const updated = await api.ai.keyStatus();
            if (updated && typeof updated === 'object') S.ai.keyStatus = updated;
          } catch { /* ignore */ }
          // Saving a key should make that provider active and enable AI, otherwise
          // requests keep going to the previous (keyless) provider and fail.
          s.ai.provider = prov.id;
          s.ai.enabled = true;
          S.ai.enabled = true;
          try { providerSelect.value = prov.id; } catch { /* ignore */ }
          try { aiEnabled.checked = true; } catch { /* ignore */ }
          host().persistSoon();
          dom.toast('Key saved for ' + prov.label + ' — provider set to ' + prov.label, 'success', 2200);
        } else {
          dom.toast(res.error || 'Failed to save key.', 'error');
        }
      } catch (err) { dom.toast(err.message, 'error'); }
      finally { saveBtn.disabled = false; }
    };
    clearBtn.onclick = async () => {
      clearBtn.disabled = true;
      try {
        const res = await api.ai.setKey({ provider: prov.id, key: '' });
        if (res.ok) {
          status.textContent = 'Not set';
          status.className = 'ai-key-status empty';
          input.value = '';
          // Refresh cached key status so the rest of the app sees the key immediately.
          try {
            const updated = await api.ai.keyStatus();
            if (updated && typeof updated === 'object') S.ai.keyStatus = updated;
          } catch { /* ignore */ }
          dom.toast('Key cleared for ' + prov.label, 'info', 1600);
        } else {
          dom.toast(res.error || 'Failed to clear key.', 'error');
        }
      } catch (err) { dom.toast(err.message, 'error'); }
      finally { clearBtn.disabled = false; }
    };
    testBtn.onclick = async () => {
      testBtn.disabled = true;
      const oldLabel = testBtn.textContent;
      testBtn.textContent = 'Testing…';
      try {
        const res = await api.ai.diagnose({ provider: prov.id });
        if (res && res.ok) {
          testBtn.textContent = '✓ Connected';
          testBtn.classList.add('ok');
          dom.toast((res.message || 'Connected') + ' — provider is working.', 'success', 2500);
        } else {
          testBtn.textContent = '✗ Failed';
          testBtn.classList.add('bad');
          dom.toast(res && res.error ? res.error : 'Connection failed.', 'error', 4500);
        }
        setTimeout(() => { testBtn.textContent = oldLabel; testBtn.classList.remove('ok', 'bad'); }, 3500);
      } catch (err) {
        testBtn.textContent = '✗ Failed';
        testBtn.classList.add('bad');
        dom.toast(err.message, 'error', 4500);
        setTimeout(() => { testBtn.textContent = oldLabel; testBtn.classList.remove('ok', 'bad'); }, 3500);
      } finally {
        testBtn.disabled = false;
      }
    };
    row.append(label, input, saveBtn, clearBtn, testBtn, status);
    keyRows.appendChild(row);
  }
  body.appendChild(keyRows);
  await showModal({
    title: 'AI Settings',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Save', value: 'save', class: 'primary' }]
  });
  // Apply AI settings to settings object
  s.ai.enabled = aiEnabled.checked;
  s.ai.provider = providerSelect.value;
  s.ai.model = modelInput.value.trim();
  s.ai.endpoint = endpointInput.value.trim();
  S.ai.enabled = aiEnabled.checked;   // ✅ Keep runtime cache in sync
  host().persistSoon();
  dom.toast('AI settings saved', 'success', 1600);
}

/* ---------------- AI: file creation & scaffolding ---------------- */

let aiPendingConfirm = null;   // one-shot safety confirmation state

async function aiEnsureDir(baseDir, relPath) {
  // Create nested folders one segment at a time; tolerate "already exists".
  const normalized = String(relPath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const parts = normalized.split('/').filter(Boolean);
  let current = baseDir;
  for (const seg of parts) {
    const check = PB.validateEntryName(seg);
    if (!check.ok) throw new Error('Unsafe path in AI file plan: ' + seg);
    try { await api.ai.createFolder({ dir: current, name: check.value }); } catch (err) { /* ignore if exists */ }
    current = current.replace(/[\\/]+$/, '') + '/' + check.value;
  }
  return current;
}

async function aiConfirmCreate(files) {
  // Safety: confirm once per operation, listing every file to be written.
  const body = dom.el('div');
  body.appendChild(dom.el('p', null, 'The AI wants to create or write the following file(s):'));
  const list = dom.el('div');
  for (const f of files) {
    const row = dom.el('div');
    row.style.cssText = 'margin: 6px 0; padding: 6px; border: 1px solid var(--border); border-radius: 5px; font-size: 12px;';
    row.innerHTML = '<strong>' + PB.escapeHtml(f.path || f.name) + '</strong> ' +
      (f.size !== undefined ? '(' + f.size + ' bytes)' : '') +
      '<div style="margin-top:4px; white-space: pre-wrap; font-family: monospace; font-size: 11px; color: var(--muted); overflow: auto; max-height: 120px;">' +
      PB.escapeHtml((f.preview || f.content || '').slice(0, 2000)) + '</div>';
    list.appendChild(row);
  }
  body.appendChild(list);
  body.appendChild(dom.el('p', 'modal-note', 'Confirm once to create all files listed above. No further prompts for this operation.'));
  const result = await showModal({
    title: 'AI: Confirm File Creation',
    body,
    actions: [
      { label: 'Cancel', value: null },
      { label: 'Create Files', value: 'ok', class: 'primary' }
    ]
  });
  return result === 'ok';
}

async function openAiFileCreator() {
  const s = settings();
  if (!s.ai.enabled) { dom.toast('Enable AI in Settings first.', 'warn'); return; }
  const provider = s.ai.provider;
  if (!provider || !hasAiKey(provider)) { dom.toast('No API key set for ' + provider + '.', 'warn'); return; }
  if (!S.root) { dom.toast('Open a folder/workspace first.', 'warn'); return; }

  const body = dom.el('div');
  body.style.cssText = 'display: flex; flex-direction: column; gap: 8px; width: 560px;';

  body.appendChild(dom.el('label', null, 'Target folder'));
  const dirInput = dom.el('input', null, S.root);
  dirInput.readOnly = true;
  body.appendChild(dirInput);

  body.appendChild(dom.el('label', null, 'File name (relative to target folder)'));
  const nameInput = dom.el('input', null, '');
  nameInput.placeholder = 'e.g. src/utils.js';
  body.appendChild(nameInput);

  body.appendChild(dom.el('label', null, 'What should the AI create?'));
  const prompt = dom.el('textarea', null, '');
  prompt.placeholder = 'Describe the file you want the AI to generate…';
  prompt.rows = 6;
  prompt.spellcheck = false;
  body.appendChild(prompt);

  const result = await showModal({
    title: 'AI: Create File',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Generate', value: 'go', class: 'primary' }]
  });
  if (result !== 'go') return;

  const nm = nameInput.value.trim();
  if (!nm) { dom.toast('Enter a file name.', 'warn'); return; }
  const desc = prompt.value.trim();
  if (!desc) { dom.toast('Enter a description.', 'warn'); return; }

  const rel = nm.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  let content = '';
  try {
    dom.toast('Generating file with AI…', 'info', 1200);
    const res = await api.ai.codegen({ provider: provider, filePath: rel, description: desc });
    content = (res && res.text) || '';
    if (!content) { dom.toast('AI returned no content.', 'warn'); return; }
  } catch (err) { dom.toast(err.message, 'error'); return; }

  const plan = [{ name: rel, path: rel, content, preview: content }];
  if (!(await aiConfirmCreate(plan))) { dom.toast('AI action cancelled.', 'info', 1200); return; }
  try {
    const slash = rel.lastIndexOf('/');
    const relDir = slash >= 0 ? rel.slice(0, slash) : '';
    const fileName = slash >= 0 ? rel.slice(slash + 1) : rel;
    const targetDir = relDir ? await aiEnsureDir(S.root, relDir) : S.root;
    await api.ai.createFile({ dir: targetDir, name: fileName, content });
    dom.toast('File created: ' + rel, 'success', 1600);
    await host().refreshExplorer();
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function openAiProjectScaffold() {
  const s = settings();
  if (!s.ai.enabled) { dom.toast('Enable AI in Settings first.', 'warn'); return; }
  const provider = s.ai.provider;
  if (!provider || !hasAiKey(provider)) { dom.toast('No API key set for ' + provider + '.', 'warn'); return; }
  if (!S.root) { dom.toast('Open a folder/workspace first.', 'warn'); return; }

  const body = dom.el('div');
  body.style.cssText = 'display: flex; flex-direction: column; gap: 8px; width: 600px;';

  const promptLabel = dom.el('label', null, 'Describe the project to scaffold');
  const prompt = dom.el('textarea', null, '');
  prompt.placeholder = 'e.g. A Node.js Express API with routes, controllers, models, and tests';
  prompt.rows = 6;
  prompt.spellcheck = false;
  body.appendChild(promptLabel, prompt);

  const result = await showModal({
    title: 'AI: Scaffold Project',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Generate Plan', value: 'go', class: 'primary' }]
  });
  if (result !== 'go') return;

  const desc = prompt.value.trim();
  if (!desc) { dom.toast('Enter a description.', 'warn'); return; }

  let files = [];
  try {
    dom.toast('Planning project structure…', 'info', 1200);
    const res = await api.ai.scaffold({ provider: provider, description: desc });
    let parsed = [];
    try { parsed = JSON.parse((res && res.text) || '[]'); } catch { /* fall through */ }
    if (!Array.isArray(parsed) || parsed.length === 0) { dom.toast('Could not parse the AI file plan.', 'warn'); return; }
    files = parsed;
  } catch (err) { dom.toast(err.message, 'error'); return; }

  const plan = files.map((f) => ({ name: String(f.path || ''), path: String(f.path || ''), content: String(f.content || ''), preview: String(f.content || '') }));
  if (!(await aiConfirmCreate(plan))) { dom.toast('AI action cancelled.', 'info', 1200); return; }

  try {
    for (const f of plan) {
      const normalized = f.name.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      const slash = normalized.lastIndexOf('/');
      const relDir = slash >= 0 ? normalized.slice(0, slash) : '';
      const fileName = slash >= 0 ? normalized.slice(slash + 1) : normalized;
      const targetDir = relDir ? await aiEnsureDir(S.root, relDir) : S.root;
      await api.ai.createFile({ dir: targetDir, name: fileName, content: f.content });
    }
    dom.toast('Project scaffolded: ' + plan.length + ' file(s) created.', 'success', 2200);
    await host().refreshExplorer();
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function applyAiToCurrentFile() {
  const entry = currentEntry();
  if (!entry || !S.editor || !S.editor.getModel()) { dom.toast('Open a file first.', 'warn'); return; }
  const s = settings();
  if (!s.ai.enabled) { dom.toast('Enable AI in Settings first.', 'warn'); return; }
  const provider = s.ai.provider;
  if (!provider || !hasAiKey(provider)) { dom.toast('No API key set for ' + provider + '.', 'warn'); return; }

  const body = dom.el('div');
  body.style.cssText = 'display: flex; flex-direction: column; gap: 8px; width: 560px;';

  const promptLabel = dom.el('label', null, 'How should the AI modify this file?');
  const prompt = dom.el('textarea', null, '');
  prompt.placeholder = 'e.g. Add error handling, refactor this function, add comments…';
  prompt.rows = 5;
  prompt.spellcheck = false;
  body.appendChild(promptLabel, prompt);

  const preview = dom.el('div', null, '');
  preview.style.cssText = 'margin-top: 6px; padding: 8px; border: 1px solid var(--border); border-radius: 5px; background: var(--bg-2); font-family: monospace; font-size: 11px; color: var(--muted); max-height: 200px; overflow: auto; white-space: pre-wrap;';
  preview.textContent = 'Modified content appears after generation.';
  body.appendChild(preview);

  const result = await showModal({
    title: 'AI: Apply to Current File',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Generate', value: 'go', class: 'primary' }]
  });
  if (result !== 'go') return;

  const p = prompt.value.trim();
  if (!p) { dom.toast('Enter instructions.', 'warn'); return; }

  const cur = S.editor.getModel().getValue();
  let content = '';
  try {
    dom.toast('Generating file update…', 'info', 1200);
    const res = await api.ai.edit({ provider: provider, filePath: entry.name || 'current', instructions: p, content: cur });
    content = (res && res.text) || '';
    if (!content) { dom.toast('AI returned no content.', 'warn'); return; }
  } catch (err) { dom.toast(err.message, 'error'); return; }

  const plan = [{ path: entry.path || entry.name, name: entry.name || 'current', content, preview: content }];
  if (!(await aiConfirmCreate(plan))) { dom.toast('AI action cancelled.', 'info', 1200); return; }

  try {
    await api.file.write(plan[0].path, plan[0].content);
    dom.toast('File updated successfully.', 'success', 1800);
    await host().refreshExplorer();
    // Reload the current buffer so the editor shows the new content.
    try {
      if (S.editor && S.editor.getModel()) {
        S.editor.getModel().setValue(content);
      }
    } catch { /* ignore */ }
  } catch (err) { dom.toast(err.message, 'error'); }
}


  ns.ai = {
    initAi, hasAiKey, wireAiCompletion, wireAiLanguages, triggerAiCompletion,
    openAiChat, openAiSettings, aiEnsureDir, aiConfirmCreate,
    openAiFileCreator, openAiProjectScaffold, applyAiToCurrentFile
  };
})(window);
