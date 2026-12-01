'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);
const send = (channel, payload) => ipcRenderer.send(channel, payload);

function subscribe(channel, callback) {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('api', {
  app: {
    info: () => invoke('app:info'),
    loadState: () => invoke('app:loadState'),
    saveState: (state) => invoke('app:saveState', state),
    copy: (text) => invoke('app:copy', text),
    close: (action) => invoke('app:close', action)
  },

  release: {
    info: () => invoke('release:info')
  },

  plugins: {
    firstParty: () => invoke('plugin:firstParty'),
    list: (root) => invoke('plugin:list', { root }),
    source: (payload) => invoke('plugin:source', payload),
    registry: (root) => invoke('plugin:registry', { root })
  },

  kits: {
    firstParty: () => invoke('kit:firstParty'),
    catalog: () => invoke('kit:catalog'),
    list: (root) => invoke('kit:list', { root }),
    exportFile: (kit) => invoke('kit:exportFile', { kit }),
    installFile: (payload) => invoke('kit:installFile', payload)
  },

  workspace: {
    choose: () => invoke('workspace:choose'),
    load: (dir) => invoke('workspace:load', dir),
    refresh: (dir) => invoke('workspace:refresh', dir),
    children: (dir) => invoke('workspace:children', dir),
    files: (payload) => invoke('workspace:files', payload),
    search: (payload) => invoke('workspace:search', payload),
    replace: (payload) => invoke('workspace:replace', payload),
    watchStart: (dir) => invoke('workspace:watchStart', dir),
    watchStop: () => invoke('workspace:watchStop'),
    stat: (path) => invoke('workspace:stat', path),
    createFile: (payload) => invoke('workspace:createFile', payload),
    createFolder: (payload) => invoke('workspace:createFolder', payload)
  },

  settings: {
    exportFile: () => invoke('settings:exportFile'),
    importFile: () => invoke('settings:importFile'),
    gitChooseRepo: () => invoke('settings:gitChooseRepo'),
    gitStatus: (payload) => invoke('settings:gitStatus', payload),
    gitPush: (payload) => invoke('settings:gitPush', payload),
    gitPull: (payload) => invoke('settings:gitPull', payload)
  },

  policy: {
    load: (root) => invoke('policy:load', { root })
  },

  pairing: {
    status: (root) => invoke('pairing:status', { root }),
    list: (root) => invoke('pairing:list', { root })
  },

  remote: {
    list: (root) => invoke('remote:list', { root })
  },

  file: {
    read: (path) => invoke('file:read', path),
    readBinary: (path) => invoke('file:readBinary', path),
    readChunk: (payload) => invoke('file:readChunk', payload),
    write: (path, content, expectedMtime) => invoke('file:write', path, content, expectedMtime),
    stat: (path) => invoke('fs:stat', path),
    newFile: (root) => invoke('file:new', root),
    openDialog: () => invoke('dialog:file'),
    rename: (path, name) => invoke('file:rename', path, name),
    remove: (path) => invoke('file:delete', path),
    reveal: (path) => invoke('file:reveal', path),
    watchStart: (path) => invoke('watch:start', path),
    watchStop: (path) => invoke('watch:stop', path),
    encoding: (file) => invoke('file:encoding', { file }),
    eol: (file) => invoke('file:eol', { file })
  },

  git: {
    status: (cwd) => invoke('git:status', cwd),
    branches: (cwd) => invoke('git:branches', cwd),
    diff: (payload) => invoke('git:diff', payload),
    stage: (payload) => invoke('git:stage', payload),
    unstage: (payload) => invoke('git:unstage', payload),
    stageHunk: (payload) => invoke('git:stageHunk', payload),
    unstageHunk: (payload) => invoke('git:unstageHunk', payload),
    discard: (payload) => invoke('git:discard', payload),
    stageAll: (cwd) => invoke('git:stageAll', cwd),
    unstageAll: (cwd) => invoke('git:unstageAll', cwd),
    commit: (payload) => invoke('git:commit', payload),
    switchBranch: (payload) => invoke('git:switch', payload),
    createBranch: (payload) => invoke('git:createBranch', payload),
    deleteBranch: (payload) => invoke('git:deleteBranch', payload),
    diffBranches: (payload) => invoke('git:diffBranches', payload),
    diffLines: (payload) => invoke('git:diffLines', payload),
    pull: (cwd) => invoke('git:pull', cwd),
    push: (cwd) => invoke('git:push', cwd),
    fetch: (cwd) => invoke('git:fetch', cwd),
    stash: (cwd) => invoke('git:stash', cwd),
    stashPop: (cwd) => invoke('git:stashPop', cwd),
    stashList: (cwd) => invoke('git:stashList', cwd),
    stashApply: (payload) => invoke('git:stashApply', payload),
    stashDrop: (payload) => invoke('git:stashDrop', payload),
    show: (payload) => invoke('git:show', payload),
    log: (cwd) => invoke('git:log', { cwd: cwd }),
    blame: (cwd) => invoke('git:blame', { cwd: cwd }),
    remote: (cwd) => invoke('git:remote', cwd)
  },

  run: {
    start: (payload) => invoke('run:start', payload),
    stop: () => invoke('run:stop'),
    input: (text) => invoke('run:input', text),
    check: (exe) => invoke('run:check', exe)
  },
  format: {
    text: (payload) => invoke('format:text', payload)
  },

  problems: {
    check: (payload) => invoke('problems:check', payload)
  },

  runtime: {
    detect: (payload) => invoke('runtime:detect', payload)
  },

  terminal: {
    status: () => invoke('terminal:status'),
    create: (payload) => invoke('terminal:create', payload),
    input: (payload) => send('terminal:input', payload),
    resize: (payload) => send('terminal:resize', payload),
    kill: (id) => invoke('terminal:kill', id)
  },

  lsp: {
    start: (payload) => invoke('lsp:start', payload),
    stop: (payload) => invoke('lsp:stop', payload),
    request: (payload) => invoke('lsp:request', payload),
    notify: (payload) => invoke('lsp:notify', payload),
    list: () => invoke('lsp:list'),
    diagnostics: (payload) => send('lsp:diagnostics', payload),
    definition: (payload) => invoke('lsp:definition', payload),
    references: (payload) => invoke('lsp:references', payload),
    rename: (payload) => invoke('lsp:rename', payload),
    typeDefinition: (payload) => invoke('lsp:typeDefinition', payload),
    implementation: (payload) => invoke('lsp:implementation', payload),
    peekDefinition: (payload) => invoke('lsp:peekDefinition', payload),
    peekReferences: (payload) => invoke('lsp:peekReferences', payload)
  },

  dap: {
    start: (payload) => invoke('dap:start', payload),
    stop: (payload) => invoke('dap:stop', payload),
    request: (payload) => invoke('dap:request', payload),
    list: () => invoke('dap:list')
  },

  ai: {
    providers: () => invoke('ai:providers'),
    keyStatus: () => invoke('ai:keyStatus'),
    setKey: (payload) => invoke('ai:setKey', payload),
    chat: (payload) => invoke('ai:chat', payload),
    complete: (payload) => invoke('ai:complete', payload),
    diagnose: (payload) => invoke('ai:diagnose', payload),
    codegen: (payload) => invoke('ai:codegen', payload),
    scaffold: (payload) => invoke('ai:scaffold', payload),
    edit: (payload) => invoke('ai:edit', payload),
    createFile: (payload) => invoke('ai:createFile', payload),
    createFolder: (payload) => invoke('ai:createFolder', payload)
  },

  mcp: {
    listServers: () => invoke('mcp:listServers'),
    listTools: () => invoke('mcp:listTools'),
    callTool: (payload) => invoke('mcp:callTool', payload),
    respondPermission: (payload) => invoke('mcp:permission', payload),
    audit: () => invoke('mcp:audit'),
    clearAudit: () => invoke('mcp:clearAudit'),
    configure: (payload) => invoke('mcp:configure', payload)
  },

  agent: {
    plan: (payload) => invoke('agent:plan', payload),
    propose: (payload) => invoke('agent:propose', payload),
    apply: (payload) => invoke('agent:apply', payload),
    reject: (payload) => invoke('agent:reject', payload),
    list: () => invoke('agent:list'),
    revert: (payload) => invoke('agent:revert', payload)
  },

  context: {
    build: (payload) => invoke('context:build', payload),
    brief: (payload) => invoke('context:brief', payload),
    skills: (payload) => invoke('context:skills', payload),
    clear: (payload) => invoke('context:clear', payload)
  },

  cost: {
    estimate: (payload) => invoke('cost:estimate', payload),
    status: () => invoke('cost:status'),
    setCap: (payload) => invoke('cost:setCap', payload),
    record: (payload) => invoke('cost:record', payload),
    clear: () => invoke('cost:clear')
  },

  media: {
    chooseImage: () => invoke('media:chooseImage'),
    captureWindow: () => invoke('media:captureWindow')
  },

  recovery: {
    list: () => invoke('recovery:list'),
    read: (file) => invoke('recovery:read', file),
    save: (payload) => invoke('recovery:save', payload),
    clear: (file) => invoke('recovery:clear', file)
  },

  session: {
    load: () => invoke('session:load'),
    save: (session) => invoke('session:save', session)
  },

  on: {
    menu: (cb) => subscribe('menu:command', cb),
    fileChanged: (cb) => subscribe('file:changed', cb),
    workspaceChanged: (cb) => subscribe('workspace:changed', cb),
    runOutput: (cb) => subscribe('run:output', cb),
    runExit: (cb) => subscribe('run:exit', cb),
    terminalData: (cb) => subscribe('terminal:data', cb),
    terminalExit: (cb) => subscribe('terminal:exit', cb),
    lspDiagnostics: (cb) => subscribe('lsp:diagnostics', cb),
    dapEvent: (cb) => subscribe('dap:event', cb),
    mcpPermission: (cb) => subscribe('mcp:permission-request', cb),
    agentChanged: (cb) => subscribe('agent:changed', cb),
    closeRequest: (cb) => subscribe('app:close-request', cb)
  }
});
