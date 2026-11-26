'use strict';

/* ESLint 9 flat-config foundation. Rules are added incrementally; today this
   catches duplicate object keys and unreachable code without fighting the
   classic-script architecture. */

module.exports = [
  {
    ignores: ['node_modules/**', 'dist/**', 'out/**', 'PeaBox-IDE-Data/**']
  },
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        // Node
        require: 'readonly',
        module: 'writable',
        exports: 'writable',
        process: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        setImmediate: 'readonly',
        TextDecoder: 'readonly',
        TextEncoder: 'readonly',
        // Browser / Electron renderer
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        location: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        monaco: 'readonly',
        requirejs: 'readonly',
        alert: 'readonly',
        confirm: 'readonly',
        fetch: 'readonly',
        Worker: 'readonly',
        Blob: 'readonly',
        URL: 'readonly',
        Image: 'readonly',
        FileReader: 'readonly',
        XMLHttpRequest: 'readonly'
      }
    },
    rules: {
      'no-dupe-keys': 'error',
      'no-unreachable': 'error'
    }
  }
];
