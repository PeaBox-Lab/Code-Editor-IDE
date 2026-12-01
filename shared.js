/* PeaBox shared helpers. Loaded as a classic script in the renderer and
   required by the main process and tests (UMD, no dependencies).

   This module provides utility functions for:
   - Path normalization and validation
   - File extension / language detection
   - Git status parsing (porcelain v1 -z and -b)
   - State and session sanitization
   - Formatting utilities (bytes, duration, time)
   - Branch name validation
   - Search and matching algorithms (fuzzy files/commands)
   - Document symbol extraction
   - Dependency-free text transforms and literal replacement

   All functions are pure where possible and have no external dependencies.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PeaBoxShared = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_EXCLUDES = [
    'node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', 'coverage',
    '.venv', 'venv', '__pycache__', '.cache', '.idea', '.vs', 'target', '.turbo'
  ];

  var LANGUAGES = {
    py: 'python', pyw: 'python', js: 'javascript', mjs: 'javascript', cjs: 'javascript',
    jsx: 'javascript', ts: 'typescript', tsx: 'typescript', json: 'json', jsonc: 'json',
    html: 'html', htm: 'html', css: 'css', scss: 'scss', less: 'less', md: 'markdown',
    markdown: 'markdown', go: 'go', rs: 'rust', c: 'c', h: 'cpp', cc: 'cpp', cpp: 'cpp',
    cxx: 'cpp', hpp: 'cpp', cs: 'csharp', java: 'java', kt: 'kotlin', php: 'php',
    rb: 'ruby', sql: 'sql', ps1: 'powershell', psm1: 'powershell', sh: 'shell',
    bash: 'shell', zsh: 'shell', yml: 'yaml', yaml: 'yaml', xml: 'xml', svg: 'xml',
    toml: 'ini', ini: 'ini', conf: 'ini', vue: 'html', svelte: 'html', lua: 'lua',
    swift: 'swift', dart: 'dart', r: 'r', pl: 'perl', bat: 'bat', cmd: 'bat',
    dockerfile: 'dockerfile', makefile: 'makefile', gradle: 'groovy', groovy: 'groovy'
  };

  var BADGES = {
    js: ['JS', 'ext-js'], mjs: ['JS', 'ext-js'], cjs: ['JS', 'ext-js'], jsx: ['JSX', 'ext-js'],
    ts: ['TS', 'ext-ts'], tsx: ['TSX', 'ext-ts'], py: ['PY', 'ext-py'], pyw: ['PY', 'ext-py'],
    go: ['GO', 'ext-go'], rs: ['RS', 'ext-rs'], json: ['{}', 'ext-json'], jsonc: ['{}', 'ext-json'],
    html: ['<>', 'ext-html'], htm: ['<>', 'ext-html'], css: ['CSS', 'ext-css'], scss: ['SCSS', 'ext-css'],
    less: ['LESS', 'ext-css'], md: ['MD', 'ext-md'], markdown: ['MD', 'ext-md'],
    c: ['C', 'ext-c'], h: ['H', 'ext-c'], cpp: ['C++', 'ext-c'], hpp: ['H++', 'ext-c'],
    cs: ['C#', 'ext-cs'], java: ['JAVA', 'ext-java'], kt: ['KT', 'ext-java'], php: ['PHP', 'ext-php'],
    rb: ['RB', 'ext-rb'], sql: ['SQL', 'ext-sql'], ps1: ['PS', 'ext-ps'], sh: ['SH', 'ext-sh'],
    bash: ['SH', 'ext-sh'], yml: ['YML', 'ext-yml'], yaml: ['YML', 'ext-yml'], xml: ['XML', 'ext-xml'],
    svg: ['SVG', 'ext-xml'], toml: ['TML', 'ext-ini'], ini: ['INI', 'ext-ini'], lua: ['LUA', 'ext-lua'],
    swift: ['SW', 'ext-swift'], dart: ['DART', 'ext-dart'], vue: ['VUE', 'ext-vue'], svelte: ['SVELTE', 'ext-vue']
  };

  function str(v) { return v === null || v === undefined ? '' : String(v); }

  function basename(p) {
    var s = str(p).replace(/[\\/]+$/, '');
    var i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
    return i >= 0 ? s.slice(i + 1) : s;
  }

  function dirname(p) {
    var s = str(p).replace(/[\\/]+$/, '');
    var i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
    if (i <= 0) return i === 0 ? s.slice(0, 1) : '';
    return s.slice(0, i);
  }

  function extname(p) {
    var b = basename(p);
    var i = b.lastIndexOf('.');
    return i > 0 ? b.slice(i + 1).toLowerCase() : b.toLowerCase();
  }

  function normalizeLanguage(file) {
    var b = basename(file).toLowerCase();
    if (b === 'dockerfile') return 'dockerfile';
    if (b === 'makefile') return 'makefile';
    return LANGUAGES[extname(file)] || 'plaintext';
  }

  function fileBadge(file) {
    var b = basename(file).toLowerCase();
    if (b === 'dockerfile') return { label: 'DOCKER', cls: 'ext-docker' };
    if (b === 'makefile') return { label: 'MAKE', cls: 'ext-make' };
    if (b.charAt(0) === '.' && b.indexOf('.', 1) < 0) return { label: 'DOT', cls: 'ext-file' };
    var e = extname(file);
    var hit = BADGES[e];
    if (hit) return { label: hit[0], cls: hit[1] };
    return { label: e ? e.slice(0, 3).toUpperCase() : 'FILE', cls: 'ext-file' };
  }

  /* Bundled language profiles. Each profile describes what PeaBox can provide
     immediately (Monaco workers) and which LSP/formatter to offer when the
     developer opts in. Nothing here installs or executes anything by itself. */
  var LANGUAGE_PROFILES = [
    {
      id: 'javascript',
      label: 'JavaScript / TypeScript',
      languages: ['javascript', 'typescript'],
      extensions: ['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs'],
      markers: ['package.json', 'tsconfig.json', 'jsconfig.json'],
      markerSuffixes: ['vite.config.js', 'vite.config.ts'],
      builtin: true,
      runtime: 'npm',
      lsp: {
        command: 'typescript-language-server',
        args: ['--stdio'],
        install: 'npm install --save-dev typescript-language-server typescript'
      },
      formatter: { command: 'npx', args: ['prettier', '--write'] }
    },
    {
      id: 'python',
      label: 'Python',
      languages: ['python'],
      extensions: ['py'],
      markers: ['pyproject.toml', 'requirements.txt', 'setup.py', 'manage.py'],
      markerSuffixes: [],
      builtin: false,
      runtime: 'python',
      lsp: {
        command: 'pyright-langserver',
        args: ['--stdio'],
        install: 'pip install pyright'
      },
      formatter: { command: 'ruff', args: ['format'] }
    },
    {
      id: 'go',
      label: 'Go',
      languages: ['go'],
      extensions: ['go'],
      markers: ['go.mod', 'go.work'],
      markerSuffixes: [],
      builtin: false,
      runtime: 'go',
      lsp: {
        command: 'gopls',
        args: [],
        install: 'go install golang.org/x/tools/gopls@latest'
      },
      formatter: { command: 'gofmt', args: ['-w'] }
    },
    {
      id: 'rust',
      label: 'Rust',
      languages: ['rust'],
      extensions: ['rs'],
      markers: ['cargo.toml'],
      markerSuffixes: [],
      builtin: false,
      runtime: 'rustup',
      lsp: {
        command: 'rust-analyzer',
        args: [],
        install: 'rustup component add rust-analyzer'
      },
      formatter: { command: 'rustfmt', args: [] }
    },
    {
      id: 'cpp',
      label: 'C / C++',
      languages: ['c', 'cpp'],
      extensions: ['c', 'cc', 'cpp', 'cxx', 'h', 'hh', 'hpp', 'hxx'],
      markers: ['cmakelists.txt', 'makefile'],
      markerSuffixes: [],
      builtin: false,
      runtime: 'clangd',
      lsp: {
        command: 'clangd',
        args: [],
        install: 'Install clangd from your package manager'
      },
      formatter: { command: 'clang-format', args: ['-i'] }
    },
    {
      id: 'csharp',
      label: 'C#',
      languages: ['csharp'],
      extensions: ['cs'],
      markers: [],
      markerSuffixes: ['.csproj', '.sln'],
      builtin: false,
      runtime: 'dotnet',
      lsp: {
        command: 'csharp-ls',
        args: [],
        install: 'dotnet tool install --global csharp-ls'
      },
      formatter: null
    },
    {
      id: 'java',
      label: 'Java',
      languages: ['java'],
      extensions: ['java'],
      markers: ['pom.xml', 'build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts'],
      markerSuffixes: [],
      builtin: false,
      runtime: 'java',
      lsp: {
        command: 'jdtls',
        args: [],
        install: 'Install Eclipse JDT Language Server and add jdtls to PATH'
      },
      formatter: { command: 'google-java-format', args: ['--replace'] }
    },
    {
      id: 'php',
      label: 'PHP',
      languages: ['php'],
      extensions: ['php', 'phtml'],
      markers: ['composer.json'],
      markerSuffixes: [],
      builtin: false,
      runtime: 'composer',
      lsp: {
        command: 'intelephense',
        args: ['--stdio'],
        install: 'npm install --global intelephense'
      },
      formatter: { command: 'php-cs-fixer', args: ['fix'] }
    },
    {
      id: 'ruby',
      label: 'Ruby',
      languages: ['ruby'],
      extensions: ['rb', 'rake'],
      markers: ['gemfile', '.ruby-version'],
      markerSuffixes: ['.gemspec'],
      builtin: false,
      runtime: 'gem',
      lsp: {
        command: 'solargraph',
        args: ['stdio'],
        install: 'gem install solargraph'
      },
      formatter: { command: 'rubocop', args: ['-A'] }
    },
    {
      id: 'sql',
      label: 'SQL',
      languages: ['sql'],
      extensions: ['sql'],
      markers: [],
      markerSuffixes: [],
      builtin: false,
      runtime: 'npm',
      lsp: {
        command: 'sql-language-server',
        args: ['up', '--debug'],
        install: 'npm install --global sql-language-server'
      },
      formatter: null
    },
    {
      id: 'shell',
      label: 'Shell / YAML',
      languages: ['shell', 'yaml'],
      extensions: ['sh', 'bash', 'zsh', 'yaml', 'yml'],
      markers: ['dockerfile', 'makefile'],
      markerSuffixes: [],
      builtin: false,
      runtime: 'npm',
      lsp: {
        command: 'yaml-language-server',
        args: ['--stdio'],
        install: 'npm install --global yaml-language-server'
      },
      formatter: { command: 'shfmt', args: ['-w'] }
    }
  ];

  function languageProfiles() {
    return LANGUAGE_PROFILES.map(function (p) {
      return {
        id: p.id,
        label: p.label,
        languages: p.languages.slice(),
        extensions: p.extensions.slice(),
        markers: p.markers.slice(),
        markerSuffixes: p.markerSuffixes.slice(),
        builtin: !!p.builtin,
        runtime: p.runtime || '',
        lsp: p.lsp ? {
          command: p.lsp.command,
          args: p.lsp.args.slice(),
          install: p.lsp.install || ''
        } : null,
        formatter: p.formatter ? {
          command: p.formatter.command,
          args: p.formatter.args.slice()
        } : null
      };
    });
  }

  /** Profiles whose markers or extensions appear in a workspace file list. */
  function detectLanguageProfiles(paths) {
    var list = Array.isArray(paths) ? paths : [];
    return languageProfiles().map(function (profile) {
      var matched = [];
      list.forEach(function (item) {
        var rel = typeof item === 'string' ? item : ((item && (item.rel || item.path)) || '');
        rel = str(rel);
        if (!rel) return;
        var base = basename(rel).toLowerCase();
        var ext = extname(rel);
        var marker = profile.markers.indexOf(base) >= 0 || profile.markerSuffixes.some(function (suffix) {
          return base.length > suffix.length && base.slice(-suffix.length) === suffix;
        });
        if ((marker || profile.extensions.indexOf(ext) >= 0) && matched.indexOf(rel) < 0) matched.push(rel);
      });
      profile.detected = matched.length > 0;
      profile.matched = matched.slice(0, 6);
      return profile;
    }).sort(function (a, b) {
      if (a.detected !== b.detected) return a.detected ? -1 : 1;
      if (a.builtin !== b.builtin) return a.builtin ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
  }

  /** Profile for a Monaco language id or file path, or null when unknown. */
  function profileForLanguage(language) {
    var lang = str(language).toLowerCase();
    var base = basename(lang);
    var profiles = languageProfiles();
    for (var i = 0; i < profiles.length; i++) {
      if (profiles[i].id === lang || profiles[i].languages.indexOf(lang) >= 0) return profiles[i];
    }
    for (var m = 0; m < profiles.length; m++) {
      var marker = profiles[m].markers.indexOf(base) >= 0 || profiles[m].markerSuffixes.some(function (suffix) {
        return base.length > suffix.length && base.slice(-suffix.length) === suffix;
      });
      if (marker) return profiles[m];
    }
    var ext = extname(lang);
    for (var j = 0; j < profiles.length; j++) {
      if (profiles[j].extensions.indexOf(ext) >= 0) return profiles[j];
    }
    return null;
  }

  /* Editable workbench keybindings. Only chords handled by PeaBox itself are
     listed; Monaco keeps its own editor commands. Empty keys mean unassigned. */
  var KEY_TOKEN_ALIASES = {
    'control': 'Ctrl', 'ctrl': 'Ctrl', 'cmd': 'Ctrl', 'command': 'Ctrl',
    'meta': 'Ctrl', 'super': 'Ctrl', 'win': 'Ctrl',
    'alt': 'Alt', 'option': 'Alt', 'shift': 'Shift',
    'esc': 'Esc', 'escape': 'Esc', 'return': 'Enter', 'enter': 'Enter',
    'space': 'Space', ' ': 'Space', 'tab': 'Tab', 'backspace': 'Backspace',
    'delete': 'Delete', 'del': 'Delete',
    'up': '↑', 'arrowup': '↑', 'down': '↓', 'arrowdown': '↓',
    'left': '←', 'arrowleft': '←', 'right': '→', 'arrowright': '→',
    '_': '-'
  };

  var DEFAULT_KEYBINDINGS = [
    { id: 'palette.files', label: 'Quick Open Files', key: 'Ctrl+P' },
    { id: 'palette.commands', label: 'Command Palette', key: 'Ctrl+Shift+P' },
    { id: 'palette.symbols', label: 'Go to Symbol', key: 'Ctrl+Shift+O' },
    { id: 'workspace.open', label: 'Open Folder', key: 'Ctrl+O' },
    { id: 'workbench.switchWorkspace', label: 'Switch Recent Workspace', key: 'Ctrl+Alt+P' },
    { id: 'file.open', label: 'Open File', key: 'Ctrl+Alt+O' },
    { id: 'file.new', label: 'New File', key: 'Ctrl+N' },
    { id: 'file.save', label: 'Save', key: 'Ctrl+S' },
    { id: 'file.saveAll', label: 'Save All', key: 'Ctrl+Alt+S' },
    { id: 'file.close', label: 'Close Editor', key: 'Ctrl+W' },
    { id: 'workbench.reopenClosed', label: 'Reopen Closed Editor', key: 'Ctrl+Shift+T' },
    { id: 'workbench.nextEditor', label: 'Next Editor', key: 'Ctrl+Tab' },
    { id: 'workbench.prevEditor', label: 'Previous Editor', key: 'Ctrl+Shift+Tab' },
    { id: 'workbench.navBack', label: 'Navigate Back', key: 'Alt+←' },
    { id: 'workbench.navForward', label: 'Navigate Forward', key: 'Alt+→' },
    { id: 'view.explorer', label: 'Show Explorer', key: 'Ctrl+Shift+E' },
    { id: 'view.search', label: 'Show Search', key: 'Ctrl+Shift+F' },
    { id: 'view.replace', label: 'Replace in Files', key: 'Ctrl+Shift+H' },
    { id: 'view.git', label: 'Show Source Control', key: 'Ctrl+Shift+G' },
    { id: 'view.agent', label: 'Show Agent Tools', key: 'Ctrl+Shift+A' },
    { id: 'view.outline', label: 'Show Outline', key: 'Ctrl+Shift+U' },
    { id: 'view.stickyScroll', label: 'Toggle Sticky Scroll', key: 'Ctrl+Shift+S' },
    { id: 'view.sidebar', label: 'Toggle Sidebar', key: 'Ctrl+B' },
    { id: 'view.panel', label: 'Toggle Panel', key: 'Ctrl+J' },
    { id: 'editor.split', label: 'Toggle Split Editor', key: 'Ctrl+\\' },
    { id: 'terminal.toggle', label: 'Toggle Terminal', key: 'Ctrl+`' },
    { id: 'app.settings', label: 'Open Settings', key: 'Ctrl+,' },
    { id: 'view.zoomIn', label: 'Increase Editor Font Size', key: 'Ctrl+=' },
    { id: 'view.zoomOut', label: 'Decrease Editor Font Size', key: 'Ctrl+-' },
    { id: 'view.zoomReset', label: 'Reset Editor Font Size', key: 'Ctrl+0' },
    { id: 'editor.find', label: 'Find in Editor', key: 'Ctrl+F' },
    { id: 'editor.replace', label: 'Replace in Editor', key: 'Ctrl+H' },
    { id: 'editor.gotoLine', label: 'Go to Line', key: 'Ctrl+G' },
    { id: 'editor.multiCursorNext', label: 'Add Cursor at Next Match', key: 'Ctrl+D' },
    { id: 'editor.multiCursorAll', label: 'Select All Occurrences', key: 'Ctrl+Shift+L' },
    { id: 'editor.deleteLine', label: 'Delete Line', key: 'Ctrl+Shift+K' },
    { id: 'editor.toggleComment', label: 'Toggle Line Comment', key: 'Ctrl+/' },
    { id: 'editor.blockComment', label: 'Toggle Block Comment', key: 'Alt+Shift+A' },
    { id: 'editor.formatDocument', label: 'Format Document', key: 'Alt+Shift+F' },
    { id: 'editor.formatSelection', label: 'Format Selection', key: 'Ctrl+Alt+F' },
    { id: 'editor.jumpToBracket', label: 'Jump to Matching Bracket', key: 'Ctrl+Shift+\\' },
    { id: 'editor.insertLineBefore', label: 'Insert Line Above', key: 'Ctrl+Shift+Enter' },
    { id: 'editor.insertLineAfter', label: 'Insert Line Below', key: 'Ctrl+Enter' },
    { id: 'editor.copyLineUp', label: 'Copy Line Up', key: 'Alt+Shift+↑' },
    { id: 'editor.copyLineDown', label: 'Copy Line Down', key: 'Alt+Shift+↓' },
    { id: 'editor.moveLineUp', label: 'Move Line Up', key: 'Alt+↑' },
    { id: 'editor.moveLineDown', label: 'Move Line Down', key: 'Alt+↓' },
    { id: 'editor.goToDefinition', label: 'Go to Definition', key: 'F12' },
    { id: 'editor.findReferences', label: 'Find References', key: 'Shift+F12' },
    { id: 'editor.renameSymbol', label: 'Rename Symbol', key: 'F2' },
    { id: 'run.startOrContinue', label: 'Run File / Continue Debugging', key: 'F5' },
    { id: 'run.stop', label: 'Stop', key: 'Shift+F5' },
    { id: 'debug.toggleBreakpoint', label: 'Toggle Breakpoint', key: 'F9' },
    { id: 'debug.stepOver', label: 'Step Over', key: 'F10' },
    { id: 'debug.stepIn', label: 'Step In', key: 'F11' },
    { id: 'debug.stepOut', label: 'Step Out', key: 'Shift+F11' }
  ];

  function canonicalKeyToken(token) {
    var value = str(token).trim();
    if (!value) return '';
    var lower = value.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(KEY_TOKEN_ALIASES, lower)) return KEY_TOKEN_ALIASES[lower];
    if (/^[a-z]$/i.test(value)) return value.toUpperCase();
    return value;
  }

  /** Canonicalises chords such as "cmd+shift+p" or "CTRL+Shift+P". */
  function normalizeKeyBinding(raw) {
    var text = str(raw).trim();
    if (!text || /^(none|unassigned|disabled)$/i.test(text)) return '';
    var parts = text.split('+').map(function (part) { return part.trim(); }).filter(Boolean);
    var mods = { Ctrl: false, Alt: false, Shift: false };
    var key = '';
    parts.forEach(function (part) {
      var token = canonicalKeyToken(part);
      if (token === 'Ctrl' || token === 'Alt' || token === 'Shift') mods[token] = true;
      else if (!key) key = token;
    });
    if (!key) return '';
    return (mods.Ctrl ? 'Ctrl+' : '') + (mods.Alt ? 'Alt+' : '') + (mods.Shift ? 'Shift+' : '') + key;
  }

  function defaultKeyBindings() {
    return DEFAULT_KEYBINDINGS.map(function (b) { return { id: b.id, label: b.label, key: b.key }; });
  }

  function effectiveKeybindings(overrides) {
    var map = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {};
    return defaultKeyBindings().map(function (binding) {
      if (Object.prototype.hasOwnProperty.call(map, binding.id)) {
        binding.key = normalizeKeyBinding(map[binding.id]);
      }
      return binding;
    });
  }

  function keyFromEvent(event) {
    if (!event) return '';
    var raw = event.key === ' ' ? 'Space' : event.key;
    if (raw === '+') raw = '=';
    if (raw === '_') raw = '-';
    var key = canonicalKeyToken(raw);
    if (!key || key === 'Ctrl' || key === 'Alt' || key === 'Shift') return '';
    var parts = [];
    if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    parts.push(key);
    return parts.join('+');
  }

  function findKeyBinding(bindings, chord) {
    var list = Array.isArray(bindings) ? bindings : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].key && list[i].key === chord) return list[i];
    }
    // Keyboard layouts emit Shift+= for Ctrl+= on many machines.
    var relaxed = str(chord).replace(/\+Shift\+([=-])$/, '+$1');
    if (relaxed !== chord) {
      for (var j = 0; j < list.length; j++) {
        if (list[j].key && list[j].key === relaxed) return list[j];
      }
    }
    return null;
  }

  function keybindingConflicts(bindings) {
    var byKey = {};
    (Array.isArray(bindings) ? bindings : []).forEach(function (binding) {
      if (!binding || !binding.key) return;
      if (!byKey[binding.key]) byKey[binding.key] = [];
      byKey[binding.key].push(binding.id);
    });
    return Object.keys(byKey).filter(function (key) { return byKey[key].length > 1; })
      .map(function (key) { return { key: key, ids: byKey[key].slice() }; });
  }

  function exportKeybindings(bindings) {
    return JSON.stringify({
      version: 1,
      bindings: (Array.isArray(bindings) ? bindings : defaultKeyBindings()).map(function (b) {
        return { id: b.id, key: b.key || '' };
      })
    }, null, 2) + '\n';
  }

  function parseKeybindingsJson(text) {
    var data;
    try { data = JSON.parse(str(text)); }
    catch (err) { return { ok: false, error: 'Invalid JSON: ' + err.message }; }

    var known = defaultKeyBindings().map(function (b) { return b.id; });
    var raw = Array.isArray(data) ? data : (data && Array.isArray(data.bindings) ? data.bindings : data);
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'Expected a keybindings object or array.' };

    var overrides = {};
    var fail = '';
    function add(id, key) {
      id = str(id);
      if (known.indexOf(id) < 0) { fail = fail || ('Unknown command id: ' + id); return; }
      overrides[id] = key === null || key === undefined ? '' : str(key);
    }

    if (Array.isArray(raw)) {
      raw.forEach(function (item) {
        if (Array.isArray(item)) add(item[0], item[1]);
        else if (item && typeof item === 'object') add(item.id, item.key);
      });
    } else {
      Object.keys(raw).forEach(function (id) { add(id, raw[id]); });
    }
    if (fail) return { ok: false, error: fail };

    var bindings = effectiveKeybindings(overrides);
    var conflicts = keybindingConflicts(bindings);
    if (conflicts.length) {
      return {
        ok: false,
        error: 'Conflicting chord: ' + conflicts[0].key + ' (' + conflicts[0].ids.join(', ') + ')',
        conflicts: conflicts
      };
    }
    return { ok: true, overrides: overrides, bindings: bindings, conflicts: [] };
  }

  function escapeHtml(value) {
    return str(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function clamp(n, min, max) {
    n = Number(n);
    if (!isFinite(n)) n = min;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function normalizePath(p) {
    return str(p).replace(/[\\/]+/g, '/').replace(/\/+$/, '');
  }

  function isSubPath(rootPath, target) {
    var r = normalizePath(rootPath).toLowerCase();
    var t = normalizePath(target).toLowerCase();
    return !!r && (t === r || t.indexOf(r + '/') === 0);
  }

  function splitExcludes(value) {
    var parts = Array.isArray(value) ? value : str(value).split(/[,;\n]/);
    var out = [];
    parts.forEach(function (x) {
      x = str(x).trim();
      if (x && out.indexOf(x) < 0) out.push(x);
    });
    return out.length ? out : DEFAULT_EXCLUDES.slice();
  }

  function quoteCmdArg(value) {
    var s = str(value);
    if (!/[ \t"&|<>^]/.test(s)) return s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  /** Terminal command for an npm script, with the script name quoted. */
  function taskCommand(scriptName) {
    var name = str(scriptName).trim();
    if (!name) return '';
    return 'npm run ' + quoteCmdArg(name);
  }

  /** Terminal command for an SSH connection, with host/port quoted. */
  function sshCommand(host, port) {
    var h = str(host).trim();
    if (!h) return '';
    var p = str(port || '').trim();
    var portPart = (/^\d+$/.test(p) && p !== '22') ? ' -p ' + quoteCmdArg(p) : '';
    return 'ssh' + portPart + ' ' + quoteCmdArg(h);
  }

  /** Terminal command for a Docker exec connection, with container name quoted. */
  function dockerCommand(container, shell) {
    var c = str(container).trim();
    if (!c) return '';
    var s = str(shell || 'sh').trim();
    if (!s) s = 'sh';
    return 'docker exec -it ' + quoteCmdArg(c) + ' ' + quoteCmdArg(s);
  }

  function fuzzyMatch(query, text) {
    var q = str(query).toLowerCase();
    var t = str(text).toLowerCase();
    if (!q) return { score: 0, positions: [] };
    var qi = 0, score = 0, positions = [], last = -2;
    for (var i = 0; i < t.length && qi < q.length; i++) {
      if (t.charAt(i) !== q.charAt(qi)) continue;
      positions.push(i);
      score += (i === last + 1 ? 8 : 1);
      if (i === 0 || /[\\/_.\- ]/.test(t.charAt(i - 1))) score += 5;
      last = i;
      qi++;
    }
    if (qi < q.length) return null;
    score -= t.length * 0.01;
    return { score: score, positions: positions };
  }

  function escapeRegExp(value) {
    return str(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function scorePathMatch(query, rel, name) {
    var match = fuzzyMatch(query, rel);
    if (!match) return null;
    var q = str(query).toLowerCase();
    var base = str(name || basename(rel)).toLowerCase();
    var stem = base.replace(/\.[^.]+$/, '');
    var score = match.score;
    if (stem === q) score += 160;
    else if (base === q) score += 120;
    else if (stem.indexOf(q) === 0) score += 80;
    else if (base.indexOf(q) === 0) score += 60;
    else if (base.indexOf(q) >= 0) score += 25;
    if (rel.toLowerCase().indexOf('/' + q) >= 0) score += 12;
    return { score: score, positions: match.positions };
  }

  /**
   * Fuzzy-filters workspace files. Returns scored entries ordered best-first.
   * Accepts strings or objects shaped like { path, rel, name }.
   * @param {string} query - User query.
   * @param {Array<string|object>} fileList - Candidate files.
   * @param {number} [limit=200] - Maximum results.
   * @returns {Array<object>} { path, rel, name, score, positions, item }
   */
  function fuzzyMatchFiles(query, fileList, limit) {
    var q = str(query).trim();
    var list = Array.isArray(fileList) ? fileList : [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var raw = list[i];
      var rel, full, name, item = null;
      if (typeof raw === 'string') {
        rel = normalizePath(raw);
        full = raw;
        name = basename(rel);
      } else if (raw && typeof raw === 'object') {
        rel = normalizePath(raw.rel || raw.path || raw.name || '');
        full = raw.path || raw.rel || rel;
        name = str(raw.name || basename(rel));
        item = raw;
      } else {
        continue;
      }
      if (!rel) continue;
      var match = q ? scorePathMatch(q, rel, name) : { score: 0, positions: [] };
      if (!match) continue;
      out.push({ path: full, rel: rel, name: name, score: match.score, positions: match.positions, item: item });
    }
    out.sort(function (a, b) {
      return (b.score - a.score) || (a.rel.length - b.rel.length) ||
        a.rel.localeCompare(b.rel, undefined, { sensitivity: 'base' });
    });
    var max = limit === undefined ? 200 : clamp(limit, 1, 5000);
    return out.slice(0, max);
  }

  /**
   * Fuzzy-filters commands by their label. Original properties are preserved.
   * @param {string} query - User query.
   * @param {Array<string|object>} commandList - Commands with a label/title.
   * @param {number} [limit=200] - Maximum results.
   * @returns {Array<object>} Commands extended with score and positions.
   */
  function fuzzyMatchCommands(query, commandList, limit) {
    var q = str(query).trim();
    var list = Array.isArray(commandList) ? commandList : [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var raw = list[i];
      var label = typeof raw === 'string' ? raw : str(raw && (raw.label || raw.title || raw.id));
      if (!label) continue;
      var match = q ? fuzzyMatch(q, label) : { score: 0, positions: [] };
      if (!match) continue;
      var copy = typeof raw === 'string' ? { label: raw } : {};
      if (raw && typeof raw === 'object') {
        for (var key in raw) if (Object.prototype.hasOwnProperty.call(raw, key)) copy[key] = raw[key];
      }
      copy.score = match.score;
      copy.positions = match.positions;
      out.push(copy);
    }
    out.sort(function (a, b) {
      return (b.score - a.score) || a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
    });
    var max = limit === undefined ? 200 : clamp(limit, 1, 5000);
    return out.slice(0, max);
  }

  function parseGitStatus(text) {
    var parts = str(text).split('\0');
    var changes = [];
    for (var i = 0; i < parts.length; i++) {
      var entry = parts[i];
      if (!entry || entry.slice(0, 3) === '## ') continue;
      if (entry.length < 4) continue;
      var x = entry.charAt(0), y = entry.charAt(1);
      var file = entry.slice(3);
      var origPath = null;
      if (x === 'R' || x === 'C' || y === 'R' || y === 'C') origPath = parts[++i] || null;
      if (!file) continue;
      var untracked = x === '?' && y === '?';
      changes.push({
        x: x, y: y, path: file, origPath: origPath, untracked: untracked,
        staged: !untracked && x !== ' ' && x !== '?',
        unstaged: !untracked && y !== ' ' && y !== '?'
      });
    }
    return changes;
  }

  function parseGitBranchHeader(raw) {
    var s = str(raw).trim();
    if (!s) return '';
    if (s.indexOf('No commits yet on ') === 0) return s.slice('No commits yet on '.length).trim();
    if (s.indexOf('Initial commit on ') === 0) return s.slice('Initial commit on '.length).trim();
    var dots = s.indexOf('...');
    if (dots >= 0) s = s.slice(0, dots);
    var bracket = s.indexOf(' [');
    if (bracket >= 0) s = s.slice(0, bracket);
    s = s.trim();
    if (s === 'HEAD (no branch)' || s === 'HEAD (detached)') return 'HEAD';
    return s;
  }

  function unquoteGitPath(raw) {
    var p = str(raw).trim();
    if (p.length >= 2 && p.charAt(0) === '"' && p.charAt(p.length - 1) === '"') {
      p = p.slice(1, -1);
      p = p.replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/\\t/g, '\t').replace(/\\n/g, '\n');
    }
    return normalizePath(p);
  }

  /**
   * Parses `git status --porcelain=v1 -b` output.
   * @param {string} stdout - Raw porcelain output.
   * @returns {{branch: string, files: Record<string, 'M'|'A'|'D'|'U'|'R'>}}
   */
  function parseGitStatusPorcelain(stdout) {
    var out = { branch: '', files: {} };
    var lines = str(stdout).split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line) continue;
      if (line.slice(0, 3) === '## ') {
        out.branch = parseGitBranchHeader(line.slice(3));
        continue;
      }
      if (line.charAt(0) === '#' || line.length < 4) continue;
      var x = line.charAt(0), y = line.charAt(1);
      var rest = line.slice(3);
      var code = 'M';
      if (x === '?' && y === '?') code = 'U';
      else if (x === 'R' || y === 'R' || x === 'C' || y === 'C') code = 'R';
      else if (x === 'D' || y === 'D') code = 'D';
      else if (x === 'A' || y === 'A') code = 'A';
      else if (x === 'U' || y === 'U') code = 'U';
      else if (x === 'M' || y === 'M') code = 'M';
      else continue;
      var arrow = rest.indexOf(' -> ');
      var path = unquoteGitPath(arrow >= 0 ? rest.slice(arrow + 4) : rest);
      if (!path) continue;
      out.files[path] = code;
    }
    return out;
  }

  /**
   * Parses `git log -n N --pretty=format:%H%x00%an%x00%ae%x00%aI%x00%s` output.
   * Fields are tab-separated: hash, author, email, iso-date, subject.
   * @param {string} stdout - Raw log output.
   * @returns {Array<{hash:string, shortHash:string, author:string, email:string, date:string, subject:string}>}
   */
  function parseGitLog(stdout) {
    var lines = str(stdout).split(/\r?\n/);
    var commits = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line) continue;
      var f = line.split('\t');
      if (f.length < 5) continue;
      var hash = f[0], author = f[1], email = f[2], date = f[3];
      var subject = f.slice(4).join('\t'); // subject may contain tabs escaped or remaining
      commits.push({ hash: hash, shortHash: hash.slice(0, 7), author: author, email: email, date: date, subject: subject });
    }
    return commits;
  }

  /**
   * Parses `git blame -p -z` output into per-line blame records.
   * Each record: { hash, author, authorMail, time, line, origLine, text }.
   * Header line format: `<sha> <orig-line> <final-line> [<num-lines>]`.
   * @param {string} stdout - Raw porcelain blame output.
   * @returns {Array<{hash:string, author:string, authorMail:string, time:number, line:number, origLine:number, text:string}>}
   */
  function parseGitBlame(stdout) {
    var lines = str(stdout).split(/\r?\n/);
    var records = [];
    var cur = null;
    var lastHash = null;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (ln === '' || ln === '\0') { cur = null; continue; }
      var hdr = ln.match(/^([0-9a-f]{40}) (\d+) (\d+)(?: (\d+))?$/);
      if (hdr) {
        cur = {
          hash: hdr[1],
          author: '',
          authorMail: '',
          time: 0,
          line: Number(hdr[3]) || 0,
          origLine: Number(hdr[2]) || 0,
          text: ''
        };
        lastHash = hdr[1];
        continue;
      }
      if (!cur) continue;
      if (ln.indexOf('author ') === 0) cur.author = ln.slice(7);
      else if (ln.indexOf('author-mail ') === 0) cur.authorMail = ln.slice(12);
      else if (ln.indexOf('author-time ') === 0) cur.time = Number(ln.slice(12)) || 0;
      else if (ln.charAt(0) === '\t') {
        cur.text = ln.slice(1);
        records.push(cur);
        cur = null;
      }
    }
    return records;
  }

  /**
   * Parses `git diff -U0 --no-color HEAD -- <file>` output into per-line gutter marks.
   * Within a hunk, paired delete/add runs become 'mod'; unpaired adds 'add';
   * leftover deletions collapse into a single 'del' marker with a count.
   * @param {string} patch - Raw unified diff text.
   * @returns {Array<{line:number, type:'add'|'mod'|'del', count?:number}>}
   */
  function parseDiffHunks(patch) {
    var marks = [];
    var lines = str(patch).split(/\r?\n/);
    var newLine = 0;
    var pendingDels = 0;
    var inHunk = false;
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      if (raw.charAt(0) === '@') {
        var m = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
        if (m) {
          if (pendingDels > 0 && newLine > 0) marks.push({ line: newLine, type: 'del', count: pendingDels });
          pendingDels = 0;
          newLine = Number(m[1]) || 0;
          inHunk = true;
        }
        continue;
      }
      if (!inHunk) continue;
      var c = raw.charAt(0);
      if (c === '+') {
        var type = pendingDels > 0 ? 'mod' : 'add';
        if (pendingDels > 0) pendingDels--;
        marks.push({ line: newLine, type: type });
        newLine++;
      } else if (c === '-') {
        pendingDels++;
      } else if (c === ' ' || raw === '') {
        if (pendingDels > 0) { marks.push({ line: newLine, type: 'del', count: pendingDels }); pendingDels = 0; }
        newLine++;
      }
    }
    if (pendingDels > 0 && newLine > 0) marks.push({ line: newLine, type: 'del', count: pendingDels });
    return marks;
  }

  function isWordChar(ch) { return !!ch && /[A-Za-z0-9_]/.test(ch); }

  function boundaryMatch(line, index, length) {
    var before = index > 0 ? line.charAt(index - 1) : '';
    var after = index + length < line.length ? line.charAt(index + length) : '';
    return !isWordChar(before) && !isWordChar(after);
  }

  function validateEntryName(name) {
    var n = str(name).trim();
    if (!n) return { ok: false, error: 'Name cannot be empty.' };
    if (n === '.' || n === '..') return { ok: false, error: 'That name is not allowed.' };
    if (/[\\/:*?"<>|\u0000]/.test(n)) return { ok: false, error: 'A name cannot contain \\ / : * ? " < > |' };
    if (/[. ]$/.test(n)) return { ok: false, error: 'A name cannot end with a dot or space.' };
    if (n.length > 255) return { ok: false, error: 'That name is too long.' };
    return { ok: true, value: n };
  }

  function validateBranchName(name) {
    var n = str(name).trim();
    if (!n) return { ok: false, error: 'Branch name is required.' };
    if (n === '@' || /\s/.test(n)) return { ok: false, error: 'Branch names cannot contain spaces.' };
    if (/[~^:?*\[\\]/.test(n)) return { ok: false, error: 'A branch name cannot contain ~ ^ : ? * [ \\' };
    if (n.indexOf('..') >= 0 || n.indexOf('@{') >= 0 || n.indexOf('//') >= 0) {
      return { ok: false, error: 'That branch name is not valid.' };
    }
    if (n.charAt(0) === '-' || n.charAt(0) === '/' || n.charAt(n.length - 1) === '/') {
      return { ok: false, error: 'A branch name cannot start with - or / and cannot end with /.' };
    }
    if (/[.]$/.test(n) || /[.]lock$/.test(n)) return { ok: false, error: 'A branch name cannot end with . or .lock.' };
    if (n.length > 200) return { ok: false, error: 'That branch name is too long.' };
    return { ok: true, value: n };
  }

  /**
   * Detects file encoding from a raw byte array or string.
   * Works in both browser and Node contexts.
   * @param {Array<number>|string} bytes - Raw bytes as an array of numbers, or a raw string sample.
   * @param {number} [sampleSize=4096] - Number of bytes to sample for detection.
   * @returns {object} { encoding, bomDetected, hasNul, isBinary }
   */
  function detectFileEncoding(bytes, sampleSize) {
    var sample = [];
    if (typeof bytes === 'string') {
      for (var i = 0; i < bytes.length && i < sampleSize; i++) sample.push(bytes.charCodeAt(i) & 0xFF);
    } else if (Array.isArray(bytes)) {
      sample = bytes.slice(0, sampleSize || 4096);
    } else if (bytes && typeof bytes.length === 'number') {
      for (var j = 0; j < bytes.length && j < (sampleSize || 4096); j++) sample.push(bytes[j]);
    }
    var encoding = 'utf-8';
    var bomDetected = false;
    var hasNul = false;
    if (sample.length >= 3 && sample[0] === 0xEF && sample[1] === 0xBB && sample[2] === 0xBF) { encoding = 'utf-8'; bomDetected = true; }
    else if (sample.length >= 2 && sample[0] === 0xFF && sample[1] === 0xFE) { encoding = 'utf-16-le'; bomDetected = true; }
    else if (sample.length >= 2 && sample[0] === 0xFE && sample[1] === 0xFF) { encoding = 'utf-16-be'; bomDetected = true; }
    else if (sample.length >= 4 && sample[0] === 0xFF && sample[1] === 0xFE && sample[2] === 0x00 && sample[3] === 0x00) { encoding = 'utf-32-le'; bomDetected = true; }
    else if (sample.length >= 4 && sample[0] === 0x00 && sample[1] === 0x00 && sample[2] === 0xFE && sample[3] === 0xFF) { encoding = 'utf-32-be'; bomDetected = true; }
    for (var k = 0; k < sample.length; k++) { if (sample[k] === 0) { hasNul = true; break; } }
    return { encoding: encoding, bomDetected: bomDetected, hasNul: hasNul, isBinary: hasNul && !bomDetected };
  }

  /**
   * Parses compiler/linter diagnostics from text output.
   * Handles gcc-style `path:line:col: message`, node-style `path:line` followed by
   * a caret block and `Error: message`, and python `File "path", line N` blocks.
   * @param {string} text - Raw stderr/stdout text.
   * @returns {Array<{file:string,line:number,column:number,severity:string,message:string}>}
   */
  function parseDiagnostics(text) {
    var lines = str(text).split(/\r?\n/);
    var out = [];
    var pending = null;

    function push(file, line, column, message) {
      file = str(file).trim();
      if (!file || !/[\\/.]/.test(file)) return;
      out.push({
        file: file, line: clamp(line, 1, 1000000), column: clamp(column, 1, 100000),
        severity: /warning/i.test(message) ? 'warning' : 'error',
        message: str(message).trim().slice(0, 600)
      });
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) continue;

      // python: File "C:\path\file.py", line 5
      var py = line.match(/^File\s+"(.+)",\s+line\s+(\d+)/);
      if (py) { pending = { file: py[1], line: parseInt(py[2], 10) }; continue; }
      if (pending) {
        if (/^[~^ ]+$/.test(line)) continue;
        var pym = line.match(/^(\w*Error\S*|SyntaxError|IndentationError|TabError|.*?Error:\s.*)$/);
        if (pym) { push(pending.file, pending.line, 1, pym[1]); pending = null; }
        continue;
      }

      // gcc: path:line:col: message  (absolute paths may contain drive colons)
      var gcc = line.match(/^(.+?):(\d+):(\d+):\s*(.*)$/);
      if (gcc) { push(gcc[1], gcc[2], gcc[3], gcc[4]); continue; }

      // gcc without column: path:line: message
      var gcc2 = line.match(/^(.+?):(\d+):\s*(.*)$/);
      if (gcc2) { push(gcc2[1], gcc2[2], 1, gcc2[3]); continue; }

      // node: path:line followed by a caret line and Error: message
      var node = line.match(/^(.+?):(\d+)\s*$/);
      if (node) {
        var j = i + 1;
        while (j < lines.length && /^[\^~\s]+$/.test(lines[j])) j++;
        var msg = '';
        if (j < lines.length) {
          var errLine = lines[j].match(/^([\w$.]+Error(?:\s+.*)?)$/);
          msg = errLine ? errLine[1] : lines[j];
        }
        push(node[1], node[2], 1, msg || 'Syntax error');
        if (j < lines.length) i = j;
        continue;
      }

      // fallback: bare Error: line (attach to nearest known file)
      var bare = line.match(/^([\w$.]+Error):\s*(.*)$/);
      if (bare && out.length) {
        var last = out[out.length - 1];
        if (last && last.message.indexOf(bare[1]) !== 0) last.message += '; ' + line.trim();
      }
    }

    // Deduplicate and sort by file/line/column.
    var seen = {};
    var clean = [];
    for (var k = 0; k < out.length; k++) {
      var d = out[k];
      var key = d.file + ':' + d.line + ':' + d.column + ':' + d.message;
      if (seen[key]) continue;
      seen[key] = 1;
      clean.push(d);
    }
    clean.sort(function (a, b) {
      var af = normalizePath(a.file).toLowerCase(), bf = normalizePath(b.file).toLowerCase();
      if (af !== bf) return af < bf ? -1 : 1;
      return (a.line - b.line) || (a.column - b.column);
    });
    return clean;
  }

  /**
   * Normalizes line endings in file content.
   * @param {string} content - File content to normalize.
   * @param {string} [to='lf'] - Target line ending ('lf', 'crlf', 'native'). Defaults to 'lf'.
   * @returns {string} Content with normalized line endings.
   */
  function normalizeLineEndings(content, to) {
    var s = str(content);
    s = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    var target = String(to || 'lf').toLowerCase();
    if (target === 'crlf') return s.replace(/\n/g, '\r\n');
    if (target === 'cr') return s.replace(/\n/g, '\r');
    return s;
  }

  /* ---------------- document symbols ---------------- */

  /**
   * Extracts lightweight symbols from source text.
   * Supports .js/.ts, .py, .md, .html and .css.
   * @param {string} content - Document text.
   * @param {string} fileExtension - Extension with or without a leading dot.
   * @returns {Array<{name:string, kind:string, line:number, column:number, detail:string}>}
   */
  function extractDocumentSymbols(content, fileExtension) {
    var ext = str(fileExtension).toLowerCase().replace(/^\./, '');
    var aliases = {
      jsx: 'js', mjs: 'js', cjs: 'js', tsx: 'ts', pyw: 'py',
      markdown: 'md', htm: 'html', scss: 'css', less: 'css'
    };
    ext = aliases[ext] || ext;
    var lines = str(content).split(/\r?\n/);
    var out = [];
    var seen = {};

    function add(name, kind, index, column, detail) {
      name = str(name).replace(/\s+/g, ' ').trim();
      if (!name || name.length > 240) return;
      var line = index + 1;
      var key = kind + ':' + line + ':' + name;
      if (seen[key]) return;
      seen[key] = 1;
      out.push({ name: name, kind: kind, line: line, column: column || 1, detail: detail || kind });
    }

    if (ext === 'js' || ext === 'ts') {
      var classRe = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/;
      var funcRe = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/;
      var varFnRe = /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/;
      var methodRe = /^\s{2,}(?:static\s+|async\s+|get\s+|set\s+|\*\s*)*(#?[A-Za-z_$][\w$]*)\s*\([^;{}]*\)\s*\{/;
      var reserved = { if: 1, for: 1, while: 1, switch: 1, catch: 1, with: 1, function: 1, return: 1, do: 1, try: 1, else: 1 };
      for (var ji = 0; ji < lines.length; ji++) {
        var jline = lines[ji], jm;
        if ((jm = jline.match(classRe))) { add(jm[1], 'class', ji, jline.indexOf(jm[1]) + 1, 'class'); continue; }
        if ((jm = jline.match(funcRe))) { add(jm[1], 'function', ji, jline.indexOf(jm[1]) + 1, 'function'); continue; }
        if ((jm = jline.match(varFnRe))) { add(jm[1], 'function', ji, jline.indexOf(jm[1]) + 1, 'function'); continue; }
        if ((jm = jline.match(methodRe)) && !Object.prototype.hasOwnProperty.call(reserved, jm[1])) {
          add(jm[1], 'method', ji, jline.indexOf(jm[1]) + 1, 'method');
        }
      }
    } else if (ext === 'py') {
      for (var pi = 0; pi < lines.length; pi++) {
        var pline = lines[pi], pm;
        if ((pm = pline.match(/^(\s*)(?:async\s+)?class\s+([A-Za-z_]\w*)/))) {
          add(pm[2], 'class', pi, pline.indexOf(pm[2]) + 1, 'class');
        } else if ((pm = pline.match(/^(\s*)(?:async\s+)?def\s+([A-Za-z_]\w*)/))) {
          add(pm[2], pm[1].length ? 'method' : 'function', pi, pline.indexOf(pm[2]) + 1, pm[1].length ? 'method' : 'function');
        }
      }
    } else if (ext === 'md') {
      for (var mi = 0; mi < lines.length; mi++) {
        var mline = lines[mi];
        var mm = mline.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
        if (!mm) continue;
        var title = mm[2].replace(/[*_`~]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
        add(title, 'heading', mi, mline.indexOf(mm[2]) + 1, 'h' + mm[1].length);
      }
    } else if (ext === 'html') {
      for (var hi = 0; hi < lines.length; hi++) {
        var hline = lines[hi];
        var heading = hline.match(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/i);
        if (heading) {
          var htext = heading[2].replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').trim();
          add(htext, 'heading', hi, hline.indexOf(heading[2]) + 1, 'h' + heading[1]);
        }
        var idRe = /<([a-zA-Z][\w:-]*)\b[^>]*\bid=(?:"([^"]+)"|'([^']+)')/g;
        var idMatch;
        while ((idMatch = idRe.exec(hline))) add(idMatch[2] || idMatch[3], 'id', hi, hline.indexOf(idMatch[2] || idMatch[3]) + 1, idMatch[1]);
      }
    } else if (ext === 'css') {
      for (var ci = 0; ci < lines.length; ci++) {
        var cline = lines[ci];
        var keyframes = cline.match(/^\s*@(?:-webkit-)?keyframes\s+([\w-]+)/);
        if (keyframes) { add(keyframes[1], 'keyframes', ci, cline.indexOf(keyframes[1]) + 1, 'keyframes'); continue; }
        var selector = cline.match(/^\s*([^{}@/][^{}]*?)\s*\{\s*$/);
        if (selector) {
          var sel = selector[1].replace(/\s+/g, ' ').trim();
          if (sel && sel.length < 180) add(sel, 'selector', ci, cline.indexOf(selector[1]) + 1, 'selector');
        }
      }
    }

    out.sort(function (a, b) { return (a.line - b.line) || (a.column - b.column); });
    return out.slice(0, 2000);
  }

  /* ---------------- text transforms ---------------- */

  function splitLineList(content) {
    var source = str(content);
    var trailing = /(?:\r\n|\n|\r)$/.test(source);
    var lines = source.split(/\r\n|\n|\r/);
    if (trailing && lines.length) lines.pop();
    return { lines: lines, trailing: trailing };
  }

  function joinLineList(lines, trailing) {
    return lines.join('\n') + (trailing && lines.length ? '\n' : '');
  }

  /**
   * Pretty-prints JSON without throwing.
   * @returns {{ok: boolean, text?: string, error?: string}}
   */
  function formatJsonText(content, indent) {
    var source = str(content).replace(/^\uFEFF/, '');
    try {
      var value = JSON.parse(source);
      var spaces = indent === undefined ? 2 : clamp(indent, 0, 8);
      return { ok: true, text: JSON.stringify(value, null, spaces) };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Invalid JSON.' };
    }
  }

  function sortLines(content, options) {
    options = options || {};
    var parts = splitLineList(content);
    var caseSensitive = !!options.caseSensitive;
    parts.lines.sort(function (a, b) {
      var x = caseSensitive ? a : a.toLowerCase();
      var y = caseSensitive ? b : b.toLowerCase();
      if (x < y) return -1;
      if (x > y) return 1;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    if (options.descending) parts.lines.reverse();
    return joinLineList(parts.lines, parts.trailing);
  }

  function dedupeLines(content, options) {
    options = options || {};
    var parts = splitLineList(content);
    var caseSensitive = options.caseSensitive !== false;
    var seen = {};
    var out = [];
    for (var i = 0; i < parts.lines.length; i++) {
      var line = parts.lines[i];
      var key = caseSensitive ? line : line.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(seen, key)) continue;
      seen[key] = 1;
      out.push(line);
    }
    return joinLineList(out, parts.trailing);
  }

  function trimTrailingWhitespace(content) {
    return str(content).replace(/[ \t]+(?=\r\n|\n|\r|$)/g, '');
  }

  /**
   * Appends terminal-style output, honouring carriage returns.
   * A `\r` moves the cursor to the start of the current line so progress bars
   * overwrite themselves instead of appending a new line for every update.
   * @param {string} existing - Text already displayed.
   * @param {string} chunk - Newly received text.
   * @returns {string} The combined text.
   */
  function applyCarriageReturns(existing, chunk) {
    let out = str(existing);
    const incoming = str(chunk);
    if (!incoming) return out;
    let cursor = out.length;
    let i = 0;
    while (i < incoming.length) {
      const ch = incoming[i];
      if (ch === '\r') {
        if (incoming[i + 1] === '\n') {
          out = out.slice(0, cursor) + '\n' + out.slice(cursor);
          cursor += 1;
          i += 2;
          continue;
        }
        const nl = out.lastIndexOf('\n', cursor - 1);
        cursor = nl + 1;
        i += 1;
        continue;
      }
      if (ch === '\n') {
        out = out.slice(0, cursor) + '\n' + out.slice(cursor);
        cursor += 1;
        i += 1;
        continue;
      }
      let j = i;
      while (j < incoming.length && incoming[j] !== '\r' && incoming[j] !== '\n') j += 1;
      const run = incoming.slice(i, j);
      if (cursor === out.length) out += run;
      else out = out.slice(0, cursor) + run + out.slice(cursor + run.length);
      cursor += run.length;
      i = j;
    }
    return out;
  }

  /**
   * Parses Git diff output into per-hunk records (file header + unified diff hunk).
   * Each hunk keeps its content lines and a ready-to-apply patch fragment.
   * @param {string} diffText - Raw git diff output (stdout).
   * @returns {Array<{context:string, added:string, removed:string, staged:boolean, header:string, raw:string, fileHeader:string[], path:string, oldStart:number, oldLines:number, newStart:number, newLines:number, addedCount:number, removedCount:number}>}
   */
  function parseGitHunks(diffText) {
    var lines = str(diffText).split(/\r?\n/);
    var hunks = [];
    var current = null;
    var inHunk = false;
    var fileHeader = [];
    var filePath = '';
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (/^diff --git /.test(ln)) {
        if (current) { hunks.push(current); current = null; }
        inHunk = false;
        fileHeader = [ln];
        filePath = (ln.match(/^diff --git a\/(.+?) b\/(.+)$/) || [])[2] || '';
        continue;
      }
      if (/^(?:index|---|\+\+\+|new file mode|deleted file mode|old mode|new mode|similarity index|dissimilarity index|rename from|rename to|Binary files|GIT binary patch) /.test(ln)) {
        if (inHunk) { if (current) { hunks.push(current); current = null; } inHunk = false; }
        fileHeader.push(ln);
        continue;
      }
      if (/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.test(ln)) {
        if (current) hunks.push(current);
        var m = ln.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
        current = {
          context: '',
          added: '',
          removed: '',
          staged: false,
          header: ln,
          raw: ln + '\n',
          fileHeader: fileHeader.slice(),
          path: filePath,
          oldStart: m ? Number(m[1]) : 0,
          oldLines: m && m[2] !== undefined ? Number(m[2]) : 1,
          newStart: m ? Number(m[3]) : 0,
          newLines: m && m[4] !== undefined ? Number(m[4]) : 1,
          addedCount: 0,
          removedCount: 0
        };
        inHunk = true;
        continue;
      }
      if (!inHunk) continue;
      if (ln === '\\ No newline at end of file') { current.raw += ln + '\n'; continue; }
      if (ln.startsWith(' ')) { current.context += ln.slice(1) + '\n'; current.raw += ln + '\n'; continue; }
      if (ln.startsWith('+')) { current.added += ln.slice(1) + '\n'; current.addedCount += 1; current.raw += ln + '\n'; continue; }
      if (ln.startsWith('-')) { current.removed += ln.slice(1) + '\n'; current.removedCount += 1; current.raw += ln + '\n'; continue; }
    }
    if (current) hunks.push(current);
    return hunks;
  }

  /**
   * Builds a single-hunk git patch fragment (file header + hunk) from a parsed hunk.
   * @param {object} hunk - Hunk record from parseGitHunks.
   * @returns {string} Patch text suitable for `git apply`.
   */
  function buildHunkPatch(hunk) {
    var h = hunk || { fileHeader: [], raw: '' };
    var header = Array.isArray(h.fileHeader) ? h.fileHeader.join('\n') : '';
    var body = h.raw || '';
    return header ? header + '\n' + body : body;
  }

  /**
   * Applies a named text transform.
   * @param {string} content - Document text.
   * @param {string} id - Transform id (format-json, sort-lines, dedupe-lines, trim-trailing-whitespace).
   * @param {object} [options] - Transform options.
   * @returns {{ok: boolean, text?: string, changed?: boolean, error?: string}}
   */
  function transformText(content, id, options) {
    options = options || {};
    var source = str(content);
    var text;
    if (id === 'format-json' || id === 'json') {
      var parsed = formatJsonText(source, options.indent);
      if (!parsed.ok) return parsed;
      text = parsed.text;
    } else if (id === 'sort-lines' || id === 'sort-lines-ascending') {
      text = sortLines(source, options);
    } else if (id === 'sort-lines-descending') {
      text = sortLines(source, { caseSensitive: options.caseSensitive, descending: true });
    } else if (id === 'dedupe-lines' || id === 'remove-duplicate-lines') {
      text = dedupeLines(source, options);
    } else if (id === 'trim-trailing-whitespace') {
      text = trimTrailingWhitespace(source);
    } else if (id === 'uppercase') {
      text = source.toUpperCase();
    } else if (id === 'lowercase') {
      text = source.toLowerCase();
    } else if (id === 'title-case') {
      text = source.replace(/\\S+/g, function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); });
    } else if (id === 'camel-case') {
      text = source.trim().replace(/[^A-Za-z0-9]+(.)?/g, function (_, c) { return c ? c.toUpperCase() : ''; });
    } else if (id === 'snake-case') {
      text = source.trim().replace(/([a-z])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase();
    } else if (id === 'kebab-case') {
      text = source.trim().replace(/([a-z])([A-Z])/g, '$1-$2').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
    } else {
      return { ok: false, error: 'Unknown text transform.' };
    }
    return { ok: true, text: text, changed: text !== source };
  }

  /**
   * Replaces literal text with optional case sensitivity and whole-word matching.
   * @returns {{text: string, count: number}}
   */
  function replaceInText(content, query, replacement, options) {
    options = options || {};
    var source = str(content);
    var needle = str(query);
    if (!needle) return { text: source, count: 0 };
    var pattern;
    if (options.useRegex) {
      pattern = needle;
    } else {
      pattern = escapeRegExp(needle);
      if (options.wholeWord) pattern = '(?<![A-Za-z0-9_])' + pattern + '(?![A-Za-z0-9_])';
    }
    var flags = options.caseSensitive ? 'g' : 'gi';
    var re;
    try { re = new RegExp(pattern, flags); }
    catch (err) { return { text: source, count: 0, error: 'Invalid pattern: ' + err.message }; }
    var count = 0;
    var text = source.replace(re, function () { count++; return str(replacement); });
    return { text: text, count: count };
  }

  /* ---------------- snippets ---------------- */

  var SNIPPETS = {
    javascript: [
      { name: 'function', body: 'function ${1:name}(${2:params}) {\n\t$0\n}' },
      { name: 'arrow function', body: 'const ${1:name} = (${2:params}) => {\n\t$0\n};' },
      { name: 'async function', body: 'async function ${1:name}(${2:params}) {\n\t$0\n}' },
      { name: 'for loop', body: 'for (let ${1:i} = 0; ${1:i} < ${2:array}.length; ${1:i}++) {\n\t$0\n}' },
      { name: 'for-of loop', body: 'for (const ${1:item} of ${2:iterable}) {\n\t$0\n}' },
      { name: 'if statement', body: 'if (${1:condition}) {\n\t$0\n}' },
      { name: 'try/catch', body: 'try {\n\t$0\n} catch (${1:err}) {\n\t${2:console.error(err);}\n}' },
      { name: 'class', body: 'class ${1:Name} {\n\tconstructor(${2:params}) {\n\t\t$0\n\t}\n}' },
      { name: 'console.log', body: 'console.log($0);' },
      { name: 'setTimeout', body: 'setTimeout(() => {\n\t$0\n}, ${1:delay});' }
    ],
    html: [
      { name: 'html5 boilerplate', body: '<!DOCTYPE html>\n<html lang="en">\n<head>\n\t<meta charset="UTF-8">\n\t<meta name="viewport" content="width=device-width, initial-scale=1.0">\n\t<title>${1:Document}</title>\n</head>\n<body>\n\t$0\n</body>\n</html>' },
      { name: 'div', body: '<div${1: class="${2:name}"}>\n\t$0\n</div>' },
      { name: 'table', body: '<table>\n\t<thead>\n\t\t<tr><th>${1:Header}</th></tr>\n\t</thead>\n\t<tbody>\n\t\t<tr><td>$0</td></tr>\n\t</tbody>\n</table>' },
      { name: 'form', body: '<form${1: action="${2:/submit}" method="${3:post}"}>\n\t$0\n</form>' },
      { name: 'link stylesheet', body: '<link rel="stylesheet" href="${1:style.css}">' },
      { name: 'script tag', body: '<script src="${1:app.js}"></script>' }
    ],
    css: [
      { name: 'rule', body: '${1:selector} {\n\t${2:property}: ${3:value};\n\t$0\n}' },
      { name: 'flexbox', body: 'display: flex;\nalign-items: ${1:center};\njustify-content: ${2:center};\ngap: ${3:8px};' },
      { name: 'media query', body: '@media (max-width: ${1:768px}) {\n\t$0\n}' }
    ],
    json: [
      { name: 'object', body: '{\n\t"${1:key}": "${2:value}"$0\n}' },
      { name: 'array of objects', body: '[\n\t{\n\t\t"${1:key}": "${2:value}"\n\t}$0\n]' }
    ],
    python: [
      { name: 'function', body: 'def ${1:name}(${2:params}):\n    $0' },
      { name: 'class', body: 'class ${1:Name}:\n    def __init__(self${2:, params}):\n        $0' },
      { name: 'main guard', body: 'if __name__ == "__main__":\n    $0' },
      { name: 'for loop', body: 'for ${1:item} in ${2:iterable}:\n    $0' },
      { name: 'try/except', body: 'try:\n    $0\nexcept ${1:Exception} as ${2:e}:\n    ${3:print(e)}' }
    ],
    markdown: [
      { name: 'section header', body: '## ${1:Title}\n\n$0' },
      { name: 'code block', body: '```${1:lang}\n$0\n```' },
      { name: 'table', body: '| ${1:Column} | ${2:Column} |\n| --- | --- |\n| $0 |  |' },
      { name: 'task list', body: '- [ ] ${1:task}\n- [ ] $0' }
    ]
  };
  // Language aliases share a snippet set.
  var SNIPPET_ALIASES = {
    javascriptreact: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
    typescript: 'javascript', typescriptreact: 'javascript', tsx: 'javascript', ts: 'javascript',
    html: 'html', xml: 'html', vue: 'html', svelte: 'html',
    css: 'css', scss: 'css', less: 'css',
    json: 'json', jsonc: 'json',
    python: 'python', py: 'python',
    markdown: 'markdown', md: 'markdown'
  };

  /**
   * Built-in snippets available for a Monaco language id or file extension.
   * @param {string} languageIdOrExt
   * @returns {Array<{name:string, body:string}>}
   */
  function snippetsFor(languageIdOrExt) {
    var key = str(languageIdOrExt).toLowerCase();
    if (!key) return [];
    key = SNIPPET_ALIASES[key] || key;
    return SNIPPETS[key] || [];
  }

  /* ---------------- session persistence ---------------- */

  function defaultSession() {
    return { version: 1, workspace: null, activeTab: null, tabs: [] };
  }

  /**
   * Repairs hostile or malformed persisted session data.
   * @param {*} raw - Parsed session JSON.
   * @returns {{version:number, workspace:string|null, activeTab:string|null, tabs:Array}}
   */
  function sanitizeSession(raw) {
    var out = defaultSession();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    if (typeof raw.workspace === 'string' && raw.workspace.length < 4096) out.workspace = raw.workspace;
    if (typeof raw.activeTab === 'string' && raw.activeTab.length < 4096) out.activeTab = raw.activeTab;
    var seen = {};
    var tabs = Array.isArray(raw.tabs) ? raw.tabs.slice(0, 80) : [];
    for (var i = 0; i < tabs.length; i++) {
      var tab = tabs[i];
      if (!tab || typeof tab !== 'object' || Array.isArray(tab)) continue;
      if (typeof tab.path !== 'string' || !tab.path || tab.path.length >= 4096) continue;
      var key = normalizePath(tab.path).toLowerCase();
      if (seen[key]) continue;
      seen[key] = 1;
      out.tabs.push({
        path: tab.path,
        line: clamp(tab.line || 1, 1, 1000000),
        column: clamp(tab.column || 1, 1, 1000000),
        scrollTop: clamp(tab.scrollTop || 0, 0, 100000000)
      });
    }
    return out;
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  /**
   * Moves one item within an ordered list of keys to a new position.
   * Pure helper used by tab drag-and-drop reordering.
   * @param {Array<string>} keys - Current order of keys.
   * @param {string} fromKey - Key being moved.
   * @param {string} toKey - Key to move before.
   * @returns {Array<string>} New array; returns input copy when move is invalid.
   */
  function reorderKeys(keys, fromKey, toKey) {
    if (!Array.isArray(keys)) return [];
    var out = keys.slice();
    if (fromKey === toKey) return out;
    var from = out.indexOf(fromKey);
    var to = out.indexOf(toKey);
    if (from < 0 || to < 0) return out;
    out.splice(from, 1);
    out.splice(to, 0, fromKey);
    return out;
  }

  function formatDuration(ms) {
    ms = Number(ms) || 0;
    if (ms < 1000) return ms + ' ms';
    if (ms < 60000) return (ms / 1000).toFixed(1) + ' s';
    return Math.floor(ms / 60000) + 'm ' + Math.round((ms % 60000) / 1000) + 's';
  }

  function relativeTime(iso, now) {
    var t = Date.parse(iso);
    if (!t) return '';
    var diff = Math.max(0, (now || Date.now()) - t);
    if (diff < 45000) return 'just now';
    if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
    if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
    if (diff < 604800000) return Math.floor(diff / 86400000) + 'd ago';
    return new Date(t).toLocaleDateString();
  }

  var SETTINGS_PROFILE_IDS = ['default', 'work', 'personal', 'education'];
  var THEMES = [
    {
      id: 'peabox-dark', label: 'PeaBox Dark', uiTheme: 'dark',
      description: 'Blue accents on a deep charcoal workspace.',
      swatches: ['#0f1116', '#151922', '#4c8dff']
    },
    {
      id: 'peabox-light', label: 'PeaBox Light', uiTheme: 'light',
      description: 'Clean daylight colours for bright rooms.',
      swatches: ['#fbfcfe', '#e9eef6', '#2563eb']
    },
    {
      id: 'peabox-solarized-dark', label: 'Solarized Dark', uiTheme: 'dark',
      description: 'Low-contrast teal palette for long sessions.',
      swatches: ['#002b36', '#073642', '#2aa198']
    },
    {
      id: 'peabox-high-contrast', label: 'High Contrast', uiTheme: 'dark',
      description: 'Maximum separation for accessibility and projectors.',
      swatches: ['#000000', '#ffff00', '#ffffff']
    }
  ];

  function themes() {
    return THEMES.map(function (t) {
      var copy = Object.assign({}, t);
      copy.swatches = t.swatches.slice();
      return copy;
    });
  }

  function themeById(id) {
    var value = str(id);
    for (var i = 0; i < THEMES.length; i++) {
      if (THEMES[i].id === value) {
        var copy = Object.assign({}, THEMES[i]);
        copy.swatches = THEMES[i].swatches.slice();
        return copy;
      }
    }
    return null;
  }

  function sanitizeThemeId(raw) {
    var value = str(raw);
    return themeById(value) ? value : '';
  }

  var SETTINGS_PROFILE_LABELS = {
    default: 'Default', work: 'Work', personal: 'Personal', education: 'Education'
  };

  /** Settings values for one profile. Never contains profiles or activeProfileId,
   *  so it can be nested safely inside a state snapshot. */
  function baseSettings() {
    return {
      theme: 'dark', monacoTheme: 'peabox-dark',
      fontSize: 14, fontFamily: 'Consolas, "Cascadia Code", monospace',
      tabSize: 2, wordWrap: false, minimap: true, autoSave: false, autoSaveDelay: 800,
      formatOnSave: false, formatOnSaveLanguages: 'javascript,typescript,json,html,css,scss,less,markdown',
      profileFormatOnSave: false,
      profileFormatOnSaveIds: 'javascript,python,go,rust,cpp,java,php,ruby,shell',
      keybindings: {},
      stickyScroll: false,
      terminalFontSize: 13, terminalShell: '',
      env: 'development',
      runtimes: { python: 'python', node: 'node', go: 'go', powershell: 'powershell.exe' },
      excludes: DEFAULT_EXCLUDES.join(', '),
      sidebarWidth: 280, panelHeight: 220, showSidebar: true,
      ai: {
        enabled: false,
        provider: 'openai',
        model: '',
        endpoint: '',
        keys: {}
      }
    };
  }

  function settingsProfileIds() {
    return SETTINGS_PROFILE_IDS.slice();
  }

  function isBuiltinSettingsProfile(id) {
    return SETTINGS_PROFILE_IDS.indexOf(str(id)) >= 0;
  }

  function settingsProfileLabel(id) {
    var value = str(id);
    if (SETTINGS_PROFILE_LABELS[value]) return SETTINGS_PROFILE_LABELS[value];
    return value.replace(/[-_]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }) || 'Profile';
  }

  function sanitizeSettingsProfileId(raw) {
    return str(raw).trim().toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
  }

  /** Repairs one profile's values without recursing into the profile registry. */
  function sanitizeSettings(raw) {
    var rs = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    var s = baseSettings();
    if (rs.theme === 'light' || rs.theme === 'dark' || rs.theme === 'system') s.theme = rs.theme;
    s.monacoTheme = sanitizeThemeId(rs.monacoTheme) ||
      (s.theme === 'light' ? 'peabox-light' : 'peabox-dark');
    s.fontSize = clamp(rs.fontSize, 10, 30);
    if (typeof rs.fontFamily === 'string' && rs.fontFamily.trim()) s.fontFamily = rs.fontFamily.slice(0, 200);
    s.tabSize = clamp(rs.tabSize, 1, 8);
    s.wordWrap = !!rs.wordWrap;
    s.minimap = rs.minimap !== false;
    s.autoSave = !!rs.autoSave;
    s.autoSaveDelay = clamp(rs.autoSaveDelay, 250, 10000);
    s.formatOnSave = !!rs.formatOnSave;
    s.stickyScroll = !!rs.stickyScroll;
    if (typeof rs.formatOnSaveLanguages === 'string') s.formatOnSaveLanguages = rs.formatOnSaveLanguages.slice(0, 500);
    s.profileFormatOnSave = !!rs.profileFormatOnSave;
    if (typeof rs.profileFormatOnSaveIds === 'string') s.profileFormatOnSaveIds = rs.profileFormatOnSaveIds.slice(0, 500);
    if (rs.keybindings && typeof rs.keybindings === 'object' && !Array.isArray(rs.keybindings)) {
      var knownIds = defaultKeyBindings().map(function (b) { return b.id; });
      Object.keys(rs.keybindings).slice(0, 200).forEach(function (id) {
        if (knownIds.indexOf(id) >= 0) s.keybindings[id] = normalizeKeyBinding(rs.keybindings[id]);
      });
    }
    s.terminalFontSize = clamp(rs.terminalFontSize, 9, 24);
    if (typeof rs.terminalShell === 'string') s.terminalShell = rs.terminalShell.slice(0, 1000);
    if (rs.runtimes && typeof rs.runtimes === 'object') {
      ['python', 'node', 'go', 'powershell'].forEach(function (k) {
        if (typeof rs.runtimes[k] === 'string' && rs.runtimes[k].trim()) s.runtimes[k] = rs.runtimes[k].trim().slice(0, 1000);
      });
    }
    if (typeof rs.excludes === 'string') s.excludes = rs.excludes.slice(0, 2000);
    s.sidebarWidth = clamp(rs.sidebarWidth, 180, 520);
    s.panelHeight = clamp(rs.panelHeight, 120, 700);
    s.showSidebar = rs.showSidebar !== false;

    // AI settings (provider keys stored in session state, not plaintext in source).
    if (rs.ai && typeof rs.ai === 'object' && !Array.isArray(rs.ai)) {
      s.ai.enabled = !!rs.ai.enabled;
      if (typeof rs.ai.provider === 'string' && rs.ai.provider.trim()) s.ai.provider = rs.ai.provider.trim().slice(0, 64);
      if (typeof rs.ai.model === 'string') s.ai.model = rs.ai.model.slice(0, 200);
      if (typeof rs.ai.endpoint === 'string') s.ai.endpoint = rs.ai.endpoint.slice(0, 500);
      if (rs.ai.keys && typeof rs.ai.keys === 'object' && !Array.isArray(rs.ai.keys)) {
        Object.keys(rs.ai.keys).slice(0, 20).forEach(function (k) {
          var key = String(rs.ai.keys[k]);
          if (key.trim()) s.ai.keys[k] = key.slice(0, 1024);
        });
      }
    }
    return s;
  }

  /** Copy of the active values, suitable for storing as a profile snapshot. */
  function snapshotSettings(raw) {
    return sanitizeSettings(raw);
  }

  var SETTINGS_SYNC_FILE = 'peabox-settings.json';

  function settingsSyncFile() {
    return SETTINGS_SYNC_FILE;
  }

  function defaultSettingsSync() {
    return { enabled: false, repo: '', file: SETTINGS_SYNC_FILE, branch: '', lastSyncAt: null };
  }

  function sanitizeSettingsSync(raw) {
    var out = defaultSettingsSync();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    out.enabled = !!raw.enabled;
    if (typeof raw.repo === 'string' && raw.repo.length < 4096) out.repo = raw.repo;
    if (typeof raw.file === 'string' && raw.file.length < 256) {
      var check = validateEntryName(raw.file);
      if (check.ok && /\.json$/i.test(check.value)) out.file = check.value;
    }
    if (typeof raw.branch === 'string' && raw.branch.length < 200) {
      var branch = validateBranchName(raw.branch);
      if (branch.ok) out.branch = branch.value;
    }
    if (typeof raw.lastSyncAt === 'string' && Date.parse(raw.lastSyncAt)) out.lastSyncAt = raw.lastSyncAt;
    out.enabled = out.enabled && !!out.repo;
    return out;
  }

  function defaultSettings() {
    var profiles = {};
    SETTINGS_PROFILE_IDS.forEach(function (id) { profiles[id] = baseSettings(); });
    var s = baseSettings();
    s.activeProfileId = 'default';
    s.profiles = profiles;
    s.sync = defaultSettingsSync();
    return s;
  }

  function defaultState() {
    return {
      version: 2,
      recent: [],
      roots: [],
      lastFolder: null,
      openFiles: [],
      activeFile: null,
      gitMessage: '',
      settings: defaultSettings(),
      activeKits: {},
      kitOnboarding: { status: 'unseen', suggestion: '', updatedAt: '' }
    };
  }

  function sanitizeState(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    var out = base;

    if (Array.isArray(raw.recent)) {
      out.recent = raw.recent.filter(function (x) { return typeof x === 'string' && x.length < 4096; }).slice(0, 15);
    }
    if (Array.isArray(raw.roots)) {
      out.roots = raw.roots.filter(function (x) { return typeof x === 'string' && x.length < 4096; }).slice(0, 12);
    }
    if (typeof raw.lastFolder === 'string') out.lastFolder = raw.lastFolder;
    var open = Array.isArray(raw.openFiles) ? raw.openFiles : (raw.session && Array.isArray(raw.session.openFiles) ? raw.session.openFiles : []);
    out.openFiles = open.filter(function (x) { return typeof x === 'string' && x.length < 4096; }).slice(0, 60);
    if (typeof raw.activeFile === 'string') out.activeFile = raw.activeFile;
    if (typeof raw.gitMessage === 'string') out.gitMessage = raw.gitMessage.slice(0, 5000);
    out.activeKits = sanitizeActiveKits(raw.activeKits);
    out.kitOnboarding = sanitizeKitOnboarding(raw.kitOnboarding);

    var rs = raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings) ? raw.settings : {};
    var s = sanitizeSettings(rs);
    s.profiles = {};

    var rawProfiles = rs.profiles && typeof rs.profiles === 'object' && !Array.isArray(rs.profiles) ? rs.profiles : {};
    Object.keys(rawProfiles).slice(0, 20).forEach(function (rawId) {
      var id = sanitizeSettingsProfileId(rawId);
      if (!id || s.profiles[id]) return;
      var value = rawProfiles[rawId];
      if (value && value.settings && typeof value.settings === 'object' && !Array.isArray(value.settings)) value = value.settings;
      s.profiles[id] = sanitizeSettings(value);
    });
    SETTINGS_PROFILE_IDS.forEach(function (id) {
      if (!s.profiles[id]) s.profiles[id] = baseSettings();
    });

    var requested = rs.activeProfileId === undefined ? 'default' : sanitizeSettingsProfileId(rs.activeProfileId);
    if (!requested || !s.profiles[requested]) requested = 'default';
    s.activeProfileId = requested;
    s.sync = sanitizeSettingsSync(rs.sync);
    out.settings = s;
    return out;
  }

  /** Portable settings bundle for local sync. Files are read/written only by the
   *  main process after an explicit native dialog selection. */
  function exportSettingsBundle(raw) {
    var settings = sanitizeState(raw).settings;
    var portable = sanitizeSettings(settings);
    portable.profiles = {};
    Object.keys(settings.profiles).forEach(function (id) {
      var profile = sanitizeSettings(settings.profiles[id]);
      profile.ai.keys = {}; // never put provider keys in a portable file
      portable.profiles[id] = profile;
    });
    portable.ai.keys = {};
    portable.activeProfileId = settings.activeProfileId;
    return JSON.stringify({ app: 'PeaBox', version: 1, settings: portable }, null, 2) + '\n';
  }

  function parseSettingsBundle(text) {
    var data;
    try { data = JSON.parse(str(text)); }
    catch (err) { return { ok: false, error: 'Invalid settings JSON: ' + err.message }; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'Expected a settings JSON object.' };
    if (data.app && data.app !== 'PeaBox') return { ok: false, error: 'This is not a PeaBox settings file.' };
    var raw = data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings) ? data.settings : data;
    var state = sanitizeState({ settings: raw });
    return { ok: true, settings: state.settings };
  }

  /* ---------------- LSP / JSON-RPC protocol helpers ---------------- */

  /** Compute UTF-8 byte length of a string without Node's Buffer (renderer-safe). */
  function utf8ByteLength(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xD800 && c <= 0xDBFF) { n += 4; i++; }
      else n += 3;
    }
    return n;
  }

  /** Encode a JSON-RPC 2.0 message using LSP stdio framing:
   *  "Content-Length: <bytes>\r\n\r\n" + JSON body. */
  function encodeLSPMessage(obj) {
    var json = JSON.stringify(obj);
    return 'Content-Length: ' + utf8ByteLength(json) + '\r\n\r\n' + json;
  }

  /** Split a raw LSP stdio buffer into complete JSON-RPC messages plus leftover tail. */
  function splitLSPMessages(buffer) {
    var rest = str(buffer);
    var messages = [];
    while (rest.length > 0) {
      var idx = rest.indexOf('\r\n\r\n');
      if (idx < 0) break;
      var header = rest.substring(0, idx);
      var m = header.match(/^Content-Length:\s*(\d+)$/);
      if (!m) break;
      var len = parseInt(m[1], 10);
      var bodyStart = idx + 4;
      if (rest.length < bodyStart + len) break;
      var jsonBody = rest.substring(bodyStart, bodyStart + len);
      var next;
      try { next = JSON.parse(jsonBody); } catch (e) { break; }
      messages.push(next);
      rest = rest.substring(bodyStart + len);
    }
    return { messages: messages, rest: rest };
  }

  /** Check whether a server's declared capabilities include a method.
   *  Accepts either a flat capabilities object or an InitializeResult. */
  function lspMethodCapable(caps, method) {
    if (!caps) return false;
    var c = caps.capabilities ? caps.capabilities : caps;
    if (c[method] !== undefined) return true;
    // Common nested locations for textDocument providers.
    var td = c.textDocument || {};
    var short = method.indexOf('textDocument/') === 0 ? method.slice('textDocument/'.length) : method;
    return td[short] !== undefined;
  }

  /** Map an LSP CompletionItem to a Monaco CompletionItem (minimal subset). */
  function toMonacoCompletionItem(item) {
    if (!item) return null;
    var out = { label: item.label };
    if (item.kind !== undefined) out.kind = item.kind;
    if (item.documentation !== undefined) out.documentation = item.documentation;
    if (item.detail !== undefined) out.detail = item.detail;
    if (item.filterText !== undefined) out.filterText = item.filterText;
    if (item.sortText !== undefined) out.sortText = item.sortText;
    if (item.preselect !== undefined) out.preselect = item.preselect;
    if (item.insertText !== undefined) out.insertText = item.insertText;
    if (item.textEdit !== undefined) out.textEdit = item.textEdit;
    return out;
  }

  /** LSP Position {line, character} -> Monaco position {line, column}. */
  function lspPositionToMonaco(pos) {
    if (!pos) return { line: 0, column: 0 };
    return { line: pos.line, column: pos.character };
  }

  /** Monaco position {line, column} -> LSP Position {line, character}. */
  function monacoPositionToLSP(pos) {
    if (!pos) return { line: 0, character: 0 };
    return { line: pos.line, character: pos.column };
  }

  /** Map an LSP Hover to a Monaco Hover shape. */
  function toMonacoHover(hover) {
    if (!hover) return { contents: [] };
    return { contents: hover.contents, range: hover.range };
  }

  function toMonacoSignatureHelp(help) {
    if (!help) return null;
    return {
      signatures: (help.signatures || []).map(function (s) {
        return { label: s.label, documentation: s.documentation, parameters: (s.parameters || []).map(function (p) { return { label: p.label, documentation: p.documentation }; }) };
      }),
      activeSignature: help.activeSignature || 0,
      activeParameter: help.activeParameter || 0
    };
  }

  /** Map an LSP Location to Monaco's {uri, range}. */
  function toMonacoLocation(loc) {
    if (!loc) return null;
    var uri = loc.uri;
    if (uri && typeof uri === 'object') uri = uri.uri || uri.path || '';
    return { uri: str(uri), range: loc.range };
  }

  /** Create a minimal, transport-agnostic LSP client.
   *  @param {{write:function(string)}} transport - write() receives LSP-framed output.
   *  @returns client with request(), notify(), onData(), onNotification().
   */
  function createLspClient(transport) {
    var write = (transport && transport.write) || function () {};
    var seq = 1;
    var pending = {};
    var buffer = '';
    var listeners = [];

    function dispatch(msg) {
      if (!msg) return;
      if (msg.id !== undefined && msg.id !== null && pending[msg.id]) {
        var p = pending[msg.id];
        delete pending[msg.id];
        if (msg.error) p.reject(new Error((msg.error && msg.error.message) || 'LSP error'));
        else p.resolve(msg.result);
      }
      if (typeof msg.method === 'string') {
        for (var i = 0; i < listeners.length; i++) { try { listeners[i](msg); } catch (e) { /* ignore */ } }
      }
    }

    function onData(chunk) {
      buffer += str(chunk);
      var parsed = splitLSPMessages(buffer);
      buffer = parsed.rest;
      for (var i = 0; i < parsed.messages.length; i++) dispatch(parsed.messages[i]);
    }

    function request(method, params) {
      var id = seq++;
      var promise = new Promise(function (resolve, reject) { pending[id] = { resolve: resolve, reject: reject }; });
      write(encodeLSPMessage({ jsonrpc: '2.0', id: id, method: method, params: params }));
      return promise;
    }

    function notify(method, params) {
      write(encodeLSPMessage({ jsonrpc: '2.0', method: method, params: params }));
    }

    return {
      request: request,
      notify: notify,
      onData: onData,
      onNotification: function (fn) { listeners.push(fn); },
      pendingCount: function () { return Object.keys(pending).length; }
    };
  }

  /**
   * Minimal Debug Adapter Protocol client speaking DAP over stdio frames
   * (same Content-Length framing as LSP, different message shape).
   * @param {{write?: (chunk:string)=>void}} transport
   * @returns {{request:(cmd:string, args?:object)=>Promise, onData:(chunk:string)=>void,
   *            onEvent:(fn:(evt:{event:string, body:object})=>void)=>void, pendingCount:()=>number}}
   */
  function createDapClient(transport) {
    var write = (transport && transport.write) || function () {};
    var seq = 1;
    var pending = {};
    var buffer = '';
    var eventListeners = [];

    function dispatch(msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'response') {
        var p = pending[msg.request_seq];
        if (p) {
          delete pending[msg.request_seq];
          if (msg.success) p.resolve(msg.body !== undefined ? msg.body : true);
          else {
            var message = msg.message;
            if (message && typeof message === 'object' && message.format) message = message.format;
            p.reject(new Error(message || (String(msg.command || 'request') + ' failed')));
          }
        }
        return;
      }
      if (msg.type === 'event' || typeof msg.event === 'string') {
        for (var i = 0; i < eventListeners.length; i++) {
          try { eventListeners[i]({ event: msg.event, body: msg.body }); } catch (e) { /* ignore */ }
        }
      }
    }

    function onData(chunk) {
      buffer += str(chunk);
      var parsed = splitLSPMessages(buffer);
      buffer = parsed.rest;
      for (var i = 0; i < parsed.messages.length; i++) dispatch(parsed.messages[i]);
    }

    function request(cmd, args) {
      var id = seq++;
      var promise = new Promise(function (resolve, reject) { pending[id] = { resolve: resolve, reject: reject }; });
      write(encodeLSPMessage({ seq: id, type: 'request', cmd: cmd, args: args || {} }));
      return promise;
    }

    return {
      request: request,
      onData: onData,
      onEvent: function (fn) { eventListeners.push(fn); },
      pendingCount: function () { return Object.keys(pending).length; }
    };
  }

  /* ---------------- AI provider helpers ---------------- */

  var AI_PROVIDERS = [
    { id: 'openai', label: 'OpenAI', kind: 'openai', endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini', needsKey: true },
    { id: 'anthropic', label: 'Anthropic Claude', kind: 'anthropic', endpoint: 'https://api.anthropic.com/v1', model: 'claude-3-5-sonnet-latest', needsKey: true },
    { id: 'gemini', label: 'Google Gemini', kind: 'openai', endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-1.5-flash', needsKey: true },
    { id: 'openrouter', label: 'OpenRouter', kind: 'openai', endpoint: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', needsKey: true },
    { id: 'opencode', label: 'OpenCode Zen', kind: 'openai', endpoint: 'https://opencode.ai/zen/v1', model: 'gpt-5-nano', needsKey: true },
    { id: 'huggingface', label: 'HuggingFace', kind: 'openai', endpoint: 'https://router.huggingface.co/v1', model: 'meta-llama/Llama-3.3-70B-Instruct', needsKey: true },
    { id: 'ollama', label: 'Ollama (local)', kind: 'ollama', endpoint: 'http://localhost:11434/v1', model: 'qwen2.5-coder:7b', needsKey: false },
    { id: 'azure', label: 'Azure Foundry', kind: 'openai', endpoint: '', model: 'gpt-4o-mini', needsKey: true }
  ];

  function aiProviders() {
    return AI_PROVIDERS.map(function (p) { return Object.assign({}, p); });
  }

  function aiProviderById(id) {
    for (var i = 0; i < AI_PROVIDERS.length; i++) {
      if (AI_PROVIDERS[i].id === id) return Object.assign({}, AI_PROVIDERS[i]);
    }
    return null;
  }

  /** Append a path to an endpoint, keeping any existing ?query string. */
  function aiJoinUrl(endpoint, path) {
    var e = str(endpoint);
    var q = '';
    var qi = e.indexOf('?');
    if (qi >= 0) { q = e.slice(qi); e = e.slice(0, qi); }
    e = e.replace(/\/+$/, '') + path;
    return e + q;
  }

  /** Build inline-completion messages for the chat API. */
  function aiCompletionMessages(language, prefix, suffix) {
    var sys = 'You are PeaBox AI, an inline code completion engine. Continue the code from the cursor. ' +
      'Return ONLY the code to insert at the cursor, with no explanation, no markdown fences, ' +
      'and no repetition of the existing text. If no useful completion exists, return an empty string.';
    var user = 'Language: ' + (language || 'plaintext') + '\n\n' +
      'Code before cursor:\n' + str(prefix) + '\n<<<CURSOR>>>\nCode after cursor:\n' + str(suffix);
    return [{ role: 'system', content: sys }, { role: 'user', content: user }];
  }

  /** Build chat messages for the freeform assistant. */
  function aiChatMessages(question, context) {
    var sys = 'You are PeaBox AI, a coding assistant embedded in a desktop code editor. ' +
      'Answer concisely. When you provide code, use fenced code blocks with the language identified.';
    var user = (context ? 'Context:\n' + str(context) + '\n\n' : '') + str(question);
    return [{ role: 'system', content: sys }, { role: 'user', content: user }];
  }

  /** Build chat messages for AI code generation into a new file. */
  function aiCodegenMessages(filePath, description, existingContent) {
    var sys = 'You are PeaBox AI, a code generation engine. Generate complete, working file content ' +
      'based on the user description. Return ONLY the raw file content, with no markdown fences, ' +
      'no explanations, and no repetition of existing text unless modifying. Use best-practice code.';
    var parts = [];
    if (filePath) parts.push('File: ' + str(filePath));
    if (existingContent) parts.push('Existing content:\n' + str(existingContent).slice(0, 12000));
    parts.push('Description: ' + str(description));
    return [{ role: 'system', content: sys }, { role: 'user', content: parts.join('\n\n') }];
  }

  /** Build chat messages for AI project scaffolding (returns a JSON file plan). */
  function aiScaffoldMessages(description) {
    var sys = 'You are PeaBox AI, a project scaffolding engine. Return ONLY a JSON array of objects ' +
      'with shape {"path": string, "content": string}. Each path is relative to the project root. ' +
      'No markdown fences, no prose, no trailing comments. The JSON must parse cleanly.';
    var user = 'Project description: ' + str(description) +
      '\n\nCreate a sensible, complete minimal project (folders via paths, starter files, package/config).';
    return [{ role: 'system', content: sys }, { role: 'user', content: user }];
  }

  /** Build chat messages for modifying an existing file. */
  function aiEditMessages(filePath, instructions, currentContent) {
    var sys = 'You are PeaBox AI, a code editing engine. Apply the user instructions to the file and ' +
      'return ONLY the full new file content, no markdown fences, no explanation.';
    var user = 'File: ' + str(filePath) + '\n\nCurrent content:\n' + str(currentContent).slice(0, 14000) +
      '\n\nInstructions: ' + str(instructions);
    return [{ role: 'system', content: sys }, { role: 'user', content: user }];
  }

  /** Build an HTTP request descriptor for a chat completion.
   *  @returns {{url:string, headers:Object, body:Object, kind:string}} */
  function buildChatRequest(opts) {
    var o = opts || {};
    var provider = typeof o.provider === 'string' ? aiProviderById(o.provider) : o.provider;
    if (!provider) throw new Error('Unknown AI provider.');
    var key = str(o.key || '');
    var model = str(o.model || provider.model);
    var endpoint = str(o.endpoint || provider.endpoint || '');
    var messages = Array.isArray(o.messages) ? o.messages : [];
    var maxTokens = clamp(o.maxTokens || 1024, 1, 32000);
    var temperature = typeof o.temperature === 'number' ? o.temperature : 0.2;
    if (!endpoint) throw new Error('Endpoint is required for ' + provider.label + '.');
    endpoint = str(endpoint).replace(/\/+$/, '');
    var headers = { 'Content-Type': 'application/json' };
    var body;

    if (provider.kind === 'anthropic') {
      var system = '';
      var rest = [];
      for (var i = 0; i < messages.length; i++) {
        var m = messages[i];
        if (m && m.role === 'system') system += (system ? '\n\n' : '') + str(m.content);
        else rest.push({ role: m && m.role === 'assistant' ? 'assistant' : 'user', content: str(m && m.content) });
      }
      if (key) headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      body = { model: model, max_tokens: maxTokens, messages: rest };
      if (system) body.system = system;
      body.temperature = temperature;
      return { url: aiJoinUrl(endpoint, '/messages'), headers: headers, body: body, kind: 'anthropic' };
    }

    // OpenAI-compatible providers (openai, gemini, openrouter, opencode, huggingface, ollama, azure).
    if (key) {
      if (provider.id === 'azure') headers['api-key'] = key;
      else headers['Authorization'] = 'Bearer ' + key;
    }
    body = { model: model, messages: messages, max_tokens: maxTokens, temperature: temperature };
    return { url: aiJoinUrl(endpoint, '/chat/completions'), headers: headers, body: body, kind: 'openai' };
  }

  /** Extract assistant text from a provider chat response JSON. */
  function parseChatResponse(json, kind) {
    if (!json || typeof json !== 'object') return '';
    if (kind === 'anthropic' || (Array.isArray(json.content) && json.type === 'message')) {
      var parts = Array.isArray(json.content) ? json.content : [];
      return parts.map(function (p) { return str(p && p.text); }).join('');
    }
    var choice = json.choices && json.choices[0];
    if (choice) {
      if (choice.message && typeof choice.message.content === 'string') return choice.message.content;
      if (typeof choice.text === 'string') return choice.text;
    }
    if (typeof json.response === 'string') return json.response; // Ollama native
    return '';
  }

  /** Remove surrounding markdown code fences and trim, for inline insertion. */
  function extractCodeFence(text) {
    if (typeof text !== 'string') return '';
    var t = text.trim();
    var closed = t.match(/^```[a-zA-Z0-9_+.#-]*\r?\n([\s\S]*?)\r?\n?```\s*$/);
    if (closed) return closed[1];
    if (/^```/.test(t)) {
      t = t.replace(/^```[a-zA-Z0-9_+.#-]*\r?\n?/, '').replace(/```\s*$/, '');
    }
    return t;
  }

  /** Mask a secret for display. */
  function maskSecret(value) {
    var v = str(value);
    if (!v) return '';
    if (v.length <= 8) return '••••';
    return v.slice(0, 4) + '…' + v.slice(-4);
  }

  /* ---- Phase 2: MCP, agent review, local context and cost helpers ---- */

  function encodeMcpMessage(message) {
    return JSON.stringify(message) + '\n';
  }

  function parseMcpMessages(raw) {
    return String(raw || '').split(/\r?\n/).map(function (line) {
      var text = line.trim();
      if (!text) return null;
      if (text.indexOf('data:') === 0) text = text.slice(5).trim();
      if (text === '[DONE]') return null;
      try { return JSON.parse(text); } catch { return null; }
    }).filter(Boolean);
  }

  function unifiedDiff(filePath, before, after) {
    var target = normalizePath(filePath || 'file');
    var a = String(before === undefined || before === null ? '' : before).replace(/\r\n/g, '\n').split('\n');
    var b = String(after === undefined || after === null ? '' : after).replace(/\r\n/g, '\n').split('\n');
    var out = ['--- a/' + target, '+++ b/' + target];
    if (a.length * b.length > 640000) {
      out.push('@@ -1,' + a.length + ' +1,' + b.length + ' @@');
      a.forEach(function (line) { out.push('-' + line); });
      b.forEach(function (line) { out.push('+' + line); });
      return out.join('\n') + '\n';
    }
    var dp = [];
    var i, j;
    for (i = 0; i <= a.length; i++) dp.push(new Array(b.length + 1).fill(0));
    for (i = a.length - 1; i >= 0; i--) {
      for (j = b.length - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var lines = [];
    i = 0; j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { lines.push(' ' + a[i]); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { lines.push('-' + a[i]); i++; }
      else { lines.push('+' + b[j]); j++; }
    }
    while (i < a.length) { lines.push('-' + a[i]); i++; }
    while (j < b.length) { lines.push('+' + b[j]); j++; }
    out.push('@@ -1,' + a.length + ' +1,' + b.length + ' @@');
    return out.concat(lines).join('\n') + '\n';
  }

  function parseSkillFile(raw) {
    var body = String(raw || '');
    var meta = {};
    var match = body.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (match) {
      body = body.slice(match[0].length);
      match[1].split(/\r?\n/).forEach(function (line) {
        var at = line.indexOf(':');
        if (at <= 0) return;
        var key = line.slice(0, at).trim();
        var value = line.slice(at + 1).trim().replace(/^["']|["']$/g, '');
        meta[key] = value;
      });
    }
    var name = meta.name || 'Untitled skill';
    var id = String(meta.id || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'skill';
    return {
      id: id,
      name: String(name),
      description: String(meta.description || ''),
      tools: String(meta.tools || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean),
      prompt: body.trim()
    };
  }

  function estimateCost(providerId, model, text) {
    var id = String(providerId || '').toLowerCase();
    var name = String(model || '').toLowerCase();
    var local = id === 'ollama' || id.indexOf('local') >= 0 || name.indexOf('local') >= 0;
    var chars = String(text || '').length;
    var tokens = Math.max(1, Math.ceil(chars / 4));
    var rates = {
      'gpt-4o-mini': [0.15, 0.60],
      'gpt-4o': [2.50, 10.00],
      'claude-3-5-sonnet': [3.00, 15.00],
      'deepseek-chat': [0.27, 1.10]
    };
    var rate = rates[name] || [1.00, 3.00];
    var cost = local ? 0 : (tokens / 1000000) * rate[0];
    return { provider: String(providerId || ''), model: String(model || ''), tokens: tokens, costUsd: Math.round(cost * 1000000) / 1000000, local: local };
  }

  function sanitizeMcpServers(value) {
    var list = Array.isArray(value) ? value : [];
    return list.slice(0, 20).map(function (entry) {
      if (!entry || typeof entry !== 'object') return null;
      var id = String(entry.id || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
      if (!id) return null;
      var transport = entry.transport === 'http' ? 'http' : 'stdio';
      var server = {
        id: id,
        label: String(entry.label || id).slice(0, 120),
        transport: transport,
        enabled: !!entry.enabled,
        builtin: !!entry.builtin
      };
      if (transport === 'http') {
        var url = String(entry.url || '');
        if (!/^https?:\/\//i.test(url)) return null;
        server.url = url.slice(0, 2048);
      } else {
        var command = String(entry.command || '').slice(0, 512);
        if (!command) return null;
        server.command = command;
        server.args = Array.isArray(entry.args) ? entry.args.slice(0, 40).map(function (a) { return String(a).slice(0, 512); }) : [];
      }
      return server;
    }).filter(Boolean);
  }

  function summarizeMcpArgs(args) {
    var text;
    try { text = JSON.stringify(args === undefined ? null : args); } catch { text = String(args); }
    return String(text || '').slice(0, 1200);
  }

  /* Portable data directory resolution. The renderer never chooses this path;
     only main passes its own environment, executable path and marker state. */
  /* Plugin manifest contract. Parsing is pure so the main process and tests
     enforce exactly the same shape before any plugin is registered. */
  var PLUGIN_PERMISSIONS = [
    'commands', 'files.read', 'files.write', 'workspace', 'terminal', 'language', 'theme',
    'network', 'clipboard', 'notifications', 'storage', 'events'
  ];

  var PLUGIN_V2_PERMISSIONS = [
    'network', 'clipboard', 'notifications', 'storage', 'events'
  ];

  function cleanList(value, maxItems, maxLen) {
    var out = [];
    if (!Array.isArray(value)) return out;
    for (var i = 0; i < value.length && out.length < maxItems; i++) {
      var item = str(value[i]).trim().slice(0, maxLen);
      if (item && out.indexOf(item) < 0) out.push(item);
    }
    return out;
  }

  function parsePluginManifest(text) {
    var data;
    try { data = JSON.parse(str(text)); }
    catch (err) { return { ok: false, error: 'Invalid plugin JSON: ' + err.message }; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, error: 'Plugin manifest must be an object.' };
    }
    // apiVersion defaults to 1; only 1 and 2 are accepted.
    var apiVersion = 1;
    if (data.apiVersion !== undefined && data.apiVersion !== null) {
      var rawApi = Number(data.apiVersion);
      if (rawApi !== 1 && rawApi !== 2) {
        return { ok: false, error: 'Plugin apiVersion must be 1 or 2.' };
      }
      apiVersion = rawApi;
    }
    var id = str(data.id).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(id)) {
      return { ok: false, error: 'Plugin id must be 2-64 lowercase characters.' };
    }
    var version = str(data.version).trim();
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
      return { ok: false, error: 'Plugin version must be semver.' };
    }
    var permissions = cleanList(data.permissions, 16, 64);
    var allowedPermissions = apiVersion >= 2 ? PLUGIN_PERMISSIONS : PLUGIN_PERMISSIONS.filter(function (perm) {
      return PLUGIN_V2_PERMISSIONS.indexOf(perm) < 0;
    });
    for (var p = 0; p < permissions.length; p++) {
      if (allowedPermissions.indexOf(permissions[p]) < 0) {
        return { ok: false, error: 'Unknown plugin permission for apiVersion ' + apiVersion + ': ' + permissions[p] };
      }
    }
    var main = str(data.main).trim().replace(/\\/g, '/').replace(/^\.\//, '');
    if (main) {
      var parts = main.split('/');
      if (main.length > 200 || !/\.js$/i.test(main) || /^[A-Za-z]:/.test(main) ||
          main.charAt(0) === '/' ||
          parts.some(function (part) { return !part || part === '.' || part === '..'; })) {
        return { ok: false, error: 'Plugin main must be a safe relative .js path.' };
      }
    }
    var contributions = data.contributions && typeof data.contributions === 'object' &&
      !Array.isArray(data.contributions) ? data.contributions : {};
    var commands = [];
    if (Array.isArray(contributions.commands)) {
      for (var i = 0; i < contributions.commands.length && commands.length < 100; i++) {
        var entry = contributions.commands[i] || {};
        // Command IDs are case-sensitive so first-party keybinding IDs stay stable.
        var cid = str(entry.id).trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
        var label = str(entry.label).trim().slice(0, 120);
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(cid) || !label) continue;
        var command = { id: cid, label: label };
        // v2 supports richer command metadata.
        if (apiVersion >= 2) {
          if (entry.category) command.category = str(entry.category).trim().slice(0, 60);
          if (entry.icon) command.icon = str(entry.icon).trim().slice(0, 60);
        }
        if (!commands.some(function (c) { return c.id === cid; })) {
          commands.push(command);
        }
      }
    }
    return {
      ok: true,
      plugin: {
        id: id,
        apiVersion: apiVersion,
        version: version,
        name: str(data.name || id).trim().slice(0, 120) || id,
        description: str(data.description).trim().slice(0, 500),
        main: main,
        permissions: permissions,
        activationEvents: cleanList(data.activationEvents, 100, 120),
        contributions: {
          commands: commands,
          views: cleanList(contributions.views, 100, 120),
          languages: cleanList(contributions.languages, 100, 120),
          themes: cleanList(contributions.themes, 100, 120),
          snippets: cleanList(contributions.snippets, 100, 120),
          kits: cleanList(contributions.kits, 100, 120)
        }
      }
    };
  }

  /* Builds the source for a Web Worker sandbox. The renderer appends plugin code
     after this bootstrap; the worker never sees window, require or PeaBox IPC. */
  function buildPluginWorkerSource(plugin, source) {
    var p = plugin || {};
    var commands = p.contributions && Array.isArray(p.contributions.commands)
      ? p.contributions.commands.map(function (c) { return str(c && c.id); }) : [];
    var lines = [
      "'use strict';",
      "var __pb = { id: " + JSON.stringify(str(p.id)) + ", permissions: " +
        JSON.stringify(Array.isArray(p.permissions) ? p.permissions : []) +
        ", commands: " + JSON.stringify(commands) +
        ", handlers: Object.create(null), pending: Object.create(null), seq: 0, events: Object.create(null) };",
      "function __str(value) { return value === null || value === undefined ? '' : String(value); }",
      "function __has(name) { return __pb.permissions.indexOf(name) >= 0; }",
      "function __deny(name) { return Promise.reject(new Error('Plugin lacks permission: ' + name)); }",
      "function __call(method, params) {",
      "  var id = __pb.id + ':' + (++__pb.seq);",
      "  var promise = new Promise(function (resolve, reject) { __pb.pending[id] = { resolve: resolve, reject: reject }; });",
      "  self.postMessage({ type: 'call', id: id, method: method, params: params || {} });",
      "  return promise;",
      "}",
      "self.peabox = {",
      "  id: __pb.id,",
      "  registerHandler: function (id, handler) {",
      "    if (!__has('commands')) return false;",
      "    var command = __str(id).trim();",
      "    if (__pb.commands.indexOf(command) < 0 || typeof handler !== 'function') return false;",
      "    __pb.handlers[command] = handler;",
      "    return true;",
      "  },",
      "  showMessage: function (message) {",
      "    return __has('commands') ? __call('showMessage', { message: __str(message).slice(0, 500) }) : __deny('commands');",
      "  },",
      "  getActiveFile: function () {",
      "    return __has('files.read') ? __call('getActiveFile', {}) : __deny('files.read');",
      "  },",
      "  getActiveText: function () {",
      "    return __has('files.read') ? __call('getActiveText', {}) : __deny('files.read');",
      "  },",
      "  // v2 event API (requires 'events' permission)",
      "  on: function (eventName, handler) {",
      "    if (!__has('events')) return false;",
      "    var eventId = __pb.id + ':' + eventName;",
      "    if (typeof handler !== 'function') return false;",
      "    __pb.events[eventId] = handler;",
      "    return true;",
      "  },",
      "  emit: function (eventName, data) {",
      "    if (!__has('events')) return false;",
      "    var eventId = __pb.id + ':' + eventName;",
      "    self.postMessage({ type: 'event', eventName: eventName, data: data, eventId: eventId });",
      "    return true;",
      "  },",
      "  once: function (eventName, handler) {",
      "    if (!__has('events')) return false;",
      "    var eventId = __pb.id + ':' + eventName;",
      "    if (typeof handler !== 'function') return false;",
      "    var wrapper = function (data) {",
      "      handler(data);",
      "      delete __pb.events[eventId];",
      "    };",
      "    __pb.events[eventId] = wrapper;",
      "    return true;",
      "  }",
      "};",
      "self.onmessage = function (event) {",
      "  var msg = (event && event.data) || {};",
      "  // v2 event handling",
      "  if (msg.type === 'event') {",
      "    var eventData = msg.eventData || {};",
      "    var eventName = eventData.eventName;",
      "    var eventId = eventData.eventId;",
      "    if (eventData.type === 'on' && __pb.events && __pb.events[eventId]) {",
      "      // Register event handler",
      "      __pb.events = __pb.events || {};",
      "      __pb.events[eventId] = eventData.handler;",
      "      return;",
      "    }",
      "    if (eventData.type === 'emit' && __pb.events) {",
      "      var eventId = msg.eventId || (p.id + ':' + eventName);",
      "      if (__pb.events[eventId]) {",
      "        var args = [];",
      "        for (var i = 1; i < msg.args.length; i++) { args.push(msg.args[i]); }",
      "        __pb.events[eventId].apply(this, args);",
      "        return;",
      "      }",
      "    }",
      "  }",
      "  if (msg.type === 'callResult') {",
      "    var pending = __pb.pending[msg.id];",
      "    if (!pending) return;",
      "    delete __pb.pending[msg.id];",
      "    if (msg.ok) pending.resolve(msg.value); else pending.reject(new Error(__str(msg.error)));",
      "    return;",
      "  }",
      "  if (msg.type === 'invoke') {",
      "    var handler = __pb.handlers[msg.id];",
      "    if (!handler) { self.postMessage({ type: 'result', id: msg.callId, ok: false, error: 'No handler for ' + __str(msg.id) }); return; }",
      "    Promise.resolve().then(function () { return handler(msg.args || {}); }).then(",
      "      function (value) { self.postMessage({ type: 'result', id: msg.callId, ok: true, value: value === undefined ? null : value }); },",
      "      function (err) { self.postMessage({ type: 'result', id: msg.callId, ok: false, error: __str(err && err.message || err) }); }",
      "    );",
      "  }",
      "};",
      str(source),
      "self.postMessage({ type: 'ready', pluginId: __pb.id });"
    ];
    return lines.join('\n');
  }

  /* Static plugin registry contract. Entries carry hash and signature metadata;
     main verifies signatures with a launcher-provided public key. */
  var REGISTRY_VERSION = 1;

  function parsePluginRegistry(text) {
    var data;
    try { data = JSON.parse(str(text)); }
    catch (err) { return { ok: false, error: 'Invalid registry JSON: ' + err.message }; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, error: 'Plugin registry must be an object.' };
    }
    if (data.version !== REGISTRY_VERSION) {
      return { ok: false, error: 'Unsupported plugin registry version.' };
    }
    if (!Array.isArray(data.plugins) || data.plugins.length > 200) {
      return { ok: false, error: 'Plugin registry must contain at most 200 entries.' };
    }
    var plugins = [];
    for (var i = 0; i < data.plugins.length; i++) {
      var row = data.plugins[i] || {};
      var base = parsePluginManifest(JSON.stringify({
        id: row.id, version: row.version, main: row.main,
        name: row.name, description: row.description
      }));
      if (!base.ok) return { ok: false, error: 'Invalid registry entry: ' + base.error };
      var sha = str(row.sha256).trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(sha)) {
        return { ok: false, error: 'Registry entry needs a SHA-256 hash.' };
      }
      var signature = str(row.signature).trim();
      if (signature && !/^[A-Za-z0-9+/=_-]{1,512}$/.test(signature)) {
        return { ok: false, error: 'Registry signature is malformed.' };
      }
      if (plugins.some(function (p) { return p.id === base.plugin.id; })) continue;
      plugins.push({
        id: base.plugin.id,
        version: base.plugin.version,
        name: base.plugin.name,
        description: base.plugin.description,
        publisher: str(row.publisher || 'community').trim().slice(0, 120) || 'community',
        main: base.plugin.main,
        sha256: sha,
        signature: signature,
        signatureVerified: false
      });
    }
    return { ok: true, registry: { version: REGISTRY_VERSION, plugins: plugins } };
  }

  /* Declarative role kits. A kit carries no executable code: it describes an
     allowlisted settings patch, plugin references, snippets and task templates.
     Applying a kit only changes settings values that survive sanitization. */
  var KIT_VERSION = 1;
  var KIT_SETTING_KEYS = [
    'theme', 'monacoTheme', 'fontSize', 'fontFamily', 'tabSize', 'wordWrap',
    'minimap', 'autoSave', 'autoSaveDelay', 'formatOnSave',
    'formatOnSaveLanguages', 'profileFormatOnSave', 'profileFormatOnSaveIds',
    'stickyScroll', 'terminalFontSize', 'terminalShell', 'excludes',
    'sidebarWidth', 'panelHeight', 'showSidebar'
  ];

  function hasKitKey(value, key) {
    return Object.prototype.hasOwnProperty.call(value || {}, key);
  }

  function cleanKitId(raw) {
    return str(raw).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '').slice(0, 64);
  }

  function cleanKitText(raw, max) {
    return str(raw).trim().slice(0, max);
  }

  function sanitizeKitSnippets(raw) {
    var snippets = [];
    var rows = Array.isArray(raw) ? raw : [];
    for (var i = 0; i < rows.length && snippets.length < 100; i++) {
      var row = rows[i] || {};
      var language = str(row.language).trim().toLowerCase()
        .replace(/[^a-z0-9+#-]+/g, '-').slice(0, 40);
      var prefix = cleanKitText(row.prefix, 60);
      var body = str(row.body).slice(0, 2000);
      if (!language || !prefix || !body) continue;
      if (snippets.some(function (item) {
        return item.language === language && item.prefix === prefix;
      })) continue;
      snippets.push({ language: language, prefix: prefix, body: body });
    }
    return snippets;
  }

  function sanitizeKitTasks(raw) {
    var tasks = [];
    var rows = Array.isArray(raw) ? raw : [];
    for (var i = 0; i < rows.length && tasks.length < 100; i++) {
      var task = rows[i] || {};
      var id = str(task.id).trim().replace(/[^A-Za-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '').slice(0, 64);
      var label = cleanKitText(task.label, 120);
      var command = cleanKitText(task.command, 500);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(id) || !label || !command) continue;
      if (/[\u0000-\u001f\u007f]/.test(command)) continue;
      if (tasks.some(function (item) { return item.id === id; })) continue;
      tasks.push({ id: id, label: label, command: command });
    }
    return tasks;
  }

  function kitSettingsPatch(raw) {
    var source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    var candidate = {};
    var found = false;
    for (var i = 0; i < KIT_SETTING_KEYS.length; i++) {
      var key = KIT_SETTING_KEYS[i];
      if (!hasKitKey(source, key)) continue;
      candidate[key] = source[key];
      found = true;
    }
    if (!found) return {};
    var clean = sanitizeSettings(candidate);
    // theme and monacoTheme must stay coherent when a kit only sets the theme.
    if (hasKitKey(candidate, 'theme') && !hasKitKey(candidate, 'monacoTheme')) {
      candidate.monacoTheme = clean.monacoTheme;
    }
    var patch = {};
    for (var j = 0; j < KIT_SETTING_KEYS.length; j++) {
      var name = KIT_SETTING_KEYS[j];
      if (hasKitKey(candidate, name)) patch[name] = clean[name];
    }
    return patch;
  }

  function parseKitManifest(text) {
    var data;
    try { data = JSON.parse(str(text)); }
    catch (err) { return { ok: false, error: 'Invalid kit JSON: ' + err.message }; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, error: 'Kit manifest must be an object.' };
    }
    if (data.schema !== KIT_VERSION) {
      return { ok: false, error: 'Unsupported kit manifest schema.' };
    }
    var id = cleanKitId(data.id);
    if (!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(id)) {
      return { ok: false, error: 'Kit id must be 2-64 lowercase characters.' };
    }
    var version = str(data.version).trim();
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
      return { ok: false, error: 'Kit version must be semver.' };
    }

    var plugins = cleanList(data.plugins, 50, 64).filter(function (pluginId) {
      return /^[a-z0-9][a-z0-9._-]{1,63}$/.test(pluginId);
    });
    var snippets = sanitizeKitSnippets(data.snippets);
    var tasks = sanitizeKitTasks(data.tasks);

    return {
      ok: true,
      kit: {
        id: id,
        version: version,
        name: cleanKitText(data.name, 120) || id,
        description: cleanKitText(data.description, 500),
        author: cleanKitText(data.author, 120) || 'PeaBox',
        settings: kitSettingsPatch(data.settings),
        plugins: plugins,
        snippets: snippets,
        tasks: tasks
      }
    };
  }

  function applyKitSettings(settings, kit) {
    var out = sanitizeSettings(settings);
    var patch = kit && kit.settings && typeof kit.settings === 'object' &&
      !Array.isArray(kit.settings) ? kit.settings : {};
    var clean = kitSettingsPatch(patch);
    for (var i = 0; i < KIT_SETTING_KEYS.length; i++) {
      var key = KIT_SETTING_KEYS[i];
      if (hasKitKey(clean, key)) out[key] = clean[key];
    }
    return out;
  }

  /** Stored activation record. Only sanitized settings values and inert text
   *  contributions are kept; no task command is run while applying a kit. */
  function sanitizeKitActivation(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var id = cleanKitId(raw.kitId || raw.id);
    if (!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(id)) return null;
    var version = str(raw.version).trim();
    if (version && !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) version = '';
    var out = {
      kitId: id,
      version: version,
      name: cleanKitText(raw.name, 120) || id,
      baseline: kitSettingsPatch(raw.baseline),
      snippets: sanitizeKitSnippets(raw.snippets),
      tasks: sanitizeKitTasks(raw.tasks)
    };
    var applied = str(raw.appliedAt);
    if (/^\d{4}-\d{2}-\d{2}T/.test(applied)) out.appliedAt = applied.slice(0, 40);
    return out;
  }

  /* Role choices are inert UI data: each maps to at most one reviewed kit. */
  var KIT_ROLES = [
    { id: 'web', label: 'Web / JavaScript', hint: 'Sites, apps and TypeScript', kitId: 'peabox.web' },
    { id: 'python', label: 'Python / Data', hint: 'Scripts, notebooks and tests', kitId: 'peabox.python' },
    { id: 'go', label: 'Go / Services', hint: 'APIs, containers and cloud', kitId: 'peabox.go' },
    { id: 'rust', label: 'Rust / Systems', hint: 'Cargo, clippy and Rust', kitId: 'peabox.rust' },
    { id: 'java', label: 'Java / Enterprise', hint: 'Maven, Gradle and Spring', kitId: 'peabox.java' },
    { id: 'php', label: 'PHP / Web', hint: 'Composer, Pint and Laravel', kitId: 'peabox.php' },
    { id: 'mobile', label: 'Mobile', hint: 'Flutter and React Native', kitId: 'peabox.mobile' },
    { id: 'devops', label: 'DevOps / SRE', hint: 'Terraform, YAML and SSH', kitId: 'peabox.devops' },
    { id: 'student', label: 'Student / Teacher', hint: 'Classroom and portable notes', kitId: 'peabox.education' }
  ];

  function kitRoles() {
    return KIT_ROLES.map(function (role) {
      return { id: role.id, label: role.label, hint: role.hint, kitId: role.kitId };
    });
  }

  function suggestKitForRole(role) {
    var id = cleanKitId(role);
    for (var i = 0; i < KIT_ROLES.length; i++) {
      if (KIT_ROLES[i].id === id) {
        return {
          id: KIT_ROLES[i].id,
          label: KIT_ROLES[i].label,
          hint: KIT_ROLES[i].hint,
          kitId: KIT_ROLES[i].kitId
        };
      }
    }
    return null;
  }

  /** First-run kit picker state. Only a bounded status, kit id and timestamp
   *  are persisted; onboarding never auto-applies a kit by itself. */
  function sanitizeKitOnboarding(raw) {
    var out = { status: 'unseen', suggestion: '', updatedAt: '' };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    var status = str(raw.status).trim().toLowerCase();
    if (status === 'dismissed' || status === 'completed') out.status = status;
    var suggestion = cleanKitId(raw.suggestion || raw.kitId);
    if (/^[a-z0-9][a-z0-9._-]{1,63}$/.test(suggestion)) out.suggestion = suggestion;
    var updated = str(raw.updatedAt);
    if (/^\d{4}-\d{2}-\d{2}T/.test(updated)) out.updatedAt = updated.slice(0, 40);
    return out;
  }

  function sanitizeActiveKits(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).slice(0, 20).forEach(function (rawId) {
      var id = sanitizeSettingsProfileId(rawId);
      if (!id || out[id]) return;
      var activation = sanitizeKitActivation(raw[id]);
      if (activation) out[id] = activation;
    });
    return out;
  }

  /** Restores the values captured before a kit was applied. Keys the kit never
   *  changed are left untouched, so unrelated settings survive a switch. */
  function restoreKitSettings(settings, activation) {
    var out = sanitizeSettings(settings);
    var baseline = kitSettingsPatch(activation && activation.baseline);
    for (var i = 0; i < KIT_SETTING_KEYS.length; i++) {
      var key = KIT_SETTING_KEYS[i];
      if (hasKitKey(baseline, key)) out[key] = baseline[key];
    }
    return out;
  }

  /** Canonical, re-parsable JSON for native-dialog kit export. */
  function serializeKitManifest(kit) {
    var source = { schema: KIT_VERSION, version: '1.0.0' };
    if (kit && typeof kit === 'object' && !Array.isArray(kit)) {
      Object.keys(kit).forEach(function (key) { source[key] = kit[key]; });
    }
    var parsed = parseKitManifest(JSON.stringify(source));
    if (!parsed.ok) return '';
    return JSON.stringify(Object.assign({ schema: KIT_VERSION }, parsed.kit), null, 2) + '\n';
  }

  /* Workspace-local team policy. It is declarative data in the opened project,
     never a remote control surface. An absent or unreadable policy leaves the
     existing local-first behavior unchanged. */
  var TEAM_POLICY_FILE = '.peabox/team-policy.json';
  var MAX_TEAM_POLICY_BYTES = 64 * 1024;

  function teamPolicyFile() {
    return TEAM_POLICY_FILE;
  }

  function defaultTeamPolicy() {
    return { schema: 1, name: '', kitAllowlist: [], kitDenylist: [], roles: [], actionAllowlist: [], actionDenylist: [] };
  }

  function sanitizeTeamPolicyDetailed(raw) {
    var policy = defaultTeamPolicy();
    var violations = [];
    var seenRole = Object.create(null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.schema !== 1) {
      return { ok: false, policy: null, violations: ['Team policy must be a schema 1 JSON object.'] };
    }
    if (typeof raw.name === 'string') policy.name = str(raw.name).trim().slice(0, 80);

    ['kitAllowlist', 'kitDenylist'].forEach(function (key) {
      var rows = Array.isArray(raw[key]) ? raw[key] : [];
      var seen = Object.create(null);
      for (var i = 0; i < rows.length && policy[key].length < 100; i++) {
        var original = str(rows[i]).trim();
        var id = cleanKitId(original);
        if (!id || id !== original.toLowerCase()) {
          violations.push('Invalid ' + key + ' entry at index ' + i + '.');
          continue;
        }
        if (seen[id]) {
          violations.push('Duplicate ' + key + ' entry: ' + id + '.');
          continue;
        }
        seen[id] = true;
        policy[key].push(id);
      }
    });
    if (policy.kitAllowlist.length && policy.kitDenylist.some(function (id) {
      return policy.kitAllowlist.indexOf(id) >= 0;
    })) {
      violations.push('A kit appears in both the allowlist and denylist; denylist wins.');
    }

    // roles
    if (Array.isArray(raw.roles)) {
      for (var i = 0; i < raw.roles.length && policy.roles.length < 100; i++) {
        var role = str(raw.roles[i]).trim();
        if (!role) {
          violations.push('Empty role entry at index ' + i + '.');
          continue;
        }
        var validRole = /^[a-z0-9][a-z0-9._-]{0,63}$/.test(role);
        if (!validRole) {
          violations.push('Invalid role name at index ' + i + ': ' + role);
          continue;
        }
        var roleId = role.toLowerCase();
        if (seenRole[roleId]) {
          violations.push('Duplicate role entry: ' + role);
          continue;
        }
        seenRole[roleId] = true;
        policy.roles.push(role);
      }
    }

    // actionAllowlist
    if (Array.isArray(raw.actionAllowlist)) {
      var validActions = [];
      var seenAction = Object.create(null);
      for (var i = 0; i < raw.actionAllowlist.length && policy.actionAllowlist.length < 100; i++) {
        var act = str(raw.actionAllowlist[i]).trim();
        if (!act) { violations.push('Empty actionAllowlist entry at index ' + i + '.'); continue; }
        if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(act)) { violations.push('Invalid actionAllowlist entry at index ' + i + ': ' + act); continue; }
        var actId = act.toLowerCase();
        if (seenAction[actId]) { violations.push('Duplicate actionAllowlist entry: ' + act); continue; }
        seenAction[actId] = true;
        validActions.push(act);
      }
      policy.actionAllowlist = validActions;
    }

    // actionDenylist
    if (Array.isArray(raw.actionDenylist)) {
      var validDenials = [];
      var seenDeniedAction = Object.create(null);
      for (var i = 0; i < raw.actionDenylist.length && policy.actionDenylist.length < 100; i++) {
        var act = str(raw.actionDenylist[i]).trim();
        if (!act) { violations.push('Empty actionDenylist entry at index ' + i + '.'); continue; }
        if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(act)) { violations.push('Invalid actionDenylist entry at index ' + i + ': ' + act); continue; }
        var actId = act.toLowerCase();
        if (seenDeniedAction[actId]) { violations.push('Duplicate actionDenylist entry: ' + act); continue; }
        seenDeniedAction[actId] = true;
        validDenials.push(act);
      }
      policy.actionDenylist = validDenials;
    }

    return { ok: true, policy: policy, violations: violations.slice(0, 20) };
  }

  function sanitizeTeamPolicy(raw) {
    return sanitizeTeamPolicyDetailed(raw).policy;
  }

  function parseTeamPolicy(text) {
    if (typeof text !== 'string' || utf8ByteLength(text) > MAX_TEAM_POLICY_BYTES) {
      return { ok: false, policy: null, violations: [], error: 'Team policy is too large.' };
    }
    var raw;
    try { raw = JSON.parse(text); }
    catch { return { ok: false, policy: null, violations: [], error: 'Team policy is not valid JSON.' }; }
    var checked = sanitizeTeamPolicyDetailed(raw);
    return {
      ok: checked.ok,
      policy: checked.policy,
      violations: checked.violations,
      error: checked.ok ? '' : checked.violations[0] || 'Invalid team policy.'
    };
  }

  function serializeTeamPolicy(policy) {
    var clean = sanitizeTeamPolicy(policy);
    if (!clean) return '';
    return JSON.stringify({
      schema: 1,
      name: clean.name,
      kitAllowlist: clean.kitAllowlist.slice().sort(),
      kitDenylist: clean.kitDenylist.slice().sort(),
      roles: clean.roles,
      actionAllowlist: clean.actionAllowlist,
      actionDenylist: clean.actionDenylist
    }, null, 2) + '\n';
  }

  function teamPolicyAllowsKit(policy, kitId) {
    if (!policy || typeof policy !== 'object') return true;
    var id = cleanKitId(kitId);
    if (!id) return false;
    var deny = Array.isArray(policy.kitDenylist) ? policy.kitDenylist : [];
    if (deny.indexOf(id) >= 0) return false;
    var allow = Array.isArray(policy.kitAllowlist) ? policy.kitAllowlist : [];
    return !allow.length || allow.indexOf(id) >= 0;
  }

  function teamPolicyAllowsAction(policy, action, role) {
    if (!policy || typeof policy !== 'object') return true;
    var actionId = cleanActionId(action);
    if (!actionId) return false;
    var deny = Array.isArray(policy.actionDenylist) ? policy.actionDenylist : [];
    if (deny.indexOf(actionId) >= 0) return false;
    var allow = Array.isArray(policy.actionAllowlist) ? policy.actionAllowlist : [];
    return !allow.length || allow.indexOf(actionId) >= 0;
  }

  function cleanActionId(action) {
    if (typeof action !== 'string') return null;
    var parts = action.split('/');
    if (parts.length !== 2) return null;
    var ns = parts[0].trim();
    var act = parts[1].trim();
    if (!ns || !act) return null;
    // simple allowlist: only ns/act where act is alphanumeric/dash/underscore
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(ns)) return null;
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(act)) return null;
    return ns + '/' + act;
  }

  /* Workspace-local remote descriptors. A workspace can keep a local JSON file
     at `.peabox/remotes.json` describing available remote endpoints (SSH, WSL,
     devcontainer, Docker exec). The renderer only reads this file; there is no
     daemon, no listening socket, and no auto-connect. Every descriptor is
     validated against workspace roots and the command line is constructed with
     quoted arguments (shell: false). Connection must be initiated through the
     existing terminal flow using PB.sshCommand / PB.dockerCommand etc. */
  var REMOTE_WORKSPACE_FILE = '.peabox/remotes.json';
  var REMOTE_WORKSPACE_LIMIT_BYTES = 64 * 1024;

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
    var checked = sanitizeRemoteWorkspaceRaw(raw);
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
    }, null, 2) + '\\n';
  }

  function remoteWorkspaceValidDescriptor(host, type, port) {
    if (!host || typeof host !== 'string' || host.trim().length === 0) return false;
    if (type !== 'ssh' && type !== 'wsl' && type !== 'devcontainer' && type !== 'docker') return false;
    if (port < 1 || port > 65535) return false;
    return true;
  }

  /* Workspace-local pairing descriptor. A workspace can keep a local JSON file
     at `.peabox/pairing.json` describing a peer-to-peer collaboration session.
     No daemon, no listening socket — only an offline descriptor for relay connection info. */
  var PAIRING_FILE = '.peabox/pairing.json';
  var PAIRING_LIMIT_BYTES = 64 * 1024;

  function pairingFile() {
    return PAIRING_FILE;
  }

  function defaultPairing() {
    return { schemas: 1, pairingId: '', peers: [] };
  }

  function sanitizePairingRaw(raw) {
    var pairing = defaultPairing();
    var violations = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.schemas !== 1) {
      return { ok: false, pairing: null, violations: ['Pairing descriptor must be a schema 1 JSON object.'] };
    }
    if (typeof raw.pairingId === 'string') pairing.pairingId = str(raw.pairingId).trim().slice(0, 64);
    if (Array.isArray(raw.peers)) {
      var seen = Object.create(null);
      for (var i = 0; i < raw.peers.length && pairing.peers.length < 20; i++) {
        var peer = raw.peers[i];
        if (!peer || typeof peer !== 'object') {
          violations.push('Invalid peer entry at index ' + i + '.');
          continue;
        }
        var id = str(peer.id || '').trim();
        if (!id) {
          violations.push('Peer at index ' + i + ' is missing an id.');
          continue;
        }
        if (seen[id]) {
          violations.push('Duplicate peer id at index ' + i + ': ' + id);
          continue;
        }
        seen[id] = true;
        var role = str(peer.role || 'guest').trim().toLowerCase();
        if (role !== 'host' && role !== 'guest') role = 'guest';
        pairing.peers.push({ id: id, role: role });
      }
    }
    return { ok: true, pairing: pairing, violations: violations.slice(0, 20) };
  }

  function sanitizePairing(raw) {
    return sanitizePairingRaw(raw).pairing;
  }

  function parsePairing(text) {
    if (typeof text !== 'string' || utf8ByteLength(text) > PAIRING_LIMIT_BYTES) {
      return { ok: false, pairing: null, violations: [], error: 'Pairing descriptor is too large.' };
    }
    var raw;
    try { raw = JSON.parse(text); }
    catch { return { ok: false, pairing: null, violations: [], error: 'Pairing descriptor is not valid JSON.' }; }
    var checked = sanitizePairingRaw(raw);
    return {
      ok: checked.ok,
      pairing: checked.pairing,
      violations: checked.violations || [],
      error: checked.ok ? '' : checked.violations[0] || 'Invalid pairing descriptor.'
    };
  }

  function serializePairing(pairing) {
    var clean = sanitizePairing(pairing);
    if (!clean) return '';
    return JSON.stringify({
      schemas: 1,
      pairingId: clean.pairingId,
      peers: clean.peers.slice()
    }, null, 2) + '\n';
  }

  /* Platform-aware guidance when node-pty has no matching native binary. */
  function terminalGuidance(platform, detail) {
    var p = str(platform || (typeof process !== 'undefined' && process.platform) || '');
    var steps;
    if (p === 'win32') {
      steps = 'Install "Desktop development with C++" from Visual Studio Build Tools.';
    } else if (p === 'darwin') {
      steps = 'Install Xcode Command Line Tools with `xcode-select --install`.';
    } else if (p === 'linux') {
      steps = 'Install a C++ toolchain (`build-essential`) and Python 3.';
    } else {
      steps = 'Install the native build toolchain for this platform.';
    }
    return 'The integrated terminal needs node-pty. ' + steps +
      ' Then run `npx electron-builder install-app-deps` and restart PeaBox. ' +
      str(detail || '').slice(0, 300);
  }

  /* Dependency-free translation primitives. Renderer bundles register their
     own dictionaries; missing keys fall back to English or the caller text. */
  function createTranslator(bundles, locale) {
    var tables = bundles && typeof bundles === 'object' && !Array.isArray(bundles) ? bundles : {};
    var english = tables.en && typeof tables.en === 'object' ? tables.en : {};
    var current = 'en';

    function has(table, key) { return Object.prototype.hasOwnProperty.call(table || {}, key); }

    function interpolate(value, vars) {
      return str(value).replace(/\{\{\s*([\w.-]+)\s*\}\}/g, function (_, key) {
        return vars && has(vars, key) ? str(vars[key]) : '';
      });
    }

    function setLocale(value) {
      var candidate = str(value).toLowerCase().replace(/^([a-z]+).*$/, '$1');
      current = has(tables, candidate) ? candidate : 'en';
      return current;
    }

    setLocale(locale || 'en');

    return {
      setLocale: setLocale,
      locale: function () { return current; },
      available: function () { return Object.keys(tables).sort(); },
      t: function (key, fallback, vars) {
        var table = tables[current] || english;
        var value = has(table, key) ? table[key] : (has(english, key) ? english[key] : fallback);
        return interpolate(value === undefined || value === null ? key : value, vars);
      }
    };
  }

  function portableDataDir(options) {
    var src = options && typeof options === 'object' && !Array.isArray(options) ? options : {};
    var env = src.env && typeof src.env === 'object' ? src.env : {};
    var platform = str(src.platform || (typeof process !== 'undefined' && process.platform) || '');
    var sep = platform === 'win32' ? '\\' : '/';
    var name = 'PeaBox-IDE-Data';

    function clean(value) { return str(value).replace(/[\\/]+$/, ''); }
    function join(base, child) {
      var root = clean(base);
      return root ? root + sep + child : child;
    }
    function result(active, dir, base, bases, reason) {
      return { active: !!active, dir: clean(dir), base: clean(base), bases: bases || [], reason: str(reason) };
    }

    var explicit = clean(env.PB_PORTABLE_DIR);
    if (explicit) return result(true, explicit, dirname(explicit), [dirname(explicit)], 'PB_PORTABLE_DIR');

    var portableExeDir = clean(env.PORTABLE_EXECUTABLE_DIR);
    if (portableExeDir) {
      return result(true, join(portableExeDir, name), portableExeDir, [portableExeDir], 'PORTABLE_EXECUTABLE_DIR');
    }

    var execPath = clean(src.execPath);
    var bases = [];
    if (execPath) {
      var normalized = execPath.replace(/\\/g, '/');
      if (platform === 'darwin' && /\/Contents\/MacOS\//.test(normalized)) {
        var bundle = dirname(dirname(dirname(execPath)));
        bases = [dirname(bundle), bundle];
      } else {
        bases = [dirname(execPath)];
      }
    }

    var forced = str(env.PB_PORTABLE) === '1' || src.marker === true;
    if (!forced || !bases.length) return result(false, '', '', bases, '');
    var why = str(env.PB_PORTABLE) === '1' ? 'PB_PORTABLE' : 'marker';
    return result(true, join(bases[0], name), bases[0], bases, why);
  }

  return {
    DEFAULT_EXCLUDES: DEFAULT_EXCLUDES,
    encodeMcpMessage: encodeMcpMessage,
    parseMcpMessages: parseMcpMessages,
    unifiedDiff: unifiedDiff,
    parseSkillFile: parseSkillFile,
    estimateCost: estimateCost,
    sanitizeMcpServers: sanitizeMcpServers,
    summarizeMcpArgs: summarizeMcpArgs,
    createTranslator: createTranslator,
    PLUGIN_PERMISSIONS: PLUGIN_PERMISSIONS,
    parsePluginManifest: parsePluginManifest,
    parsePluginRegistry: parsePluginRegistry,
    parseKitManifest: parseKitManifest,
    kitSettingsPatch: kitSettingsPatch,
    applyKitSettings: applyKitSettings,
    sanitizeKitActivation: sanitizeKitActivation,
    sanitizeActiveKits: sanitizeActiveKits,
    sanitizeKitOnboarding: sanitizeKitOnboarding,
    kitRoles: kitRoles,
    suggestKitForRole: suggestKitForRole,
    restoreKitSettings: restoreKitSettings,
    serializeKitManifest: serializeKitManifest,
    KIT_SETTING_KEYS: KIT_SETTING_KEYS,
    TEAM_POLICY_FILE: TEAM_POLICY_FILE,
    MAX_TEAM_POLICY_BYTES: MAX_TEAM_POLICY_BYTES,
    teamPolicyFile: teamPolicyFile,
    defaultTeamPolicy: defaultTeamPolicy,
    sanitizeTeamPolicy: sanitizeTeamPolicy,
    parseTeamPolicy: parseTeamPolicy,
    serializeTeamPolicy: serializeTeamPolicy,
    teamPolicyAllowsKit: teamPolicyAllowsKit,
    teamPolicyAllowsAction: teamPolicyAllowsAction,
    buildPluginWorkerSource: buildPluginWorkerSource,
    terminalGuidance: terminalGuidance,
    portableDataDir: portableDataDir,
    LANGUAGES: LANGUAGES,
    str: str,
    basename: basename,
    dirname: dirname,
    extname: extname,
    normalizeLanguage: normalizeLanguage,
    fileBadge: fileBadge,
    languageProfiles: languageProfiles,
    detectLanguageProfiles: detectLanguageProfiles,
    profileForLanguage: profileForLanguage,
    defaultKeyBindings: defaultKeyBindings,
    normalizeKeyBinding: normalizeKeyBinding,
    effectiveKeybindings: effectiveKeybindings,
    keyFromEvent: keyFromEvent,
    findKeyBinding: findKeyBinding,
    keybindingConflicts: keybindingConflicts,
    exportKeybindings: exportKeybindings,
    parseKeybindingsJson: parseKeybindingsJson,
    escapeHtml: escapeHtml,
    clamp: clamp,
    normalizePath: normalizePath,
    isSubPath: isSubPath,
    splitExcludes: splitExcludes,
    quoteCmdArg: quoteCmdArg,
    taskCommand: taskCommand,
    sshCommand: sshCommand,
    dockerCommand: dockerCommand,
    fuzzyMatch: fuzzyMatch,
    escapeRegExp: escapeRegExp,
    scorePathMatch: scorePathMatch,
    fuzzyMatchFiles: fuzzyMatchFiles,
    fuzzyMatchCommands: fuzzyMatchCommands,
    parseGitStatus: parseGitStatus,
    parseGitStatusPorcelain: parseGitStatusPorcelain,
    parseGitLog: parseGitLog,
    parseGitBlame: parseGitBlame,
    parseDiffHunks: parseDiffHunks,
    parseGitHunks: parseGitHunks,
    buildHunkPatch: buildHunkPatch,
    boundaryMatch: boundaryMatch,
    validateEntryName: validateEntryName,
    validateBranchName: validateBranchName,
    formatBytes: formatBytes,
    formatDuration: formatDuration,
    relativeTime: relativeTime,
    themes: themes,
    themeById: themeById,
    sanitizeThemeId: sanitizeThemeId,
    defaultSettings: defaultSettings,
    defaultState: defaultState,
    sanitizeState: sanitizeState,
    sanitizeSettings: sanitizeSettings,
    snapshotSettings: snapshotSettings,
    settingsProfileIds: settingsProfileIds,
    settingsProfileLabel: settingsProfileLabel,
    isBuiltinSettingsProfile: isBuiltinSettingsProfile,
    sanitizeSettingsProfileId: sanitizeSettingsProfileId,
    settingsSyncFile: settingsSyncFile,
    defaultSettingsSync: defaultSettingsSync,
    sanitizeSettingsSync: sanitizeSettingsSync,
    exportSettingsBundle: exportSettingsBundle,
    parseSettingsBundle: parseSettingsBundle,
    detectFileEncoding: detectFileEncoding,
    normalizeLineEndings: normalizeLineEndings,
    parseDiagnostics: parseDiagnostics,
    extractDocumentSymbols: extractDocumentSymbols,
    formatJsonText: formatJsonText,
    sortLines: sortLines,
    dedupeLines: dedupeLines,
    trimTrailingWhitespace: trimTrailingWhitespace,
    applyCarriageReturns: applyCarriageReturns,
    transformText: transformText,
    replaceInText: replaceInText,
    snippetsFor: snippetsFor,
    // LSP / JSON-RPC protocol helpers
    utf8ByteLength: utf8ByteLength,
    encodeLSPMessage: encodeLSPMessage,
    splitLSPMessages: splitLSPMessages,
    lspMethodCapable: lspMethodCapable,
    toMonacoCompletionItem: toMonacoCompletionItem,
    lspPositionToMonaco: lspPositionToMonaco,
    monacoPositionToLSP: monacoPositionToLSP,
    toMonacoHover: toMonacoHover,
    toMonacoSignatureHelp: toMonacoSignatureHelp,
    toMonacoLocation: toMonacoLocation,
    createLspClient: createLspClient,
    createDapClient: createDapClient,
    defaultSession: defaultSession,
    sanitizeSession: sanitizeSession,
    reorderKeys: reorderKeys,
    // AI provider helpers
    aiProviders: aiProviders,
    aiProviderById: aiProviderById,
    buildChatRequest: buildChatRequest,
    parseChatResponse: parseChatResponse,
    extractCodeFence: extractCodeFence,
    maskSecret: maskSecret,
    aiCompletionMessages: aiCompletionMessages,
    aiChatMessages: aiChatMessages,
    aiCodegenMessages: aiCodegenMessages,
    aiScaffoldMessages: aiScaffoldMessages,
    aiEditMessages: aiEditMessages,
    // Workspace-local remote descriptors (offline phase 6 baseline)
    REMOTE_WORKSPACE_FILE: REMOTE_WORKSPACE_FILE,
    REMOTE_WORKSPACE_LIMIT_BYTES: REMOTE_WORKSPACE_LIMIT_BYTES,
    remoteWorkspaceFile: remoteWorkspaceFile,
    defaultRemoteWorkspace: defaultRemoteWorkspace,
    sanitizeRemoteWorkspace: sanitizeRemoteWorkspace,
    parseRemoteWorkspace: parseRemoteWorkspace,
    serializeRemoteWorkspace: serializeRemoteWorkspace,
    remoteWorkspaceValidDescriptor: remoteWorkspaceValidDescriptor,
    pairingFile: pairingFile,
    defaultPairing: defaultPairing,
    sanitizePairingRaw: sanitizePairingRaw,
    sanitizePairing: sanitizePairing,
    parsePairing: parsePairing,
    serializePairing: serializePairing
  };
});
