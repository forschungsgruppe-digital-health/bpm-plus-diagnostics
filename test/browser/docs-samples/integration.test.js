// Runs the samples of docs/integration-guide.md that need a real browser:
// the complete BPMN host, the lint sources, the mode `consumer`, the option
// `precedence` and the DMN host. test/unit/docs-samples/integration.test.js runs the rest.
//
// The samples import the library by its package name, as a host does. The
// tests run against both peer sets. An assertion that needs a newer panel
// asks the installed panel, not a version number.
import { afterEach, describe, expect, it } from 'vitest';

import 'bpmn-js/dist/assets/diagram-js.css';

import { createBpmnHost } from '../../../examples/integration/bpmn-host.js';
import { createLintingModeler } from '../../../examples/integration/bpmnlint-adopt.js';
import { createStandaloneLintModeler } from '../../../examples/integration/bpmnlint-standalone.js';
import { createConsumerModeler } from '../../../examples/integration/consumer-mode.js';
import { createDmnHost } from '../../../examples/integration/dmn-host.js';
import { createPrecedenceModeler } from '../../../examples/integration/panel-precedence.js';

import { PANEL_EVENT_MARKER } from '../../../src/core/index.js';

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

describe('docs samples: integration guide (browser)', () => {

  describe('bpmn-host.js', () => {

    async function bootstrap(xml = simpleBpmn) {
      const app = createApp();
      const host = createBpmnHost(app);

      cleanups.push(() => {
        host.banner.destroy();
        host.toast.destroy();
        host.modeler.destroy();
      });

      await host.modeler.importXML(xml);

      return { app, ...host, diagnostics: host.modeler.get('bpmPlusDiagnostics') };
    }

    it('shows one finding in the canvas, in the list and at its panel entry', async () => {
      const { app, modeler, diagnostics } = await bootstrap();

      diagnostics.set('sample-source', [ {
        key: 'sample:Task_1:name',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
        message: 'Synthetic error at the name.'
      } ]);

      // Sketch number 2 and 3.
      expect(app.canvas.querySelectorAll('.bpd-marker')).toHaveLength(1);
      expect(app.canvas.querySelector('.bpd-counter')).not.toBeNull();

      // Sketch number 8.
      expect(app.findings.querySelectorAll('tbody tr')).toHaveLength(1);
      expect(app.findings.textContent).toContain('Synthetic error at the name.');

      // Sketch number 5.
      await select(app, modeler, 'Task_1', 'Synthetic task');
      await waitFor(() => panelMessage(app, 'name') === 'Synthetic error at the name.');
    });

    it('shows an application finding in the banner (sketch number 1)', async () => {
      const { app, banner, diagnostics } = await bootstrap();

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

    it('shows the import toast with one action that filters the list (sketch number 9)', async () => {
      const { app, toast, list } = await bootstrap(importWarningBpmn);

      expect(toast.getSummary().warningCount).toBeGreaterThan(0);

      const buttons = [ ...toast.element.querySelectorAll('button') ]
        .filter((button) => button.textContent.trim() === 'Show in findings list');

      expect(buttons).toHaveLength(1);
      expect(toast.element.textContent).not.toContain('Show details');
      expect(app.canvas.contains(toast.element)).toBe(true);

      buttons[0].click();

      expect(list.getFilter().source).toBe('import');
    });

    it('shows no toast after an import without warnings', async () => {
      const { toast } = await bootstrap(simpleBpmn);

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
      expect(app.canvas.querySelector('.bpd-counter')).not.toBeNull();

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

    async function bootstrap(xml = simpleDmn) {
      const app = createApp();

      const host = createDmnHost({ ...app, dmnlint: { config: dmnlintConfig, resolver: dmnlintResolver } });

      cleanups.push(() => {
        host.diagnostics.destroy();
        host.banner.destroy();
        host.toast.destroy();
        host.dmnModeler.destroy();
      });

      await host.dmnModeler.importXML(xml);

      return { app, ...host };
    }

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
      const { app, banner, store, toast } = await bootstrap(importWarningDmn);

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
