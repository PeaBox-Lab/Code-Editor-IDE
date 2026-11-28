'use strict';

/* PeaBox renderer path helpers. Loaded as a classic script after context.js.

   These helpers are shared by explorer, search and editor modules and stay
   dependency-free apart from PeaBoxShared and the shared session context. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  const context = ns.context;

  function relativeFrom(root, p) {
    if (!root) return p;
    const base = PB.normalizePath(root);
    const full = PB.normalizePath(p);
    if (full.toLowerCase() === base.toLowerCase()) return PB.basename(p);
    if (full.toLowerCase().indexOf(base.toLowerCase() + '/') === 0) return full.slice(base.length + 1);
    return p;
  }

  function relativeToRoot(p) {
    return relativeFrom(context.S.root, p);
  }

  function samePath(a, b) {
    return PB.normalizePath(a).toLowerCase() === PB.normalizePath(b).toLowerCase();
  }

  ns.paths = { relativeFrom, relativeToRoot, samePath };
})(window);
