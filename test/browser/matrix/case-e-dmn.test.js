// Integration matrix, case e: dmn-js with dmn-js-properties-panel.
//
// One host runs the complete library in dmn-js: the coordinator, the dmnlint
// source, the import source of the manager, the markers of the DRD, the panel
// adapter, the findings list, the banner and the toast. The case proves the
// DRD, the decision table and the import through the manager.
//
// `test/browser/dmn.test.js` holds the detailed tests of the DMN modules.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { userEvent } from 'vitest/browser';

import { Linter } from 'dmnlint';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import 'dmn-js/dist/assets/diagram-js.css';

import '../../../src/properties-panel/properties-panel.css';

import { SERVICES, createDiagnosticsStore } from '../../../src/core/index.js';

import CanvasModule from '../../../src/canvas/index.js';
import PanelAdapterModule, { SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';

import { createDmnDiagnostics, withDmnDiagnostics } from '../../../src/dmn/index.js';

import { createBanner, createImportToast } from '../../../src/host/index.js';

import { bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';

import importWarningDmn from '../../fixtures/import/import-warning.dmn?raw';

import {
  EMPTY_ENTRY_MESSAGE,
  UNCHECKED_MESSAGE,
  dmnlintConfig,
  dmnlintResolver
} from '../../fixtures/dmnlint.js';

import {
  EVERY_DISPLAY,
  applicationFinding,
  buttonsNamed,
  createApp,
  hasSetDiagnostics,
  panelIcons,
  removeHosts,
  settle,
  waitFor
} from './support/host.js';

const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }

  removeHosts();
});

const banners = () => [ ...document.querySelectorAll('.bpd-notice--banner') ];
const toasts = () => [ ...document.querySelectorAll('.bpd-notice--toast') ];

/**
 * @param {Object} [options]
 * @param {string | false} [options.xml]   `false` leaves the modeler empty
 */
