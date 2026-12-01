'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const PB = require('../shared');
const settingsSyncModule = require('../main/settings-sync');
const teamPolicyModule = require('../main/team-policy');
const remoteModule = require('../main/remote');
const mcpModule = require('../main/mcp-client');
const agentModule = require('../main/agent');
const contextModule = require('../main/local-context');
const costModule = require('../main/cost');
const mediaModule = require('../main/multimodal');
const signing = require('../tools/signing-check.js');
const kitCli = require('../tools/kit-cli.js');
const kitLanding = require('../main/kit-landing.js');

test('escapeHtml neutralises markup', () => {
  assert.equal(PB.escapeHtml('<b>"x" & \'y\'</b>'), '&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
  assert.equal(PB.escapeHtml(null), '');
});

test('validateEntryName accepts normal names and rejects unsafe ones', () => {
  assert.deepEqual(PB.validateEntryName('app.js'), { ok: true, value: 'app.js' });
  assert.equal(PB.validateEntryName('  spaced  ').value, 'spaced');
  assert.equal(PB.validateEntryName('trailing ').value, 'trailing');
  for (const bad of ['', '.', '..', 'a/b', 'a\\b', 'a:b', 'a*b', 'a?b', 'a"b', 'a<b', 'a>b', 'a|b', 'trailing.']) {
    assert.equal(PB.validateEntryName(bad).ok, false, 'should reject ' + JSON.stringify(bad));
  }
});

test('validateBranchName allows slashes and rejects Git-invalid names', () => {
  assert.equal(PB.validateBranchName('feature/login').ok, true);
  assert.equal(PB.validateBranchName('fix/bug-123').ok, true);
  for (const bad of ['', 'has space', 'a..b', 'a~b', 'a^b', 'a:b', 'a?b', 'a*b', 'a[b', 'a\\b', 'a@{b', 'a//b', '-nope', '/nope', 'nope/', 'nope.', 'nope.lock', '@']) {
    assert.equal(PB.validateBranchName(bad).ok, false, 'should reject ' + JSON.stringify(bad));
  }
});

test('parseGitStatus understands porcelain v1 -z output', () => {
  const raw = [
    '## main',
    ' M src/app.js',
    '?? notes.txt',
    'A  staged.py',
    'R  new-name.js',
    'old-name.js',
    ''
  ].join('\0');
  const changes = PB.parseGitStatus(raw);
  assert.equal(changes.length, 4);
  assert.deepEqual(
    changes.map((c) => [c.x, c.y, c.path, c.staged, c.unstaged, c.untracked]),
    [
      [' ', 'M', 'src/app.js', false, true, false],
      ['?', '?', 'notes.txt', false, false, true],
      ['A', ' ', 'staged.py', true, false, false],
      ['R', ' ', 'new-name.js', true, false, false]
    ]
  );
  assert.equal(changes[3].origPath, 'old-name.js');
});

test('fuzzyMatch scores contiguous and boundary matches higher', () => {
  assert.equal(PB.fuzzyMatch('zzz', 'app.js'), null);
  const contiguous = PB.fuzzyMatch('app', 'app.js');
  const scattered = PB.fuzzyMatch('app', 'a-p-p.js');
  assert.ok(contiguous.score > scattered.score);
  assert.deepEqual(contiguous.positions, [0, 1, 2]);
});

test('isSubPath is case-insensitive and boundary aware', () => {
  assert.equal(PB.isSubPath('C:\\work', 'C:\\work\\src\\a.js'), true);
  assert.equal(PB.isSubPath('C:\\work', 'C:\\work'), true);
  assert.equal(PB.isSubPath('C:\\work', 'C:\\workshop\\a.js'), false);
  assert.equal(PB.isSubPath('/home/me', '/home/me/other/file.txt'), true);
  assert.equal(PB.isSubPath('/home/me', '/home/melon/file.txt'), false);
});

test('splitExcludes trims, dedupes and falls back to defaults', () => {
  assert.deepEqual(PB.splitExcludes(' node_modules , .git,node_modules\n dist '), ['node_modules', '.git', 'dist']);
  assert.deepEqual(PB.splitExcludes(''), PB.DEFAULT_EXCLUDES);
  assert.deepEqual(PB.splitExcludes(' , ; '), PB.DEFAULT_EXCLUDES);
});

test('clamp rounds and handles junk input', () => {
  assert.equal(PB.clamp(5.6, 1, 10), 6);
  assert.equal(PB.clamp(-4, 1, 10), 1);
  assert.equal(PB.clamp('nope', 2, 9), 2);
});

test('normalizeLanguage and fileBadge map common extensions', () => {
  assert.equal(PB.normalizeLanguage('src/main.ts'), 'typescript');
  assert.equal(PB.normalizeLanguage('Dockerfile'), 'dockerfile');
  assert.equal(PB.normalizeLanguage('unknown.zzz'), 'plaintext');
  assert.deepEqual(PB.fileBadge('a.tsx'), { label: 'TSX', cls: 'ext-ts' });
  assert.deepEqual(PB.fileBadge('.gitignore'), { label: 'DOT', cls: 'ext-file' });
  assert.equal(PB.fileBadge('a.zzz').cls, 'ext-file');
});

test('formatting helpers produce stable output', () => {
  assert.equal(PB.formatBytes(512), '512 B');
  assert.equal(PB.formatBytes(2048), '2.0 KB');
  assert.equal(PB.formatBytes(3 * 1024 * 1024), '3.0 MB');
  assert.equal(PB.formatDuration(750), '750 ms');
  assert.equal(PB.formatDuration(2500), '2.5 s');
});

test('relativeTime handles recent and older timestamps', () => {
  const now = Date.parse('2026-01-02T12:00:00Z');
  assert.equal(PB.relativeTime('2026-01-02T11:59:30Z', now), 'just now');
  assert.equal(PB.relativeTime('2026-01-02T11:30:00Z', now), '30m ago');
  assert.equal(PB.relativeTime('2026-01-02T09:00:00Z', now), '3h ago');
  assert.equal(PB.relativeTime('2025-12-31T12:00:00Z', now), '2d ago');
  assert.equal(PB.relativeTime('not a date', now), '');
});

test('boundaryMatch respects word characters', () => {
  assert.equal(PB.boundaryMatch('a needle b', 2, 6), true);
  assert.equal(PB.boundaryMatch('aneedleb', 1, 6), false);
});

test('sanitizeState repairs hostile or malformed state', () => {
  const state = PB.sanitizeState({
    recent: [42, 'C:\\one', 'C:\\two'],
    lastFolder: 'C:\\one',
    openFiles: ['a.js', null, 7],
    activeFile: 'a.js',
    gitMessage: 'x'.repeat(9000),
    settings: {
      theme: 'neon',
      fontSize: 999,
      tabSize: 0,
      autoSaveDelay: 1,
      sidebarWidth: 5,
      panelHeight: 9999,
      runtimes: { python: 'py -3', node: '' }
    }
  });
  assert.deepEqual(state.recent, ['C:\\one', 'C:\\two']);
  assert.deepEqual(state.openFiles, ['a.js']);
  assert.equal(state.gitMessage.length, 5000);
  assert.equal(state.settings.theme, 'dark');
  assert.equal(state.settings.fontSize, 30);
  assert.equal(state.settings.tabSize, 1);
  assert.equal(state.settings.autoSaveDelay, 250);
  assert.equal(state.settings.sidebarWidth, 180);
  assert.equal(state.settings.panelHeight, 700);
  assert.equal(state.settings.runtimes.python, 'py -3');
  assert.equal(state.settings.runtimes.node, 'node');
});

test('sanitizeState returns defaults for garbage', () => {
  assert.deepEqual(PB.sanitizeState(null), PB.defaultState());
  assert.deepEqual(PB.sanitizeState([]), PB.defaultState());
  assert.deepEqual(PB.sanitizeState('nope'), PB.defaultState());
});

test('defaultState matches the persisted schema', () => {
  const state = PB.defaultState();
  assert.equal(state.version, 2);
  assert.ok(Array.isArray(state.recent));
  assert.ok(Array.isArray(state.roots));
  const withRoots = PB.sanitizeState({ roots: ['D:\\project', 42, 'E:\\other'], recent: [] });
  assert.deepEqual(withRoots.roots, ['D:\\project', 'E:\\other']);
  assert.ok(state.settings && typeof state.settings === 'object');
  assert.equal(state.settings.theme, 'dark');
});

test('detectFileEncoding detects UTF-8 BOM', () => {
  const buf = [0xEF, 0xBB, 0xBF, 0x41, 0x42]; // BOM + "AB"
  const result = PB.detectFileEncoding(buf);
  assert.equal(result.bomDetected, true);
  assert.equal(result.encoding, 'utf-8');
  assert.equal(result.hasNul, false);
  assert.equal(result.isBinary, false);
});

test('detectFileEncoding detects UTF-16 LE BOM', () => {
  const buf = [0xFF, 0xFE, 0x41, 0x00, 0x42, 0x00];
  const result = PB.detectFileEncoding(buf);
  assert.equal(result.bomDetected, true);
  assert.equal(result.encoding, 'utf-16-le');
});

test('detectFileEncoding marks binary buffers with NUL bytes', () => {
  const buf = [0x00, 0xFF, 0x00, 0x42];
  const result = PB.detectFileEncoding(buf);
  assert.equal(result.hasNul, true);
  assert.equal(result.isBinary, true);
  assert.equal(result.bomDetected, false);
});

test('detectFileEncoding works with raw strings', () => {
  const result = PB.detectFileEncoding('plain ascii');
  assert.equal(result.encoding, 'utf-8');
  assert.equal(result.bomDetected, false);
  assert.equal(result.isBinary, false);
});

test('normalizeLineEndings converts mixed endings', () => {
  assert.equal(PB.normalizeLineEndings('a\nb\r\nc\rd'), 'a\nb\nc\nd');
  assert.equal(PB.normalizeLineEndings('a\nb\nc', 'crlf'), 'a\r\nb\r\nc');
  assert.equal(PB.normalizeLineEndings('a\r\nb\n', 'cr'), 'a\rb\r');
});

test('escapeRegExp escapes every regular expression metacharacter', () => {
  const raw = 'a.b*c+?[^]$(){}=!|\\';
  const escaped = PB.escapeRegExp(raw);
  assert.equal(new RegExp('^' + escaped + '$').test(raw), true);
  assert.equal(new RegExp('^' + escaped + '$').test('a.bc'), false);
});

test('scorePathMatch favours exact file stems over loose matches', () => {
  const exact = PB.scorePathMatch('app', 'src/app.js', 'app.js');
  const loose = PB.scorePathMatch('app', 'src/application.js', 'application.js');
  assert.ok(exact.score > loose.score);
  assert.deepEqual(exact.positions, [4, 5, 6]);
  assert.equal(PB.scorePathMatch('zzz', 'src/app.js', 'app.js'), null);
});

test('fuzzyMatchFiles orders by score, normalizes paths and honours limit', () => {
  const files = [
    'README.md',
    'src/apple.txt',
    { path: 'C:\\work\\src\\app.js', rel: 'src/app.js', name: 'app.js' },
    'src/App.css'
  ];
  const results = PB.fuzzyMatchFiles('app', files, 10);
  assert.equal(results.length, 3);
  assert.equal(results[0].rel, 'src/app.js');
  assert.equal(results[0].path, 'C:\\work\\src\\app.js');
  assert.ok(results[0].score > results[2].score);
  assert.equal(PB.fuzzyMatchFiles('app', files, 1).length, 1);
});

test('fuzzyMatchCommands preserves command objects and supports empty queries', () => {
  const commands = [
    { id: 'save', label: 'File: Save', key: 'Ctrl+S' },
    { id: 'saveAll', label: 'File: Save All', key: 'Ctrl+Alt+S' },
    { id: 'toggle', label: 'View: Toggle Panel' }
  ];
  const results = PB.fuzzyMatchCommands('save', commands);
  assert.deepEqual(results.map((c) => c.id), ['save', 'saveAll']);
  assert.equal(results[0].key, 'Ctrl+S');
  assert.equal(PB.fuzzyMatchCommands('', commands).length, 3);
  assert.equal(PB.fuzzyMatchCommands('zzz', commands).length, 0);
});

test('parseGitStatusPorcelain reports branch and per-file status codes', () => {
  const raw = [
    '## feature/login...origin/feature/login [ahead 2]',
    ' M src/app.js',
    '?? notes.txt',
    'A  staged.py',
    'R  old.js -> new.js',
    ' D gone.txt',
    ' M "dir/space file.txt"',
    ''
  ].join('\n');
  const status = PB.parseGitStatusPorcelain(raw);
  assert.equal(status.branch, 'feature/login');
  assert.deepEqual(status.files, {
    'src/app.js': 'M',
    'notes.txt': 'U',
    'staged.py': 'A',
    'new.js': 'R',
    'gone.txt': 'D',
    'dir/space file.txt': 'M'
  });
  assert.deepEqual(PB.parseGitStatusPorcelain('## No commits yet on main\n'), {
    branch: 'main', files: {}
  });
});

test('extractDocumentSymbols finds JavaScript declarations and methods', () => {
  const content = [
    'class Widget {',
    '  constructor() {}',
    '  render() {}',
    '}',
    'export async function loadData() {}',
    'const handler = async (event) => {};'
  ].join('\n');
  const symbols = PB.extractDocumentSymbols(content, '.js');
  assert.deepEqual(symbols.map((s) => [s.name, s.kind, s.line]), [
    ['Widget', 'class', 1],
    ['constructor', 'method', 2],
    ['render', 'method', 3],
    ['loadData', 'function', 5],
    ['handler', 'function', 6]
  ]);
});

test('extractDocumentSymbols finds Python and Markdown symbols', () => {
  const py = [
    'class Greeter:',
    '    def greet(self, name):',
    '        return name',
    '',
    'async def main():',
    '    pass'
  ].join('\n');
  const symbols = PB.extractDocumentSymbols(py, 'py');
  assert.deepEqual(symbols.map((s) => [s.name, s.kind, s.line, s.column]), [
    ['Greeter', 'class', 1, 7],
    ['greet', 'method', 2, 9],
    ['main', 'function', 5, 11]
  ]);

  const md = '# Title\n\n## **Section**\n';
  assert.deepEqual(
    PB.extractDocumentSymbols(md, 'md').map((s) => [s.name, s.kind, s.detail]),
    [['Title', 'heading', 'h1'], ['Section', 'heading', 'h2']]
  );
});

test('formatJsonText pretty-prints valid JSON and reports errors', () => {
  const ok = PB.formatJsonText('{"b":1,"a":[2]}', 2);
  assert.equal(ok.ok, true);
  assert.equal(ok.text, '{\n  "b": 1,\n  "a": [\n    2\n  ]\n}');
  const emptyIndent = PB.formatJsonText('{"a":1}', 0);
  assert.equal(emptyIndent.text, '{"a":1}');
  const bad = PB.formatJsonText('{nope');
  assert.equal(bad.ok, false);
  assert.ok(bad.error);
});

test('sortLines, dedupeLines and trimTrailingWhitespace preserve trailing newlines', () => {
  assert.equal(PB.sortLines('b\nA\nc\n'), 'A\nb\nc\n');
  assert.equal(PB.sortLines('b\nA\nc\n', { descending: true }), 'c\nb\nA\n');
  assert.equal(PB.sortLines('b\nA\nc\n', { caseSensitive: true }), 'A\nb\nc\n');
  assert.equal(PB.dedupeLines('a\na\nB\nb\n', { caseSensitive: false }), 'a\nB\n');
  assert.equal(PB.dedupeLines('a\na\nB\nb\n'), 'a\nB\nb\n');
  assert.equal(PB.trimTrailingWhitespace('a  \r\nb\t\nc '), 'a\r\nb\nc');
});

test('transformText applies named transforms and rejects unknown ids', () => {
  const sorted = PB.transformText('b\na\n', 'sort-lines');
  assert.deepEqual(sorted, { ok: true, text: 'a\nb\n', changed: true });
  assert.equal(PB.transformText('a\nb\n', 'trim-trailing-whitespace').changed, false);
  assert.equal(PB.transformText('{"a":1}', 'format-json').ok, true);
  assert.equal(PB.transformText('x', 'does-not-exist').ok, false);
});

test('applyCarriageReturns overwrites the current line for progress bars', () => {
  assert.equal(PB.applyCarriageReturns('', 'one\ntwo'), 'one\ntwo');
  assert.equal(
    PB.applyCarriageReturns('Progress: [█] 5%', '\rProgress: [██] 10%'),
    'Progress: [██] 10%'
  );
  // A shorter rewrite leaves the tail of the old line, exactly like a terminal.
  assert.equal(PB.applyCarriageReturns('Hello', '\rHi'), 'Hillo');
  // Incoming CRLF is normalised to a single newline.
  assert.equal(PB.applyCarriageReturns('a\r\nb', '\r\nc'), 'a\r\nb\nc');
  assert.equal(PB.applyCarriageReturns('x', ''), 'x');
  assert.equal(PB.applyCarriageReturns('done', '\nnext'), 'done\nnext');
});

test('parseDiagnostics extracts compiler diagnostics from text output', () => {
  const nodeErr = 'C:\\Users\\Rajesh\\Documents\\My Apps\\GitHub\\Code-Editor-IDE\\tests\\fixture\\run-input.js:1:0: Name?\nSyntaxError: Unexpected token "`"';
  const pyErr = 'File "C:\\path\\file.py", line 5:\n    x =\n    ^\n  SyntaxError: invalid syntax\nFile "C:\\path\\file2.py", line 3:\n    import os\n  ModuleNotFoundError: No module named \"os"\n';
  const gccErr = 'src/main.go:10:2: undefined: foo\n  cmdline: ./main.go:10:2: undefined: foo\n';

  var r1 = PB.parseDiagnostics(nodeErr);
  assert.ok(r1.some(function (d) { return d.message.indexOf('SyntaxError') !== -1; }));
  assert.ok(r1.some(function (d) { return d.file.indexOf('run-input.js') !== -1; }));
  assert.ok(r1.every(function (d) { return d.severity === 'error'; }));

  var r2 = PB.parseDiagnostics(pyErr);
  assert.equal(r2.length, 2);
  assert.equal(r2[0].file, 'C:\\path\\file.py');
  assert.equal(r2[0].line, 5);
  assert.ok(r2[0].message.indexOf('SyntaxError') !== -1);
  assert.equal(r2[1].file, 'C:\\path\\file2.py');
  assert.equal(r2[1].line, 3);

  var r3 = PB.parseDiagnostics(gccErr);
  assert.ok(r3.length >= 1);
  assert.ok(r3.some(function (d) { return d.file.indexOf('main.go') !== -1; }));
  assert.equal(r3[0].column, 2);
});

test('replaceInText supports case and whole-word options', () => {
  assert.deepEqual(
    PB.replaceInText('cat scatter Cat', 'cat', 'dog', { wholeWord: true }),
    { text: 'dog scatter dog', count: 2 }
  );
  assert.deepEqual(
    PB.replaceInText('cat Cat', 'cat', 'dog', { caseSensitive: true }),
    { text: 'dog Cat', count: 1 }
  );
  assert.deepEqual(PB.replaceInText('abc', '', 'x'), { text: 'abc', count: 0 });
});

test('defaultSession and sanitizeSession enforce the persisted schema', () => {
  assert.deepEqual(PB.defaultSession(), { version: 1, workspace: null, activeTab: null, tabs: [] });

  const session = PB.sanitizeSession({
    version: 9,
    workspace: 'C:\\work',
    activeTab: 'C:\\work\\a.js',
    tabs: [
      { path: 'C:\\work\\a.js', line: 3, column: 2, scrollTop: 40 },
      { path: 'C:\\work\\a.js', line: 9 },
      { path: '', line: 1 },
      { nope: true },
      { path: 'C:\\work\\b.js', line: -5, column: 'x', scrollTop: -2 }
    ]
  });
  assert.equal(session.version, 1);
  assert.equal(session.workspace, 'C:\\work');
  assert.equal(session.activeTab, 'C:\\work\\a.js');
  assert.deepEqual(session.tabs, [
    { path: 'C:\\work\\a.js', line: 3, column: 2, scrollTop: 40 },
    { path: 'C:\\work\\b.js', line: 1, column: 1, scrollTop: 0 }
  ]);
  assert.deepEqual(PB.sanitizeSession(null), PB.defaultSession());
  assert.deepEqual(PB.sanitizeSession('bad'), PB.defaultSession());
});

test('reorderKeys moves items without mutating the input', () => {
  assert.deepEqual(PB.reorderKeys(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b']);
  assert.deepEqual(PB.reorderKeys(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a']);
  const keys = ['a', 'b', 'c'];
  PB.reorderKeys(keys, 'c', 'a');
  assert.deepEqual(keys, ['a', 'b', 'c']);
  assert.deepEqual(PB.reorderKeys(['a', 'b'], 'z', 'a'), ['a', 'b']);
  assert.deepEqual(PB.reorderKeys([], 'a', 'b'), []);
});

test('parseGitHunks parses unified diff into hunks', () => {
  const diff = 'diff --git a/foo.js b/foo.js\n' +
    'index abc1234..def5678 100644\n' +
    '--- a/foo.js\n' +
    '+++ b/foo.js\n' +
    '@@ -1,3 +1,3 @@\n' +
    ' context line\n' +
    '+added line\n' +
    ' context line\n' +
    '-removed line\n' +
    '+added line2\n' +
    '--- a/bar.js\n' +
    '+++ b/bar.js\n' +
    '@@ -5,2 +5,3 @@\n' +
    ' context\n' +
    '+added\n' +
    '+added2\n';
  const hunks = PB.parseGitHunks(diff);
  assert.deepEqual(hunks.length, 2);
  assert.deepEqual(hunks[0].context, 'context line\ncontext line\n');
  assert.deepEqual(hunks[0].added, 'added line\nadded line2\n');
  assert.deepEqual(hunks[0].removed, 'removed line\n');
  assert.strictEqual(hunks[0].staged, false);
  assert.strictEqual(hunks[0].addedCount, 2);
  assert.strictEqual(hunks[0].removedCount, 1);
  assert.deepEqual(hunks[1].context, 'context\n');
  assert.deepEqual(hunks[1].added, 'added\nadded2\n');
  assert.strictEqual(hunks[1].addedCount, 2);
  assert.strictEqual(hunks[1].staged, false);
  assert.deepEqual(hunks[0].fileHeader, [
    'diff --git a/foo.js b/foo.js',
    'index abc1234..def5678 100644',
    '--- a/foo.js',
    '+++ b/foo.js'
  ]);
  assert.strictEqual(hunks[0].path, 'foo.js');
  assert.strictEqual(hunks[0].newStart, 1);
  assert.strictEqual(hunks[0].newLines, 3);
});

test('parseGitLog parses tab-separated commit records', () => {
  const text = 'abc1234def5678\tJohn Doe\tjohn@example.com\t2026-11-15T10:00:00Z\tfix the thing\n' +
    'fff1111eee2222\tJane\tjane@example.com\t2026-11-14T09:30:00Z\tadd helper\n';
  const commits = PB.parseGitLog(text);
  assert.deepEqual(commits.length, 2);
  assert.deepEqual(commits[0], {
    hash: 'abc1234def5678', shortHash: 'abc1234', author: 'John Doe', email: 'john@example.com', date: '2026-11-15T10:00:00Z', subject: 'fix the thing'
  });
  assert.deepEqual(commits[1].subject, 'add helper');
});

test('parseGitBlame builds line records from porcelain output', () => {
  const shaA = 'deadbeef00112233deadbeef00112233deadbeef';
  const shaB = '0123456789abcdef0123456789abcdef01234567';
  const text = shaA + ' 42 42\n' +
    'author Alice\n' +
    'author-mail <alice@example.com>\n' +
    'author-time 1725\n' +
    'committer-time 1725\n' +
    'summary some change\n' +
    'filename file.js\n' +
    '\tmodified line here\n' +
    shaB + ' 43 43\n' +
    'author Bob\n' +
    'author-mail <bob@example.com>\n' +
    'author-time 1726\n' +
    'committer-time 1726\n' +
    'summary def\n' +
    'filename file.js\n' +
    '\tdef\n';
  const records = PB.parseGitBlame(text);
  assert.equal(records.length, 2);
  assert.equal(records[0].author, 'Alice');
  assert.equal(records[0].authorMail, '<alice@example.com>');
  assert.equal(records[0].text, 'modified line here');
  assert.equal(records[0].origLine, 42);
  assert.equal(records[0].line, 42);
  assert.equal(records[1].author, 'Bob');
  assert.equal(records[1].text, 'def');
  assert.equal(records[1].origLine, 43);
  assert.equal(records[1].line, 43);
});

test('buildHunkPatch combines file header and hunk raw text', () => {
  const hunk = {
    fileHeader: ['diff --git a/foo.js b/foo.js', 'index abc1234..def5678 100644', '--- a/foo.js', '+++ b/foo.js'],
    raw: '@@ -1,3 +1,3 @@\n context line\n+added line\n'
  };
  const patch = PB.buildHunkPatch(hunk);
  assert.deepEqual(patch, 'diff --git a/foo.js b/foo.js\n' +
    'index abc1234..def5678 100644\n' +
    '--- a/foo.js\n' +
    '+++ b/foo.js\n' +
    '@@ -1,3 +1,3 @@\n' +
    ' context line\n' +
    '+added line\n');
});

test('parseDiffHunks marks added, modified and deleted lines', () => {
  const diff = [
    'diff --git a/app.js b/app.js',
    '--- a/app.js',
    '+++ b/app.js',
    '@@ -1,2 +1,2 @@',
    '-old first',
    '+new first',
    ' context unchanged',
    '@@ -10,0 +11,3 @@',
    '+added one',
    '+added two',
    '@@ -20,2 +24,0 @@',
    '-gone a',
    '-gone b'
  ].join('\n');
  const marks = PB.parseDiffHunks(diff);
  assert.deepEqual(marks, [
    { line: 1, type: 'mod' },
    { line: 11, type: 'add' },
    { line: 12, type: 'add' },
    { line: 24, type: 'del', count: 2 }
  ]);
});

test('utf8ByteLength counts multi-byte characters correctly', () => {
  assert.strictEqual(PB.utf8ByteLength(''), 0);
  assert.strictEqual(PB.utf8ByteLength('abc'), 3);
  assert.strictEqual(PB.utf8ByteLength('héllo'), 6); // é = 2 bytes
  assert.strictEqual(PB.utf8ByteLength('日本語'), 9); // 3 chars × 3 bytes
  assert.strictEqual(PB.utf8ByteLength('a😀b'), 6); // a=1 + 😀(4) + b=1
});

test('encodeLSPMessage produces valid LSP framing', () => {
  const framed = PB.encodeLSPMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.ok(framed.startsWith('Content-Length: '));
  assert.ok(framed.includes('\r\n\r\n'));
  const headerEnd = framed.indexOf('\r\n\r\n');
  const header = framed.slice(0, headerEnd);
  const body = framed.slice(headerEnd + 4);
  const m = header.match(/^Content-Length:\s*(\d+)$/);
  assert.ok(m, 'header must declare Content-Length');
  assert.strictEqual(Number(m[1]), Buffer.byteLength(body, 'utf8'));
  assert.deepStrictEqual(JSON.parse(body), { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
});

test('splitLSPMessages parses multiple frames and keeps partial tail', () => {
  const msg1 = PB.encodeLSPMessage({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
  const msg2 = PB.encodeLSPMessage({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri: 'file:///a.js' } });
  const combined = msg1 + msg2;
  const parsed = PB.splitLSPMessages(combined);
  assert.strictEqual(parsed.messages.length, 2);
  assert.deepStrictEqual(parsed.messages[0], { jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
  assert.deepStrictEqual(parsed.messages[1].method, 'textDocument/publishDiagnostics');
  assert.strictEqual(parsed.rest, '');

  // Partial body should remain in rest
  const partial = PB.splitLSPMessages(msg1.slice(0, msg1.length - 5));
  assert.strictEqual(partial.messages.length, 0);
  assert.strictEqual(partial.rest.length > 0, true);
});

test('lspMethodCapable detects supported methods in flat and nested capabilities', () => {
  assert.strictEqual(PB.lspMethodCapable({ textDocument: { completion: {} } }, 'textDocument/completion'), true);
  assert.strictEqual(PB.lspMethodCapable({ textDocument: { hover: {} } }, 'textDocument/hover'), true);
  assert.strictEqual(PB.lspMethodCapable({ textDocument: {} }, 'textDocument/completion'), false);
  assert.strictEqual(PB.lspMethodCapable({ 'textDocument/completion': {} }, 'textDocument/completion'), true);
  assert.strictEqual(PB.lspMethodCapable(null, 'textDocument/completion'), false);
});

test('toMonacoCompletionItem maps LSP fields to Monaco shape', () => {
  const item = PB.toMonacoCompletionItem({
    label: 'foo', kind: 2, documentation: 'A function', detail: 'fn()', filterText: 'fo', sortText: 'a'
  });
  assert.strictEqual(item.label, 'foo');
  assert.strictEqual(item.kind, 2);
  assert.strictEqual(item.documentation, 'A function');
  assert.strictEqual(item.detail, 'fn()');
  assert.strictEqual(item.filterText, 'fo');
  assert.strictEqual(item.sortText, 'a');
  assert.strictEqual(PB.toMonacoCompletionItem(null), null);
});

test('lspPositionToMonaco and monacoPositionToLSP convert positions both ways', () => {
  assert.deepStrictEqual(PB.lspPositionToMonaco({ line: 3, character: 7 }), { line: 3, column: 7 });
  assert.deepStrictEqual(PB.monacoPositionToLSP({ line: 3, column: 7 }), { line: 3, character: 7 });
  assert.deepStrictEqual(PB.lspPositionToMonaco(null), { line: 0, column: 0 });
  assert.deepStrictEqual(PB.monacoPositionToLSP(null), { line: 0, character: 0 });
});

test('toMonacoHover maps LSP hover to Monaco shape', () => {
  const hover = PB.toMonacoHover({ contents: [{ value: 'function foo()' }], range: { start: { line: 0, character: 0 } } });
  assert.deepStrictEqual(hover.contents, [{ value: 'function foo()' }]);
  assert.deepStrictEqual(hover.range, { start: { line: 0, character: 0 } });
  assert.deepStrictEqual(PB.toMonacoHover(null), { contents: [] });
});

test('toMonacoLocation maps LSP location uri to string', () => {
  const loc = PB.toMonacoLocation({ uri: { uri: 'file:///a.js' }, range: { start: { line: 1 } } });
  assert.strictEqual(loc.uri, 'file:///a.js');
  assert.deepStrictEqual(loc.range, { start: { line: 1 } });
  assert.strictEqual(PB.toMonacoLocation(null), null);
});

test('createLspClient correlates requests and parses streamed responses', () => {
  const sent = [];
  const client = PB.createLspClient({ write: (s) => sent.push(s) });

  // Fire request (id auto-incremented)
  client.request('textDocument/hover', { position: { line: 0, character: 0 } });

  // Simulate server reply
  const reply = PB.encodeLSPMessage({ jsonrpc: '2.0', id: 1, result: { contents: [{ value: 'hi' }] } });
  client.onData(reply);

  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].startsWith('Content-Length: '));
  const body = JSON.parse(sent[0].split('\r\n\r\n')[1]);
  assert.strictEqual(body.method, 'textDocument/hover');
  assert.strictEqual(body.id, 1);
  assert.strictEqual(client.pendingCount(), 0);
});

test('createLspClient handles error responses in notification dispatch', () => {
  const client = PB.createLspClient({ write: () => {} });
  client.request('textDocument/definition', {}).catch(() => {});
  const errorReply = PB.encodeLSPMessage({ jsonrpc: '2.0', id: 1, error: { code: -32601, message: 'Method not found' } });
  client.onData(errorReply);
  assert.strictEqual(client.pendingCount(), 0);
});

test('createLspClient rejects requests on error responses', async () => {
  const client = PB.createLspClient({ write: () => {} });
  const p = client.request('textDocument/definition', {});
  client.onData(PB.encodeLSPMessage({ jsonrpc: '2.0', id: 1, error: { code: -32601, message: 'Method not found' } }));
  const err = await p.then(() => null, (e) => e);
  assert.ok(err instanceof Error);
  assert.strictEqual(err.message, 'Method not found');
});

test('taskCommand quotes npm script names', () => {
  assert.strictEqual(PB.taskCommand('build'), 'npm run build');
  assert.strictEqual(PB.taskCommand('test:watch'), 'npm run test:watch');
  assert.strictEqual(PB.taskCommand('deploy prod'), 'npm run "deploy prod"');
  assert.strictEqual(PB.taskCommand('  build  '), 'npm run build');
  assert.strictEqual(PB.taskCommand(''), '');
});

test('sshCommand quotes hosts and validates ports', () => {
  assert.strictEqual(PB.sshCommand('user@host', ''), 'ssh user@host');
  assert.strictEqual(PB.sshCommand('host', '22'), 'ssh host');
  assert.strictEqual(PB.sshCommand('user@host', '2222'), 'ssh -p 2222 user@host');
  assert.strictEqual(PB.sshCommand('my host', '2222'), 'ssh -p 2222 "my host"');
  assert.strictEqual(PB.sshCommand('host', '22; rm -rf /'), 'ssh host');
  assert.strictEqual(PB.sshCommand('', '22'), '');
});

test('detectLanguageProfiles ranks detected profiles first', () => {
  const profiles = PB.detectLanguageProfiles([
    { rel: 'README.md' },
    { rel: 'package.json' },
    { rel: 'src\\app.ts' }
  ]);
  assert.strictEqual(profiles[0].id, 'javascript');
  assert.strictEqual(profiles[0].detected, true);
  assert.strictEqual(profiles[0].builtin, true);
  assert.ok(profiles[0].matched.includes('package.json'));
  assert.ok(profiles[0].matched.includes('src\\app.ts'));
  assert.strictEqual(profiles.find((p) => p.id === 'python').detected, false);
});

test('detectLanguageProfiles recognises manifest markers and suffixes', () => {
  const go = PB.detectLanguageProfiles(['go.mod', 'main.go'])[0];
  assert.strictEqual(go.id, 'go');
  const csharp = PB.detectLanguageProfiles(['src/App.csproj', 'src/Program.cs'])[0];
  assert.strictEqual(csharp.id, 'csharp');
  const rust = PB.detectLanguageProfiles(['Cargo.toml', 'src/main.rs'])[0];
  assert.strictEqual(rust.id, 'rust');
});

test('profileForLanguage maps Monaco ids and file paths', () => {
  assert.strictEqual(PB.profileForLanguage('typescript').id, 'javascript');
  assert.strictEqual(PB.profileForLanguage('py').id, 'python');
  assert.strictEqual(PB.profileForLanguage('Cargo.toml').id, 'rust');
  assert.strictEqual(PB.profileForLanguage('plaintext'), null);
});

test('languageProfiles returns copies that cannot mutate the registry', () => {
  const first = PB.languageProfiles()[0];
  first.label = 'Changed';
  first.lsp.args.push('--broken');
  first.runtime = 'hacked';
  const second = PB.languageProfiles().find((p) => p.id === first.id);
  assert.notStrictEqual(second.label, 'Changed');
  assert.ok(!second.lsp.args.includes('--broken'));
  assert.notStrictEqual(second.runtime, 'hacked');
});

test('language profiles cover the full v0.24 language set', () => {
  const ids = PB.languageProfiles().map((p) => p.id);
  for (const id of ['javascript', 'python', 'go', 'rust', 'cpp', 'csharp', 'java', 'php', 'ruby', 'sql', 'shell']) {
    assert.ok(ids.includes(id), 'missing profile: ' + id);
  }
  assert.strictEqual(PB.detectLanguageProfiles(['pom.xml', 'src/Main.java'])[0].id, 'java');
  assert.strictEqual(PB.detectLanguageProfiles(['composer.json', 'index.php'])[0].id, 'php');
  assert.strictEqual(PB.detectLanguageProfiles(['Gemfile', 'app.rb'])[0].id, 'ruby');
  assert.strictEqual(PB.detectLanguageProfiles(['schema.sql'])[0].id, 'sql');
});

test('profiles expose a runnable runtime for version checks', () => {
  const byId = Object.fromEntries(PB.languageProfiles().map((p) => [p.id, p]));
  assert.strictEqual(byId.javascript.runtime, 'npm');
  assert.strictEqual(byId.python.runtime, 'python');
  assert.strictEqual(byId.go.runtime, 'go');
  assert.strictEqual(byId.rust.runtime, 'rustup');
  assert.strictEqual(byId.csharp.runtime, 'dotnet');
  assert.strictEqual(byId.php.runtime, 'composer');
  assert.strictEqual(byId.ruby.runtime, 'gem');
  assert.strictEqual(byId.java.runtime, 'java');
  assert.strictEqual(PB.profileForLanguage('Main.java').runtime, 'java');
});

test('format-on-save profile settings are persisted safely', () => {
  const defaults = PB.defaultState().settings;
  assert.strictEqual(defaults.profileFormatOnSave, false);
  assert.ok(defaults.profileFormatOnSaveIds.includes('javascript'));

  const state = PB.sanitizeState({
    settings: { profileFormatOnSave: true, profileFormatOnSaveIds: 'javascript, go' }
  });
  assert.strictEqual(state.settings.profileFormatOnSave, true);
  assert.strictEqual(state.settings.profileFormatOnSaveIds, 'javascript, go');
});

test('profiles without a safe in-place formatter have none', () => {
  const byId = Object.fromEntries(PB.languageProfiles().map((p) => [p.id, p]));
  assert.strictEqual(byId.sql.formatter, null);
  assert.strictEqual(byId.csharp.formatter, null);
  assert.strictEqual(byId.javascript.formatter.command, 'npx');
  assert.ok(byId.javascript.formatter.args.includes('--write'));
  assert.strictEqual(byId.rust.formatter.command, 'rustfmt');
});

test('keybinding chords are canonicalised from strings and keyboard events', () => {
  assert.strictEqual(PB.normalizeKeyBinding('cmd+shift+p'), 'Ctrl+Shift+P');
  assert.strictEqual(PB.normalizeKeyBinding('CTRL + alt + O'), 'Ctrl+Alt+O');
  assert.strictEqual(PB.normalizeKeyBinding('arrowleft+alt'), 'Alt+←');
  assert.strictEqual(PB.normalizeKeyBinding('none'), '');
  assert.strictEqual(PB.keyFromEvent({ key: 'p', ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+P');
  assert.strictEqual(PB.keyFromEvent({ key: 'ArrowLeft', altKey: true }), 'Alt+←');
  assert.strictEqual(PB.findKeyBinding(PB.defaultKeyBindings(), 'Ctrl+Alt+P').id, 'workbench.switchWorkspace');
});

test('keybinding overrides replace defaults and unassign with an empty chord', () => {
  const bindings = PB.effectiveKeybindings({ 'file.save': 'ctrl+alt+y', 'file.close': '' });
  assert.strictEqual(PB.findKeyBinding(bindings, 'Ctrl+Alt+Y').id, 'file.save');
  assert.strictEqual(PB.findKeyBinding(bindings, 'Ctrl+S'), null);
  assert.strictEqual(PB.findKeyBinding(bindings, 'Ctrl+W'), null);
  assert.strictEqual(PB.findKeyBinding(PB.defaultKeyBindings(), 'Ctrl+Shift+=').id, 'view.zoomIn');
});

test('keybinding conflicts detect duplicate chords', () => {
  const conflicts = PB.keybindingConflicts(PB.effectiveKeybindings({ 'palette.files': 'Ctrl+Shift+P' }));
  assert.strictEqual(conflicts.length, 1);
  assert.strictEqual(conflicts[0].key, 'Ctrl+Shift+P');
  assert.ok(conflicts[0].ids.includes('palette.files'));
  assert.ok(conflicts[0].ids.includes('palette.commands'));
});

test('keybinding JSON round-trips and rejects unknown or conflicting ids', () => {
  const json = PB.exportKeybindings(PB.effectiveKeybindings({ 'file.save': 'Ctrl+Alt+Y' }));
  const parsed = PB.parseKeybindingsJson(json);
  assert.strictEqual(parsed.ok, true);
  assert.strictEqual(parsed.overrides['file.save'], 'Ctrl+Alt+Y');
  assert.strictEqual(PB.findKeyBinding(parsed.bindings, 'Ctrl+Alt+Y').id, 'file.save');

  assert.strictEqual(PB.parseKeybindingsJson('{ bad json').ok, false);
  assert.match(PB.parseKeybindingsJson('{"not.a.command":"Ctrl+K"}').error, /Unknown command id/);
  const conflict = PB.parseKeybindingsJson('{"bindings":[{"id":"file.save","key":"Ctrl+Shift+P"}]}');
  assert.strictEqual(conflict.ok, false);
  assert.match(conflict.error, /Conflicting chord/);
});

test('persisted keybinding overrides are sanitised to known commands', () => {
  assert.deepEqual(PB.defaultState().settings.keybindings, {});
  const state = PB.sanitizeState({
    settings: {
      keybindings: {
        'file.save': 'CMD+ALT+Y',
        'not.a.command': 'Ctrl+Z',
        'palette.files': 'Ctrl+Shift+P'
      }
    }
  });
  assert.strictEqual(state.settings.keybindings['file.save'], 'Ctrl+Alt+Y');
  assert.strictEqual(state.settings.keybindings['palette.files'], 'Ctrl+Shift+P');
  assert.ok(!Object.prototype.hasOwnProperty.call(state.settings.keybindings, 'not.a.command'));
});

test('settings start with safe built-in profiles', () => {
  const settings = PB.defaultSettings();
  assert.strictEqual(settings.activeProfileId, 'default');
  assert.deepEqual(Object.keys(settings.profiles).sort(), ['default', 'education', 'personal', 'work']);
  assert.strictEqual(settings.profiles.work.theme, 'dark');
  assert.ok(!Object.prototype.hasOwnProperty.call(settings.profiles.work, 'profiles'));
  assert.strictEqual(PB.settingsProfileLabel('my-team'), 'My Team');
  assert.strictEqual(PB.isBuiltinSettingsProfile('work'), true);
  assert.strictEqual(PB.isBuiltinSettingsProfile('my-team'), false);
});

test('settings profiles are sanitised without recursive snapshots', () => {
  const state = PB.sanitizeState({
    settings: {
      theme: 'light',
      activeProfileId: 'work',
      profiles: {
        work: { theme: 'dark', fontSize: 16 },
        'bad id!': { fontSize: 18 },
        personal: { keybindings: { 'file.save': 'Ctrl+Alt+Y' } }
      }
    }
  });
  assert.strictEqual(state.settings.theme, 'light');
  assert.strictEqual(state.settings.activeProfileId, 'work');
  assert.strictEqual(state.settings.profiles.work.fontSize, 16);
  assert.strictEqual(state.settings.profiles['bad-id'].fontSize, 18);
  assert.strictEqual(state.settings.profiles.personal.keybindings['file.save'], 'Ctrl+Alt+Y');
  assert.strictEqual(state.settings.profiles.default.fontSize, 14);
  assert.ok(!Object.prototype.hasOwnProperty.call(state.settings.profiles.work, 'profiles'));
});

test('profile snapshots contain settings values only', () => {
  const settings = PB.defaultSettings();
  settings.fontSize = 20;
  const snapshot = PB.snapshotSettings(settings);
  assert.strictEqual(snapshot.fontSize, 20);
  assert.ok(!Object.prototype.hasOwnProperty.call(snapshot, 'profiles'));
  assert.ok(!Object.prototype.hasOwnProperty.call(snapshot, 'activeProfileId'));

  settings.profiles.default = snapshot;
  const state = PB.sanitizeState({ settings });
  assert.strictEqual(state.settings.profiles.default.fontSize, 20);
  assert.ok(!Object.prototype.hasOwnProperty.call(state.settings.profiles.default, 'profiles'));
});

test('theme registry exposes named themes without leaking mutable data', () => {
  const list = PB.themes();
  assert.deepEqual(list.map((t) => t.id), [
    'peabox-dark', 'peabox-light', 'peabox-solarized-dark', 'peabox-high-contrast'
  ]);
  assert.strictEqual(PB.themeById('peabox-high-contrast').label, 'High Contrast');
  assert.strictEqual(PB.sanitizeThemeId('../../etc/passwd'), '');
  list[0].label = 'Mutated';
  list[0].swatches.push('#ffffff');
  assert.equal(PB.themeById('peabox-dark').label, 'PeaBox Dark');
  assert.equal(PB.themeById('peabox-dark').swatches.length, 3);
});

test('theme settings are sanitized and migrate legacy light settings', () => {
  assert.equal(PB.defaultSettings().monacoTheme, 'peabox-dark');
  const custom = PB.sanitizeSettings({ theme: 'dark', monacoTheme: 'peabox-solarized-dark' });
  assert.equal(custom.monacoTheme, 'peabox-solarized-dark');
  const hostile = PB.sanitizeSettings({ theme: 'dark', monacoTheme: 'file:///etc/passwd' });
  assert.equal(hostile.monacoTheme, 'peabox-dark');
  const legacy = PB.sanitizeSettings({ theme: 'light' });
  assert.equal(legacy.monacoTheme, 'peabox-light');
});

test('settings bundles round-trip without exporting provider keys', () => {
  const state = PB.defaultState();
  state.settings.fontSize = 18;
  state.settings.monacoTheme = 'peabox-solarized-dark';
  state.settings.profiles.personal.fontSize = 20;
  state.settings.ai.keys.openai = 'super-secret';
  const json = PB.exportSettingsBundle(state);
  assert.ok(!json.includes('super-secret'));

  const parsed = PB.parseSettingsBundle(json);
  assert.strictEqual(parsed.ok, true);
  assert.strictEqual(parsed.settings.fontSize, 18);
  assert.strictEqual(parsed.settings.monacoTheme, 'peabox-solarized-dark');
  assert.strictEqual(parsed.settings.activeProfileId, 'default');
  assert.strictEqual(parsed.settings.profiles.personal.fontSize, 20);
  assert.deepEqual(parsed.settings.ai.keys, {});
  assert.strictEqual(PB.parseSettingsBundle('{ bad json').ok, false);
  assert.match(PB.parseSettingsBundle('{"app":"Other","settings":{}}').error, /not a PeaBox settings file/);
});

test('settings sync configuration is sanitized and excluded from portable bundles', () => {
  const base = PB.defaultSettingsSync();
  assert.deepEqual(base, { enabled: false, repo: '', file: 'peabox-settings.json', branch: '', lastSyncAt: null });

  const clean = PB.sanitizeSettingsSync({
    enabled: true,
    repo: 'D:\\sync-repo',
    file: 'custom.json',
    branch: 'feature/settings-sync',
    lastSyncAt: '2026-11-27T00:00:00.000Z'
  });
  assert.deepEqual(clean, {
    enabled: true,
    repo: 'D:\\sync-repo',
    file: 'custom.json',
    branch: 'feature/settings-sync',
    lastSyncAt: '2026-11-27T00:00:00.000Z'
  });

  const hostile = PB.sanitizeSettingsSync({
    enabled: true,
    file: '../secrets.json',
    branch: 'bad branch',
    lastSyncAt: 'not-a-date'
  });
  assert.equal(hostile.enabled, false);
  assert.equal(hostile.file, 'peabox-settings.json');
  assert.equal(hostile.branch, '');
  assert.equal(hostile.lastSyncAt, null);

  const state = PB.defaultState();
  state.settings.sync = clean;
  state.settings.profiles.work.fontSize = 19;
  const bundle = PB.exportSettingsBundle(state);
  assert.ok(!bundle.includes('D:\\\\sync-repo'));
  assert.ok(!bundle.includes('"sync"'));
  assert.ok(bundle.includes('"fontSize": 19'));

  const restored = PB.parseSettingsBundle(bundle);
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.settings.sync, base);
  assert.equal(restored.settings.profiles.work.fontSize, 19);
});

test('signing status reports readiness without exposing credential values', () => {
  assert.deepEqual(signing.signingStatus({}), { windows: false, mac: false, linux: false });
  const ready = signing.signingStatus({
    WIN_CSC_LINK: 'pfx-secret',
    WIN_CSC_KEY_PASSWORD: 'password-secret',
    CSC_LINK: 'p12-secret',
    CSC_KEY_PASSWORD: 'password-secret',
    APPLE_API_KEY: 'api-key-secret',
    APPLE_API_KEY_ID: 'key-id',
    APPLE_API_ISSUER: 'issuer-id',
    PB_LINUX_SIGNING_KEY: 'GPG-FINGERPRINT'
  });
  assert.deepEqual(ready, { windows: true, mac: true, linux: true });
  const text = signing.formatStatus(ready);
  assert.ok(text.includes('Windows Authenticode: ready'));
  assert.ok(text.includes('macOS notarization:   ready'));
  assert.ok(text.includes('Linux GPG signatures: ready'));
  assert.ok(!text.includes('pfx-secret'));
  assert.ok(!text.includes('p12-secret'));
  assert.ok(!text.includes('password-secret'));
  assert.ok(!text.includes('GPG-FINGERPRINT'));
});

test('settings sync IPC module keeps the six-channel contract and repo authorization', async () => {
  const handlers = new Map();
  const dialog = {
    showOpenDialog: async () => ({ canceled: false, filePaths: ['C:\\sync-repo'] }),
    showSaveDialog: async () => ({ canceled: true })
  };
  const registered = settingsSyncModule.registerSettingsSyncIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    dialog,
    app: {},
    fs: { readFileSync: () => { throw new Error('missing'); }, mkdirSync: () => {} },
    path,
    PB,
    writeFileAtomic: { sync: () => {} },
    getWindow: () => null,
    userDir: () => 'C:\\peabox-data',
    normKey: (p) => String(p).toLowerCase(),
    real: (p) => p,
    isDir: () => true,
    isFile: () => true,
    isInside: () => true,
    addAllowed: () => {},
    git: async () => ({ ok: false, text: 'not a repository' }),
    readState: () => PB.defaultState()
  });

  assert.deepEqual([...handlers.keys()], [...settingsSyncModule.SETTINGS_CHANNELS]);
  assert.deepEqual(registered.channels, [...settingsSyncModule.SETTINGS_CHANNELS]);
  await assert.rejects(handlers.get('settings:gitChooseRepo')(), /not a Git repository/);
  await assert.rejects(
    handlers.get('settings:gitStatus')({}, { repo: '', file: 'settings.json' }),
    /Choose a Git repository/
  );
  await assert.rejects(
    handlers.get('settings:gitStatus')({}, { repo: 'C:\\sync-repo', file: 'settings.json' }),
    /no longer authorized/
  );
});

test('team policy parses, sanitizes and gates kits without network state', () => {
  assert.equal(PB.teamPolicyFile(), '.peabox/team-policy.json');
  assert.equal(PB.MAX_TEAM_POLICY_BYTES, 64 * 1024);
  assert.deepEqual(PB.defaultTeamPolicy(), {
    schema: 1, name: '', kitAllowlist: [], kitDenylist: [], roles: [], actionAllowlist: [], actionDenylist: []
  });

  const parsed = PB.parseTeamPolicy(JSON.stringify({
    schema: 1,
    name: 'Lab Policy',
    kitAllowlist: ['PEABOX.WEB', 'bad name', 'peabox.web'],
    kitDenylist: ['peabox.python', 'peabox.python']
  }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.policy.name, 'Lab Policy');
  assert.deepEqual(parsed.policy.kitAllowlist, ['peabox.web']);
  assert.deepEqual(parsed.policy.kitDenylist, ['peabox.python']);
  assert.ok(parsed.violations.some((item) => /Invalid kitAllowlist/.test(item)));
  assert.ok(parsed.violations.some((item) => /Duplicate kitDenylist/.test(item)));

  assert.equal(PB.teamPolicyAllowsKit(parsed.policy, 'peabox.web'), true);
  assert.equal(PB.teamPolicyAllowsKit(parsed.policy, 'PEABOX.PYTHON'), false);
  assert.equal(PB.teamPolicyAllowsKit(parsed.policy, 'peabox.go'), false);
  assert.equal(PB.teamPolicyAllowsKit(null, 'peabox.go'), true);
  assert.equal(PB.teamPolicyAllowsKit(parsed.policy, '../../etc/passwd'), false);

  assert.equal(PB.parseTeamPolicy('{"schema":2}').ok, false);
  assert.equal(PB.parseTeamPolicy('{').ok, false);
  assert.equal(PB.parseTeamPolicy('x'.repeat(64 * 1024 + 1)).ok, false);
  assert.equal(PB.sanitizeTeamPolicy({ schema: 2 }), null);
  const serialized = PB.serializeTeamPolicy(parsed.policy);
  assert.equal(PB.parseTeamPolicy(serialized).ok, true);
  assert.match(serialized, /"schema": 1/);
});

test('team policy IPC module confines reads to the authorized workspace', async () => {
  const root = path.join('C:' + path.sep, 'workspace');
  const target = path.join(root, '.peabox', 'team-policy.json');
  const valid = JSON.stringify({
    schema: 1, name: 'Local Lab', kitAllowlist: [], kitDenylist: ['peabox.rust']
  });
  const files = new Map([[target, valid]]);
  const handlers = new Map();
  const registered = teamPolicyModule.registerTeamPolicyIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    fs: {
      existsSync: (file) => files.has(String(file)),
      statSync: (file) => ({ isFile: () => true, size: Buffer.byteLength(files.get(String(file)) || '', 'utf8') }),
      readFileSync: (file) => files.get(String(file))
    },
    path,
    PB,
    assertWorkspaceDir: (dir) => {
      if (dir !== root) throw new Error('Working folder is outside the open workspace.');
      return dir;
    },
    isInside: (parent, child) => String(child).startsWith(String(parent))
  });

  assert.deepEqual([...handlers.keys()], [...teamPolicyModule.POLICY_CHANNELS]);
  assert.deepEqual(registered.channels, [...teamPolicyModule.POLICY_CHANNELS]);

  files.delete(target);
  const missing = await handlers.get('policy:load')({}, { root });
  assert.equal(missing.configured, false);
  assert.equal(missing.policy, null);
  files.set(target, valid);

  const loaded = await handlers.get('policy:load')({}, { root });
  assert.equal(loaded.configured, true);
  assert.equal(loaded.policy.name, 'Local Lab');
  assert.deepEqual(loaded.policy.kitDenylist, ['peabox.rust']);
  assert.equal(loaded.violations.length, 0);

  files.set(target, '{bad json');
  const invalid = await handlers.get('policy:load')({}, { root });
  assert.equal(invalid.configured, true);
  assert.equal(invalid.policy, null);
  assert.match(invalid.error, /valid JSON/);

  assert.throws(
    () => handlers.get('policy:load')({}, { root: path.join(root, '..', 'other') }),
    /outside the open workspace/
  );
});

test('remote workspace descriptors parse, gate and confine reads offline', async () => {
  assert.equal(PB.remoteWorkspaceFile(), '.peabox/remotes.json');
  assert.equal(PB.REMOTE_WORKSPACE_LIMIT_BYTES, 64 * 1024);
  assert.deepEqual(PB.defaultRemoteWorkspace(), { schemas: 1, remotes: [] });

  const validText = JSON.stringify({
    schemas: 1,
    name: 'Remote Workspaces',
    remotes: [
      { id: 'dev-ssh', type: 'ssh', host: 'user@dev.example', port: 22 },
      { id: 'local-docker', type: 'docker', host: 'peabox-devcontainer', port: 22 }
    ]
  });
  const valid = PB.parseRemoteWorkspace(validText);
  assert.equal(valid.ok, true);
  assert.equal(valid.policy.name, 'Remote Workspaces');
  assert.deepEqual(valid.policy.remotes.length, 2);

  const badType = PB.parseRemoteWorkspace(JSON.stringify({ schemas: 1, remotes: [{ id: 'bad', type: 'carrier-pigeon', host: 'x' }] }));
  assert.equal(badType.ok, true);
  assert.ok(badType.violations.length > 0);

  assert.equal(PB.parseRemoteWorkspace('{bad json').ok, false);
  assert.equal(PB.parseRemoteWorkspace('x'.repeat(64 * 1024 + 1)).ok, false);
  assert.equal(PB.remoteWorkspaceValidDescriptor('user@host', 'ssh', 22), true);
  assert.equal(PB.remoteWorkspaceValidDescriptor('user@host', 'ssh', 99999), false);

  const root = path.join('C:' + path.sep, 'workspace');
  const files = new Map();
  const handlers = new Map();
  const registeredRemote = remoteModule.registerRemoteIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    fs: {
      existsSync: (file) => files.has(String(file)),
      statSync: (file) => ({ isFile: () => true, size: Buffer.byteLength(files.get(String(file)) || '', 'utf8') }),
      readFileSync: (file) => files.get(String(file))
    },
    path,
    PB,
    assertWorkspaceDir: (dir) => {
      if (dir !== root) throw new Error('Working folder is outside the open workspace.');
      return dir;
    },
    isInside: (parent, child) => String(child).startsWith(String(parent))
  });

  assert.deepEqual([...handlers.keys()], [...remoteModule.REMOTE_CHANNELS]);
  assert.deepEqual(registeredRemote.channels, [...remoteModule.REMOTE_CHANNELS]);

  const missingRemote = await handlers.get('remote:list')({}, { root });
  assert.equal(missingRemote.configured, false);
  assert.equal(missingRemote.policy, null);

  files.set(path.join(root, '.peabox', 'remotes.json'), validText);
  const loadedRemote = await handlers.get('remote:list')({}, { root });
  assert.equal(loadedRemote.configured, true);
  assert.deepEqual(loadedRemote.remotes.length, 2);
  assert.deepEqual(loadedRemote.remotes[0].id, 'dev-ssh');
  assert.deepEqual(loadedRemote.remotes[1].id, 'local-docker');

  files.set(path.join(root, '.peabox', 'remotes.json'), '{bad json');
  const invalidRemote = await handlers.get('remote:list')({}, { root });
  assert.equal(invalidRemote.configured, true);
  assert.equal(invalidRemote.policy, null);
  assert.equal(invalidRemote.error, 'Remote workspace is not valid JSON.');

  assert.throws(
    () => handlers.get('remote:list')({}, { root: path.join(root, '..', 'other') }),
    /outside the open workspace/
  );
});

test('Phase 2 helpers frame MCP messages, diff files, parse skills and price requests', () => {
  assert.equal(PB.encodeMcpMessage({ jsonrpc: '2.0', id: 1 }), '{"jsonrpc":"2.0","id":1}\n');
  assert.deepEqual(PB.parseMcpMessages('{"id":1}\ndata: {"id":2}\n\n[DONE]'), [{ id: 1 }, { id: 2 }]);
  const diff = PB.unifiedDiff('src/app.js', 'const a = 1;\n', 'const a = 2;\n');
  assert.ok(diff.startsWith('--- a/src/app.js'));
  assert.ok(diff.includes('-const a = 1;'));
  assert.ok(diff.includes('+const a = 2;'));
  const skill = PB.parseSkillFile('---\nname: Review\nid: review\ntools: search.find, git.status\n---\nAlways show a diff.\n');
  assert.equal(skill.id, 'review');
  assert.deepEqual(skill.tools, ['search.find', 'git.status']);
  assert.equal(skill.prompt, 'Always show a diff.');
  const local = PB.estimateCost('ollama', 'qwen2.5-coder:7b', 'a'.repeat(4000));
  assert.equal(local.local, true);
  assert.equal(local.costUsd, 0);
  const paid = PB.estimateCost('openai', 'gpt-4o', 'a'.repeat(4000));
  assert.equal(paid.local, false);
  assert.ok(paid.costUsd > 0);
  const servers = PB.sanitizeMcpServers([
    { id: 'Bad ID!', transport: 'http', url: 'file:///etc/passwd', enabled: true },
    { id: 'local-tool', transport: 'stdio', command: 'tool', args: ['--safe'], enabled: true }
  ]);
  assert.equal(servers.length, 1);
  assert.equal(servers[0].id, 'local-tool');
  assert.deepEqual(servers[0].args, ['--safe']);
  assert.equal(PB.summarizeMcpArgs({ a: 'x'.repeat(3000) }).length, 1200);
});

test('plugin manifests enforce id, semver and permission allowlist', () => {
  const valid = PB.parsePluginManifest(JSON.stringify({
    id: 'Hello World!', version: '1.2.0', permissions: ['commands', 'files.read'],
    main: 'src/hello.js', activationEvents: ['onCommand:hello'],
    contributions: { commands: [{ id: 'hello.run', label: 'Hello' }], views: ['hello'] }
  }));
  assert.equal(valid.ok, true);
  assert.equal(valid.plugin.id, 'hello-world');
  assert.equal(valid.plugin.main, 'src/hello.js');
  assert.deepEqual(valid.plugin.permissions, ['commands', 'files.read']);
  assert.deepEqual(valid.plugin.contributions.commands, [{ id: 'hello.run', label: 'Hello' }]);

  const invalid = PB.parsePluginManifest(JSON.stringify({
    id: 'bad', version: 'not-semver', permissions: ['node.raw']
  }));
  assert.equal(invalid.ok, false);
  assert.match(invalid.error, /version must be semver/);

  const denied = PB.parsePluginManifest(JSON.stringify({
    id: 'bad.permission', version: '1.0.0', permissions: ['node.raw']
  }));
  assert.equal(denied.ok, false);
  assert.match(denied.error, /Unknown plugin permission/);

  const unsafeMain = PB.parsePluginManifest(JSON.stringify({
    id: 'bad.main', version: '1.0.0', main: '../outside.js'
  }));
  assert.equal(unsafeMain.ok, false);
  assert.match(unsafeMain.error, /safe relative \.js path/);

  // apiVersion defaults to 1 and rejects v2-only permissions on v1.
  assert.equal(valid.plugin.apiVersion, 1);
  const v1WithV2Permission = PB.parsePluginManifest(JSON.stringify({
    id: 'bad.v1', version: '1.0.0', apiVersion: 1, permissions: ['network']
  }));
  assert.equal(v1WithV2Permission.ok, false);
  assert.match(v1WithV2Permission.error, /Unknown plugin permission for apiVersion 1/);

  // apiVersion 2 accepts extended permissions and structured command metadata.
  const v2 = PB.parsePluginManifest(JSON.stringify({
    id: 'demo.v2', version: '1.0.0', apiVersion: 2,
    permissions: ['commands', 'network', 'events'],
    main: 'main.js',
    contributions: { commands: [{ id: 'demo.v2.run', label: 'Run', category: 'Tools', icon: 'play' }] }
  }));
  assert.equal(v2.ok, true);
  assert.equal(v2.plugin.apiVersion, 2);
  assert.deepEqual(v2.plugin.permissions, ['commands', 'network', 'events']);
  assert.deepEqual(v2.plugin.contributions.commands, [
    { id: 'demo.v2.run', label: 'Run', category: 'Tools', icon: 'play' }
  ]);

  // Invalid apiVersion values are rejected outright.
  const badApi = PB.parsePluginManifest(JSON.stringify({
    id: 'bad.api', version: '1.0.0', apiVersion: 3
  }));
  assert.equal(badApi.ok, false);
  assert.match(badApi.error, /apiVersion must be 1 or 2/);
});

test('worker bootstrap keeps plugin API permission-gated and declared', () => {
  const script = PB.buildPluginWorkerSource({
    id: 'demo', permissions: ['commands'],
    contributions: { commands: [{ id: 'demo.run' }] }
  }, 'self.custom = 1;');
  assert.match(script, /registerHandler/);
  assert.match(script, /__has\('commands'\)/);
  assert.match(script, /self\.custom = 1;/);
  assert.doesNotMatch(script, /require\(/);
});

test('worker bootstrap exposes v2 event API gated by events permission', () => {
  const script = PB.buildPluginWorkerSource({
    id: 'demo', permissions: ['events'],
    contributions: { commands: [] }
  }, 'self.custom = 1;');
  assert.match(script, /on: function/);
  assert.match(script, /emit: function/);
  assert.match(script, /once: function/);
  assert.match(script, /__pb\.events/);
  assert.match(script, /self\.postMessage\(\{ type: 'event'/);
  assert.doesNotMatch(script, /require\(/);
});

test('plugin host discovers manifests and reads only validated worker source', () => {
  const PH = require('../main/plugin-host');
  const root = path.resolve(__dirname, 'fixture');
  const result = PH.list(root);
  assert.ok(result.plugins.some((p) => p.id === 'demo.hello' && !p.error));
  assert.deepEqual(PH.list(null), { plugins: [] });

  const loaded = PH.source(root, 'demo.hello');
  assert.equal(loaded.ok, true);
  assert.equal(loaded.plugin.id, 'demo.hello');
  assert.equal(loaded.plugin.main, 'hello.js');
  assert.match(loaded.source, /registerHandler\('demo\.hello\.say'/);
  assert.equal(PH.source(root, 'missing.plugin').ok, false);
});

test('plugin registry validates entries and verifies installed worker hashes', () => {
  const PR = require('../main/plugin-registry');
  const root = path.resolve(__dirname, 'fixture');
  const result = PR.inspect(root);
  assert.equal(result.configured, true);
  assert.equal(result.error, '');
  const demo = result.plugins.find((p) => p.id === 'demo.hello');
  assert.equal(demo.installed, true);
  assert.equal(demo.verified, true);
  assert.equal(demo.signatureVerified, false);

  const bad = PB.parsePluginRegistry(JSON.stringify({
    version: 1,
    plugins: [{ id: 'demo.hello', version: '1.0.0', main: 'hello.js', sha256: 'nope' }]
  }));
  assert.equal(bad.ok, false);
  assert.match(bad.error, /SHA-256/);
});

test('registry public key loader honors inline, selected, bundled and missing keys', () => {
  const RK = require('../main/registry-key');
  assert.equal(RK.load({ env: { PB_REGISTRY_PUBLIC_KEY: 'first\\nsecond' } }), 'first\nsecond');

  const selectedPath = path.join(os.tmpdir(), 'peabox-registry-key.pem');
  const reads = [];
  assert.equal(RK.load({
    env: { PB_REGISTRY_PUBLIC_KEY_PATH: selectedPath },
    fs: {
      readFileSync: (file, encoding) => {
        reads.push([file, encoding]);
        return 'selected-key';
      }
    }
  }), 'selected-key');
  assert.deepEqual(reads, [[selectedPath, 'utf8']]);

  assert.equal(RK.load({
    env: {},
    fs: {
      readFileSync: (file) => {
        assert.equal(file, 'bundle/registry-public-key.pem');
        return 'bundled-key';
      }
    },
    path: { join: () => 'bundle/registry-public-key.pem' }
  }), 'bundled-key');

  assert.equal(RK.load({
    env: {},
    fs: { readFileSync: () => { throw new Error('missing key'); } },
    path: { join: () => 'missing.pem' }
  }), '');
});

test('registry signatures verify the exact payload and reject tampering', () => {
  const PR = require('../main/plugin-registry');
  const keys = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  const entry = {
    id: 'sig.demo', version: '1.0.0', main: 'worker.js', sha256: 'a'.repeat(64)
  };
  const payload = PR.signaturePayload(entry);
  assert.equal(payload, 'sig.demo\n1.0.0\nworker.js\n' + 'a'.repeat(64));

  const signature = crypto.sign('sha256', Buffer.from(payload, 'utf8'), keys.privateKey).toString('base64');
  const signed = Object.assign({}, entry, { signature: signature });
  assert.deepEqual(PR.verifySignature(signed, keys.publicKey, crypto), {
    verified: true, signing: 'verified', error: ''
  });

  const tampered = Object.assign({}, signed, { version: '1.0.1' });
  const rejected = PR.verifySignature(tampered, keys.publicKey, crypto);
  assert.equal(rejected.verified, false);
  assert.equal(rejected.signing, 'invalid');
  assert.deepEqual(PR.verifySignature(entry, keys.publicKey, crypto), {
    verified: false, signing: 'unsigned', error: ''
  });
  assert.deepEqual(PR.verifySignature(signed, '', crypto), {
    verified: false, signing: 'no-key', error: ''
  });
});

test('plugin registry inspect reports signature status for installed entries', () => {
  const PR = require('../main/plugin-registry');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'peabox-signatures-'));
  try {
    const pluginDir = path.join(root, '.peabox', 'plugins', 'sig.demo');
    fs.mkdirSync(pluginDir, { recursive: true });
    const source = "registerHandler('sig.demo.run', function () { return 'ok'; });";
    fs.writeFileSync(path.join(pluginDir, 'peabox-plugin.json'), JSON.stringify({
      id: 'sig.demo', version: '1.0.0', name: 'Signed Demo', main: 'worker.js',
      permissions: ['commands'], contributions: {
        commands: [{ id: 'sig.demo.run', label: 'Signed Demo: Run' }]
      }
    }));
    fs.writeFileSync(path.join(pluginDir, 'worker.js'), source);

    const keys = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
    const entry = {
      id: 'sig.demo', version: '1.0.0', main: 'worker.js',
      sha256: crypto.createHash('sha256').update(source, 'utf8').digest('hex')
    };
    const signature = crypto.sign(
      'sha256', Buffer.from(PR.signaturePayload(entry), 'utf8'), keys.privateKey
    ).toString('base64');
    const registryFile = path.join(root, '.peabox', 'registry.json');
    fs.writeFileSync(registryFile, JSON.stringify({
      version: 1, plugins: [Object.assign({}, entry, { signature: signature })]
    }));

    const signed = PR.inspect(root, { publicKey: keys.publicKey });
    assert.equal(signed.signingConfigured, true);
    assert.equal(signed.plugins[0].installed, true);
    assert.equal(signed.plugins[0].verified, true);
    assert.equal(signed.plugins[0].signatureVerified, true);
    assert.equal(signed.plugins[0].signing, 'verified');
    assert.equal(signed.plugins[0].error, '');

    const noKey = PR.inspect(root, { publicKey: '' });
    assert.equal(noKey.signingConfigured, false);
    assert.equal(noKey.plugins[0].signing, 'no-key');
    assert.equal(noKey.plugins[0].signatureVerified, false);

    fs.writeFileSync(registryFile, JSON.stringify({
      version: 1,
      plugins: [Object.assign({}, entry, { signature: Buffer.from('invalid-signature').toString('base64') })]
    }));
    const invalid = PR.inspect(root, { publicKey: keys.publicKey });
    assert.equal(invalid.plugins[0].verified, true);
    assert.equal(invalid.plugins[0].signatureVerified, false);
    assert.equal(invalid.plugins[0].signing, 'invalid');
    assert.match(invalid.plugins[0].error, /signature is invalid/i);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('first-party plugins declare stable commands through the manifest contract', () => {
  const FP = require('../main/first-party-plugins');
  const result = FP.list();
  assert.deepEqual(result.plugins.map((plugin) => plugin.id), [
    'peabox.vim', 'peabox.notes', 'peabox.deploy', 'peabox.ssh', 'peabox.themes'
  ]);

  const expected = {
    'peabox.vim': 'view.vim',
    'peabox.notes': 'notes.open',
    'peabox.deploy': 'deploy.run',
    'peabox.ssh': 'remote.ssh',
    'peabox.themes': 'view.themePicker'
  };
  for (const plugin of result.plugins) {
    const commandId = expected[plugin.id];
    assert.ok(commandId, 'unexpected first-party plugin: ' + plugin.id);
    assert.equal(plugin.firstParty, true);
    assert.equal(plugin.main, '');
    assert.ok(plugin.permissions.includes('commands'));
    assert.deepEqual(plugin.contributions.commands.map((command) => command.id), [commandId]);
    assert.ok(plugin.activationEvents.includes('onCommand:' + commandId));
  }
});

test('kit manifests bound settings, plugin references, snippets and tasks', () => {
  const parsed = PB.parseKitManifest(JSON.stringify({
    schema: 1,
    id: 'fixture.kit',
    version: '1.0.0',
    name: 'Fixture Kit',
    description: 'Local test kit',
    settings: {
      tabSize: 99,
      theme: 'nope',
      keybindings: { 'file.new': 'Ctrl+Q' },
      ai: { enabled: true, keys: { secret: 'ignored' } }
    },
    plugins: ['demo.hello', '../bad'],
    snippets: [{ language: 'Markdown', prefix: 'fixture', body: '- [ ] ${1:task}$0' }],
    tasks: [
      { id: 'fixture.check', label: 'Check', command: 'npm test' },
      { id: 'fixture.bad', label: 'Bad', command: 'npm test\nrm -rf /' }
    ]
  }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.kit.settings.tabSize, 8);
  assert.equal(parsed.kit.settings.theme, 'dark');
  assert.equal(parsed.kit.settings.keybindings, undefined);
  assert.equal(parsed.kit.settings.ai, undefined);
  assert.deepEqual(parsed.kit.plugins, ['demo.hello']);
  assert.deepEqual(parsed.kit.snippets, [
    { language: 'markdown', prefix: 'fixture', body: '- [ ] ${1:task}$0' }
  ]);
  assert.deepEqual(parsed.kit.tasks, [
    { id: 'fixture.check', label: 'Check', command: 'npm test' }
  ]);

  assert.match(PB.parseKitManifest(JSON.stringify({ schema: 2, id: 'fixture.kit', version: '1.0.0' })).error, /schema/);
  assert.match(PB.parseKitManifest(JSON.stringify({ schema: 1, id: '../bad', version: '1.0.0' })).error, /Kit id/);
  assert.match(PB.parseKitManifest(JSON.stringify({ schema: 1, id: 'fixture.kit', version: 'x' })).error, /semver/);
});

test('applying a kit changes only allowlisted sanitized settings', () => {
  const base = PB.defaultSettings();
  base.fontFamily = 'Custom Font';
  const applied = PB.applyKitSettings(base, {
    settings: {
      tabSize: 6, wordWrap: true, theme: 'light', unknown: 'ignored',
      ai: { enabled: true, keys: { secret: 'ignored' } }
    }
  });
  assert.equal(applied.tabSize, 6);
  assert.equal(applied.wordWrap, true);
  assert.equal(applied.theme, 'light');
  assert.equal(applied.monacoTheme, 'peabox-light');
  assert.equal(applied.fontFamily, 'Custom Font');
  assert.equal(applied.unknown, undefined);
  assert.equal(applied.ai.enabled, false);
  assert.deepEqual(applied.ai.keys, {});
  assert.equal(base.tabSize, 2);
  assert.equal(base.theme, 'dark');
});

test('local kit host discovers workspace manifests without executing them', () => {
  const KH = require('../main/kit-host');
  const root = path.resolve(__dirname, 'fixture');
  const result = KH.list(root);
  const local = result.kits.find((kit) => kit.id === 'fixture.local');
  assert.ok(local);
  assert.equal(local.firstParty, false);
  assert.equal(local.settings.tabSize, 4);
  assert.equal(local.settings.theme, 'dark');
  assert.deepEqual(local.plugins, ['demo.hello']);
  assert.deepEqual(local.snippets.map((snippet) => snippet.prefix), ['fixture']);
  assert.deepEqual(local.tasks.map((task) => task.id), ['fixture.check']);
  assert.deepEqual(KH.list(null), { kits: [] });
});

test('first-party kits use the same contract with stable role ids', () => {
  const FK = require('../main/first-party-kits');
  const result = FK.list();
  assert.deepEqual(result.kits.map((kit) => kit.id), [
    'peabox.web', 'peabox.python', 'peabox.go', 'peabox.rust', 'peabox.java',
    'peabox.php', 'peabox.mobile', 'peabox.devops', 'peabox.education'
  ]);
  const allowed = new Set(PB.KIT_SETTING_KEYS);
  for (const kit of result.kits) {
    assert.equal(kit.firstParty, true);
    assert.equal(kit.author, 'PeaBox');
    assert.match(kit.version, /^\d+\.\d+\.\d+$/);
    for (const key of Object.keys(kit.settings)) assert.ok(allowed.has(key), 'unexpected kit setting: ' + key);
    assert.ok(kit.snippets.length >= 1);
    assert.ok(kit.tasks.length >= 1);
    for (const task of kit.tasks) assert.doesNotMatch(task.command, /[\u0000-\u001f\u007f]/);
  }
});

test('curated kit catalog pins reviewed first-party manifests', () => {
  const KC = require('../main/kit-catalog');
  const result = KC.list();
  assert.equal(result.catalog.version, 1);
  assert.equal(result.catalog.kits.length, 9);
  for (const entry of result.catalog.kits) {
    assert.equal(entry.firstParty, true);
    assert.equal(entry.reviewed, true);
    assert.equal(entry.signing, 'maintainer-reviewed');
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
  }
  const first = require('../main/first-party-kits').list().kits[0];
  const canonical = PB.serializeKitManifest(Object.assign({ schema: 1 }, first));
  const expected = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  assert.equal(result.catalog.kits[0].id, first.id);
  assert.equal(result.catalog.kits[0].sha256, expected);
  assert.equal(KC.list({ kits: { kits: [{ id: 'bad', error: 'invalid' }] } }).catalog.kits.length, 0);
});

test('role onboarding state is bounded, skippable and suggestion-only', () => {
  assert.deepEqual(PB.defaultState().kitOnboarding, {
    status: 'unseen', suggestion: '', updatedAt: ''
  });
  const clean = PB.sanitizeKitOnboarding({
    status: 'completed',
    suggestion: 'PEABOX.WEB',
    updatedAt: '2026-11-30T12:00:00Z',
    kitId: 'peabox.python'
  });
  assert.equal(clean.status, 'completed');
  assert.equal(clean.suggestion, 'peabox.web');
  assert.equal(clean.updatedAt, '2026-11-30T12:00:00Z');
  assert.equal(PB.sanitizeKitOnboarding({ status: 'auto-apply', suggestion: 'x' }).status, 'unseen');
  assert.equal(PB.sanitizeKitOnboarding({ suggestion: '../../etc/passwd' }).suggestion, '');

  const roles = PB.kitRoles();
  assert.equal(roles.length, 9);
  assert.equal(new Set(roles.map((role) => role.id)).size, 9);
  assert.deepEqual(PB.suggestKitForRole('python'), roles.find((role) => role.id === 'python'));
  assert.equal(PB.suggestKitForRole('unknown'), null);
  assert.deepEqual(PB.suggestKitForRole('WEB'), roles.find((role) => role.id === 'web'));
  const state = PB.sanitizeState({ kitOnboarding: { status: 'dismissed' } });
  assert.equal(state.kitOnboarding.status, 'dismissed');
});

test('kit quality gate validates manifests, pins and reference projects', () => {
  assert.deepEqual(PB.defaultState().activeKits, {});
  const catalogCheck = kitCli.checkCatalog();
  assert.equal(catalogCheck.ok, true, JSON.stringify(catalogCheck.problems));
  assert.equal(catalogCheck.count, 9);

  const smoke = kitCli.smoke();
  assert.equal(smoke.ok, true, JSON.stringify(smoke.problems));
  assert.equal(smoke.results.length, 9);
  assert.equal(smoke.settingsRestored, true);

  const local = kitCli.validate({ target: path.join(__dirname, 'fixture') });
  assert.equal(local.ok, true, JSON.stringify(local.manifests));
  assert.equal(local.manifests[0].id, 'fixture.local');

  const first = require('../main/first-party-kits').list().kits[0];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'peabox-kit-cli-'));
  const file = path.join(dir, 'peabox-kit.json');
  try {
    fs.writeFileSync(file, PB.serializeKitManifest(first));
    assert.equal(kitCli.validateManifestFile(file, { catalog: true }).ok, true);
    const tampered = JSON.parse(fs.readFileSync(file, 'utf8'));
    tampered.name = 'Tampered By Quality Gate';
    fs.writeFileSync(file, JSON.stringify(tampered));
    const result = kitCli.validateManifestFile(file, { catalog: true });
    assert.equal(result.ok, false);
    assert.match(result.error, /catalog/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('per-kit landing snippets reuse reviewed catalog pins', () => {
  const result = kitLanding.list();
  assert.equal(result.landing.version, 1);
  assert.equal(result.landing.entries.length, 9);
  const slugs = result.landing.entries.map((entry) => entry.slug);
  assert.equal(new Set(slugs).size, 9);
  const pins = require('../main/kit-catalog').list().catalog.kits;
  for (const entry of result.landing.entries) {
    assert.match(entry.seoTitle, /USB Stick/);
    assert.ok(entry.metaDescription.includes('offline'));
    assert.ok(entry.keywords.some((keyword) => /portable/i.test(keyword)));
    assert.ok(entry.contents.snippets.length >= 1);
    assert.ok(entry.contents.tasks.length >= 1);
    const pin = pins.find((item) => item.id === entry.id);
    assert.equal(entry.sha256, pin.sha256);
    assert.equal(entry.reviewed, true);
  }
  assert.equal(kitCli.landing().landing.entries.length, 9);
});

test('kit activation records restore only the captured settings', () => {
  assert.deepEqual(PB.defaultState().activeKits, {});
  const activation = PB.sanitizeKitActivation({
    kitId: 'Fixture.Local',
    version: '1.0.0',
    name: 'Fixture Kit',
    baseline: {
      tabSize: 2, theme: 'dark',
      ai: { enabled: true, keys: { secret: 'ignored' } }
    },
    snippets: [{ language: 'Markdown', prefix: 'fixture', body: '- [ ] ${1:task}$0' }],
    tasks: [{ id: 'fixture.check', label: 'Check', command: 'npm test' }],
    appliedAt: '2026-11-30T12:00:00.000Z'
  });
  assert.equal(activation.kitId, 'fixture.local');
  assert.equal(activation.baseline.tabSize, 2);
  assert.equal(activation.baseline.fontFamily, undefined);
  assert.equal(activation.baseline.ai, undefined);
  assert.deepEqual(activation.snippets, [
    { language: 'markdown', prefix: 'fixture', body: '- [ ] ${1:task}$0' }
  ]);
  assert.deepEqual(activation.tasks, [
    { id: 'fixture.check', label: 'Check', command: 'npm test' }
  ]);

  const current = PB.defaultSettings();
  current.tabSize = 8;
  current.wordWrap = true;
  current.fontFamily = 'Other Font';
  const restored = PB.restoreKitSettings(current, activation);
  assert.equal(restored.tabSize, 2);
  assert.equal(restored.theme, 'dark');
  assert.equal(restored.wordWrap, true);
  assert.equal(restored.fontFamily, 'Other Font');
  assert.equal(PB.restoreKitSettings(current, null).tabSize, 8);

  const state = PB.sanitizeState({
    activeKits: {
      default: activation,
      work: { kitId: '../bad', baseline: {} },
      personal: { kitId: 'peabox.go', baseline: { tabSize: 4 } }
    }
  });
  assert.deepEqual(Object.keys(state.activeKits).sort(), ['default', 'personal']);
  assert.equal(state.activeKits.personal.baseline.tabSize, 4);
  assert.equal(PB.sanitizeKitActivation(null), null);
});

test('kit manifests serialize to a canonical re-parsable export', () => {
  const text = PB.serializeKitManifest({
    id: 'fixture.local',
    version: '1.0.0',
    name: 'Fixture Kit',
    description: 'Exported from the active workspace.',
    settings: {
      tabSize: 99, theme: 'light',
      ai: { enabled: true, keys: { secret: 'ignored' } }
    },
    plugins: ['demo.hello'],
    snippets: [{ language: 'Markdown', prefix: 'fixture', body: '- [ ] ${1:task}$0' }],
    tasks: [{ id: 'fixture.check', label: 'Check', command: 'npm test' }]
  });
  const data = JSON.parse(text);
  assert.equal(data.schema, 1);
  assert.equal(data.settings.tabSize, 8);
  assert.equal(data.settings.monacoTheme, 'peabox-light');
  assert.equal(data.settings.ai, undefined);
  assert.deepEqual(data.snippets, [
    { language: 'markdown', prefix: 'fixture', body: '- [ ] ${1:task}$0' }
  ]);
  assert.equal(PB.parseKitManifest(text).ok, true);
  assert.equal(PB.serializeKitManifest({}), '');
});

test('kit export IPC validates the manifest and writes only a native-dialog path', async () => {
  const KE = require('../main/kit-export');
  const handlers = new Map();
  let written = null;
  const target = path.join(os.tmpdir(), 'peabox-kit-export-test.json');
  const dialog = { showSaveDialog: async () => ({ canceled: false, filePath: target }) };
  const registered = KE.registerKitExportIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    dialog,
    app: { getPath: () => os.tmpdir() },
    path,
    PB,
    writeFileAtomic: { sync: (file, text, options) => { written = { file, text, options }; } },
    getWindow: () => null
  });
  assert.deepEqual(registered.channels, [KE.KIT_EXPORT_CHANNEL]);
  assert.deepEqual([...handlers.keys()], ['kit:exportFile']);

  const result = await handlers.get(KE.KIT_EXPORT_CHANNEL)({}, {
    kit: { schema: 1, id: 'fixture.local', version: '1.0.0', name: 'Fixture Kit', settings: { tabSize: 4 } }
  });
  assert.equal(result, target);
  assert.equal(written.file, target);
  assert.equal(written.options.fsync, true);
  assert.equal(PB.parseKitManifest(written.text).ok, true);

  await assert.rejects(
    handlers.get(KE.KIT_EXPORT_CHANNEL)({}, { kit: {} }),
    /Invalid kit manifest/
  );
  dialog.showSaveDialog = async () => ({ canceled: true });
  assert.equal(await handlers.get(KE.KIT_EXPORT_CHANNEL)({}, {
    kit: { schema: 1, id: 'fixture.local', version: '1.0.0' }
  }), null);
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: target.replace(/\.json$/, '.txt') });
  await assert.rejects(
    handlers.get(KE.KIT_EXPORT_CHANNEL)({}, {
      kit: { schema: 1, id: 'fixture.local', version: '1.0.0' }
    }),
    /\.json file/
  );
});

test('kit install IPC confines native-dialog manifests to the workspace', async () => {
  const KI = require('../main/kit-install');
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'peabox-kit-workspace-'));
  const sourceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'peabox-kit-source-'));
  const source = path.join(sourceDir, 'manifest.json');
  const manifest = {
    schema: 1,
    id: 'fixture.installed',
    version: '1.0.0',
    name: 'Installed Fixture',
    settings: { tabSize: 8, theme: 'light', ai: { enabled: true, keys: { secret: 'ignored' } } },
    snippets: [{ language: 'markdown', prefix: 'installed', body: '- [ ] ${1:task}$0' }],
    tasks: [{ id: 'installed.check', label: 'Check', command: 'npm test' }]
  };
  fs.writeFileSync(source, JSON.stringify(manifest));
  const updatedManifest = Object.assign({}, manifest, { version: '1.1.0' });
  const updatedHash = crypto.createHash('sha256')
    .update(PB.serializeKitManifest(updatedManifest), 'utf8').digest('hex');

  try {
    let dialogReply = { canceled: false, filePaths: [source] };
    let writeOptions = null;
    const allowed = [];
    const handlers = new Map();
    const registered = KI.registerKitInstallIpc({
      ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
      dialog: { showOpenDialog: async () => dialogReply },
      app: { getPath: () => sourceDir },
      fs,
      path,
      PB,
      crypto,
      writeFileAtomic: {
        sync: (file, text, options) => {
          writeOptions = options;
          fs.writeFileSync(file, text, { encoding: 'utf8' });
        }
      },
      getWindow: () => null,
      assertWorkspaceDir: (dir) => {
        if (dir !== workspace) throw new Error('Outside workspace.');
        return path.resolve(dir);
      },
      isInside: (root, target) => {
        const r = path.resolve(root).toLowerCase();
        const t = path.resolve(target).toLowerCase();
        return t === r || t.startsWith(r + path.sep);
      },
      addAllowed: (file) => allowed.push(file),
      kitsDir: '.peabox/kits',
      manifestName: 'peabox-kit.json'
    });
    assert.deepEqual(registered.channels, [KI.KIT_INSTALL_CHANNEL]);
    assert.deepEqual([...handlers.keys()], ['kit:installFile']);
    const handler = handlers.get(KI.KIT_INSTALL_CHANNEL);

    const outside = await handler({}, { root: sourceDir });
    assert.equal(outside.ok, false);
    assert.match(outside.error, /Outside workspace/);

    const target = path.join(workspace, '.peabox/kits', 'fixture.installed', 'peabox-kit.json');
    const installed = await handler({}, { root: workspace });
    assert.equal(installed.ok, true);
    assert.equal(installed.updated, false);
    assert.equal(installed.kit.id, 'fixture.installed');
    assert.equal(installed.path, target);
    assert.ok(allowed.includes(target));
    assert.equal(writeOptions.fsync, true);
    const firstWrite = fs.readFileSync(target, 'utf8');
    assert.equal(PB.parseKitManifest(firstWrite).ok, true);
    assert.equal(JSON.parse(firstWrite).settings.tabSize, 8);
    assert.equal(JSON.parse(firstWrite).settings.ai, undefined);

    fs.writeFileSync(source, JSON.stringify(updatedManifest));
    const updated = await handler({}, {
      root: workspace, expectedId: 'fixture.installed', expectedSha256: updatedHash
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.updated, true);
    assert.equal(JSON.parse(fs.readFileSync(target, 'utf8')).version, '1.1.0');

    const mismatch = await handler({}, { root: workspace, expectedId: 'other.kit' });
    assert.equal(mismatch.ok, false);
    assert.match(mismatch.error, /different kit/);
    assert.equal(JSON.parse(fs.readFileSync(target, 'utf8')).version, '1.1.0');

    const badHash = await handler({}, {
      root: workspace, expectedId: 'fixture.installed', expectedSha256: '0'.repeat(64)
    });
    assert.equal(badHash.ok, false);
    assert.match(badHash.error, /hash/i);
    assert.equal(JSON.parse(fs.readFileSync(target, 'utf8')).version, '1.1.0');

    const badFormat = await handler({}, { root: workspace, expectedSha256: 'abc' });
    assert.equal(badFormat.ok, false);
    assert.match(badFormat.error, /Invalid catalog hash/);

    fs.writeFileSync(source, JSON.stringify({ schema: 1, id: 'fixture.installed' }));
    const invalid = await handler({}, { root: workspace });
    assert.equal(invalid.ok, false);
    assert.match(invalid.error, /semver/);
    assert.equal(JSON.parse(fs.readFileSync(target, 'utf8')).version, '1.1.0');

    dialogReply = { canceled: true };
    assert.deepEqual(await handler({}, { root: workspace }), { ok: false, canceled: true });
  } finally {
    try { fs.rmSync(workspace, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(sourceDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
});

test('plugin CLI scaffolds and validates a worker plugin', () => {
  const cli = path.resolve(__dirname, '..', 'tools', 'plugin-cli.js');
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'peabox-cli-'));
  try {
    const created = JSON.parse(execFileSync(process.execPath, [cli, 'init', target, 'cli.demo'], { encoding: 'utf8' }));
    assert.equal(created.ok, true);
    assert.equal(created.id, 'cli.demo');
    assert.ok(fs.existsSync(path.join(target, '.peabox', 'plugins', 'cli.demo', 'peabox-plugin.json')));

    const checked = JSON.parse(execFileSync(process.execPath, [cli, 'validate', target, 'cli.demo'], { encoding: 'utf8' }));
    assert.equal(checked.ok, true);
    assert.match(checked.sha256, /^[a-f0-9]{64}$/);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('release channel metadata keeps auto-update opt-in and feed explicit', () => {
  const RC = require('../main/release-channel');
  assert.equal(RC.channelForVersion('0.34.0'), 'stable');
  assert.equal(RC.channelForVersion('0.35.0-beta.1'), 'beta');
  assert.equal(RC.channelForVersion('garbage'), 'stable');

  const off = RC.info('0.34.0', {}, 'win32', 'x64');
  assert.equal(off.channel, 'stable');
  assert.equal(off.autoUpdate, false);
  assert.equal(off.configured, false);
  assert.equal(off.feed, '');

  const on = RC.info('0.35.0-rc.2', {
    PB_AUTO_UPDATE: '1', PB_UPDATE_FEED: ' https://example.test/update '
  }, 'darwin', 'arm64');
  assert.equal(on.channel, 'rc');
  assert.equal(on.autoUpdate, true);
  assert.equal(on.configured, true);
  assert.equal(on.feed, 'https://example.test/update');
});

test('terminal guidance gives platform-specific recovery steps and keeps detail bounded', () => {
  assert.match(PB.terminalGuidance('win32', 'boom'), /Visual Studio Build Tools/);
  assert.match(PB.terminalGuidance('darwin'), /xcode-select --install/);
  assert.match(PB.terminalGuidance('linux'), /build-essential/);
  assert.match(PB.terminalGuidance('freebsd'), /native build toolchain/);
  const detail = 'x'.repeat(500);
  const text = PB.terminalGuidance('linux', detail);
  assert.ok(text.includes('x'.repeat(300)));
  assert.ok(!text.includes('x'.repeat(301)));
  assert.match(text, /npx electron-builder install-app-deps/);
});

test('translator interpolates values, falls back to English and rejects unknown locales', () => {
  const tr = PB.createTranslator({
    en: { greeting: 'Hello {{ name }}', ready: 'Ready' },
    fr: { greeting: 'Bonjour {{ name }}' }
  }, 'fr-FR');
  assert.equal(tr.locale(), 'fr');
  assert.equal(tr.t('greeting', 'Hi {{ name }}', { name: 'PeaBox' }), 'Bonjour PeaBox');
  assert.equal(tr.t('ready', 'Fallback'), 'Ready');
  assert.equal(tr.t('missing', 'Fallback'), 'Fallback');
  assert.equal(tr.setLocale('de-DE'), 'en');
  assert.equal(tr.t('greeting', 'Hi {{ name }}', { name: 'PeaBox' }), 'Hello PeaBox');
  assert.deepEqual(tr.available(), ['en', 'fr']);
});

test('portable data directory resolves Windows, macOS, Linux and read-only fallback inputs', () => {
  const windows = PB.portableDataDir({
    env: { PORTABLE_EXECUTABLE_DIR: 'C:\\USB\\PeaBox' },
    execPath: 'C:\\USB\\PeaBox\\PeaBox IDE.exe',
    platform: 'win32'
  });
  assert.equal(windows.active, true);
  assert.equal(windows.dir, 'C:\\USB\\PeaBox\\PeaBox-IDE-Data');
  assert.equal(windows.reason, 'PORTABLE_EXECUTABLE_DIR');

  const explicit = PB.portableDataDir({
    env: { PB_PORTABLE_DIR: '/media/usb/peabox-data' }, platform: 'linux'
  });
  assert.equal(explicit.active, true);
  assert.equal(explicit.dir, '/media/usb/peabox-data');

  const mac = PB.portableDataDir({
    env: { PB_PORTABLE: '1' },
    execPath: '/Volumes/USB/PeaBox IDE.app/Contents/MacOS/PeaBox IDE',
    platform: 'darwin'
  });
  assert.equal(mac.active, true);
  assert.equal(mac.base, '/Volumes/USB');
  assert.equal(mac.dir, '/Volumes/USB/PeaBox-IDE-Data');
  assert.ok(mac.bases.includes('/Volumes/USB/PeaBox IDE.app'));
  assert.equal(mac.reason, 'PB_PORTABLE');

  const marker = PB.portableDataDir({
    env: {}, execPath: '/opt/peabox/PeaBox', platform: 'linux', marker: true
  });
  assert.equal(marker.active, true);
  assert.equal(marker.dir, '/opt/peabox/PeaBox-IDE-Data');
  assert.equal(marker.reason, 'marker');

  const installed = PB.portableDataDir({
    env: {}, execPath: '/Applications/PeaBox.app/Contents/MacOS/PeaBox', platform: 'darwin'
  });
  assert.equal(installed.active, false);
  assert.equal(installed.dir, '');
});

test('MCP client enforces per-call permission and records an audit decision', async () => {
  const handlers = new Map();
  const sent = [];
  const registered = mcpModule.registerMcpIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    fs: { readFileSync: () => { throw new Error('missing'); }, mkdirSync: () => {} },
    fsp: { readdir: async () => [] },
    path, PB, writeFileAtomic: { sync: () => {} },
    userDir: () => 'C:\\peabox-data',
    send: (channel, payload) => sent.push({ channel, payload }),
    registeredRoot: () => path.resolve('root'),
    assertAllowed: (p) => path.resolve(p),
    git: async () => ({ ok: true, text: '' }),
    spawn: () => { throw new Error('not used'); },
    httpSend: async () => ({ status: 200, text: '' })
  });
  assert.deepEqual([...handlers.keys()], [...mcpModule.MCP_CHANNELS]);
  assert.deepEqual(registered.channels, [...mcpModule.MCP_CHANNELS]);
  const servers = await handlers.get('mcp:listServers')();
  assert.deepEqual(servers.servers.map((s) => s.id), ['workspace', 'search', 'git', 'docs']);
  const tools = await handlers.get('mcp:listTools')();
  assert.ok(tools.tools.some((t) => t.id === 'workspace.read'));
  const pending = handlers.get('mcp:callTool')({}, {
    server: 'workspace', tool: 'read', args: { path: path.resolve('root', 'a.txt') }
  });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].channel, 'mcp:permission-request');
  await handlers.get('mcp:permission')({}, { id: sent[0].payload.id, decision: 'deny' });
  await assert.rejects(pending, /denied/);
  const audit = await handlers.get('mcp:audit')();
  assert.ok(audit.entries.some((e) => e.kind === 'permission' && e.decision === 'deny'));
});

test('reviewable agent proposes, applies and reverts through atomic writes', async () => {
  const handlers = new Map();
  const writes = [];
  const root = path.resolve('root');
  const target = path.join(root, 'note.txt');
  const files = new Map([[target, 'old\n']]);
  const checkpointFile = path.join('C:\\peabox-data', 'agent-checkpoints.json');
  const fsStub = {
    mkdirSync: () => {},
    readFileSync: (file) => {
      if (file === checkpointFile) throw new Error('missing');
      return files.get(file);
    },
    statSync: (file) => {
      if (!files.has(file)) throw new Error('missing');
      return { isFile: () => true, size: Buffer.byteLength(files.get(file)) };
    }
  };
  agentModule.registerAgentIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    fs: fsStub, fsp: { readdir: async () => [] }, path, PB,
    writeFileAtomic: {
      sync: (file, content) => {
        writes.push(file);
        if (file === checkpointFile) fsStub.readFileSync = () => JSON.parse(content);
        else files.set(file, content);
      }
    },
    userDir: () => 'C:\\peabox-data',
    send: () => {},
    registeredRoot: () => root,
    assertAllowed: (p) => path.resolve(p)
  });
  assert.deepEqual([...handlers.keys()], [...agentModule.AGENT_CHANNELS]);
  const proposal = await handlers.get('agent:propose')({}, {
    root, goal: 'Update note', changes: [{ path: target, after: 'new\n' }]
  });
  assert.equal(proposal.files.length, 1);
  assert.ok(proposal.files[0].diff.includes('+new'));
  await handlers.get('agent:apply')({}, { id: proposal.id });
  assert.equal(files.get(target), 'new\n');
  await handlers.get('agent:revert')({}, { id: proposal.id });
  assert.equal(files.get(target), 'old\n');
  assert.ok(writes.includes(target));
});

test('local context parses skills and cost module enforces the spend cap', async () => {
  const contextHandlers = new Map();
  contextModule.registerContextIpc({
    ipcMain: { handle: (channel, handler) => contextHandlers.set(channel, handler) },
    fs: { existsSync: () => true, statSync: () => ({ isDirectory: () => true }), readFileSync: () => { throw new Error('missing'); }, rmSync: () => {} },
    fsp: { readdir: async () => [{ name: 'review.md', isFile: () => true }] },
    path, crypto: require('node:crypto'), PB, writeFileAtomic: { sync: () => {} },
    userDir: () => 'C:\\peabox-data',
    registeredRoot: () => path.resolve('root'),
    assertAllowed: (p) => path.resolve(p)
  });
  assert.deepEqual([...contextHandlers.keys()], [...contextModule.CONTEXT_CHANNELS]);
  const skillFile = '---\nname: Tester\n---\nRun tests first.\n';
  const previousRead = contextModule;
  assert.ok(previousRead);
  const skills = await contextHandlers.get('context:skills')({}, { root: path.resolve('root') });
  assert.ok(Array.isArray(skills.skills));

  const handlers = new Map();
  let stored = null;
  costModule.registerCostIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    fs: {
      mkdirSync: () => {},
      readFileSync: () => { throw new Error('missing'); },
      writeFileSync: () => {}
    },
    path, PB,
    writeFileAtomic: { sync: (_file, content) => { stored = JSON.parse(content); } },
    userDir: () => 'C:\\peabox-data'
  });
  assert.deepEqual([...handlers.keys()], [...costModule.COST_CHANNELS]);
  const local = await handlers.get('cost:estimate')({}, { provider: 'ollama', model: 'local', text: 'test' });
  assert.equal(local.local, true);
  await handlers.get('cost:setCap')({}, { capUsd: 0.01 });
  await assert.rejects(
    handlers.get('cost:record')({}, { provider: 'openai', model: 'gpt-4o', text: 'a'.repeat(1000000) }),
    /spend cap reached/i
  );
  assert.equal(stored.capUsd, 0.01);
});

test('multimodal module returns a confined image data URL from a native dialog', async () => {
  const handlers = new Map();
  let allowed = '';
  mediaModule.registerMediaIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [path.resolve('shot.png')] }) },
    fs: { statSync: () => ({ isFile: () => true, size: 4 }), readFileSync: () => Buffer.from('png!') },
    path,
    addAllowed: (p) => { allowed = p; },
    getWindow: () => null
  });
  assert.deepEqual([...handlers.keys()], [...mediaModule.MEDIA_CHANNELS]);
  const image = await handlers.get('media:chooseImage')();
  assert.equal(image.mime, 'image/png');
  assert.ok(image.dataUrl.startsWith('data:image/png;base64,'));
  assert.equal(allowed, path.resolve('shot.png'));
});

