# Translations

PeaBox ships with English (`en.js`). To add a language, copy `en.js` to a new
file named after its locale code (for example `fr.js`, `es.js`, `de.js`), keep
the keys, translate only the values, and register it in `index.html` next to
`locales/en.js` before `renderer/i18n.js`.

Dictionaries register into `window.PeaBoxLocales[<code>]`. Keys missing from a
translation fall back to English. PeaBox chooses the locale from
`localStorage['peabox.locale']`, then `navigator.language`, then English.
