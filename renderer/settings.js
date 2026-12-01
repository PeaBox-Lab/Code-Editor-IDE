'use strict';

/* PeaBox renderer settings and recovery. Loaded as a classic script before
   the boot entry. Terminal callbacks are resolved through
   PeaBoxRenderer.host. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const { el, toast } = ns.dom;
  const { S, settings } = ns.context;
  const { relativeToRoot } = ns.paths;
  const { showModal } = ns.modal;
  const {
    themeIdForSettings, applyTheme, applyLayout, applyEditorOptions,
    persistSoon, persistNow, sessionNow
  } = ns.core;
  const { updateDirtyStatus } = ns.workspace;
  const { openAiSettings } = ns.ai;
  const { openFile, updateTab } = ns.tabs;
  const bridge = () => ns.host || {};
/* ---------------- settings ---------------- */

function settingsRow(labelText, desc, control) {
  const row = el('div', 'settings-row');
  const left = el('div');
  left.appendChild(el('div', null, labelText));
  if (desc) left.appendChild(el('div', 'desc', desc));
  row.append(left, control);
  return row;
}

function textInput(value, type) {
  const input = el('input');
  input.type = type || 'text';
  input.value = value === undefined || value === null ? '' : String(value);
  return input;
}

function checkbox(value) {
  const input = el('input');
  input.type = 'checkbox';
  input.checked = !!value;
  return input;
}

function selectInput(options, value) {
  const select = el('select');
  for (const [val, label] of options) {
    const opt = el('option', null, label);
    opt.value = val;
    opt.selected = val === value;
    select.appendChild(opt);
  }
  return select;
}

