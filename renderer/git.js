'use strict';

/* PeaBox renderer Git status and actions. Loaded as a classic script before
   the boot entry. Editor, explorer and output callbacks are resolved through
   PeaBoxRenderer.host so this module owns only the Git domain logic. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const context = ns.context;
  const paths = ns.paths;
  const modal = ns.modal;
  const { S, currentEntry } = context;
  const { relativeToRoot } = paths;
  const { showModal, modalChoice, modalInput } = modal;
  const host = () => ns.host || {};
function gitCodeFor(path) {
  if (!S.root || !path) return null;
  const rel = PB.normalizePath(relativeToRoot(path));
  return S.gitFiles[rel] || S.gitFiles[rel.toLowerCase()] || null;
}


/* ---------------- git ---------------- */

function maybeRefreshGit() {
  if (!S.root) return;
  clearTimeout(S.gitTimer);
  S.gitTimer = setTimeout(() => refreshGit(), 700);
}

function changeCode(change) {
  if (!change) return 'M';
  if (change.untracked) return 'U';
  const x = change.x || ' ';
  const y = change.y || ' ';
  if (x === '?' && y === '?') return 'U';
  if (x === 'R' || y === 'R' || x === 'C' || y === 'C') return 'R';
  if (x === 'D' || y === 'D') return 'D';
  if (x === 'A' || y === 'A') return 'A';
  return 'M';
}

function applyGitFiles(st) {
  const map = {};
  if (st && st.files && typeof st.files === 'object') {
    for (const key of Object.keys(st.files)) map[PB.normalizePath(key)] = st.files[key];
  }
  if (!Object.keys(map).length && st && Array.isArray(st.changes)) {
    for (const change of st.changes) {
      if (!change || !change.path) continue;
      map[PB.normalizePath(change.path)] = changeCode(change);
    }
  }
  S.gitFiles = map;
  updateGitTreeBadges();
}

function updateGitTreeBadges() {
  for (const row of dom.$$('.tree-row.file')) {
    const path = row.dataset.path;
    const old = row.querySelector('.tree-git');
    if (old) old.remove();
    const code = gitCodeFor(path);
    if (!code) continue;
    const name = row.querySelector('.tree-name');
    const badge = dom.el('span', 'tree-git git-' + code, code);
    if (name && name.nextSibling) row.insertBefore(badge, name.nextSibling);
    else row.appendChild(badge);
  }
}

async function refreshGit() {
  if (!S.root) { renderGitNoRepo('Open a folder to use Git.'); return; }
  if (S.gitBusy) { S.gitPending = true; return; }
  S.gitBusy = true;
  try {
    const st = await api.git.status(S.root);
    S.git = st;
    renderGit(st);
    if (st.repo) await refreshBranches();
  } catch (err) {
    renderGitNoRepo(err.message);
  } finally {
    S.gitBusy = false;
    if (S.gitPending) { S.gitPending = false; setTimeout(() => refreshGit(), 80); }
  }
  host().scheduleGitGutter(currentEntry());
}


function renderGitNoRepo(message) {
  dom.$('gitSummary').textContent = message;
  dom.$('gitChanges').replaceChildren(dom.el('div', 'git-empty', message));
  dom.$('gitBranch').replaceChildren();
  dom.$('gitStatus').classList.add('hidden');
  S.gitFiles = {};
  updateGitTreeBadges();
}

function renderGit(st) {
  const host = dom.$('gitChanges');
  host.replaceChildren();
  if (!st.repo) { renderGitNoRepo(st.text || 'Not a Git repository.'); return; }
  applyGitFiles(st);
  const changes = st.changes || [];
  dom.$('gitSummary').textContent = st.branch + ' · ' + (changes.length ? changes.length + ' change' + (changes.length === 1 ? '' : 's') : 'working tree clean');
  const gs = dom.$('gitStatus');
  gs.classList.remove('hidden');
  gs.textContent = '⎇ ' + st.branch + (changes.length ? ' · ' + changes.length : '');
  if (!changes.length) {
    host.appendChild(dom.el('div', 'git-empty', 'No changes. Working tree is clean.'));
    return;
  }
  const staged = changes.filter((c) => c.staged);
  const unstaged = changes.filter((c) => !c.staged);
  if (staged.length) {
    host.appendChild(dom.el('div', 'git-section-title', 'Staged Changes · ' + staged.length));
    staged.forEach((c) => host.appendChild(gitRow(c, true)));
  }
  if (unstaged.length) {
    host.appendChild(dom.el('div', 'git-section-title', 'Changes · ' + unstaged.length));
    unstaged.forEach((c) => host.appendChild(gitRow(c, false)));
  }
}