async function bootstrap({ xml = simpleDmn } = {}) {
  const app = createApp();

  const store = createDiagnosticsStore();

  const editor = await bootstrapDmnModeler({
    config: withDmnDiagnostics({
      container: app.canvas,
      common: { bpmPlusDiagnostics: { displays: EVERY_DISPLAY } },
      drd: {
        additionalModules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
        propertiesPanel: { parent: app.panel },

        // dmn-js-properties-panel has no `getEntryId`. A lint finding names
        // no entry. The fallback shows it at the name.
        bpmPlusDiagnostics: { propertiesPanel: { fallbackEntryId: 'name' } }
      }
    }, {
      store,
      modules: { drd: [ CanvasModule, PanelAdapterModule ] }
    })
  });

  const banner = createBanner({ container: app.bannerSlot, diagnostics: store });
  const toast = createImportToast({ container: app.canvas });

  const diagnostics = createDmnDiagnostics(editor.modeler, {
    store,
    dmnlint: { Linter, config: dmnlintConfig, resolver: dmnlintResolver, debounce: 20 },
    import: { onSummary: toast.show }
  });

  diagnostics.mountFindingsList(app.findings);

  cleanups.push(() => {
    diagnostics.destroy();
    banner.destroy();
    toast.destroy();
    editor.destroy();
  });

  if (xml) {
    await editor.modeler.importXML(xml);
    await waitFor(() => store.getBySource('dmnlint').length > 0);
  }

  const header = () => app.panel.querySelector('.bio-properties-panel-header-label');

  return {
    ...editor,
    ...app,
    store,
    diagnostics,
    banner,
    toast,

    markers: () => [ ...app.canvas.querySelectorAll('.bpd-marker') ],

    rows: () => [ ...app.findings.querySelectorAll('tbody tr') ],

    rowOf: (message, elementLabel) => [ ...app.findings.querySelectorAll('tbody tr') ].find(
      (row) => row.textContent.includes(message) && row.children[1].textContent === elementLabel
    ),

    panelMessage(entryId, severity = 'error') {
      const node = app.panel.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-${severity}`);

      return node ? node.textContent : null;
    },

    // The panels of the `lowest` set listen to the selection after their
    // first render only. Select again until the panel shows the element.
    async select(elementId, label) {
      await waitFor(() => {
        if (header() && header().textContent === label) {
          return true;
        }

        const selection = editor.get('selection');

        selection.select(null);
        selection.select(editor.get('elementRegistry').get(elementId));

        return false;
      });
    }
  };
}

describe('matrix e: dmn-js with dmn-js-properties-panel', () => {

  describe('DRD', () => {

    it('marks the decisions with lint findings and lists every finding', async () => {
      const host = await bootstrap();

      expect(host.modeler.getActiveView().type).toBe('drd');

      // Two decisions have findings. The input data has none.
      expect(host.markers()).toHaveLength(2);

      const markers = host.get(SERVICES.MARKERS);

      expect(markers.getMarker('Decision_Table').querySelector('button').getAttribute('aria-label'))
        .toBe('1 error, 1 warning');
      expect(markers.getMarker('InputData_1')).toBeNull();

      // The list also holds the findings of the table and of the expression.
      expect(host.rows()).toHaveLength(host.store.getBySource('dmnlint').length);
      expect(host.rows().length).toBeGreaterThan(host.markers().length);
    });

    it('shows a lint finding in dmn-js-properties-panel next to a foreign error (K2)', async () => {
      const host = await bootstrap();

      await host.select('Decision_Table', 'Synthetic table decision');
      await waitFor(() => host.panelMessage('name') === UNCHECKED_MESSAGE);

      // dmn-js-properties-panel itself sends no panel map. Another extension
      // of the host does.
      host.get('eventBus').fire(SET_ERRORS_EVENT, { errors: { id: 'Synthetic foreign error at the id.' } });

      await waitFor(() => host.panelMessage('id') === 'Synthetic foreign error at the id.');
      await settle();

      expect(host.panelMessage('name')).toBe(UNCHECKED_MESSAGE);
      expect(host.store.getBySource('external')).toHaveLength(1);

      // Both messages have the icon of the severity (issue #73).
      expect(panelIcons(host.panel)).toEqual([ 'error: library', 'error: library' ]);

      // The own findings change. The adapter sends a new map. The foreign
      // error is still in it.
      host.store.clear('dmnlint');

      await waitFor(() => host.panelMessage('name') === null);
      await settle();

      expect(host.panelMessage('id')).toBe('Synthetic foreign error at the id.');
      expect(host.store.getAll().map((finding) => finding.source)).toEqual([ 'external' ]);
    });

    it.skipIf(!hasSetDiagnostics)('shows a warning in dmn-js-properties-panel', async () => {
      const host = await bootstrap();

      host.store.set('sample', [ {
        key: 'sample:id',
        severity: 'warning',
        scope: { type: 'entry', elementId: 'Decision_Table', entryId: 'id' },
        message: 'Synthetic warning at the id.'
      } ]);

      await host.select('Decision_Table', 'Synthetic table decision');
      await waitFor(() => host.panelMessage('id', 'warning') === 'Synthetic warning at the id.');

      expect(panelIcons(host.panel)).toContain('warning: library');
    });

    it('shows an application finding as the banner of the shared store', async () => {
      const host = await bootstrap();

      host.store.set('sample', [ applicationFinding('sample:server', 'error') ]);

      expect(banners()).toHaveLength(1);
      expect(host.banner.element.getAttribute('role')).toBe('alert');

      // The banner belongs to no view. It stays when the view changes.
      await host.openView('decisionTable');

      expect(banners()).toHaveLength(1);

      host.store.clear('sample');

      expect(banners()).toHaveLength(0);
    });

    // Issue #64. The list of the coordinator belongs to no view.
    it('keeps the action of an application finding in the list after the banner was closed', async () => {
      const host = await bootstrap();

      const onClick = vi.fn(() => host.store.clear('sample'));

      host.store.set('sample', [ applicationFinding('sample:server', 'error', { action: { label: 'Retry', onClick } }) ]);

      const inList = () => host.findings.querySelector('.bpd-list__action');

      expect(buttonsNamed('Retry')).toHaveLength(2);

      await userEvent.click(host.banner.element.querySelector('.bpd-notice__close'));

      expect(banners()).toEqual([]);
      expect(buttonsNamed('Retry')).toEqual([ inList() ]);

      await host.openView('decisionTable');

      expect(banners()).toEqual([]);
      expect(buttonsNamed('Retry')).toEqual([ inList() ]);

      const rows = host.rows().length;

      inList().focus();
      await userEvent.keyboard('{Enter}');
      await settle();

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(buttonsNamed('Retry')).toEqual([]);
      expect(host.rows()).toHaveLength(rows - 1);
      expect(host.modeler.getActiveView().type).toBe('decisionTable');
      expect(document.activeElement).toBe(host.findings.querySelector('.bpd-list'));
    });
  });

  describe('decision table', () => {

    it('keeps the findings, draws no marker and comes back to the DRD with its markers', async () => {
      const host = await bootstrap();

      const before = host.store.getAll();

      const table = await host.openView('decisionTable');

      expect(host.modeler.getActiveView().type).toBe('decisionTable');

      // The table gets the list and the panel only. Nothing is highlighted.
      expect(host.canvas.querySelectorAll('.bpd-marker')).toHaveLength(0);
      expect(table.get(SERVICES.CORE).getAll()).toEqual(before);
      expect(host.rows()).toHaveLength(before.length);

      // The modules of the DRD load in the table and stay inert.
      expect(table.get(SERVICES.MARKERS, false)).toBeFalsy();
      expect(table.get(SERVICES.PANEL_ADAPTER, false)).toBeFalsy();

      await host.openView('drd');

      expect(host.markers()).toHaveLength(2);
      expect(host.store.getAll()).toEqual(before);
    });

    it('opens the table from the findings list for a finding inside the table', async () => {
      const host = await bootstrap();

      expect(host.modeler.getActiveView().type).toBe('drd');

      // An input entry of a rule. The DRD has no shape for it.
      host.rowOf(EMPTY_ENTRY_MESSAGE, 'Synthetic table decision').querySelector('button').click();

      await waitFor(() => host.modeler.getActiveView().type === 'decisionTable');

      expect(host.modeler.getActiveView().id).toBe('Decision_Table');

      // A finding of the decision itself leads back to the DRD and selects it.
      host.rowOf(UNCHECKED_MESSAGE, 'Synthetic table decision').querySelector('button').click();

      await waitFor(() => host.modeler.getActiveView().type === 'drd');
      await waitFor(() => host.get('selection').get().length === 1);

      expect(host.get('selection').get()[0].id).toBe('Decision_Table');
    });

    it('lints again after an edit in the table', async () => {
      const host = await bootstrap();

      const table = await host.openView('decisionTable');

      const before = host.store.getBySource('dmnlint').filter((finding) => finding.message === EMPTY_ENTRY_MESSAGE);

      expect(before).toHaveLength(1);

      const entry = table.get('elementRegistry').get(before[0].scope.elementId) ||
        table.get('elementRegistry').get('InputEntry_2');

      table.get('modeling').editCell(entry.businessObject, '> 10');

      await waitFor(() => {
        return !host.store.getBySource('dmnlint').some((finding) => finding.message === EMPTY_ENTRY_MESSAGE);
      });

      expect(host.rowOf(EMPTY_ENTRY_MESSAGE, 'Synthetic table decision')).toBeUndefined();
    });
  });

  describe('import through the manager', () => {

    it('reports the import warnings of the manager as findings and as one toast (sketch number 9)', async () => {
      const host = await bootstrap({ xml: false });

      expect(toasts()).toEqual([]);

      await host.modeler.importXML(importWarningDmn);

      const warnings = host.store.getBySource('import');

      expect(warnings).toHaveLength(2);
      expect(warnings.every((finding) => finding.severity === 'warning')).toBe(true);

      expect(toasts()).toHaveLength(1);
      expect(host.toast.element.getAttribute('role')).toBe('status');
      expect(host.toast.element.querySelector('.bpd-notice__text').textContent).toBe('Import finished with 2 warnings');

      // Every view reads the same findings.
      expect(host.get(SERVICES.CORE).getBySource('import')).toEqual(warnings);

      // The next import replaces the toast and the findings.
      await host.modeler.importXML(simpleDmn);

      expect(toasts()).toEqual([]);
      expect(host.store.getBySource('import')).toEqual([]);
    });
  });
});
