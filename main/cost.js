'use strict';

/* Phase 2 cost meter. The renderer can estimate, inspect and cap spend, but
   only the main process records usage and enforces the cap before a provider
   request is made. No key material is ever read or persisted here. */

const COST_CHANNELS = Object.freeze([
  'cost:estimate', 'cost:status', 'cost:setCap', 'cost:record', 'cost:clear'
]);

function registerCostIpc(deps) {
  const { ipcMain, fs, path, PB, writeFileAtomic, userDir } = deps;
  const file = () => path.join(userDir(), 'cost-state.json');

  function sanitize(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const cap = Number(src.capUsd);
    const spent = Number(src.spentUsd);
    const records = Array.isArray(src.records) ? src.records.slice(0, 500).map((r) => {
      if (!r || typeof r !== 'object') return null;
      const estimate = PB.estimateCost(r.provider, r.model, r.tokens ? 'x'.repeat(Math.max(1, Math.min(200000, Number(r.tokens) * 4))) : '');
      return {
        at: String(r.at || '').slice(0, 40),
        provider: estimate.provider,
        model: estimate.model,
        tokens: Math.max(0, Math.min(100000000, Number(r.tokens) || 0)),
        costUsd: Math.max(0, Math.min(1000000, Number(r.costUsd) || 0)),
        local: !!r.local
      };
    }).filter(Boolean) : [];
    return {
      capUsd: Number.isFinite(cap) && cap >= 0 ? Math.min(10000, Math.round(cap * 100) / 100) : 2,
      spentUsd: Number.isFinite(spent) && spent >= 0 ? Math.round(spent * 1000000) / 1000000 : 0,
      records: records
    };
  }

  function read() {
    try { return sanitize(JSON.parse(fs.readFileSync(file(), 'utf8'))); }
    catch { return sanitize(null); }
  }

  let state = read();

  function write() {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    writeFileAtomic.sync(file(), JSON.stringify(state, null, 2), { encoding: 'utf8', fsync: true });
  }

  function estimate(payload) {
    const src = payload && typeof payload === 'object' ? payload : {};
    return PB.estimateCost(src.provider, src.model, src.text == null ? '' : src.text);
  }

  function enforce(provider, model, text) {
    const result = estimate({ provider, model, text });
    if (result.local || result.costUsd === 0) return result;
    if (state.spentUsd + result.costUsd > state.capUsd + 0.000001) {
      throw new Error('AI spend cap reached. Raise it in Agent Tools or choose a local provider.');
    }
    state.spentUsd = Math.round((state.spentUsd + result.costUsd) * 1000000) / 1000000;
    state.records.unshift(Object.assign({ at: new Date().toISOString() }, result));
    state.records = state.records.slice(0, 500);
    write();
    return result;
  }

  ipcMain.handle('cost:estimate', (_, payload) => estimate(payload));
  ipcMain.handle('cost:status', () => ({ ...state, localFirst: true }));
  ipcMain.handle('cost:setCap', (_, payload) => {
    const cap = Number(payload && payload.capUsd);
    if (!Number.isFinite(cap) || cap < 0 || cap > 10000) throw new Error('Spend cap must be between 0 and 10000 USD.');
    state.capUsd = Math.round(cap * 100) / 100;
    write();
    return { capUsd: state.capUsd };
  });
  ipcMain.handle('cost:record', async (_, payload) => {
    const src = payload && typeof payload === 'object' ? payload : {};
    const result = estimate(src);
    if (!result.local && result.costUsd > 0) await enforce(src.provider, src.model, src.text == null ? '' : src.text);
    return { ...state, estimate: result };
  });
  ipcMain.handle('cost:clear', () => {
    state.spentUsd = 0;
    state.records = [];
    write();
    return { ...state };
  });

  return {
    channels: COST_CHANNELS.slice(),
    tracker: { estimate, enforce, status: () => ({ ...state }) }
  };
}

module.exports = { channels: COST_CHANNELS.slice(), COST_CHANNELS, registerCostIpc };
