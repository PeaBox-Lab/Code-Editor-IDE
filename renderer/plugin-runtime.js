'use strict';

/* Sandboxed plugin worker runtime. Plugin code runs in a Web Worker created
   from a blob URL: no window, no Node, no PeaBox IPC. Only the narrow methods
   in hostFor() are bridged, and only to plugins that declared permission. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  if (!PB || typeof PB.buildPluginWorkerSource !== 'function') {
    throw new Error('PeaBox plugin runtime requires shared helpers.');
  }

  const active = new Map();
  const pending = new Map();
  let sequence = 0;

  function clean(value, depth) {
    if (value === null || value === undefined || typeof value === 'string' ||
        typeof value === 'number' || typeof value === 'boolean') {
      return typeof value === 'string' ? value.slice(0, 10000) : value;
    }
    if (depth > 4) return null;
    if (Array.isArray(value)) return value.slice(0, 100).map((item) => clean(item, depth + 1));
    if (typeof value === 'object') {
      const out = {};
      for (const key of Object.keys(value).slice(0, 50)) {
        if (/^(?:__proto__|constructor|prototype)$/.test(key)) continue;
        out[key.slice(0, 120)] = clean(value[key], depth + 1);
      }
      return out;
    }
    return null;
  }

  function denied(permission) {
    return Promise.reject(new Error('Plugin lacks permission: ' + permission));
  }

  function hostFor(plugin, host) {
    const permissions = (plugin && plugin.permissions) || [];
    const allowed = (permission) => permissions.indexOf(permission) >= 0;
    return {
      showMessage: allowed('commands') && typeof host.showMessage === 'function'
        ? (params) => host.showMessage(params && params.message) : () => denied('commands'),
      getActiveFile: allowed('files.read') && typeof host.getActiveFile === 'function'
        ? () => host.getActiveFile() : () => denied('files.read'),
      getActiveText: allowed('files.read') && typeof host.getActiveText === 'function'
        ? () => host.getActiveText() : () => denied('files.read')
    };
  }

  function rejectPluginPending(pluginId, message) {
    for (const [id, entry] of Array.from(pending.entries())) {
      if (entry.pluginId !== pluginId) continue;
      clearTimeout(entry.timer);
      pending.delete(id);
      entry.reject(new Error(message));
    }
  }

  function settlePending(id, message) {
    const entry = pending.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(id);
    if (message.ok) entry.resolve(clean(message.value, 0));
    else entry.reject(new Error(String(message.error || 'Plugin call failed.')));
  }

  async function activate(plugin, source, host) {
    if (!plugin || !plugin.id || typeof source !== 'string') throw new Error('Invalid plugin activation.');
    deactivate(plugin.id);
    const script = PB.buildPluginWorkerSource(plugin, source);
    const url = URL.createObjectURL(new Blob([script], { type: 'application/javascript' }));
    let worker;
    try { worker = new Worker(url); }
    catch (err) { URL.revokeObjectURL(url); throw err; }

    const record = { plugin, worker, url, host: hostFor(plugin, host || {}), ready: null };
    active.set(plugin.id, record);

    worker.onmessage = (event) => {
      const message = (event && event.data) || {};
      if (message.type === 'ready') {
        if (record.ready) { record.ready.resolve(true); record.ready = null; }
        return;
      }
      if (message.type === 'result' || message.type === 'callResult') {
        settlePending(message.id, message);
        return;
      }
      if (message.type === 'call') {
        const method = String(message.method || '');
        const callId = String(message.id || '');
        const handler = record.host[method];
        if (typeof handler !== 'function') {
          worker.postMessage({ type: 'callResult', id: callId, ok: false, error: 'Unknown plugin API: ' + method });
          return;
        }
        Promise.resolve().then(() => handler(clean(message.params, 0))).then(
          (value) => worker.postMessage({ type: 'callResult', id: callId, ok: true, value: clean(value, 0) }),
          (err) => worker.postMessage({
            type: 'callResult', id: callId, ok: false, error: String(err && err.message || err)
          })
        );
      }
      if (message.type === 'event') {
        const eventName = String(message.eventName || '').slice(0, 120);
        if (eventName) {
          for (const other of Array.from(active.values())) {
            if (!((other.plugin && other.plugin.permissions) || []).includes('events')) continue;
            try {
              other.worker.postMessage({
                type: 'eventDispatch',
                eventName: eventName,
                data: clean(message.data, 0),
                eventId: message.eventId
              });
            } catch { /* ignore worker shutdown races */ }
          }
        }
        return;
      }
    };
    worker.onerror = (event) => {
      const message = String(event && event.message || 'Plugin worker failed.');
      rejectPluginPending(plugin.id, message);
      if (record.ready) { record.ready.reject(new Error(message)); record.ready = null; }
    };

    try {
      await Promise.race([
        new Promise((resolve, reject) => { record.ready = { resolve, reject }; }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Plugin activation timed out.')), 5000))
      ]);
    } catch (err) {
      deactivate(plugin.id);
      throw err;
    }
    return true;
  }

  function invoke(pluginId, commandId, args) {
    const record = active.get(pluginId);
    if (!record) return Promise.reject(new Error('Plugin is not active.'));
    const commands = (record.plugin.contributions && record.plugin.contributions.commands) || [];
    if (!commands.some((command) => command.id === commandId)) {
      return Promise.reject(new Error('Command is not declared by this plugin.'));
    }
    const id = String(++sequence) + ':' + pluginId + ':' + commandId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        deactivate(pluginId);
        reject(new Error('Plugin command timed out.'));
      }, 5000);
      pending.set(id, { pluginId, resolve, reject, timer });
      record.worker.postMessage({ type: 'invoke', id: commandId, callId: id, args: clean(args || {}, 0) });
    });
  }

  function deactivate(pluginId) {
    const record = active.get(pluginId);
    if (!record) return;
    active.delete(pluginId);
    try { record.worker.terminate(); } catch { /* ignore */ }
    try { URL.revokeObjectURL(record.url); } catch { /* ignore */ }
    if (record.ready) { record.ready.reject(new Error('Plugin was deactivated.')); record.ready = null; }
    rejectPluginPending(pluginId, 'Plugin was deactivated.');
  }

  function deactivateAll() {
    for (const pluginId of Array.from(active.keys())) deactivate(pluginId);
  }

  function status() {
    return {
      sandboxed: true,
      active: Array.from(active.keys()).sort(),
      pending: pending.size
    };
  }

  ns.pluginRuntime = { activate, invoke, deactivate, deactivateAll, status };
})(window);
