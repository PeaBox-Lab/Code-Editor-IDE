/* PeaBox English strings. Classic script so it works under file://.
   Community translations can add sibling files that register into
   window.PeaBoxLocales using the same flat key shape. */
(function (root) {
  var locales = root.PeaBoxLocales || (root.PeaBoxLocales = {});
  locales.en = {
    'app.skipToEditor': 'Skip to editor',
    'search.prompt': 'Type to search the workspace.',
    'search.openFolder': 'Open a folder to search.',
    'search.searching': 'Searching…',
    'search.invalidPattern': 'Invalid pattern.',
    'search.failed': 'Search failed.',
    'search.noResults': 'No results',
    'status.ready': 'Ready',
    'output.ready': 'Ready.',
    'view.explorer': 'Explorer',
    'view.search': 'Search',
    'view.sourceControl': 'Source Control',
    'view.agentTools': 'Agent Tools',
    'view.settings': 'Settings',
    'view.outline': 'Outline'
  };
})(typeof window !== 'undefined' ? window : globalThis);
