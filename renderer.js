'use strict';

/* PeaBox renderer boot entry. Domain modules are loaded as classic scripts;
   this file only verifies the Lifecycle module and starts it. */

(function () {
  const ns = window.PeaBoxRenderer;
  if (!ns || !ns.lifecycle || typeof ns.lifecycle.start !== 'function') {
    throw new Error('PeaBox renderer Lifecycle module is missing.');
  }
  ns.lifecycle.start();
})();
