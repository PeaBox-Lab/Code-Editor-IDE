'use strict';

/* PeaBox renderer DOM helpers. Loaded as a classic script before renderer.js.

   Renderer modules share the window.PeaBoxRenderer namespace. This file keeps
   the dependency-free DOM layer in one place so domain modules can be split out
   without duplicating selectors, icon creation or toast rendering. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;

  function $(id) {
    return document.getElementById(id);
  }

  function $$(selector, root) {
    return Array.from((root || document).querySelectorAll(selector));
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function icon(name, cls) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', cls || 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  function badgeFor(file) {
    const badge = PB.fileBadge(file);
    return el('span', 'file-badge ' + badge.cls, badge.label);
  }

  function setHidden(node, hidden) {
    if (node) node.classList.toggle('hidden', !!hidden);
  }

  function toast(message, type, timeout) {
    const box = el('div', 'toast ' + (type || 'info'));
    const body = el('div', 't-body', message);
    const close = el('button', 't-close', '×');
    close.setAttribute('aria-label', 'Dismiss notification');
    close.onclick = () => box.remove();
    box.append(icon(type === 'error' ? 'warning' : type === 'success' ? 'check' : 'info'), body, close);
    $('toasts').appendChild(box);
    const ms = timeout === undefined ? 4200 : timeout;
    if (ms > 0) setTimeout(() => { if (box.isConnected) box.remove(); }, ms);
    return box;
  }

  ns.dom = { $, $$, el, icon, badgeFor, setHidden, toast };
})(window);
