'use strict';

/* PeaBox renderer session context. Loaded as a classic script after dom.js.

   The mutable session state lives in one shared object so renderer domain
   modules can read and update it without reaching into a boot-entry closure. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const dom = ns.dom;

  const S = {
    state: null,
    root: null,
    roots: [],
    vimMode: false,
    vimState: 'normal',
    vimBuffer: '',
    editor: null,
    models: new Map(),
    rootChildren: [],
    treeCache: new Map(),
    expanded: new Set(),
    selectedPath: null,
    fileIndex: null,
    fileIndexRoot: null,
    wiredLspIds: new Set(),
    searchToken: 0,
    git: null,
    gitFiles: {},
    teamPolicy: null,
    gitBusy: false,
    gitTimer: null,
    focusCheckBusy: false,
    session: null,
    sessionTimer: null,
    cli: null,
    runId: null,
    running: false,
    runBuffer: null,
    runPendingExit: null,
    terminals: new Map(),
    activeTerminal: null,
    terminalSeq: 0,
    palette: { open: false, mode: 'files', items: [], index: 0, query: '' },
    modalOpen: false,
    menuCleanup: null,
    persistTimer: null,
    closePrompt: false,
    recoveryOffered: false,
    panel: 'terminalPane',
    problems: [],
    editor2: null,
    current2: null,
    navHistory: [],
    navIndex: -1,
    navNavigating: false,
    recentlyClosed: [],
    blameCache: new Map(),
    inlineBlame: false,
    inlineBlameIds: null,
    plugins: [],
    firstPartyPlugins: [],
    pluginCommands: [],
    kits: [],
    firstPartyKits: [],
    breakpoints: new Map(),
    debug: null,
    compare: null,
    diffEditor: null,
    dragKey: null,
    ai: {
      enabled: false,
      providers: [],
      keyStatus: {},
      model: '',
      endpoint: ''
    }
  };

  const settings = () => S.state.settings;
  const activeKit = () => {
    const profileId = (settings().activeProfileId) || 'default';
    return (S.state.activeKits && S.state.activeKits[profileId]) || null;
  };
  const currentEntry = () => (S.current ? S.models.get(S.current) : null);
  const nameOf = (p) => PB.basename(p);
  const notify = (message, type, timeout) => dom.toast(message, type, timeout);

  ns.context = { S, settings, activeKit, currentEntry, nameOf, notify };
})(window);