async function openSettings() {
  const s = settings();
  const body = el('div', 'settings-grid');
  let finishModal = null;

  const profilesSection = el('section', 'settings-section');
  profilesSection.appendChild(el('h4', null, 'Profiles & Sync'));
  const profileSelect = selectInput([], s.activeProfileId || 'default');
  profilesSection.appendChild(settingsRow(
    'Active profile', 'Switching saves current values to the previous profile.', profileSelect
  ));
  const profileName = textInput('');
  profileName.placeholder = 'New profile name';
  profileName.maxLength = 40;
  const profileActions = el('div', 'inline');
  const newProfile = el('button', 'mini-btn', 'New');
  const renameProfile = el('button', 'mini-btn', 'Rename');
  const deleteProfile = el('button', 'mini-btn', 'Delete');
  const exportSettings = el('button', 'mini-btn', 'Export…');
  const importSettings = el('button', 'mini-btn', 'Import…');
  profileActions.append(newProfile, renameProfile, deleteProfile, exportSettings, importSettings);
  profilesSection.appendChild(settingsRow(
    'Profile actions', 'Export and import use a local JSON file chosen in a native dialog; provider keys are excluded.', profileActions
  ));
  profilesSection.appendChild(settingsRow(
    'Profile name', 'Used by New and Rename. Built-in profiles stay available.', profileName
  ));
  const syncStatus = el('div', 'settings-status');
  profilesSection.appendChild(syncStatus);
  body.appendChild(profilesSection);

  const gitSync = el('section', 'settings-section');
  gitSync.appendChild(el('h4', null, 'Git Sync'));
  const repoStatus = el('div', 'settings-status');
  gitSync.appendChild(repoStatus);
  const syncFile = textInput(s.sync.file, 'text');
  syncFile.placeholder = PB.settingsSyncFile();
  syncFile.maxLength = 120;
  const gitActions = el('div', 'inline');
  const chooseRepo = el('button', 'mini-btn', 'Choose…');
  const pushGit = el('button', 'mini-btn', 'Push to Git…');
  const pullGit = el('button', 'mini-btn', 'Pull from Git…');
  gitActions.append(chooseRepo, pushGit, pullGit);
  gitSync.appendChild(settingsRow(
    'Local repository', 'Choose a Git repository in a native dialog. PeaBox writes only the settings JSON file and commits only that file.', gitActions
  ));
  gitSync.appendChild(settingsRow('Settings file', 'A JSON file inside the chosen repository. Provider API keys are never written.', syncFile));
  const gitDetail = el('div', 'settings-status');
  gitSync.appendChild(gitDetail);
  body.appendChild(gitSync);

  const teamPolicy = el('section', 'settings-section');
  teamPolicy.appendChild(el('h4', null, 'Team Policy'));
  const policyStatus = el('div', 'settings-status');
  teamPolicy.appendChild(policyStatus);
  body.appendChild(teamPolicy);

  const pairingSection = el('section', 'settings-section');
  pairingSection.appendChild(el('h4', null, 'Pairing'));
  const pairingStatus = el('div', 'settings-status');
  pairingSection.appendChild(pairingStatus);
  const pairingDetail = el('div', 'settings-status');
  pairingSection.appendChild(pairingDetail);
  body.appendChild(pairingSection);

  const remoteWorkspaces = el('section', 'settings-section');
  remoteWorkspaces.appendChild(el('h4', null, 'Remote Workspaces'));
  const remoteStatus = el('div', 'settings-status');
  const remoteList = await api.remote.list(S.root).catch(() => ({ configured: false, remotes: [], violations: [], file: PB.remoteWorkspaceFile() }));
  remoteStatus.textContent = remoteList.configured
    ? (remoteList.remotes.length + ' workspace-local remote descriptor(s) · ' + remoteList.file)
      + (remoteList.violations && remoteList.violations.length ? ' · ' + remoteList.violations[0] : ' · no daemon or listener')
    : 'No workspace remote descriptors (' + PB.remoteWorkspaceFile() + ').';
  remoteWorkspaces.appendChild(remoteStatus);
  body.appendChild(remoteWorkspaces);

  const pairingResult = await api.pairing.status(S.root).catch(() => ({ configured: false, pairingId: '', peers: [], violations: [], error: '', file: PB.pairingFile() }));
  pairingStatus.textContent = pairingResult.configured
    ? ('Pairing id: ' + pairingResult.pairingId + ' · ' + pairingResult.peers.length + ' peer(s) · ' + pairingResult.file)
    : 'No pairing descriptor (' + PB.pairingFile() + ')';
  pairingDetail.textContent = pairingResult.violations && pairingResult.violations.length ? '· ' + pairingResult.violations[0] : (pairingResult.error ? '· ' + pairingResult.error : '· offline, local only');

  function refreshRemotePolicy() {
    const result = S.remotePolicy || { configured: false, remotes: [], violations: [], file: PB.remoteWorkspaceFile() };
    if (!result.configured) {
      remoteStatus.textContent = 'No remote descriptors in this workspace (' + PB.remoteWorkspaceFile() + ').';
      return;
    }
    const file = result.file || PB.remoteWorkspaceFile();
    const name = result.remotes.length ? remoteList.policy.name || 'Workspace' : 'No policy';
    remoteStatus.textContent = (result.remotes.length ? 'Remote descriptors' : 'No remote descriptors') + ' · ' + file + ' · ' + (result.violations && result.violations.length ? result.violations[0] : 'no errors');
  }
  async function refreshPairingPolicy() {
    const result = await api.pairing.status(S.root).catch(() => ({ configured: false, pairingId: '', peers: [], violations: [], error: '', file: PB.pairingFile() }));
    pairingStatus.textContent = result.configured
      ? ('Pairing id: ' + result.pairingId + ' · ' + result.peers.length + ' peer(s) · ' + result.file)
      : 'No pairing descriptor (' + PB.pairingFile() + ')';
    pairingDetail.textContent = (result.violations && result.violations.length ? '· ' + result.violations[0] : '') +
      (result.error ? '· ' + result.error : '');
  }

  function profileOptions() {
    return Object.keys(s.profiles || {}).sort((a, b) => {
      const aBuiltin = PB.isBuiltinSettingsProfile(a) ? 0 : 1;
      const bBuiltin = PB.isBuiltinSettingsProfile(b) ? 0 : 1;
      return aBuiltin - bBuiltin || PB.settingsProfileLabel(a).localeCompare(PB.settingsProfileLabel(b));
    }).map((id) => [id, PB.settingsProfileLabel(id)]);
  }

  function refreshProfileControls() {
    profileSelect.replaceChildren();
    for (const [id, label] of profileOptions()) {
      const option = el('option', null, label);
      option.value = id;
      option.selected = id === s.activeProfileId;
      profileSelect.appendChild(option);
    }
    const builtin = PB.isBuiltinSettingsProfile(s.activeProfileId);
    renameProfile.disabled = builtin;
    deleteProfile.disabled = builtin;
    syncStatus.textContent = 'Active: ' + PB.settingsProfileLabel(s.activeProfileId)
      + ' · ' + Object.keys(s.profiles || {}).length + ' local profiles · saved locally';
  }

  function refreshGitSync() {
    const configured = !!(s.sync && s.sync.repo);
    repoStatus.textContent = configured ? s.sync.repo : 'No repository selected';
    chooseRepo.textContent = configured ? 'Change…' : 'Choose…';
    pushGit.disabled = !configured;
    pullGit.disabled = !configured;
    gitDetail.textContent = configured
      ? 'Ready · ' + PB.settingsSyncFile()
        + (s.sync.lastSyncAt ? ' · last sync ' + new Date(s.sync.lastSyncAt).toLocaleString() : '')
      : 'Choose a local Git repository to enable push and pull.';
    if (!configured) return;
    api.settings.gitStatus({ repo: s.sync.repo, file: syncFile.value })
      .then((res) => {
        if (res && res.ok) gitDetail.textContent = 'Branch ' + res.branch
          + ' · ' + (res.remote ? 'remote ' + res.remote : 'local only')
          + ' · ' + res.file
          + (s.sync.lastSyncAt ? ' · last sync ' + new Date(s.sync.lastSyncAt).toLocaleString() : '');
      })
      .catch(() => { /* status is advisory; actions report their own errors */ });
  }

  function refreshTeamPolicy() {
    const result = S.teamPolicy || { configured: false, policy: null, violations: [], file: PB.teamPolicyFile() };
    if (!result.configured) {
      policyStatus.textContent = 'No team policy in this workspace (' + PB.teamPolicyFile() + ').';
      return;
    }
    if (!result.policy) {
      policyStatus.textContent = 'Team policy is not active · '
        + ((result.violations && result.violations[0]) || result.error || 'invalid file');
      return;
    }
    policyStatus.textContent = (result.policy.name || 'Workspace policy') + ' · ' + result.file
      + ' · allow ' + result.policy.kitAllowlist.length
      + ' · deny ' + result.policy.kitDenylist.length
      + (result.violations && result.violations.length
        ? ' · ' + result.violations[0]
        : ' · enforced locally; no account or network');
  }

  function saveCurrentProfile() {
    s.profiles[s.activeProfileId] = PB.snapshotSettings(s);
  }

  function applySettingsChanges() {
    applyTheme(); applyLayout(); applyEditorOptions();
    for (const session of S.terminals.values()) {
      session.term.options.fontSize = s.terminalFontSize;
      session.term.options.theme = bridge().terminalTheme();
      bridge().fitTerminal(session);
    }
    S.fileIndex = null;
    S.fileIndexRoot = null;
  }

  function reopenAfterProfileChange() {
    persistSoon();
    if (finishModal) finishModal('reopen');
  }

  profileSelect.onchange = () => {
    const target = PB.sanitizeSettingsProfileId(profileSelect.value);
    if (!target || !s.profiles[target] || target === s.activeProfileId) return;
    saveCurrentProfile();
    s.activeProfileId = target;
    Object.assign(s, PB.snapshotSettings(s.profiles[target]));
    applySettingsChanges();
    reopenAfterProfileChange();
  };
  newProfile.onclick = () => {
    const id = PB.sanitizeSettingsProfileId(profileName.value);
    if (!id) { toast('Enter a profile name.', 'error'); return; }
    if (s.profiles[id]) { toast('A profile with that name already exists.', 'error'); return; }
    saveCurrentProfile();
    s.profiles[id] = PB.snapshotSettings(s);
    s.activeProfileId = id;
    profileName.value = '';
    reopenAfterProfileChange();
  };
  renameProfile.onclick = () => {
    const oldId = s.activeProfileId;
    if (PB.isBuiltinSettingsProfile(oldId)) { toast('Built-in profiles cannot be renamed.', 'error'); return; }
    const id = PB.sanitizeSettingsProfileId(profileName.value);
    if (!id) { toast('Enter a new profile name.', 'error'); return; }
    if (s.profiles[id]) { toast('A profile with that name already exists.', 'error'); return; }
    saveCurrentProfile();
    s.profiles[id] = s.profiles[oldId];
    delete s.profiles[oldId];
    s.activeProfileId = id;
    profileName.value = '';
    reopenAfterProfileChange();
  };
  deleteProfile.onclick = () => {
    const oldId = s.activeProfileId;
    if (PB.isBuiltinSettingsProfile(oldId)) { toast('Built-in profiles cannot be deleted.', 'error'); return; }
    delete s.profiles[oldId];
    s.activeProfileId = 'default';
    Object.assign(s, PB.snapshotSettings(s.profiles.default));
    applySettingsChanges();
    reopenAfterProfileChange();
  };
  exportSettings.onclick = async () => {
    exportSettings.disabled = true;
    try {
      const target = await api.settings.exportFile();
      if (target) toast('Settings exported to ' + PB.basename(target), 'success', 3000);
    } catch (err) { toast(err.message, 'error'); }
    finally { exportSettings.disabled = false; }
  };
  importSettings.onclick = async () => {
    importSettings.disabled = true;
    try {
      const imported = await api.settings.importFile();
      if (!imported) return;
      const currentSync = PB.sanitizeSettingsSync(s.sync);
      Object.assign(s, imported);
      s.sync = currentSync;
      applySettingsChanges();
      reopenAfterProfileChange();
    } catch (err) { toast(err.message, 'error'); }
    finally { importSettings.disabled = false; }
  };

  chooseRepo.onclick = async () => {
    chooseRepo.disabled = true;
    try {
      const repo = await api.settings.gitChooseRepo();
      if (!repo) return;
      s.sync.repo = repo;
      s.sync.enabled = true;
      await persistNow();
      refreshGitSync();
      toast('Settings repository selected', 'success', 2000);
    } catch (err) { toast(err.message, 'error'); }
    finally { chooseRepo.disabled = false; }
  };
  pushGit.onclick = async () => {
    pushGit.disabled = true;
    try {
      await persistNow();
      const res = await api.settings.gitPush({ repo: s.sync.repo, file: syncFile.value });
      if (!res || !res.ok) throw new Error((res && res.text) || 'Git push failed.');
      s.sync.file = res.file || PB.settingsSyncFile();
      s.sync.lastSyncAt = new Date().toISOString();
      await persistNow();
      refreshGitSync();
      toast(res.text, 'success', 4000);
    } catch (err) { toast(err.message, 'error'); }
    finally { pushGit.disabled = false; }
  };
  pullGit.onclick = async () => {
    pullGit.disabled = true;
    try {
      const res = await api.settings.gitPull({ repo: s.sync.repo, file: syncFile.value });
      if (!res || !res.ok) throw new Error((res && res.text) || 'Git pull failed.');
      const currentSync = PB.sanitizeSettingsSync(s.sync);
      Object.assign(s, res.settings);
      s.sync = currentSync;
      s.sync.file = res.file || PB.settingsSyncFile();
      s.sync.lastSyncAt = new Date().toISOString();
      applySettingsChanges();
      await persistNow();
      if (finishModal) finishModal('reopen');
    } catch (err) { toast(err.message, 'error'); }
    finally { pullGit.disabled = false; }
  };
  refreshProfileControls();
  refreshGitSync();
  refreshTeamPolicy();
  refreshRemotePolicy();
  refreshPairingPolicy();

  const appearance = el('section', 'settings-section');
  appearance.appendChild(el('h4', null, 'Appearance'));
  const themeChoices = PB.themes().map((t) => [t.id, t.label]);
  const theme = selectInput(themeChoices, themeIdForSettings());
  appearance.appendChild(settingsRow('Colour theme', 'Named colours for the interface, editor and terminal.', theme));
  const fontFamily = textInput(s.fontFamily);
  appearance.appendChild(settingsRow('Editor font', 'Any font installed on this system.', fontFamily));
  const fontSize = textInput(s.fontSize, 'number');
  fontSize.min = '10'; fontSize.max = '30';
  appearance.appendChild(settingsRow('Font size', 'In pixels.', fontSize));
  const tabSize = selectInput([['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['8', '8']], String(s.tabSize));
  appearance.appendChild(settingsRow('Tab size', 'Number of spaces per indentation level.', tabSize));
  const wordWrap = checkbox(s.wordWrap);
  appearance.appendChild(settingsRow('Word wrap', 'Wrap long lines instead of scrolling.', wordWrap));
  const minimap = checkbox(s.minimap);
  appearance.appendChild(settingsRow('Minimap', 'Show the code overview on the right.', minimap));
  const stickyScroll = checkbox(s.stickyScroll);
  appearance.appendChild(settingsRow('Sticky scroll', 'Keep the cursor at the top while scrolling.', stickyScroll));
  body.appendChild(appearance);

  const editing = el('section', 'settings-section');
  editing.appendChild(el('h4', null, 'Editing'));
  const autoSave = checkbox(s.autoSave);
  editing.appendChild(settingsRow('Auto save', 'Save files shortly after you stop typing.', autoSave));
  const autoSaveDelay = textInput(s.autoSaveDelay, 'number');
  autoSaveDelay.min = '250'; autoSaveDelay.max = '10000'; autoSaveDelay.step = '50';
  editing.appendChild(settingsRow('Auto save delay', 'Milliseconds of inactivity before saving.', autoSaveDelay));
  const formatOnSave = checkbox(s.formatOnSave);
  editing.appendChild(settingsRow('Format on save', 'Run the Monaco formatter before saving. Languages: ' + (s.formatOnSaveLanguages || '').replace(/,/g, ', '), formatOnSave));
  const formatOnSaveLanguages = textInput(s.formatOnSaveLanguages, 'text');
  formatOnSaveLanguages.placeholder = 'javascript,typescript,json,html,css,scss,less,markdown';
  editing.appendChild(settingsRow('Format on save languages', 'Comma-separated Monaco language ids that may be formatted.', formatOnSaveLanguages));
  body.appendChild(editing);

  const formatterSection = el('section', 'settings-section');
  formatterSection.appendChild(el('h4', null, 'Profile Formatters'));
  const profileFormatOnSave = checkbox(s.profileFormatOnSave);
  formatterSection.appendChild(settingsRow(
    'Format with language profile',
    'Run the formatter from the detected language profile before saving. The tool must be on PATH.',
    profileFormatOnSave
  ));
  const profileFormatIds = textInput(s.profileFormatOnSaveIds, 'text');
  profileFormatIds.placeholder = 'javascript,python,go,rust,cpp,java,php,ruby,shell';
  formatterSection.appendChild(settingsRow(
    'Profile formatter ids',
    'Comma-separated profile ids allowed to format on save. Leave blank for all.',
    profileFormatIds
  ));
  body.appendChild(formatterSection);

  const terminalSection = el('section', 'settings-section');
  terminalSection.appendChild(el('h4', null, 'Terminal'));
  const termFont = textInput(s.terminalFontSize, 'number');
  termFont.min = '9'; termFont.max = '24';
  terminalSection.appendChild(settingsRow('Terminal font size', 'In pixels.', termFont));
  const shell = textInput(s.terminalShell);
  shell.placeholder = 'Default shell';
  terminalSection.appendChild(settingsRow('Shell', 'Leave blank to use the system default.', shell));
  body.appendChild(terminalSection);

  const runtimes = el('section', 'settings-section');
  runtimes.appendChild(el('h4', null, 'Runtimes'));
  const runtimeInputs = {};
  const runtimeDefs = [
    ['python', 'Python', 'Used for .py files'],
    ['node', 'Node.js', 'Used for .js files'],
    ['go', 'Go', 'Used for .go files'],
    ['powershell', 'PowerShell', 'Used for .ps1 files']
  ];
  for (const [key, label, desc] of runtimeDefs) {
    const wrap = el('div', 'inline');
    const input = textInput(s.runtimes[key]);
    const test = el('button', null, 'Check');
    const detect = el('button', null, 'Detect');
    const status = el('div', 'runtime-status');
    test.onclick = async () => {
      test.disabled = true;
      status.textContent = 'Checking…';
      try {
        const res = await api.run.check(input.value.trim());
        status.textContent = res.ok ? (res.text.split('\n')[0] || 'Available') : (res.text || 'Not found');
        status.style.color = res.ok ? 'var(--green)' : 'var(--red)';
      } catch (err) { status.textContent = err.message; status.style.color = 'var(--red)'; }
      finally { test.disabled = false; }
    };
    detect.onclick = async () => {
      detect.disabled = true;
      status.textContent = 'Detecting…';
      status.style.color = 'var(--faint)';
      try {
        const res = await api.runtime.detect({ name: input.value.trim() || key, path: input.value.trim() });
        if (res.ok) {
          input.value = res.path;
          status.textContent = 'Detected: ' + (res.text.split('\n')[0] || 'OK');
          status.style.color = 'var(--green)';
        } else {
          status.textContent = (res.text || 'Not found');
          status.style.color = 'var(--red)';
        }
      } catch (err) { status.textContent = err.message; status.style.color = 'var(--red)'; }
      finally { detect.disabled = false; }
    };
    wrap.append(input, test, detect);
    const row = settingsRow(label, desc, wrap);
    row.appendChild(status);
    runtimeInputs[key] = input;
    runtimes.appendChild(row);
  }
  body.appendChild(runtimes);

  const advanced = el('section', 'settings-section');
  advanced.appendChild(el('h4', null, 'Workspace'));
  const excludes = textInput(s.excludes);
  excludes.placeholder = 'node_modules, .git, dist';
  advanced.appendChild(settingsRow('Excluded folders', 'Comma-separated names skipped by search and indexing.', excludes));
  body.appendChild(advanced);

  const aiSection = el('section', 'settings-section');
  aiSection.appendChild(el('h4', null, 'AI'));
  const aiEnabled = checkbox(s.ai.enabled);
  aiSection.appendChild(settingsRow('Enable AI', 'Turn on AI-powered inline completions and chat.', aiEnabled));
  const aiProviderList = (S.ai.providers.length ? S.ai.providers : (PB.aiProviders ? PB.aiProviders() : [])).map((p) => [p.id, p.label]);
  const aiProvider = selectInput(aiProviderList, s.ai.provider);
  aiSection.appendChild(settingsRow('Provider', 'Choose the AI provider.', aiProvider));
  const aiModel = textInput(s.ai.model || '', 'text');
  aiModel.placeholder = 'e.g. gpt-4o-mini, claude-3-5-sonnet-latest';
  aiSection.appendChild(settingsRow('Model', 'Model name (leave blank for default).', aiModel));
  const aiEndpoint = textInput(s.ai.endpoint || '', 'text');
  aiEndpoint.placeholder = 'Optional custom endpoint URL';
  aiSection.appendChild(settingsRow('Endpoint', 'Override default endpoint (advanced).', aiEndpoint));
  const aiKeysBtn = el('button', 'mini-btn', 'Manage API Keys…');
  aiKeysBtn.onclick = () => { openAiSettings(); };
  aiSection.appendChild(settingsRow('API Keys', 'Set provider API keys (encrypted at rest).', aiKeysBtn));
  body.appendChild(aiSection);

  const note = el('p', 'modal-note', 'Changes apply immediately after saving. Restart is not required.');
  body.appendChild(note);

  const result = await showModal({
    title: 'Settings', body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Save', value: 'save', class: 'primary' }],
    onReady: ({ finish }) => { finishModal = finish; }
  });
  if (result === 'reopen') { await openSettings(); return; }
  if (result !== 'save') return;

  const selectedTheme = PB.themeById(theme.value) || PB.themeById(themeIdForSettings());
  s.monacoTheme = selectedTheme.id;
  s.theme = selectedTheme.uiTheme;
  s.fontFamily = fontFamily.value.trim() || 'Consolas, "Cascadia Code", monospace';
  s.fontSize = PB.clamp(fontSize.value, 10, 30);
  s.tabSize = PB.clamp(tabSize.value, 1, 8);
  s.wordWrap = wordWrap.checked;
  s.minimap = minimap.checked;
  s.autoSave = autoSave.checked;
  s.autoSaveDelay = PB.clamp(autoSaveDelay.value, 250, 10000);
  s.formatOnSave = formatOnSave.checked;
  s.formatOnSaveLanguages = formatOnSaveLanguages.value.trim() || s.formatOnSaveLanguages;
  s.profileFormatOnSave = profileFormatOnSave.checked;
  s.profileFormatOnSaveIds = profileFormatIds.value.trim() || s.profileFormatOnSaveIds;
  s.sync.file = PB.sanitizeSettingsSync({ file: syncFile.value }).file;
  s.terminalFontSize = PB.clamp(termFont.value, 9, 24);
  s.terminalShell = shell.value.trim();
  s.excludes = excludes.value.trim() || PB.DEFAULT_EXCLUDES.join(', ');
  for (const key of Object.keys(runtimeInputs)) s.runtimes[key] = runtimeInputs[key].value.trim() || s.runtimes[key];

  s.ai.enabled = aiEnabled.checked;
  s.ai.provider = aiProvider.value;
  s.ai.model = aiModel.value.trim();
  s.ai.endpoint = aiEndpoint.value.trim();
  S.ai.enabled = aiEnabled.checked;   // ✅ Keep runtime cache in sync

  applySettingsChanges();
  saveCurrentProfile();
  persistSoon();
  toast('Settings saved', 'success', 1600);
}

async function importKeybindingsFlow() {
  const body = el('div', 'keys-import');
  body.appendChild(el('p', 'modal-note', 'Paste a JSON export from PeaBox. Existing bindings are replaced by the imported ones.'));
  const area = el('textarea');
  area.rows = 12;
  area.spellcheck = false;
  area.placeholder = '{ "version": 1, "bindings": [...] }';
  body.appendChild(area);
  const answer = await showModal({
    title: 'Import Keybindings',
    body,
    actions: [{ label: 'Cancel', value: null }, { label: 'Import', value: 'import', class: 'primary' }]
  });
  return answer === 'import' ? area.value : null;
}

async function showShortcuts(pending) {
  const defaults = PB.defaultKeyBindings();
  const overrides = pending && typeof pending === 'object' && !Array.isArray(pending)
    ? Object.assign({}, pending)
    : Object.assign({}, settings().keybindings || {});
  const body = el('div', 'keys-editor');
  body.appendChild(el('p', 'modal-note',
    'Edit workbench chords. Clear a field to unassign it. Monaco keeps its own editor keybindings.'
  ));

  const banner = el('div', 'key-conflict');
  body.appendChild(banner);

  const list = el('div', 'shortcut-list');
  const inputs = {};
  const rows = {};
  const resets = {};

  defaults.forEach((binding) => {
    const row = el('div', 'key-row');
    row.dataset.binding = binding.id;
    const label = el('span', 'key-label', binding.label);
    label.title = binding.id;
    const input = el('input');
    input.type = 'text';
    input.value = PB.normalizeKeyBinding(overrides[binding.id]);
    if (!input.value && !Object.prototype.hasOwnProperty.call(overrides, binding.id)) input.value = binding.key;
    input.maxLength = 32;
    input.spellcheck = false;
    input.placeholder = 'Unassigned';
    input.setAttribute('aria-label', binding.label + ' keybinding');
    const reset = el('button', 'mini-btn', 'Reset');
    reset.type = 'button';
    row.append(label, input, reset);
    list.appendChild(row);
    inputs[binding.id] = input;
    rows[binding.id] = row;
    resets[binding.id] = reset;
  });
  body.appendChild(list);

  function sync() {
    const candidate = {};
    defaults.forEach((binding) => {
      const normalized = PB.normalizeKeyBinding(inputs[binding.id].value);
      if (normalized !== binding.key) candidate[binding.id] = normalized;
    });
    const conflicts = PB.keybindingConflicts(PB.effectiveKeybindings(candidate));
    const conflicting = new Set();
    conflicts.forEach((item) => item.ids.forEach((id) => conflicting.add(id)));
    defaults.forEach((binding) => {
      rows[binding.id].classList.toggle('conflict', conflicting.has(binding.id));
      resets[binding.id].disabled = PB.normalizeKeyBinding(inputs[binding.id].value) === binding.key;
    });
    banner.textContent = conflicts.length
      ? 'Conflicts: ' + conflicts.map((c) => c.key + ' → ' + c.ids.join(', ')).join(' · ')
      : 'Changes stay in this local profile. Clear a field to unassign a command.';
    banner.classList.toggle('has-conflict', conflicts.length > 0);
    return { candidate, conflicts };
  }

  Object.keys(inputs).forEach((id) => {
    inputs[id].addEventListener('input', sync);
    resets[id].addEventListener('click', () => {
      const binding = defaults.find((b) => b.id === id);
      inputs[id].value = binding.key;
      sync();
    });
  });
  sync();

  const answer = await showModal({
    title: 'Keyboard Shortcuts',
    body,
    actions: [
      { label: 'Cancel', value: null },
      { label: 'Reset All', value: 'reset' },
      { label: 'Import JSON…', value: 'import' },
      { label: 'Export JSON', value: 'export' },
      { label: 'Save', value: 'save', class: 'primary' }
    ]
  });
  const current = sync();

  if (answer === 'save') {
    if (current.conflicts.length) {
      toast('Resolve keybinding conflicts before saving.', 'error', 5000);
      return showShortcuts(current.candidate);
    }
    settings().keybindings = current.candidate;
    persistSoon();
    toast('Keyboard shortcuts saved.', 'success', 1800);
    return;
  }
  if (answer === 'reset') {
    settings().keybindings = {};
    persistSoon();
    toast('Keyboard shortcuts reset to defaults.', 'success', 1800);
    return;
  }
  if (answer === 'export') {
    try {
      await api.app.copy(PB.exportKeybindings(PB.effectiveKeybindings(current.candidate)));
      toast('Keybindings JSON copied to clipboard.', 'success', 2200);
    } catch (err) { toast(err.message, 'error'); }
    return showShortcuts(current.candidate);
  }
  if (answer === 'import') {
    const text = await importKeybindingsFlow();
    if (text === null) return showShortcuts(current.candidate);
    const parsed = PB.parseKeybindingsJson(text);
    if (!parsed.ok) {
      toast(parsed.error, 'error', 6000);
      return showShortcuts(current.candidate);
    }
    return showShortcuts(parsed.overrides);
  }
}

/* ---------------- recovery ---------------- */

async function offerRecovery() {
  if (S.recoveryOffered) return;
  S.recoveryOffered = true;
  let list = [];
  try { list = await api.recovery.list(); } catch { return; }
  if (!Array.isArray(list) || !list.length) return;
  const usable = list.filter((r) => r.exists);
  if (!usable.length) {
    await Promise.all(list.map((r) => api.recovery.clear(r.file).catch(() => {})));
    return;
  }

  const body = el('div');
  body.appendChild(el('p', null, 'PeaBox found unsaved work from a previous session. Restore it?'));
  const box = el('div', 'modal-list');
  const chosen = new Set();
  for (const rec of usable) {
    const item = el('label', 'modal-item');
    const check = el('input');
    check.type = 'checkbox';
    check.checked = true;
    check.onchange = () => { if (check.checked) chosen.add(rec.file); else chosen.delete(rec.file); };
    if (check.checked) chosen.add(rec.file);
    const text = el('div', 'mi-body');
    text.append(
      el('div', 'mi-title', relativeToRoot(rec.file)),
      el('div', 'mi-sub', PB.relativeTime(rec.savedAt) + ' · ' + PB.formatBytes(rec.size))
    );
    item.append(check, text);
    box.appendChild(item);
  }
  body.appendChild(box);

  const answer = await showModal({
    title: 'Recover unsaved work', body,
    actions: [
      { label: 'Discard All', value: 'discard' },
      { label: 'Restore Selected', value: 'restore', class: 'primary' }
    ]
  });

  if (answer !== 'restore') {
    await Promise.all(usable.map((r) => api.recovery.clear(r.file).catch(() => {})));
    return;
  }

  let restored = 0;
  for (const rec of usable) {
    if (!chosen.has(rec.file)) { await api.recovery.clear(rec.file).catch(() => {}); continue; }
    try {
      const data = await api.recovery.read(rec.file);
      if (!data) continue;
      await openFile(rec.file);
      const entry = S.models.get(rec.file);
      if (!entry) continue;
      entry.model.setValue(data.content);
      entry.dirty = true;
      updateTab(entry);
      await api.recovery.clear(rec.file).catch(() => {});
      restored++;
    } catch { /* skip unreadable */ }
  }
  updateDirtyStatus();
  if (restored) {
    toast('Restored ' + restored + ' recovered file' + (restored === 1 ? '' : 's') + '. Review and save.', 'success', 6000);
  }
}


  ns.settings = {
    settingsRow, textInput, checkbox, selectInput, openSettings,
    importKeybindingsFlow, showShortcuts, offerRecovery
  };
})(window);
