'use strict';

/* PeaBox renderer Git gutter and inline blame. Loaded as a classic script
   after the Git module and before the boot entry. Monaco decorations and
   blame records stay in this module instead of the boot entry. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const api = win.api;
  const dom = ns.dom;
  const context = ns.context;
  const paths = ns.paths;
  const { S, currentEntry } = context;
  const { relativeToRoot } = paths;
/* ---------------- git gutter + inline blame ---------------- */

function gitRelativePath(path) {
  if (!S.root || !path) return '';
  return PB.normalizePath(relativeToRoot(path));
}

function scheduleGitGutter(entry) {
  if (!entry || entry.virtual || !entry.path || !S.root || !S.git || !S.git.repo) return;
  clearTimeout(entry.gutterTimer);
  entry.gutterTimer = setTimeout(() => updateGitGutter(entry), 300);
}

async function updateGitGutter(entry) {
  if (!entry || entry.virtual || !entry.path || !S.root) return;
  if (!S.editor || S.editor.getModel() !== entry.model) return;
  const token = (entry.gutterToken || 0) + 1;
  entry.gutterToken = token;
  let marks = [];
  try {
    const rel = gitRelativePath(entry.path);
    const code = S.gitFiles[rel] || S.gitFiles[rel.toLowerCase()] || null;
    if (code === 'U' || code === 'A') {
      const lineCount = entry.model.getLineCount();
      for (let i = 1; i <= lineCount; i++) marks.push({ line: i, type: 'add' });
    } else if (code) {
      const res = await api.git.diffLines({ cwd: S.root, file: entry.path });
      if (token !== entry.gutterToken) return;
      if (res && res.ok) marks = res.marks || [];
    }
  } catch { marks = []; }
  if (token !== entry.gutterToken) return;
  applyGitGutter(entry, marks);
}

function applyGitGutter(entry, marks) {
  if (!entry || !S.editor || S.editor.getModel() !== entry.model) return;
  const ruler = {
    add: 'rgba(87,166,74,0.55)',
    mod: 'rgba(48,133,203,0.55)',
    del: 'rgba(190,80,70,0.55)'
  };
  const decorations = (marks || []).map((m) => ({
    range: new monaco.Range(m.line, 1, m.line, 1),
    options: {
      isWholeLine: false,
      glyphMarginClassName: 'git-gutter-' + m.type,
      glyphMarginHoverMessage: {
        value: m.type === 'del'
          ? (m.count || 1) + ' line' + ((m.count || 1) === 1 ? '' : 's') + ' deleted here'
          : (m.type === 'add' ? 'Added line' : 'Modified line') + ' (vs HEAD)'
      },
      overviewRuler: { color: ruler[m.type], position: monaco.editor.OverviewRulerLane.Left },
      minimap: null
    }
  }));
  const old = entry.gutterIds || [];
  try {
    entry.gutterIds = entry.model.deltaDecorations(old, decorations);
  } catch { entry.gutterIds = []; }
}

let blameHoverWired = new Set();
let blameFetchTimer = null;

function scheduleBlameFetch(entry) {
  clearTimeout(blameFetchTimer);
  blameFetchTimer = setTimeout(() => fetchBlame(entry), 350);
}

async function fetchBlame(entry) {
  if (!entry || entry.virtual || !entry.path || !S.root || !S.git || !S.git.repo) return;
  const rel = gitRelativePath(entry.path);
  if (!S.gitFiles[rel] && !S.gitFiles[rel.toLowerCase()]) {
    // Untracked by status? Still may be tracked; only skip when explicitly untracked.
    if (S.gitFiles[rel] === 'U' || S.gitFiles[rel.toLowerCase()] === 'U') return;
  }
  try {
    const res = await api.git.blame({ cwd: S.root, file: entry.path });
    if (!res || !res.ok) return;
    const records = PB.parseGitBlame(res.stdout || '');
    if (records.length) S.blameCache.set(entry.path, records);
    else S.blameCache.delete(entry.path);
  } catch { /* blame unavailable */ }
}

function blameForLine(entry, line) {
  if (!entry || !entry.path) return null;
  const records = S.blameCache.get(entry.path);
  if (!records || !records.length) return null;
  let lo = 0, hi = records.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const rec = records[mid];
    if (rec.line === line) return rec;
    if (rec.line < line) lo = mid + 1;
    else hi = mid - 1;
  }
  return null;
}

async function toggleInlineBlame() {
  S.inlineBlame = !S.inlineBlame;
  if (S.inlineBlame) {
    await applyInlineBlame(currentEntry());
    dom.toast('Inline blame enabled.', 'info', 1600);
  } else {
    clearInlineBlame();
    dom.toast('Inline blame disabled.', 'info', 1600);
  }
}

async function applyInlineBlame(entry) {
  if (!entry || entry.virtual || !entry.path || !S.editor || S.editor.getModel() !== entry.model) return;
  clearInlineBlame();
  if (!S.blameCache.has(entry.path)) {
    try {
      const res = await api.git.blame({ cwd: S.root, file: entry.path });
      if (res && res.ok) {
        const records = PB.parseGitBlame(res.stdout || '');
        if (records.length) S.blameCache.set(entry.path, records);
      }
    } catch { /* blame unavailable */ }
  }
  const records = S.blameCache.get(entry.path);
  if (!records || !records.length) return;
  const decorations = [];
  for (let line = 1; line <= entry.model.getLineCount(); line++) {
    const rec = blameForLine(entry, line);
    if (!rec) continue;
    const when = rec.time ? new Date(rec.time * 1000) : null;
    const whenText = when ? PB.relativeTime(when.getTime()) : '';
    const label = (rec.author || 'Unknown') + (whenText ? ' · ' + whenText : '');
    decorations.push({
      range: new monaco.Range(line, 1, line, 1),
      options: {
        after: { content: '  ' + label, inlineClassName: 'inline-blame' },
        isWholeLine: false
      }
    });
  }
  try { S.inlineBlameIds = entry.model.deltaDecorations([], decorations); } catch { S.inlineBlameIds = null; }
}

function clearInlineBlame() {
  for (const entry of S.models.values()) {
    if (entry.inlineBlameIds && entry.model) {
      try { entry.model.deltaDecorations(entry.inlineBlameIds, []); } catch { /* ignore */ }
      entry.inlineBlameIds = null;
    }
  }
  S.inlineBlameIds = null;
}

function wireBlameHover(lang) {
  if (blameHoverWired.has(lang)) return;
  blameHoverWired.add(lang);
  monaco.languages.registerHoverProvider(lang, {
    provideHover: (model, position) => {
      const entry = currentEntry();
      if (!entry || entry.model !== model) return null;
      const rec = blameForLine(entry, position.lineNumber);
      if (!rec) return null;
      const when = rec.time ? new Date(rec.time * 1000) : null;
      const whenText = when ? PB.relativeTime(when.getTime()) : 'unknown time';
      const lines = [
        '**' + (rec.author || 'Unknown') + '** · ' + whenText,
        '`' + rec.hash.slice(0, 8) + '` ' + (rec.text || '').slice(0, 120)
      ];
      return { contents: lines.map((value) => ({ value })) };
    }
  });
}


  ns.gitGutter = {
    gitRelativePath, scheduleGitGutter, updateGitGutter, applyGitGutter,
    scheduleBlameFetch, fetchBlame, blameForLine, toggleInlineBlame,
    applyInlineBlame, clearInlineBlame, wireBlameHover
  };
})(window);