function gitRow(change, staged) {
  const row = dom.el('div', 'git-change');
  const code = dom.el('span', 'git-code' + (staged ? ' staged' : ''), (change.x + change.y).replace(/ /g, '·'));
  code.title = (staged ? 'Staged' : 'Unstaged') + ' (' + change.x + change.y + ')';
  const file = dom.el('span', 'git-path', change.path + (change.origPath ? ' ← ' + change.origPath : ''));
  file.title = change.path;
  file.onclick = () => openDiff(change, staged);
  row.append(code, file);

  const actions = dom.el('div', 'git-actions');
  actions.appendChild(gitAction('diff', 'Show diff', () => openDiff(change, staged)));
  actions.appendChild(gitAction('list', 'Show hunks', () => openHunkDiff(change, staged)));
  actions.appendChild(gitAction('history', 'Show history', () => openFileHistory(change.path)));
  actions.appendChild(gitAction('blame', 'Show blame', () => openFileBlame(change.path)));
  if (staged) actions.appendChild(gitAction('close', 'Unstage', () => gitSimple('unstage', change, 'Unstaged')));
  else if (change.untracked) actions.appendChild(gitAction('plus', 'Stage', () => gitSimple('stage', change, 'Staged')));
  else {
    actions.appendChild(gitAction('plus', 'Stage', () => gitSimple('stage', change, 'Staged')));
    actions.appendChild(gitAction('trash', 'Discard changes', () => discardChange(change)));
  }
  row.appendChild(actions);
  return row;
}

function gitAction(iconName, title, run) {
  const b = dom.el('button', 'mini-btn');
  b.appendChild(dom.icon(iconName));
  b.title = title;
  b.setAttribute('aria-label', title);
  b.onclick = (e) => { e.stopPropagation(); run(); };
  return b;
}

