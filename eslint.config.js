import js from '@eslint/js';
import globals from 'globals';

import bpd from './tools/eslint/translated-text.mjs';

export default [
  {
    ignores: [ '**/node_modules/**', '**/dist/**', '.cache/**', '.claude/**', 'docs/**', 'coverage/**' ]
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module'
    }
  },
  {

    // Library, demo and host example code runs in the browser.
    files: [ 'src/**/*.js', 'demo/src/**/*.js', 'examples/host/**/*.js', 'examples/integration/**/*.js' ],
    languageOptions: {
      globals: globals.browser
    }
  },
  {

    // A user-facing text of the library must pass through `translate`.
    // See docs/i18n.md.
    files: [ 'src/**/*.js' ],
    plugins: { bpd },
    rules: {
      'bpd/translated-text': 'error'
    }
  },
  {

    // Tooling, tests and config files run in Node.
    files: [ 'tools/**', 'test/**', '*.config.js', 'demo/*.config.js' ],
    languageOptions: {
      globals: globals.node
    }
  },
  {

    // Vitest tests and their helpers run in jsdom or in a real browser.
    files: [ 'test/unit/**', 'test/browser/**', 'test/helpers/**', 'test/fixtures/**' ],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser }
    }
  }
];
