'use strict';

/* PeaBox renderer search and replace. Loaded as a classic script before the
   boot entry. Boot-entry callbacks are resolved through PeaBoxRenderer.host so
   this module can stay independent of editor and explorer internals. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const context = ns.context;
  const paths = ns.paths;
  const host = () => ns.host || {};
  const tr = (key, fallback) => (ns.i18n ? ns.i18n.t(key, fallback) : fallback);

  function bindSearch() {
    let timer = null;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(() => runSearch(), 380); };
    dom.$('searchInput').addEventListener('input', schedule);
    dom.$('searchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); runSearch(); }
      if (e.key === 'Escape') { dom.$('searchInput').value = ''; clearResults(); }
    });
    dom.$('searchCase').onclick = () => { dom.$('searchCase').classList.toggle('active'); runSearch(); };
    dom.$('searchWord').onclick = () => { dom.$('searchWord').classList.toggle('active'); runSearch(); };
    dom.$('searchRegex').onclick = () => { dom.$('searchRegex').classList.toggle('active'); runSearch(); };
    dom.$('searchClear').onclick = () => {
      dom.$('searchInput').value = '';
      dom.$('searchCase').classList.remove('active');
      dom.$('searchWord').classList.remove('active');
      dom.$('searchRegex').classList.remove('active');
      clearResults();
    };
    dom.$('searchReplaceToggle').onclick = () => toggleReplaceRow();
    dom.$('replaceAllBtn').onclick = () => {
      replaceAllFlow().catch((err) => context.notify(err.message, 'error'));
    };
    dom.$('replaceInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        replaceAllFlow().catch((err) => context.notify(err.message, 'error'));
      }
    });
  }

  function toggleReplaceRow(force) {
    const row = dom.$('searchReplaceRow');
    const show = force === undefined ? row.classList.contains('hidden') : !!force;
    row.classList.toggle('hidden', !show);
    dom.$('searchReplaceToggle').classList.toggle('active', show);
    if (show) setTimeout(() => dom.$('replaceInput').focus(), 30);
  }

  function openWorkspaceReplace() {
    host().showView('search');
    toggleReplaceRow(true);
    setTimeout(() => {
      const input = dom.$('searchInput').value.trim() ? dom.$('replaceInput') : dom.$('searchInput');
      input.focus();
    }, 50);
  }

  async function replaceAllFlow() {
    if (!context.S.root) { context.notify('Open a folder first.', 'warn'); return; }
    const query = dom.$('searchInput').value;
    if (!query.trim()) { context.notify('Enter search text first.', 'warn'); return; }
    const replacement = dom.$('replaceInput').value;
    const options = {
      root: context.S.root, query, replacement,
      caseSensitive: dom.$('searchCase').classList.contains('active'),
      wholeWord: dom.$('searchWord').classList.contains('active'),
      useRegex: dom.$('searchRegex').classList.contains('active'),
      excludes: PB.splitExcludes(context.settings().excludes)
    };
    let preview;
    try { preview = await api.workspace.replace({ ...options, dryRun: true }); }
    catch (err) { context.notify('Replace preview failed: ' + err.message, 'error', 6000); return; }
    if (!preview.total) {
      context.notify('No matches found for "' + query + '".', 'info', 2200);
      return;
    }

    const body = dom.el('div');
    body.appendChild(dom.el('p', null,
      preview.total + ' match' + (preview.total === 1 ? '' : 'es') + ' in ' +
      preview.files.length + ' file' + (preview.files.length === 1 ? '' : 's') +
      (preview.truncated ? ' (limited to 500 files)' : '') + '.'
    ));
    const list = dom.el('div', 'modal-list');
    preview.files.slice(0, 60).forEach((file) => {
      const item = dom.el('div', 'modal-item');
      const info = dom.el('div', 'mi-body');
      info.append(
        dom.el('div', 'mi-title', paths.relativeToRoot(file.path) || file.rel),
        dom.el('div', 'mi-sub', file.count + ' match' + (file.count === 1 ? '' : 'es'))
      );
      item.appendChild(info);
      list.appendChild(item);
    });
    if (preview.files.length > 60) {
      list.appendChild(dom.el('div', 'modal-note', '…and ' + (preview.files.length - 60) + ' more files.'));
    }
    body.appendChild(list);

    const answer = await host().showModal({
      title: 'Replace in files',
      body,
      actions: [
        { label: 'Cancel', value: null },
        { label: 'Replace ' + preview.total, value: 'replace', class: 'primary' }
      ]
    });
    if (answer !== 'replace') return;

    let result;
    try { result = await api.workspace.replace({ ...options, dryRun: false }); }
    catch (err) { context.notify('Replace failed: ' + err.message, 'error', 7000); return; }
    context.notify('Replaced ' + result.total + ' match' + (result.total === 1 ? '' : 'es') +
      ' in ' + result.files.length + ' file' + (result.files.length === 1 ? '' : 's') + '.', 'success', 5000);

    const changed = new Set((result.files || []).map((f) => PB.normalizePath(f.path).toLowerCase()));
    for (const entry of Array.from(context.S.models.values())) {
      if (entry.virtual || !entry.path || !changed.has(PB.normalizePath(entry.path).toLowerCase())) continue;
      if (entry.dirty) {
        context.notify(context.nameOf(entry.path) + ' changed on disk and has unsaved edits.', 'warn', 6000);
        continue;
      }
      try { await host().reloadEntry(entry); } catch { /* keep tab as-is */ }
    }
    context.S.fileIndex = null;
    context.S.fileIndexRoot = null;
    await host().refreshExplorer();
    host().maybeRefreshGit();
    await runSearch();
  }

  function clearResults() {
    context.S.searchToken++;
    dom.$('searchResults').replaceChildren();
    dom.$('searchSummary').textContent = tr('search.prompt', 'Type to search the workspace.');
  }

  async function runSearch() {
    const query = dom.$('searchInput').value;
    if (!context.S.roots || !context.S.roots.length) {
      dom.$('searchSummary').textContent = tr('search.openFolder', 'Open a folder to search.');
      return;
    }
    if (!query.trim()) { clearResults(); return; }
    const token = ++context.S.searchToken;
    dom.$('searchSummary').textContent = tr('search.searching', 'Searching…');
    dom.$('searchResults').replaceChildren(dom.el('div', 'search-empty', 'Searching…'));
    try {
      const roots = context.S.roots.length ? context.S.roots : [context.S.root];
      const allHits = [];
      let truncated = false;
      let error = null;
      for (const root of roots) {
        if (token !== context.S.searchToken) return;
        const res = await api.workspace.search({
          root, query,
          caseSensitive: dom.$('searchCase').classList.contains('active'),
          wholeWord: dom.$('searchWord').classList.contains('active'),
          useRegex: dom.$('searchRegex').classList.contains('active'),
          excludes: PB.splitExcludes(context.settings().excludes),
          maxResults: 800
        });
        if (res.error) { error = res.error; break; }
        allHits.push(...(res.hits || []));
        if (res.truncated) truncated = true;
        if (allHits.length >= 800) { truncated = true; break; }
      }
      if (token !== context.S.searchToken) return;
      if (error) {
        dom.$('searchSummary').textContent = tr('search.invalidPattern', 'Invalid pattern.');
        dom.$('searchResults').replaceChildren(dom.el('div', 'search-empty', error));
        return;
      }
      renderSearchResults({ hits: allHits.slice(0, 800), truncated, filesScanned: 0 }, query);
    } catch (err) {
      if (token !== context.S.searchToken) return;
      dom.$('searchSummary').textContent = tr('search.failed', 'Search failed.');
      dom.$('searchResults').replaceChildren(dom.el('div', 'search-empty', err.message));
    }
  }

  function searchMatchRanges(text, query, useRegex, caseSensitive, wholeWord) {
    const ranges = [];
    if (!query) return ranges;
    if (useRegex) {
      let re;
      try { re = new RegExp(query, caseSensitive ? 'g' : 'gi'); } catch { return ranges; }
      let m = re.exec(text);
      while (m) {
        if (m[0].length) ranges.push([m.index, m[0].length]);
        else re.lastIndex++;
        m = re.exec(text);
      }
      return ranges;
    }
    const hay = caseSensitive ? text : text.toLowerCase();
    const needle = caseSensitive ? query : query.toLowerCase();
    let start = 0, index = hay.indexOf(needle);
    while (index >= 0) {
      if (!wholeWord || PB.boundaryMatch(text, index, needle.length)) ranges.push([index, needle.length]);
      start = index + Math.max(1, needle.length);
      index = hay.indexOf(needle, start);
    }
    return ranges;
  }

  function renderSearchResults(res, query) {
    const element = dom.$('searchResults');
    element.replaceChildren();
    const hits = res.hits || [];
    const useRegex = dom.$('searchRegex').classList.contains('active');
    const caseSensitive = dom.$('searchCase').classList.contains('active');
    const wholeWord = dom.$('searchWord').classList.contains('active');
    if (!hits.length) {
      dom.$('searchSummary').textContent = tr('search.noResults', 'No results') +
        (res.truncated ? ' (search limit reached)' : '');
      element.appendChild(dom.el('div', 'search-empty', 'No matches for "' + query + '".'));
      return;
    }
    const groups = new Map();
    for (const hit of hits) {
      if (!groups.has(hit.path)) groups.set(hit.path, []);
      groups.get(hit.path).push(hit);
    }
    dom.$('searchSummary').textContent = hits.length + ' result' + (hits.length === 1 ? '' : 's') +
      ' in ' + groups.size + ' file' + (groups.size === 1 ? '' : 's') +
      (res.truncated ? ' (truncated)' : '');
    for (const [file, fileHits] of groups) {
      const group = dom.el('div', 'search-group');
      const head = dom.el('div', 'search-file');
      const chevron = dom.el('span', 'search-chevron', '▾');
      head.append(chevron, dom.badgeFor(file), dom.el('span', 'path', paths.relativeToRoot(file)),
        dom.el('span', 'count', String(fileHits.length)));
      head.title = file;
      head.onclick = () => {
        const collapsed = group.classList.toggle('collapsed');
        chevron.textContent = collapsed ? '▸' : '▾';
      };
      group.appendChild(head);
      for (const hit of fileHits) {
        const row = dom.el('div', 'search-hit');
        row.appendChild(dom.el('span', 'line', String(hit.line)));
        const snippet = dom.el('span', 'snippet');
        appendHighlighted(snippet, hit.text, query, useRegex, caseSensitive, wholeWord);
        row.appendChild(snippet);
        row.title = hit.text;
        row.onclick = () => host().openFile(hit.path, hit.line, hit.column);
        group.appendChild(row);
      }
      element.appendChild(group);
    }
  }

  function appendHighlighted(element, text, query, useRegex, caseSensitive, wholeWord) {
    const ranges = searchMatchRanges(text, query, useRegex, caseSensitive, wholeWord);
    if (!ranges.length) { element.textContent = text; return; }
    let start = 0;
    for (const [index, length] of ranges) {
      if (index > start) element.appendChild(document.createTextNode(text.slice(start, index)));
      element.appendChild(dom.el('mark', null, text.slice(index, index + length)));
      start = index + length;
    }
    if (start < text.length) element.appendChild(document.createTextNode(text.slice(start)));
  }

  ns.search = {
    bindSearch, toggleReplaceRow, openWorkspaceReplace, replaceAllFlow,
    clearResults, runSearch, searchMatchRanges, renderSearchResults, appendHighlighted
  };
})(window);
