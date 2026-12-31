// Runs the samples of docs/integration-guide.md that need a real browser:
// the complete BPMN host, the lint sources, the mode `consumer`, the option
// `precedence`, the DMN host, the import toast of both hosts and the fetched
// configuration. test/unit/docs-samples/integration.test.js runs the rest.
//
// The samples import the library by its package name, as a host does. The
// tests run against both peer sets. An assertion that needs a newer panel
// asks the installed panel, not a version number.
import { afterEach, describe, expect, it, vi } from 'vitest';

import 'bpmn-js/dist/assets/diagram-js.css';

import { createBpmnHost } from '../../../examples/integration/bpmn-host.js';
import { createLintingModeler } from '../../../examples/integration/bpmnlint-adopt.js';
import { createStandaloneLintModeler } from '../../../examples/integration/bpmnlint-standalone.js';
import { createConsumerModeler } from '../../../examples/integration/consumer-mode.js';
import recommended from '../../../examples/integration/diagnostics.json';
import { createDmnHost } from '../../../examples/integration/dmn-host.js';
import { startBpmnHost } from '../../../examples/integration/fetch-config.js';
import { createImportToastWithList } from '../../../examples/integration/import-toast.js';
import { createPrecedenceModeler } from '../../../examples/integration/panel-precedence.js';

import { PANEL_EVENT_MARKER, readDisplays } from '../../../src/core/index.js';

import { createFindingsList } from '../../../src/findings-list/index.js';

import { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';

import { importWarningBpmn, simpleBpmn, simpleDmn } from '../../helpers/index.js';

import importWarningDmn from '../../fixtures/import/import-warning.dmn?raw';

import { UNCHECKED_MESSAGE, lintConfig, lintResolver } from '../../fixtures/bpmnlint.js';

import {
  UNCHECKED_MESSAGE as DMN_UNCHECKED_MESSAGE,
  dmnlintConfig,
  dmnlintResolver
} from '../../fixtures/dmnlint.js';

import { createApp, removeHosts, waitFor } from '../matrix/support/host.js';

const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }

  removeHosts();
});

