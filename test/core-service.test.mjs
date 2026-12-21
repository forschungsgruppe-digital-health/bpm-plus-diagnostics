// The core service and its store need no package (issue #6, K4, K7).
//
// They import each other through relative paths only. They touch no global.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, specifier } from './helpers.mjs';

const FILES = [
  'src/core/index.js',
  'src/core/module.js',
  'src/core/BpmPlusDiagnostics.js',
  'src/core/store.js',
  'src/core/names.js'
];

const IMPORT_PATTERN = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;

function codeOf(file) {
  return readFileSync(resolve(ROOT, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

describe('core service files', () => {

  for (const file of FILES) {

    it(`${file} imports files of src/core only`, () => {
      const specifiers = [ ...codeOf(file).matchAll(IMPORT_PATTERN) ].map((match) => match[2]);

      for (const imported of specifiers) {
        assert.ok(imported.startsWith('./'), `${file} imports "${imported}".`);

        const target = relative(ROOT, resolve(ROOT, dirname(file), imported)).replaceAll('\\', '/');

        assert.match(target, /^src\/core\/[^/]+\.js$/);
      }
    });

    it(`${file} touches no global and patches nothing`, () => {
      assert.doesNotMatch(codeOf(file), /\b(document|window|globalThis|self|global)\b|Symbol\.for|\.prototype(\.\w+|\[[^\]]+\])\s*=[^=]/);
    });
  }

  it('names.js imports nothing', () => {
    assert.deepEqual([ ...codeOf('src/core/names.js').matchAll(IMPORT_PATTERN) ], []);
  });
});

describe('core service without a DOM', () => {

  it('works with a plain event bus', async () => {
    const { BpmPlusDiagnostics, CHANGED_EVENT, NOTIFY_EVENT } = await import(specifier('.'));

    const fired = [];
    const listeners = new Map();

    const eventBus = {
      on: (name, listener) => listeners.set(name, listener),
      fire: (name, payload) => fired.push([ name, payload ])
    };

    const diagnostics = new BpmPlusDiagnostics(eventBus);

    diagnostics.set('a', [ {
      key: 'k',
      severity: 'warning',
      scope: { type: 'application' },
      message: 'Synthetic finding.'
    } ]);

    assert.deepEqual(fired.map(([ name ]) => name), [ CHANGED_EVENT, NOTIFY_EVENT ]);
    assert.deepEqual(Object.keys(fired[0][1]).sort(), [ 'added', 'findings', 'removed', 'sources' ]);
    assert.deepEqual(Object.keys(fired[1][1]), [ 'finding' ]);

    listeners.get('diagram.destroy')();

    assert.deepEqual(diagnostics.getAll(), []);
    assert.equal(fired.length, 2);
  });

  it('exposes the module as the default export', async () => {
    const namespace = await import(specifier('.'));

    assert.deepEqual(namespace.default.__init__, [ namespace.SERVICE_NAME ]);
    assert.equal(namespace.default[namespace.SERVICE_NAME][1], namespace.BpmPlusDiagnostics);
  });

  it('keeps the names of ADR-0004', async () => {
    const names = await import('../src/core/names.js');

    assert.deepEqual({ ...names }, {
      SERVICE_NAME: 'bpmPlusDiagnostics',
      CONFIG_KEY: 'bpmPlusDiagnostics',
      EVENT_PREFIX: 'bpmPlusDiagnostics.',
      CHANGED_EVENT: 'bpmPlusDiagnostics.changed',
      NOTIFY_EVENT: 'bpmPlusDiagnostics.notify',
      EVENTS: { CHANGED: 'bpmPlusDiagnostics.changed', NOTIFY: 'bpmPlusDiagnostics.notify' },
      SERVICES: {
        CORE: 'bpmPlusDiagnostics',
        PANEL_ADAPTER: 'bpmPlusDiagnosticsPanelAdapter',
        MARKERS: 'bpmPlusDiagnosticsMarkers',
        COUNTER: 'bpmPlusDiagnosticsCounter',
        FINDINGS_LIST: 'bpmPlusDiagnosticsFindingsList',
        BPMNLINT_SOURCE: 'bpmPlusDiagnosticsBpmnlintSource',
        DMNLINT_SOURCE: 'bpmPlusDiagnosticsDmnlintSource',
        IMPORT_SOURCE: 'bpmPlusDiagnosticsImportSource'
      },
      SOURCES: { BPMNLINT: 'bpmnlint', DMNLINT: 'dmnlint', IMPORT: 'import', EXTERNAL: 'external' },
      CSS_PREFIX: 'bpd-',
      MARKER_OVERLAY_TYPE: 'bpd-marker',
      TOGGLE_MARKERS_ACTION: 'toggleBpmPlusDiagnosticsMarkers',
      PANEL_EVENT_MARKER: 'bpmPlusDiagnostics'
    });
  });
});