async function gitSimple(action, change, label) {
  if (!S.root) return;
  try {
    await api.git[action]({ cwd: S.root, file: change.path });
    dom.toast(label + ': ' + change.path, 'success', 1500);
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function discardChange(change) {
  const answer = await modalChoice(
    'Discard changes?',
    'Discard all changes in "' + change.path + '"? This cannot be undone.',
    [{ label: 'Cancel', value: null }, { label: 'Discard', value: 'yes', class: 'danger' }]
  );
  if (answer !== 'yes') return;
  try {
    await api.git.discard({ cwd: S.root, file: change.path });
    dom.toast('Discarded changes in ' + change.path, 'success', 1800);
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function openDiff(change, staged) {
  if (!S.root) return;
  try {
    const res = await api.git.diff({ cwd: S.root, file: change.path, staged });
    const header = '# ' + change.path + ' · ' + (staged ? 'staged' : 'working tree') + '\n\n';
    host().openVirtual('Δ ' + PB.basename(change.path) + (staged ? ' (staged)' : ''), header + (res.stdout || '(no diff available)'));
  } catch (err) { dom.toast(err.message, 'error'); }
}

/* ---------------- per-hunk staging UI ---------------- */

async function openHunkDiff(change, staged) {
  if (!S.root) return;
  try {
    const res = await api.git.diff({ cwd: S.root, file: change.path, staged });
    const hunks = PB.parseGitHunks(res.stdout || '');
    if (!hunks.length) { dom.toast('No hunks in this diff', 'info', 1500); return; }
    const body = dom.el('div', 'hunk-modal-body');
    for (const h of hunks) {
      const card = dom.el('div', 'hunk-card');
      const meta = dom.el('div', 'hunk-meta');
      meta.textContent = 'L' + h.newStart + ' · +' + h.addedCount + ' −' + h.removedCount + ' · ' + PB.basename(change.path);
      card.appendChild(meta);
      const code = dom.el('pre', 'hunk-code');
      code.textContent = h.raw;
      card.appendChild(code);
      const btn = dom.el('button', 'mini-btn');
      btn.textContent = staged ? 'Unstage hunk' : 'Stage hunk';
      btn.onclick = async () => {
        const patch = PB.buildHunkPatch(h);
        try {
          const action = staged ? 'unstageHunk' : 'stageHunk';
          const r = await api.git[action]({ cwd: S.root, patch });
          if (r && r.ok) { dom.toast((staged ? 'Unstaged' : 'Staged') + ' hunk in ' + PB.basename(change.path), 'success', 1500); }
          else { dom.toast(r && r.text ? r.text : 'Hunk action failed', 'error'); }
          await refreshGit();
        } catch (err) { dom.toast(err.message, 'error'); }
      };
      card.appendChild(btn);
      body.appendChild(card);
    }
    await showModal({
      title: 'Hunks · ' + PB.basename(change.path) + (staged ? ' (staged)' : ''),
      body,
      actions: [{ label: 'Close', value: null }]
    });
  } catch (err) { dom.toast(err.message, 'error'); }
}

/* ---------------- history / blame UI ---------------- */

async function openFileHistory(path) {
  if (!S.root) return;
  try {
    const res = await api.git.log({ cwd: S.root, file: path });
    if (!res || !res.ok) { dom.toast(res && res.text ? res.text : 'Failed to fetch history', 'error'); return; }
    const commits = PB.parseGitLog(res.stdout || '');
    const body = dom.el('div', 'history-modal-body');
    body.replaceChildren();

    if (!commits.length) {
      body.appendChild(dom.el('div', 'no-commits', 'No commit history for this file.'));
    } else {
      commits.forEach((c, i) => {
        const card = dom.el('div', 'history-card');
        const meta = dom.el('div', 'history-meta');
        meta.textContent = `${c.shortHash} ${c.date} ${c.subject}`;
        card.appendChild(meta);

        const diffBtn = dom.el('button', 'mini-btn');
        diffBtn.textContent = 'Diff';
        diffBtn.onclick = async () => {
          const showRes = await api.git.show({ cwd: S.root, hash: c.hash, file: path });
          if (showRes && showRes.ok) {
            await host().openVirtual(`📄 ${c.shortHash} ${PB.basename(path)} (${c.subject})`);
            host().openVirtual(showRes.stdout || '(no diff)');
          } else {
            dom.toast(showRes && showRes.text ? showRes.text : 'Failed to show diff', 'error');
          }
        };
        card.appendChild(diffBtn);

        body.appendChild(card);
      });
    }

    await showModal({
      title: 'History · ' + PB.basename(path),
      body,
      actions: [{ label: 'Close', value: null }]
    });
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function openFileBlame(path) {
  if (!S.root) return;
  try {
    const res = await api.git.blame({ cwd: S.root, file: path });
    if (!res || !res.ok) { dom.toast(res && res.text ? res.text : 'Failed to fetch blame', 'error'); return; }
    const records = PB.parseGitBlame(res.stdout || '');
    const body = dom.el('div', 'blame-modal-body');
    body.replaceChildren();

    if (!records.length) {
      body.appendChild(dom.el('div', 'no-blame', 'No blame information available.'));
      return;
    }

    records.forEach(record => {
      const card = dom.el('div', 'blame-card');
      const meta = dom.el('div', 'blame-meta');
      meta.textContent = `L${record.line} (${record.hash.slice(0, 7)})`;
      card.appendChild(meta);

      const text = dom.el('pre', 'blame-text');
      text.textContent = record.text;
      card.appendChild(text);

      const info = dom.el('div', 'blame-info');
      info.textContent = `${record.author} <${record.authorMail}>`;
      card.appendChild(info);

      body.appendChild(card);
    });

    await showModal({
      title: 'Blame · ' + PB.basename(path),
      body,
      actions: [{ label: 'Close', value: null }]
    });
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function refreshBranches() {
  if (!S.root) return;
  try {
    const res = await api.git.branches(S.root);
    const select = dom.$('gitBranch');
    select.replaceChildren();
    const branches = res.branches.length ? res.branches : [res.current || 'HEAD'];
    for (const branch of branches) {
      const opt = dom.el('option', null, branch);
      opt.value = branch;
      opt.selected = branch === res.current;
      select.appendChild(opt);
    }
  } catch { /* not a repo */ }
}

function validateBranchName(value) {
  const name = String(value || '').trim();
  if (!name) return { ok: false, error: 'Branch name is required.' };
  if (/[\s~^:?*\[\\]/.test(name) || name.indexOf('..') >= 0 || name.startsWith('-') ||
      name.endsWith('.') || name.endsWith('.lock') || name.indexOf('@{') >= 0 ||
      name.indexOf('//') >= 0 || name === '@') {
    return { ok: false, error: 'That branch name is not valid.' };
  }
  return { ok: true, value: name };
}

async function switchBranch(branch) {
  if (!S.root || !branch) return;
  const dirty = Array.from(S.models.values()).filter((e) => e.dirty && !e.virtual);
  if (dirty.length) {
    const answer = await modalChoice('Unsaved changes', 'You have ' + dirty.length + ' unsaved file(s). Switch branch anyway?', [
      { label: 'Cancel', value: null }, { label: 'Switch', value: 'switch', class: 'primary' }
    ]);
    if (answer !== 'switch') { await refreshBranches(); return; }
  }
  try {
    const res = await api.git.switchBranch({ cwd: S.root, branch });
    dom.toast(res.ok ? 'Switched to ' + branch : (res.text || 'Could not switch branch'), res.ok ? 'success' : 'error', 4000);
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function createBranch() {
  if (!S.root) { dom.toast('Open a folder first.', 'warn'); return; }
  const value = await modalInput('New Branch', 'Branch name', '', 'Create');
  if (!value) return;
  const check = validateBranchName(value);
  if (!check.ok) { dom.toast(check.error, 'error'); return; }
  try {
    const res = await api.git.createBranch({ cwd: S.root, branch: check.value });
    dom.toast(res.ok ? 'Created branch ' + check.value : (res.text || 'Could not create branch'), res.ok ? 'success' : 'error', 4000);
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function deleteBranchFlow() {
  if (!S.root) { dom.toast('Open a folder first.', 'warn'); return; }
  let branches, current;
  try {
    const res = await api.git.branches(S.root);
    branches = res.branches || [];
    current = res.current || '';
  } catch (err) { dom.toast(err.message, 'error'); return; }
  const candidates = branches.filter((b) => b !== current);
  if (!candidates.length) { dom.toast('No other branches to delete.', 'info', 2200); return; }
  const body = dom.el('div');
  body.appendChild(dom.el('p', null, 'Delete a branch. The current branch (' + current + ') cannot be deleted.'));
  const list = dom.el('div', 'modal-list');
  const selected = { value: null };
  candidates.forEach((branch) => {
    const item = dom.el('div', 'modal-item');
    const radio = dom.el('input');
    radio.type = 'radio';
    radio.name = 'delete-branch';
    radio.value = branch;
    radio.onchange = () => { if (radio.checked) selected.value = branch; };
    const info = dom.el('div', 'mi-body');
    info.appendChild(dom.el('div', 'mi-title', branch));
    item.append(radio, info);
    item.style.cursor = 'pointer';
    item.onclick = () => { radio.checked = true; selected.value = branch; };
    list.appendChild(item);
  });
  body.appendChild(list);
  const answer = await showModal({
    title: 'Delete Branch',
    body,
    actions: [
      { label: 'Cancel', value: null },
      { label: 'Delete', value: 'delete' },
      { label: 'Force Delete', value: 'force' }
    ]
  });
  if (!answer || !selected.value) return;
  try {
    const res = await api.git.deleteBranch({ cwd: S.root, branch: selected.value, force: answer === 'force' });
    const text = (res.text || '').trim();
    if (res.ok) dom.toast('Deleted branch ' + selected.value + '.', 'success', 3000);
    else dom.toast(text || 'Could not delete branch (try Force Delete).', 'error', 5000);
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function amendCommitFlow() {
  if (!S.root) { dom.toast('Open a folder first.', 'warn'); return; }
  let lastSubject = '';
  try {
    const res = await api.git.log(S.root);
    const commits = PB.parseGitLog(res.stdout || '');
    if (commits.length) lastSubject = commits[0].subject || '';
  } catch { /* unknown */ }
  const message = await modalInput('Amend Last Commit', 'New commit message', lastSubject, 'Amend',
    'This rewrites the most recent commit. Only do this if it has not been pushed.');
  if (!message) return;
  try {
    const res = await api.git.commit({ cwd: S.root, message, amend: true });
    dom.toast(res.ok ? 'Commit amended.' : (res.text || 'Amend failed.'), res.ok ? 'success' : 'error', 5000);
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
}

async function commitChanges() {
  if (!S.root) { dom.toast('Open a folder first.', 'warn'); return; }
  const message = dom.$('commitMessage').value.trim();
  if (!message) { dom.toast('Enter a commit message.', 'warn'); return; }
  const btn = dom.$('commitBtn');
  btn.disabled = true;
  btn.textContent = 'Committing…';
  try {
    const res = await api.git.commit({ cwd: S.root, message });
    const text = res.text || (res.ok ? 'Committed.' : 'Commit failed.');
    dom.toast(text, res.ok ? 'success' : 'error', 5000);
    if (res.ok) {
      dom.$('commitMessage').value = '';
      S.state.gitMessage = '';
      host().persistSoon();
    }
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Commit'; }
}

async function gitBulk(kind) {
  if (!S.root) { dom.toast('Open a folder first.', 'warn'); return; }
  try {
    let res;
    if (kind === 'stageAll') res = await api.git.stageAll(S.root);
    else if (kind === 'unstageAll') res = await api.git.unstageAll(S.root);
    else if (kind === 'pull') res = await api.git.pull(S.root);
    else if (kind === 'push') res = await api.git.push(S.root);
    else if (kind === 'stash') res = await api.git.stash(S.root);
    else if (kind === 'stashPop') res = await api.git.stashPop(S.root);
    if (!res) return;
    if (kind === 'pull' || kind === 'push' || kind === 'stash' || kind === 'stashPop') {
      host().showOutput('$ git ' + kind + '\n' + (res.text || '') + '\n');
    }
    dom.toast(res.ok ? 'Git ' + kind + ' finished.' : (res.text || 'Git ' + kind + ' failed.'), res.ok ? 'success' : 'error', 4500);
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
}


/**
 * Explicitly fetches from origin and refreshes the Git view.
 */
async function gitFullFetch() {
  if (!S.root) { dom.toast('Open a folder first.', 'warn'); return; }
  try {
    const res = await api.git.fetch(S.root);
    if (res.ok) {
      host().showOutput('$ git fetch origin\n' + (res.text || 'Done.') + '\n');
      dom.toast('Git fetch completed.', 'success', 2000);
    } else {
      dom.toast(res.text || 'Fetch failed.', 'error', 4500);
    }
    await refreshGit();
  } catch (err) { dom.toast(err.message, 'error'); }
}


  ns.git = {
    gitCodeFor, maybeRefreshGit, changeCode, applyGitFiles, updateGitTreeBadges,
    refreshGit, renderGitNoRepo, renderGit, gitRow, gitAction, gitSimple,
    discardChange, openDiff, openHunkDiff, openFileHistory, openFileBlame,
    refreshBranches, validateBranchName, switchBranch, createBranch,
    deleteBranchFlow, amendCommitFlow, commitChanges, gitBulk, gitFullFetch
  };
})(window);
