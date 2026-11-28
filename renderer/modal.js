'use strict';

/* PeaBox renderer modal helpers. Loaded as a classic script after context.js.

   Dialogs are shared by settings, explorer, search, Git and debug flows, so
   they live in their own module instead of the boot entry. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const dom = ns.dom;
  const context = ns.context;

  function showModal(options) {
    return new Promise((resolve) => {
      const overlay = dom.$('modal');
      const title = dom.$('modalTitle');
      const body = dom.$('modalBody');
      const footer = dom.$('modalFooter');
      const previous = document.activeElement;

      title.textContent = options.title || '';
      body.replaceChildren();
      if (options.body instanceof Node) body.appendChild(options.body);
      else if (typeof options.body === 'string') body.innerHTML = options.body;

      footer.replaceChildren();
      let done = false;

      function finish(value) {
        if (done) return;
        done = true;
        overlay.classList.add('hidden');
        document.removeEventListener('keydown', onKey, true);
        context.S.modalOpen = false;
        if (previous && previous.focus) { try { previous.focus(); } catch { /* ignore */ } }
        resolve(value);
      }

      (options.actions || [{ label: 'Close', value: null }]).forEach((action) => {
        const btn = dom.el('button', action.class || '', action.label);
        btn.onclick = () => finish(action.value === undefined ? action.label : action.value);
        footer.appendChild(btn);
      });

      function onKey(event) {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(null); }
        else if (event.key === 'Tab') {
          const focusables = dom.$$('button, input, textarea, select, [tabindex]:not([tabindex="-1"])', overlay)
            .filter((n) => !n.disabled && n.offsetParent !== null);
          if (!focusables.length) return;
          const first = focusables[0], last = focusables[focusables.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      }

      overlay.classList.remove('hidden');
      context.S.modalOpen = true;
      document.addEventListener('keydown', onKey, true);

      const focusTarget = body.querySelector('input, textarea, select, button') || footer.querySelector('button');
      if (focusTarget) setTimeout(() => focusTarget.focus(), 20);

      if (typeof options.onReady === 'function') options.onReady({ body, footer, finish });
    });
  }

  function modalChoice(title, message, actions) {
    const body = dom.el('div');
    body.appendChild(dom.el('p', null, message));
    return showModal({ title, body, actions });
  }

  function modalInput(title, labelText, value, confirmLabel, note) {
    const body = dom.el('div');
    const label = dom.el('label', 'modal-note', labelText);
    const input = dom.el('input', 'modal-input');
    input.type = 'text';
    input.value = value || '';
    input.spellcheck = false;
    body.append(label, input);
    if (note) body.appendChild(dom.el('div', 'modal-note', note));
    return showModal({
      title, body,
      actions: [{ label: 'Cancel', value: null }, { label: confirmLabel || 'Create', value: '__ok', class: 'primary' }],
      onReady: ({ finish }) => {
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); finish('__ok'); }
        });
        setTimeout(() => { input.focus(); input.select(); }, 30);
        input.dataset.finish = '1';
        input.addEventListener('input', () => { input.dataset.value = input.value; });
        input.__finish = finish;
      }
    }).then((v) => {
      if (v === '__ok') return input.value.trim();
      return null;
    });
  }

  ns.modal = { showModal, modalChoice, modalInput };
})(window);