const panelMessage = (app, entryId, severity = 'error') => {
  const node = app.panel.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-${severity}`);

  return node ? node.textContent : null;
};

const header = (app) => app.panel.querySelector('.bio-properties-panel-header-label');

// The panels of the `lowest` set listen to the selection after their first
// render only. Select again until the panel shows the element.
async function select(app, editor, elementId, label) {
  await waitFor(() => {
    if (header(app) && header(app).textContent === label) {
      return true;
    }

    const selection = editor.get('selection');

    selection.select(null);
    selection.select(editor.get('elementRegistry').get(elementId));

    return false;
  });
}

async function bootstrapBpmn(xml = simpleBpmn, config = undefined, options = {}) {
  const app = createApp();
  const host = createBpmnHost({ ...app, config, ...options });

  cleanups.push(() => {
    host.banner?.destroy();
    host.toast?.destroy();
    host.modeler.destroy();
  });

  await host.modeler.importXML(xml);

  return { app, ...host, diagnostics: host.modeler.get('bpmPlusDiagnostics') };
}

async function bootstrapDmn(xml = simpleDmn, config = undefined, options = {}) {
  const app = createApp();

  const host = createDmnHost({
    ...app,
    config,
    dmnlint: { config: dmnlintConfig, resolver: dmnlintResolver },
    ...options
  });

  cleanups.push(() => {
    host.diagnostics.destroy();
    host.banner?.destroy();
    host.toast?.destroy();
    host.dmnModeler.destroy();
  });

  await host.dmnModeler.importXML(xml);

  return { app, ...host };
}

// What both hosts have in common. The rules of the displays are the same.
const HOSTS = [
  {
    name: 'bpmn-host.js',
    clean: simpleBpmn,
    warning: importWarningBpmn,

    async bootstrap(...args) {
      const host = await bootstrapBpmn(...args);

      return {
        ...host,
        store: host.modeler.get('bpmPlusDiagnostics').getStore(),
        importXML: (next) => host.modeler.importXML(next),
        service: (name) => host.modeler.get(name)
      };
    }
  },
  {
    name: 'dmn-host.js',
    clean: simpleDmn,
    warning: importWarningDmn,

    async bootstrap(...args) {
      const host = await bootstrapDmn(...args);

      return {
        ...host,
        importXML: (next) => host.dmnModeler.importXML(next),
        service: (name) => host.dmnModeler.getActiveViewer().get(name)
      };
    }
  }
];

const serverFinding = {
  key: 'network:tx.example.test',
  severity: 'warning',
  scope: { type: 'application' },
  message: 'Synthetic server tx.example.test is unreachable.'
};

// The recommended set with the displays that a host can turn on.
const withDisplays = (displays, options) => ({
  ...recommended,
  displays: { ...recommended.displays, ...displays },
  ...options
});

const buttonOf = (node, text) => [ ...node.querySelectorAll('button') ].find((button) => button.textContent.trim() === text);

const listButton = (toast) => buttonOf(toast.element, 'Show in findings list');

// A user who picks a source.
function pickSource(list, source) {
  const select = list.element.querySelector('select');

  select.value = source;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

const pressSeverity = (list, severity) => list.element.querySelector(`[data-severity="${severity}"]`).click();

describe('docs samples: integration guide (browser)', () => {

  describe.each(HOSTS)('the recommended set in $name', ({ bootstrap, clean, warning }) => {

    it('shows the markers, the panel and the expanded list, and no banner, toast or counter', async () => {
      const onToggle = vi.fn();

      const { app, banner, toast, list, service } = await bootstrap(warning, undefined, { onToggle });

      expect([ banner, toast ]).toEqual([ null, null ]);
      expect(app.bannerSlot.childElementCount).toBe(0);
      expect(app.canvas.querySelector('.bpd-toast')).toBeNull();
      expect(service('bpmPlusDiagnosticsMarkers').isVisible()).toBe(true);
      expect(service('bpmPlusDiagnosticsPanelAdapter').isActive()).toBe(true);
      expect(service('bpmPlusDiagnosticsCounter').getElement()).toBeNull();

      // The user can collapse the list. The page hears about it.
      const button = app.findings.querySelector('.bpd-list__toggle');

      expect(list.isCollapsed()).toBe(false);
      expect(button.getAttribute('aria-expanded')).toBe('true');

      button.click();

      expect(list.isCollapsed()).toBe(true);
      expect(onToggle.mock.calls).toEqual([ [ { collapsed: true } ] ]);
    });

    it('is the default of the library, and the file names all six switches', () => {
      expect(recommended.displays).toEqual(readDisplays());
      expect(readDisplays(recommended)).toEqual(readDisplays());
    });

    it('shows an application finding with its action and the import warnings in the list', async () => {
      const { app, store } = await bootstrap(warning);

      const onClick = vi.fn();

      store.set('sample-source', [ { ...serverFinding, action: { label: 'Retry', onClick } } ]);

      const row = (key) => app.findings.querySelector(`tr[data-finding-key="${CSS.escape(key)}"]`);

      expect(row(serverFinding.key).textContent).toContain(serverFinding.message);

      buttonOf(row(serverFinding.key), 'Retry').click();

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(store.getBySource('import').length).toBeGreaterThan(0);

      for (const finding of store.getBySource('import')) {
        expect(row(finding.key).textContent).toContain(finding.message);
      }
    });

    it('turns the banner, the toast and the counter on with the file', async () => {
      const { banner, toast, list, store, service } = await bootstrap(
        warning,
        withDisplays({ banner: true, toast: true, counter: true })
      );

      store.set('sample-source', [ serverFinding ]);

      expect(banner.getFinding().key).toBe(serverFinding.key);
      expect(toast.getSummary().warningCount).toBeGreaterThan(0);
      expect(service('bpmPlusDiagnosticsCounter').getElement()).not.toBeNull();
      expect(list.isCollapsed()).toBe(false);
    });

    it('creates no banner, no toast and no list when their switch is off, and keeps the findings', async () => {
      const { app, banner, toast, list, store } = await bootstrap(warning, {
        displays: { banner: false, toast: false, findingsList: false }
      });

      store.set('sample-source', [ serverFinding ]);

      expect([ banner, toast, list ]).toEqual([ null, null, null ]);
      expect(app.bannerSlot.childElementCount).toBe(0);
      expect(app.findings.childElementCount).toBe(0);
      expect(app.canvas.querySelector('.bpd-toast')).toBeNull();

      // A switch hides a display. It never switches off a source.
      expect(store.getBySource('import').length).toBeGreaterThan(0);
    });

    it('hands the switches of the markers, the counter and the panel adapter to the services', async () => {
      const off = await bootstrap(clean, { displays: { markers: false, propertiesPanel: false } });

      expect(off.service('bpmPlusDiagnosticsMarkers').isVisible()).toBe(false);
      expect(off.service('bpmPlusDiagnosticsPanelAdapter').isActive()).toBe(false);
    });

    // The file adds the button of the list. Everything else is the default.
    it('shows the same displays and an open list without a button when the host sets no option', async () => {
      const { app, banner, toast, list, service } = await bootstrap(warning, {});

      expect([ banner, toast ]).toEqual([ null, null ]);
      expect(service('bpmPlusDiagnosticsMarkers').isVisible()).toBe(true);
      expect(service('bpmPlusDiagnosticsPanelAdapter').isActive()).toBe(true);
      expect(service('bpmPlusDiagnosticsCounter').getElement()).toBeNull();
      expect(list.isCollapsed()).toBe(false);
      expect(app.findings.querySelector('.bpd-list__toggle')).toBeNull();
    });

    it('takes a mirror rule from the configuration', async () => {
      const { store, service } = await bootstrap(clean, {
        ...recommended,
        propertiesPanel: { mirror: { source: 'sample-source', entryIds: 'name', message: 'Synthetic local effect.' } }
      });

      store.set('sample-source', [ serverFinding ]);

      expect(service('bpmPlusDiagnosticsPanelAdapter').getMirrorEntryIds(store.getBySource('sample-source')[0]))
        .toEqual([ 'name' ]);
    });
  });

  describe.each(HOSTS)('import-toast.js in $name', ({ bootstrap: start, clean, warning }) => {

    // A host that turns the toast on. The user has collapsed the list, so the
    // button has to expand it.
    const withToast = withDisplays({ toast: true }, { findingsList: { collapsible: true, collapsed: true } });

    const bootstrap = (xml, config = withToast, options = {}) => start(xml, config, options);

    it('the button of the toast expands the list, filters it, focuses it and closes the toast', async () => {
      const onToggle = vi.fn();

      const { app, toast, list } = await bootstrap(warning, withToast, { onToggle });

      expect(toast.element.querySelectorAll('.bpd-notice__action')).toHaveLength(1);
      expect(toast.element.textContent).not.toContain('Show details');
      expect(app.canvas.contains(toast.element)).toBe(true);

      const button = listButton(toast);

      button.focus();
      button.click();

      expect(list.isCollapsed()).toBe(false);
      expect(onToggle.mock.calls).toEqual([ [ { collapsed: false } ] ]);
      expect(list.getFilter()).toEqual({ severities: [], source: 'import' });
      expect(list.getVisibleFindings().map(({ source }) => source)).toContain('import');
      expect(document.activeElement).toBe(list.element);
      expect(toast.getSummary()).toBeNull();
      expect(toast.element.childElementCount).toBe(0);
    });

    it('the next import resets the filter that the button had set', async () => {
      const { toast, list, store, importXML } = await bootstrap(warning);

      listButton(toast).click();

      await importXML(clean);

      store.set('sample-source', [ serverFinding ]);

      expect(list.getFilter()).toEqual({ severities: [], source: null });
      expect(list.getVisibleFindings().map(({ source }) => source)).toContain('sample-source');
      expect(list.element.textContent).not.toContain('No finding matches the filters.');

      // The button works again after the next import with a warning.
      await importXML(warning);

      listButton(toast).click();

      expect(list.getFilter().source).toBe('import');

      await importXML(clean);

      expect(list.getFilter().source).toBeNull();
    });

    it('a filter of the user from before the button comes back', async () => {
      const { toast, list, store, importXML } = await bootstrap(warning);

      store.set('sample-source', [ serverFinding ]);
      pickSource(list, 'sample-source');
      pressSeverity(list, 'error');
      listButton(toast).click();

      // The severity filter would hide the warning of the import.
      expect(list.getFilter()).toEqual({ severities: [], source: 'import' });

      await importXML(clean);

      expect(list.getFilter()).toEqual({ severities: [ 'error' ], source: 'sample-source' });
    });

    it('the filter from before the button comes back once only', async () => {
      const { toast, list, importXML } = await bootstrap(warning);

      pressSeverity(list, 'error');
      listButton(toast).click();

      await importXML(clean);

      expect(list.getFilter().severities).toEqual([ 'error' ]);

      // The user takes the filter away. The next import must not set it again.
      pressSeverity(list, 'error');

      await importXML(clean);

      expect(list.getFilter()).toEqual({ severities: [], source: null });
    });

    it('a filter of the user from after the button stays', async () => {
      const { toast, list, store, importXML } = await bootstrap(warning);

      store.set('sample-source', [ serverFinding ]);
      listButton(toast).click();
      pickSource(list, 'sample-source');

      await importXML(clean);

      expect(list.getFilter()).toEqual({ severities: [], source: 'sample-source' });

      // The same source as the one of the button, picked by the user.
      await importXML(warning);

      listButton(toast).click();
      pickSource(list, '');
      pickSource(list, 'import');

      await importXML(clean);

      expect(list.getFilter()).toEqual({ severities: [], source: 'import' });
    });

    it('a severity that the user picks after the button stays, the source of the button goes', async () => {
      const { toast, list, importXML } = await bootstrap(warning);

      listButton(toast).click();
      pressSeverity(list, 'warning');

      await importXML(clean);

      expect(list.getFilter()).toEqual({ severities: [ 'warning' ], source: null });
    });

    it('a severity from before the button comes back, also after the user picked a source', async () => {
      const { toast, list, store, importXML } = await bootstrap(warning);

      store.set('sample-source', [ serverFinding ]);
      pressSeverity(list, 'error');
      listButton(toast).click();
      pickSource(list, 'sample-source');

      await importXML(clean);

      expect(list.getFilter()).toEqual({ severities: [ 'error' ], source: 'sample-source' });
    });

    it('a filter of a user who never used the button stays', async () => {
      const { list, importXML } = await bootstrap(warning);

      pickSource(list, 'import');

      await importXML(clean);

      expect(list.getFilter()).toEqual({ severities: [], source: 'import' });
    });

    it('without a list the toast keeps its own button "Show details"', async () => {
      const { toast } = await bootstrap(warning, { displays: { toast: true, findingsList: false } });

      expect(listButton(toast)).toBeUndefined();

      const button = buttonOf(toast.element, 'Show details');

      button.click();

      expect(button.getAttribute('aria-expanded')).toBe('true');
      expect(toast.element.querySelectorAll('li').length).toBeGreaterThan(0);
      expect(toast.getSummary()).not.toBeNull();
    });

    it('shows nothing any more after destroy()', async () => {
      const { app, toast, importXML } = await bootstrap(warning);

      toast.destroy();

      await importXML(warning);

      expect(app.canvas.querySelector('.bpd-toast')).toBeNull();
    });
  });

  describe('import-toast.js', () => {

    it('removes its listener from the event bus', () => {
      const listeners = new Set();
      const eventBus = { on: (event, listener) => listeners.add(listener), off: (event, listener) => listeners.delete(listener) };

      const toast = createImportToastWithList({ container: createApp().canvas, eventBus, list: null });

      expect(listeners.size).toBe(1);

      toast.destroy();

      expect(listeners.size).toBe(0);
    });

    it('removes its listener from the list, which can outlive the toast', () => {
      const { canvas, findings } = createApp();
      const list = createFindingsList({ container: findings, findings: [] });

      cleanups.push(() => list.destroy());

      const added = vi.spyOn(list.element, 'addEventListener');
      const removed = vi.spyOn(list.element, 'removeEventListener');

      const toast = createImportToastWithList({ container: canvas, list, label: 'Show in findings list' });

      expect(added.mock.calls).toEqual([ [ 'change', expect.any(Function) ] ]);
      expect(removed).not.toHaveBeenCalled();

      toast.destroy();

      expect(removed.mock.calls).toEqual(added.mock.calls);
    });
  });

  describe('fetch-config.js', () => {

    const urlOf = (content) => {
      const url = URL.createObjectURL(new Blob([ JSON.stringify(content) ], { type: 'application/json' }));

      cleanups.push(() => URL.revokeObjectURL(url));

      return url;
    };

    async function start(content) {
      const app = createApp();
      const host = await startBpmnHost(app, urlOf(content));

      cleanups.push(() => {
        host.banner?.destroy();
        host.toast?.destroy();
        host.modeler.destroy();
      });

      return host;
    }

    it('starts the host with the fetched configuration', async () => {
      const host = await start(withDisplays(
        { banner: true, counter: true },
        { findingsList: { collapsible: true, collapsed: true } }
      ));

      expect(host.banner).not.toBeNull();
      expect(host.toast).toBeNull();
      expect(host.list.isCollapsed()).toBe(true);
      expect(host.modeler.get('bpmPlusDiagnosticsCounter').getElement()).not.toBeNull();
    });

    it('reports a wrong name in the file and a file that is missing', async () => {
      await expect(startBpmnHost(createApp(), urlOf({ displays: { ribbon: true } }))).rejects.toThrow(/ribbon.*Known names/);

      const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 404 }));

      cleanups.push(() => fetch.mockRestore());

      await expect(startBpmnHost(createApp())).rejects.toThrow('./diagnostics.json answers with the status 404.');
      expect(fetch).toHaveBeenCalledWith('./diagnostics.json', { cache: 'no-cache' });
    });
  });

  describe('bpmn-host.js', () => {

    const bootstrap = (xml, config) => bootstrapBpmn(xml, config);

    it('shows one finding in the canvas, in the list and at its panel entry', async () => {
      const { app, modeler, diagnostics, list } = await bootstrap();

      diagnostics.set('sample-source', [ {
        key: 'sample:Task_1:name',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
        message: 'Synthetic error at the name.'
      } ]);

      // Sketch number 2. The counter is off in the recommended set.
      expect(app.canvas.querySelectorAll('.bpd-marker')).toHaveLength(1);
      expect(app.canvas.querySelector('.bpd-counter')).toBeNull();

      // Sketch number 8. The list starts expanded.
      expect(list.isCollapsed()).toBe(false);
      expect(app.findings.querySelectorAll('tbody tr')).toHaveLength(1);
      expect(app.findings.textContent).toContain('Synthetic error at the name.');

      // The header of the collapsed list has the counts.
      expect(app.findings.querySelector('.bpd-list__counts').hidden).toBe(true);

      list.setCollapsed(true);

      expect(app.findings.querySelector('.bpd-list__counts').hidden).toBe(false);
      expect(app.findings.querySelector('.bpd-list__counts').textContent).toBe('1 error');

      // Sketch number 5.
      await select(app, modeler, 'Task_1', 'Synthetic task');
      await waitFor(() => panelMessage(app, 'name') === 'Synthetic error at the name.');
    });

    // The standard BPMN provider maps no path to the entry "Name". The host
    // sets `fallbackEntryId` for the path `[ 'name' ]` and for no other path.
    it('shows a lint report about the name at the entry "Name", and no other lint report there', async () => {
      const { app, modeler, diagnostics } = await bootstrap();

      const lintFinding = (key, path) => ({
        key,
        severity: 'error',
        scope: { type: 'element', elementId: 'Task_1' },
        message: `Synthetic lint report ${key}.`,
        report: { path }
      });

      diagnostics.set('sample-lint', [
        lintFinding('sample:name', [ 'name' ]),
        lintFinding('sample:nested', [ 'eventDefinitions', 0, 'name' ])
      ]);

      await select(app, modeler, 'Task_1', 'Synthetic task');
      await waitFor(() => panelMessage(app, 'name') === 'Synthetic lint report sample:name.');

      expect(app.panel.querySelectorAll('.bio-properties-panel-error')).toHaveLength(1);
      expect(app.panel.textContent).not.toContain('Synthetic lint report sample:nested.');
      expect(app.panel.querySelectorAll('[data-group-id="group-general"] .bio-properties-panel-dot--error'))
        .toHaveLength(1);
      expect(app.panel.querySelectorAll('.bio-properties-panel-dot--error')).toHaveLength(1);

      // Both reports keep their row in the list.
      expect(app.findings.querySelectorAll('tbody tr')).toHaveLength(2);
    });

    it('shows an application finding in the banner that the host turned on (sketch number 1)', async () => {
      const { app, banner, diagnostics } = await bootstrap(simpleBpmn, withDisplays({ banner: true }));

      diagnostics.set('sample-source', [ {
        key: 'network:tx.example.test',
        severity: 'warning',
        scope: { type: 'application' },
        message: 'Synthetic server tx.example.test is unreachable.'
      } ]);

      expect(banner.getFinding().key).toBe('network:tx.example.test');
      expect(app.bannerSlot.querySelector('[role="status"]').textContent)
        .toContain('Synthetic server tx.example.test is unreachable.');

      diagnostics.clear('sample-source');

      expect(banner.getFinding()).toBeNull();
    });

    it('shows no toast after an import without warnings', async () => {
      const { toast } = await bootstrap(simpleBpmn, withDisplays({ toast: true }));

      expect(toast.getSummary()).toBeNull();
    });
  });

  describe('bpmnlint-adopt.js', () => {

    it('takes over the results of bpmn-js-bpmnlint and never draws a second marker', async () => {
      const app = createApp();
      const modeler = createLintingModeler(app.canvas, { config: lintConfig, resolver: lintResolver });

      cleanups.push(() => modeler.destroy());

      const diagnostics = modeler.get('bpmPlusDiagnostics');

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length > 0);

      expect(modeler.get('bpmPlusDiagnosticsBpmnlintSource').getMode()).toBe('adopt');
      expect(diagnostics.getBySource('bpmnlint').map(({ message }) => message)).toContain(UNCHECKED_MESSAGE);

      const markers = () => app.canvas.querySelectorAll('.bpd-marker').length;
      const lintOverlays = () => app.canvas.querySelectorAll('.bjsl-overlay').length;

      // The plugin starts switched off. This library shows its results.
      expect(lintOverlays()).toBe(0);
      expect(markers()).toBeGreaterThan(0);

      // The counter is off by default. It would repeat the button of the plugin.
      expect(app.canvas.querySelector('.bpd-counter')).toBeNull();

      // The user switches the plugin on. No element gets a second marker (K3).
      modeler.get('linting').toggle(true);

      await waitFor(() => lintOverlays() > 0 && markers() === 0);
    });
  });

  describe('bpmnlint-standalone.js', () => {

    it('lints with the linter of the host and draws the markers itself', async () => {
      const app = createApp();
      const modeler = createStandaloneLintModeler(app.canvas, { config: lintConfig, resolver: lintResolver });

      cleanups.push(() => modeler.destroy());

      const diagnostics = modeler.get('bpmPlusDiagnostics');

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length > 0);

      expect(modeler.get('bpmPlusDiagnosticsBpmnlintSource').getMode()).toBe('standalone');
      expect(modeler.get('linting', false)).toBeFalsy();

      await waitFor(() => app.canvas.querySelectorAll('.bpd-marker').length > 0);
    });
  });

  describe('consumer-mode.js', () => {

    it('sends one merged map and the adapter sends nothing', async () => {
      const app = createApp();

      const own = { id: { severity: 'error', message: 'Synthetic error of the owner.' } };

      const { modeler } = createConsumerModeler({ ...app, getOwnDiagnostics: () => own });

      cleanups.push(() => modeler.destroy());

      const panelEvents = [];

      modeler.get('eventBus').on([ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ], (event) => {
        panelEvents.push({ type: event.type, own: event[PANEL_EVENT_MARKER] === true });
      });

      await modeler.importXML(simpleBpmn);

      expect(modeler.get('bpmPlusDiagnosticsPanelAdapter').getMode()).toBe('consumer');

      modeler.get('bpmPlusDiagnostics').set('sample-source', [ {
        key: 'sample:Task_1:name',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
        message: 'Synthetic error at the name.'
      } ]);

      await select(app, modeler, 'Task_1', 'Synthetic task');

      await waitFor(() => panelMessage(app, 'name') === 'Synthetic error at the name.');

      expect(panelMessage(app, 'id')).toBe('Synthetic error of the owner.');

      // Every panel event came from the owner. The adapter sent none.
      expect(panelEvents.length).toBeGreaterThan(0);
      expect(panelEvents.some((event) => event.own)).toBe(false);

      // Both claim the entry `id` now. The default keeps the message of the
      // owner. The finding still counts for the canvas and the list.
      modeler.get('bpmPlusDiagnostics').set('sample-source', [ {
        key: 'sample:Task_1:id',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'id' },
        message: 'Synthetic error at the id.'
      } ]);

      await waitFor(() => panelMessage(app, 'name') === null);

      expect(panelMessage(app, 'id')).toBe('Synthetic error of the owner.');
    });
  });

  describe('panel-precedence.js', () => {

    const finding = (entryId, message) => ({
      key: `sample:Task_1:${entryId}`,
      severity: 'error',
      scope: { type: 'entry', elementId: 'Task_1', entryId },
      message
    });

    async function bootstrap(options = {}) {
      const app = createApp();

      const modeler = createPrecedenceModeler({ ...app, ...options });

      cleanups.push(() => modeler.destroy());

      await modeler.importXML(simpleBpmn);

      modeler.get('bpmPlusDiagnostics').set('sample-source', [
        finding('name', 'Own error at the name.'),
        finding('documentation', 'Own error at the documentation.')
      ]);

      await select(app, modeler, 'Task_1', 'Synthetic task');

      return { app, modeler, eventBus: modeler.get('eventBus') };
    }

    it('applies the rule of the host per entry', async () => {
      const { app, modeler, eventBus } = await bootstrap();

      expect(typeof modeler.get('bpmPlusDiagnosticsPanelAdapter').getPrecedence()).toBe('function');

      // Another sender reports an error at both entries.
      eventBus.fire(SET_ERRORS_EVENT, {
        errors: { name: 'Foreign error at the name.', documentation: 'Foreign error at the documentation.' }
      });

      // The documentation shows both. The name falls to the default.
      await waitFor(() => {
        return panelMessage(app, 'documentation')
          === 'Foreign error at the documentation. · Own error at the documentation.';
      });

      expect(panelMessage(app, 'name')).toBe('Foreign error at the name.');

      // Nothing is lost. Both sides are findings.
      expect(modeler.get('bpmPlusDiagnostics').getByElement('Task_1').map(({ source }) => source))
        .toEqual([ 'external', 'external', 'sample-source', 'sample-source' ]);

      // A foreign hint does not hide an error of the library.
      eventBus.fire(SET_ERRORS_EVENT, { errors: {} });
      eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { name: { severity: 'info', message: 'Foreign hint at the name.' } }
      });

      await waitFor(() => panelMessage(app, 'name') === 'Own error at the name.');
    });

    it.each([
      [ 'foreign-first', 'Foreign error at the name.' ],
      [ 'own-first', 'Own error at the name.' ],
      [ 'most-severe', 'Foreign error at the name.' ],
      [ 'merge', 'Foreign error at the name. · Own error at the name.' ]
    ])('takes the named strategy %s', async (precedence, expected) => {
      const { app, modeler, eventBus } = await bootstrap({ precedence });

      expect(modeler.get('bpmPlusDiagnosticsPanelAdapter').getPrecedence()).toBe(precedence);

      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Foreign error at the name.' } });

      await waitFor(() => panelMessage(app, 'name') === expected);
    });
  });

  describe('dmn-host.js', () => {

    const bootstrap = (xml, config) => bootstrapDmn(xml, config);

    it('lints the model and shows the findings in the DRD, the list and the panel', async () => {
      const { app, dmnModeler, store } = await bootstrap();

      await waitFor(() => store.getBySource('dmnlint').length > 0);

      expect(store.getBySource('dmnlint').map(({ message }) => message)).toContain(DMN_UNCHECKED_MESSAGE);

      await waitFor(() => app.canvas.querySelectorAll('.bpd-marker').length > 0);

      expect(app.findings.textContent).toContain(DMN_UNCHECKED_MESSAGE);

      // No version of dmn-js-properties-panel resolves a path. The fallback
      // entry shows the lint error.
      const drd = dmnModeler.getActiveViewer();

      await select(app, drd, 'Decision_Table', 'Synthetic table decision');
      await waitFor(() => panelMessage(app, 'name') === DMN_UNCHECKED_MESSAGE);
    });

    it('keeps the findings when another view opens', async () => {
      const { app, dmnModeler, store } = await bootstrap();

      await waitFor(() => store.getBySource('dmnlint').length > 0);

      const count = store.getAll().length;

      await dmnModeler.open(dmnModeler.getViews().find((view) => view.type === 'decisionTable'));

      expect(store.getAll()).toHaveLength(count);
      expect(app.findings.querySelectorAll('tbody tr')).toHaveLength(count);
    });

    it('shows the banner from the shared store and the toast from the manager', async () => {
      const { app, banner, store, toast } = await bootstrap(importWarningDmn, withDisplays({ banner: true, toast: true }));

      await waitFor(() => toast.getSummary() !== null);

      expect(toast.getSummary().warningCount).toBeGreaterThan(0);
      expect(app.canvas.contains(toast.element)).toBe(true);

      store.set('sample-source', [ {
        key: 'network:tx.example.test',
        severity: 'error',
        scope: { type: 'application' },
        message: 'Synthetic server tx.example.test rejected the request.'
      } ]);

      expect(banner.getFinding().key).toBe('network:tx.example.test');
      expect(app.bannerSlot.querySelector('[role="alert"]')).not.toBeNull();
    });
  });
});
