'use strict';

/* PeaBox renderer localization. Loaded as a classic script after shared.js and
   the locale bundles, and before every module that translates strings. */

(function (win) {
  const ns = win.PeaBoxRenderer || (win.PeaBoxRenderer = {});
  const PB = win.PeaBoxShared;
  if (!PB || typeof PB.createTranslator !== 'function') {
    throw new Error('PeaBox shared translation helper is missing.');
  }
  const bundles = win.PeaBoxLocales || (win.PeaBoxLocales = {});
  const KEY = 'peabox.locale';
  const translator = PB.createTranslator(bundles, 'en');

  function savedLocale() {
    try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
  }

  function persist(locale) {
    try { localStorage.setItem(KEY, locale); } catch { /* storage may be disabled */ }
  }

  function apply(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((node) => {
      node.textContent = translator.t(node.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-aria]').forEach((node) => {
      node.setAttribute('aria-label', translator.t(node.getAttribute('data-i18n-aria')));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((node) => {
      node.setAttribute('title', translator.t(node.getAttribute('data-i18n-title')));
    });
  }

  function setLocale(locale, save) {
    const chosen = translator.setLocale(locale || savedLocale() || (navigator.language || 'en'));
    document.documentElement.lang = chosen;
    document.documentElement.setAttribute('data-locale', chosen);
    if (save !== false) persist(chosen);
    apply();
    return chosen;
  }

  ns.i18n = {
    t: (key, fallback, vars) => translator.t(key, fallback, vars),
    setLocale,
    locale: () => translator.locale(),
    available: () => translator.available(),
    apply
  };

  setLocale(savedLocale() || (navigator.language || 'en'), false);
})(window);
