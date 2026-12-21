import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [ '**/node_modules/**', '**/dist/**', '.cache/**', '.claude/**', 'docs/**' ]
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module'
    }
  },
  {

    // Library and demo code runs in the browser.
    files: [ 'src/**/*.js', 'demo/src/**/*.js' ],
    languageOptions: {
      globals: globals.browser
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
