// The DMN coordinator: the options of dmn-js and the binding to the manager.
// test/browser/dmn.test.js runs it with the canvas and the properties panel.
import { beforeAll, describe, expect, it, vi } from 'vitest';

import BpmPlusDiagnosticsModule, { SERVICES, createDiagnosticsStore } from '../../../src/core/index.js';
import FindingsListModule from '../../../src/findings-list/index.js';
import { IMPORT_SOURCE } from '../../../src/import/index.js';

import {
  DMN_VIEW_TYPES,
  DRD_VIEW_TYPE,
  DmnDiagnostics,
  createDmnDiagnostics,
  withDmnDiagnostics
} from '../../../src/dmn/index.js';

import * as dmnlint from '../../../src/dmnlint/index.js';

import { DMN_VIEWS, bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';

import importWarningDmn from '../../fixtures/import/import-warning.dmn?raw';

import { dmnlintConfig, dmnlintResolver } from '../../fixtures/dmnlint.js';

async function waitFor(check, timeout = 3000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function finding(key, scope, extra = {}) {
  return { key, severity: 'error', scope, message: `Synthetic finding ${key}`, ...extra };
}

async function bootstrap({ xml = simpleDmn, options = {} } = {}) {
  const store = createDiagnosticsStore();

  const editor = await bootstrapDmnModeler({ config: withDmnDiagnostics({}, { store }) });

  const diagnostics = createDmnDiagnostics(editor.modeler, { store, ...options });

  if (xml) {
    await editor.modeler.importXML(xml);
  }

  return { ...editor, store, diagnostics };
}

// Loading dmn-js takes seconds on a busy machine.
beforeAll(async () => {
  await import('dmn-js/lib/Modeler');
}, 60000);

describe('names', () => {

  it('lists the view types of dmn-js', () => {
    expect(DMN_VIEW_TYPES).toEqual(DMN_VIEWS);
    expect(DRD_VIEW_TYPE).toBe('drd');
  });

  it('shares the view types with ./dmnlint', () => {
    expect(DMN_VIEW_TYPES).toBe(dmnlint.DMN_VIEW_TYPES);
    expect(DRD_VIEW_TYPE).toBe(dmnlint.DRD_VIEW_TYPE);
  });
});

describe('withDmnDiagnostics', () => {

  it('adds the modules and the shared store to every view type', () => {
    const store = createDiagnosticsStore();

    const config = withDmnDiagnostics(null, { store });

    for (const type of DMN_VIEW_TYPES) {
      expect(config[type].additionalModules).toEqual([ BpmPlusDiagnosticsModule, FindingsListModule ]);
      expect(config[type].bpmPlusDiagnostics).toEqual({ store });
    }
  });

  it('keeps the options of the host and does not change them', () => {
    const store = createDiagnosticsStore();

    const hostModule = { hostProbe: [ 'value', true ] };
    const extra = { extraProbe: [ 'value', true ] };
    const tableOnly = { tableProbe: [ 'value', true ] };

    const host = {
      container: '#canvas',
      common: { bpmPlusDiagnostics: { markers: { visible: false } }, keyboard: { bindTo: null } },
      drd: {
        additionalModules: [ hostModule, BpmPlusDiagnosticsModule ],
        propertiesPanel: { parent: '#panel' },
        bpmPlusDiagnostics: { propertiesPanel: { fallbackEntryId: 'name' } }
      }
    };

    const snapshot = JSON.stringify(host);

    const config = withDmnDiagnostics(host, { store, modules: [ extra ] });

    expect(JSON.stringify(host)).toBe(snapshot);
    expect(host.drd.additionalModules).toHaveLength(2);

    expect(config.container).toBe('#canvas');
    expect(config.common).toBe(host.common);
    expect(config.drd.propertiesPanel).toEqual({ parent: '#panel' });

    // A module is never listed twice.
    expect(config.drd.additionalModules).toEqual([ hostModule, BpmPlusDiagnosticsModule, FindingsListModule, extra ]);

    // dmn-js would drop the common options of this key. They are merged in.
    expect(config.drd.bpmPlusDiagnostics).toEqual({
      markers: { visible: false },
      propertiesPanel: { fallbackEntryId: 'name' },
      store
    });
    expect(config.decisionTable.bpmPlusDiagnostics).toEqual({ markers: { visible: false }, store });

    const perView = withDmnDiagnostics(host, { store, modules: { decisionTable: [ tableOnly ] } });

    expect(perView.decisionTable.additionalModules).toContain(tableOnly);
    expect(perView.drd.additionalModules).not.toContain(tableOnly);
  });

  it('rejects invalid options', () => {
    const store = createDiagnosticsStore();

    expect(() => withDmnDiagnostics({})).toThrow(/needs "options.store"/);
    expect(() => withDmnDiagnostics({}, { store: {} })).toThrow(/needs "options.store"/);
    expect(() => withDmnDiagnostics({}, { store, modules: 'canvas' })).toThrow(/"options.modules"/);
    expect(() => withDmnDiagnostics({}, { store, modules: { drd: {} } })).toThrow(/"options.modules.drd"/);

    expect(() => withDmnDiagnostics(
      { drd: { bpmPlusDiagnostics: { store: createDiagnosticsStore() } } },
      { store }
    )).toThrow(/another store/);
  });

  it('makes every view of a real dmn-js share the store', async () => {
    const { modeler, store, openView } = await bootstrap();

    for (const view of modeler.getViews()) {
      const viewer = await openView((candidate) => candidate === view);

      expect(viewer.get('bpmPlusDiagnostics').getStore()).toBe(store);
      expect(viewer.get(SERVICES.FINDINGS_LIST)).toBeDefined();
    }
  });
});

describe('createDmnDiagnostics', () => {

  it('binds the import source by default', async () => {
    const { store, diagnostics } = await bootstrap({ xml: importWarningDmn });

    expect(diagnostics).toBeInstanceOf(DmnDiagnostics);
    expect(diagnostics.store).toBe(store);
    // The dmnlint source is bound as well. Without a linter and without the
    // plugin dmn-js-dmnlint it is idle.
    expect(diagnostics.dmnlint.getMode()).toBeNull();
    expect(store.getBySource('dmnlint')).toEqual([]);

    expect(store.getBySource(IMPORT_SOURCE)).toHaveLength(2);
    expect(diagnostics.importSource.getSummary()).toMatchObject({ warningCount: 2 });
  });

  it('passes the import options on and can turn the import source off', async () => {
    const onSummary = vi.fn();

    const withOptions = await bootstrap({ xml: importWarningDmn, options: { import: { onSummary } } });

    expect(onSummary).toHaveBeenCalledTimes(1);
    expect(withOptions.store.getBySource(IMPORT_SOURCE)).toHaveLength(2);

    const off = await bootstrap({ xml: importWarningDmn, options: { import: false } });

    expect(off.diagnostics.importSource).toBeNull();
    expect(off.store.getAll()).toEqual([]);
  });

  it('binds the dmnlint source with the option dmnlint', async () => {
    const { Linter } = await import('dmnlint');

    const { store, diagnostics } = await bootstrap({
      options: { dmnlint: { Linter, config: dmnlintConfig, resolver: dmnlintResolver } }
    });

    await waitFor(() => store.getBySource('dmnlint').length === 4);

    expect(diagnostics.dmnlint.getFindings()).toHaveLength(4);
  });

  it('describes elements from the model in every view', async () => {
    const { diagnostics, openView, get } = await bootstrap();

    expect(diagnostics.describeElement('Decision_Table')).toBe('Synthetic table decision');
    expect(diagnostics.describeElement('InputData_1')).toBe('Synthetic input data');
    expect(diagnostics.describeElement('Rule_1')).toBeNull();
    expect(diagnostics.describeElement('Unknown_1')).toBeNull();
    expect(diagnostics.describeElement(null)).toBeNull();

    get('modeling').updateProperties(get('elementRegistry').get('Decision_Table'), { name: ' Renamed decision ' });

    expect(diagnostics.describeElement('Decision_Table')).toBe('Renamed decision');

    await openView('decisionTable');

    expect(diagnostics.describeElement('InputData_1')).toBe('Synthetic input data');
  });

  it('knows the element that the user looks at', async () => {
    const { diagnostics, openView, get } = await bootstrap();

    expect(diagnostics.getCurrentElementId()).toBeNull();

    get('selection').select(get('elementRegistry').get('InputData_1'));

    expect(diagnostics.getCurrentElementId()).toBe('InputData_1');

    await openView('Decision_Literal');

    expect(diagnostics.getCurrentElementId()).toBe('Decision_Literal');
  });

  it('navigates to the view of a finding', async () => {
    const { modeler, diagnostics, get } = await bootstrap();

    const inTable = finding('a', { type: 'element', elementId: 'Rule_1' });
    const inDrd = finding('b', { type: 'element', elementId: 'InputData_1' });
    const diagram = finding('c', { type: 'diagram' });
    const application = finding('d', { type: 'application' });

    expect(diagnostics.canNavigate(inTable)).toBe(true);
    expect(diagnostics.canNavigate(inDrd)).toBe(true);
    expect(diagnostics.canNavigate(diagram)).toBe(true);
    expect(diagnostics.canNavigate(application)).toBe(false);
    expect(diagnostics.canNavigate(finding('e', { type: 'element', elementId: 'Unknown_1' }))).toBe(false);

    expect(await diagnostics.navigate(application)).toMatchObject({ view: null, opened: false, selected: false });

    const first = await diagnostics.navigate(inTable);

    expect(first).toMatchObject({ finding: inTable, opened: true, selected: false, element: null, entryId: null });
    expect(first.view).toMatchObject({ type: 'decisionTable', id: 'Decision_Table' });
    expect(modeler.getActiveView()).toBe(first.view);

    // The view is open already.
    expect(await diagnostics.navigate(inTable)).toMatchObject({ opened: false });

    const second = await diagnostics.navigate(inDrd);

    expect(second).toMatchObject({ opened: true, selected: true });
    expect(modeler.getActiveView().type).toBe('drd');
    expect(get('selection').get()).toEqual([ get('elementRegistry').get('InputData_1') ]);
    expect(second.element).toBe(get('elementRegistry').get('InputData_1'));

    const third = await diagnostics.navigate(diagram);

    expect(third).toMatchObject({ opened: false, selected: true, element: null });
    expect(get('selection').get()).toEqual([]);
  });

  it('selects the DRG element of a part that no view shows', async () => {
    const xml = simpleDmn.replace(
      '<inputData id="InputData_1" name="Synthetic input data" />',
      '<inputData id="InputData_1" name="Synthetic input data">' +
      '<variable id="InputVariable_1" name="syntheticValue" typeRef="number" /></inputData>'
    );

    const { diagnostics, get } = await bootstrap({ xml });

    const inVariable = finding('a', { type: 'element', elementId: 'InputVariable_1' });

    const result = await diagnostics.navigate(inVariable);

    expect(result).toMatchObject({ finding: inVariable, opened: false, selected: true });
    expect(result.element).toBe(get('elementRegistry').get('InputData_1'));
    expect(get('selection').get()).toEqual([ result.element ]);
  });

  it('opens the view only while the DRD has no findings list service', async () => {
    const store = createDiagnosticsStore();
    const { modeler, get } = await bootstrapDmnModeler({ xml: simpleDmn });
    const diagnostics = createDmnDiagnostics(modeler, { store });

    await diagnostics.navigate(finding('a', { type: 'element', elementId: 'Rule_1' }));

    expect(modeler.getActiveView().type).toBe('decisionTable');

    const result = await diagnostics.navigate(finding('b', { type: 'element', elementId: 'InputData_1' }));

    expect(result).toMatchObject({ opened: true, element: null, selected: false, scrolled: false, entryId: null });
    expect(result).not.toHaveProperty('error');
    expect(modeler.getActiveView().type).toBe('drd');
    expect(get('selection').get()).toEqual([]);
  });

  it('reports a view that does not open', async () => {
    const { modeler, diagnostics } = await bootstrap();

    const failure = new Error('Synthetic open failure');

    const open = vi.spyOn(modeler, 'open').mockRejectedValue(failure);

    try {
      const result = await diagnostics.navigate(finding('a', { type: 'element', elementId: 'Rule_1' }));

      expect(result).toMatchObject({ opened: false, selected: false, error: failure });
    } finally {
      open.mockRestore();
    }
  });

  it('mounts a list that reads the shared store', async () => {
    const { diagnostics, store, openView } = await bootstrap();

    const host = document.createElement('div');

    document.body.append(host);

    try {
      store.set('synthetic', [
        finding('a', { type: 'element', elementId: 'Rule_1' }),
        finding('b', { type: 'element', elementId: 'InputData_1' }, { severity: 'info' }),
        finding('c', { type: 'application' }, { severity: 'info' })
      ]);

      const list = diagnostics.mountFindingsList(host);

      const rows = () => [ ...host.querySelectorAll('tbody tr') ];

      expect(diagnostics.getLists()).toEqual([ list ]);
      expect(rows().map((row) => row.children[1].textContent)).toEqual([ 'Rule_1', 'Synthetic input data', 'Application' ]);

      // The application finding has no view. Its row is no button.
      expect(rows().map((row) => Boolean(row.querySelector('button')))).toEqual([ true, true, false ]);

      await openView('decisionTable');

      store.set('synthetic', [ finding('a', { type: 'element', elementId: 'Rule_1' }) ]);

      expect(rows()).toHaveLength(1);

      list.destroy();

      expect(diagnostics.getLists()).toEqual([]);
      expect(host.children).toHaveLength(0);
    } finally {
      host.remove();
    }

    expect(() => diagnostics.mountFindingsList(null)).toThrow(/"container" must be a DOM element/);
  });

  it('removes its listeners and its lists on destroy', async () => {
    const { modeler, diagnostics, store } = await bootstrap({ xml: importWarningDmn });

    const host = document.createElement('div');

    document.body.append(host);

    try {
      diagnostics.mountFindingsList(host);

      expect(host.children.length).toBeGreaterThan(0);

      diagnostics.destroy();
      diagnostics.destroy();

      expect(diagnostics.isDestroyed()).toBe(true);
      expect(host.children).toHaveLength(0);

      // The findings stay. The store belongs to the host.
      expect(store.getBySource(IMPORT_SOURCE)).toHaveLength(2);

      await modeler.importXML(simpleDmn);

      // The import source is unbound.
      expect(store.getBySource(IMPORT_SOURCE)).toHaveLength(2);

      expect(diagnostics.canNavigate(finding('a', { type: 'diagram' }))).toBe(false);
      expect(diagnostics.describeElement('Decision_Table')).toBeNull();
      expect(diagnostics.getCurrentElementId()).toBeNull();
      expect(() => diagnostics.mountFindingsList(host)).toThrow(/were destroyed/);
    } finally {
      host.remove();
    }
  });

  it('destroys itself with dmn-js', async () => {
    const { diagnostics, destroy } = await bootstrap();

    destroy();

    expect(diagnostics.isDestroyed()).toBe(true);
  });

  it('rejects invalid arguments', async () => {
    const { modeler } = await bootstrapDmnModeler();

    const store = createDiagnosticsStore();

    expect(() => createDmnDiagnostics(null, { store })).toThrow(/needs a dmn-js instance/);
    expect(() => createDmnDiagnostics({ on() {}, off() {}, getActiveViewer() {}, getDefinitions() {} }, { store }))
      .toThrow(/needs a dmn-js instance with "getViews"/);
    expect(() => createDmnDiagnostics(modeler)).toThrow(/needs "options.store"/);
    expect(() => createDmnDiagnostics(modeler, {})).toThrow(/needs "options.store"/);

    // An invalid linter leaves no listener behind.
    expect(() => createDmnDiagnostics(modeler, { store, dmnlint: { linter: {} } })).toThrow(/dmnlint Linter/);

    await modeler.importXML(importWarningDmn);

    expect(store.getAll()).toEqual([]);
  });
});
