// The core service and its store need no package (issue #6, K4, K7).
//
// They import each other through relative paths only. They touch no global.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, specifier } from './helpers.mjs';

const FILES = [
  'src/core/index.js',
  'src/core/module.js',
  'src/core/BpmPlusDiagnostics.js',
  'src/core/store.js',
  'src/core/lifecycle.js',
  'src/core/displays.js',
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

    // `on` has the two forms of diagram-js: with and without a priority.
    const eventBus = {
      on: (name, priority, listener) => listeners.set(name, listener ?? priority),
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

  it('names the events of a destroyed editor in src/core/lifecycle.js only', async () => {
    const { DESTROY_EVENTS } = await import('../src/core/lifecycle.js');

    assert.deepEqual([ ...DESTROY_EVENTS ], [ 'diagram.destroy', 'viewer.destroy' ]);
    assert.ok(Object.isFrozen(DESTROY_EVENTS));
    assert.equal(Object.hasOwn(await import(specifier('.')), 'DESTROY_EVENTS'), false);

    // `viewer.destroy` is the event that a copy of the pair would miss.
    const files = readdirSync(resolve(ROOT, 'src'), { recursive: true })
      .filter((file) => file.endsWith('.js') && codeOf(join('src', file)).includes('viewer.destroy'));

    assert.deepEqual(files, [ join('core', 'lifecycle.js') ]);
  });

  it('reads the display switches in src/core/displays.js only (issue #63)', async () => {
    const root = await import(specifier('.'));

    // One new export. The function for the modules stays internal.
    assert.deepEqual(Object.keys(root).filter((name) => /display/i.test(name)), [ 'readDisplays' ]);

    const files = readdirSync(resolve(ROOT, 'src'), { recursive: true })
      .map((file) => String(file).replaceAll('\\', '/'))
      .filter((file) => file.endsWith('.js'));

    // No other file reads the option itself. So there is one check.
    assert.deepEqual(files.filter((file) => /\.displays\b/.test(codeOf(`src/${file}`))), [ 'core/displays.js' ]);

    // The displays that are a service, the core service and the DMN helper ask
    // it. A display that the host creates asks nothing.
    assert.deepEqual(files.filter((file) => /\bdisplaysOf\(/.test(codeOf(`src/${file}`))).sort(), [
      'canvas/BpmPlusDiagnosticsCounter.js',
      'canvas/BpmPlusDiagnosticsMarkers.js',
      'core/BpmPlusDiagnostics.js',
      'core/displays.js',
      'dmn/DmnDiagnostics.js',
      'properties-panel/PanelAdapter.js'
    ]);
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
      IMPORT_SUMMARY_EVENT: 'bpmPlusDiagnostics.importSummary',
      MARKERS_TOGGLED_EVENT: 'bpmPlusDiagnostics.markers.toggled',
      EVENTS: {
        CHANGED: 'bpmPlusDiagnostics.changed',
        NOTIFY: 'bpmPlusDiagnostics.notify',
        IMPORT_SUMMARY: 'bpmPlusDiagnostics.importSummary',
        MARKERS_TOGGLED: 'bpmPlusDiagnostics.markers.toggled'
      },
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

  it('every event of the library starts with the event prefix', async () => {
    const { EVENTS, EVENT_PREFIX } = await import('../src/core/names.js');

    for (const name of Object.values(EVENTS)) {
      assert.ok(name.startsWith(EVENT_PREFIX), name);
    }

    assert.equal(new Set(Object.values(EVENTS)).size, Object.keys(EVENTS).length);
  });

  it('defines every event name of the library in src/core/names.js', async () => {
    const { EVENTS } = await import('../src/core/names.js');
    const known = new Set(Object.values(EVENTS));

    // The code of a source file, without its comments.
    const codeOf = (file) => readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

    const files = readdirSync(resolve(ROOT, 'src'), { recursive: true })
      .filter((file) => file.endsWith('.js'))
      .map((file) => resolve(ROOT, 'src', file));

    assert.ok(files.length > 20);

    for (const file of files) {
      const code = codeOf(file);

      if (file !== resolve(ROOT, 'src/core/names.js')) {

        // No other file builds an event name from the prefix.
        assert.doesNotMatch(code, /EVENT_PREFIX\}/, file);
        assert.doesNotMatch(code, /EVENT_PREFIX\s*\+/, file);
      }

      // A literal event name is one of the known events.
      for (const [ , name ] of code.matchAll(/['"`](bpmPlusDiagnostics\.[A-Za-z.]+)['"`]/g)) {
        assert.ok(known.has(name), `${file} names the unknown event ${name}`);
        assert.equal(file, resolve(ROOT, 'src/core/names.js'), `${file} repeats the event name ${name}`);
      }
    }
  });

  it('the subpaths re-export the event names of the core', async () => {
    const core = await import(specifier('.'));
    const canvas = await import(specifier('./canvas'));
    const importSource = await import(specifier('./import'));

    assert.equal(canvas.MARKERS_TOGGLED_EVENT, core.MARKERS_TOGGLED_EVENT);
    assert.equal(importSource.IMPORT_SUMMARY_EVENT, core.IMPORT_SUMMARY_EVENT);
    assert.equal(core.EVENTS.MARKERS_TOGGLED, core.MARKERS_TOGGLED_EVENT);
    assert.equal(core.EVENTS.IMPORT_SUMMARY, core.IMPORT_SUMMARY_EVENT);
  });
});
