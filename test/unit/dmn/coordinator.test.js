// The DMN coordinator: the options of dmn-js and the binding to the manager.
// test/browser/dmn.test.js runs it with the canvas and the properties panel.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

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

async function bootstrap({ xml = simpleDmn, options = {}, modules } = {}) {
  const store = createDiagnosticsStore();

  const editor = await bootstrapDmnModeler({ modules, config: withDmnDiagnostics({}, { store }) });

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

  it('passes the option translate on to the import source and the dmnlint source', async () => {
    const { Linter } = await import('dmnlint');

    const { modeler, store } = await bootstrap({
      options: {
        translate: (text) => `<${text}>`,
        dmnlint: { Linter, config: dmnlintConfig, resolver: dmnlintResolver }
      }
    });

    await waitFor(() => store.getBySource('dmnlint').length === 4);

    for (const { message } of store.getBySource('dmnlint')) {
      expect(message).toMatch(/^</);
    }

    await expect(modeler.importXML('<definitions')).rejects.toThrow();

    const failed = store.getBySource(IMPORT_SOURCE);

    expect(failed).toHaveLength(1);
    expect(failed[0].message).toMatch(/^<Import failed/);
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
      expect(rows().map((row) => row.children[1].textContent)).toEqual([ 'Rule_1', 'Application', 'Synthetic input data' ]);

      // The application finding has no view. Its row is no button.
      expect(rows().map((row) => Boolean(row.querySelector('button')))).toEqual([ true, false, true ]);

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

  it('uses the translate service of the active view for the texts of the list', async () => {
    const { diagnostics } = await bootstrap({
      modules: { drd: [ { translate: [ 'value', (text) => `<${text}>` ] } ] }
    });

    const host = document.createElement('div');

    document.body.append(host);

    try {
      diagnostics.mountFindingsList(host);

      expect(host.querySelector('.bpd-list__title').textContent).toBe('<Findings>');
    } finally {
      host.remove();
    }
  });

  it('names and opens a decision that the user adds', async () => {
    const { get, store, diagnostics } = await bootstrap();

    const host = document.createElement('div');

    document.body.append(host);

    try {
      diagnostics.mountFindingsList(host);

      // The list builds its index of the model before the edit.
      store.set('synthetic', [ finding('old', { type: 'element', elementId: 'Decision_Table' }) ]);

      const added = get('modeling').createShape(
        { type: 'dmn:Decision' }, { x: 700, y: 120 }, get('canvas').getRootElement()
      );

      get('modeling').updateProperties(added, { name: 'Added decision' });

      store.set('synthetic', [ finding('new', { type: 'element', elementId: added.id }) ]);

      const row = host.querySelector('[data-finding-key="new"]');

      expect(row.children[1].textContent).toBe('Added decision');
      expect(row.querySelector('button')).not.toBeNull();
    } finally {
      host.remove();
    }
  });

  it('passes filter, describeSource and formatTime on to the list', async () => {
    const { store, diagnostics } = await bootstrap();

    const host = document.createElement('div');

    document.body.append(host);

    try {
      store.set('synthetic', [
        finding('error', { type: 'element', elementId: 'InputData_1' }, { checkedAt: Date.UTC(2026, 0, 1) }),
        finding('info', { type: 'element', elementId: 'Decision_Table' }, { severity: 'info' })
      ]);

      diagnostics.mountFindingsList(host, {
        filter: { severities: [ 'error' ] },
        describeSource: () => 'Named source',
        formatTime: () => 'a while ago'
      });

      const rows = [ ...host.querySelectorAll('tbody tr') ];

      expect(rows.map((row) => row.getAttribute('data-finding-key'))).toEqual([ 'error' ]);
      expect(rows[0].children[2].textContent).toContain('Named source');
      expect(rows[0].children[2].textContent).toContain('a while ago');
    } finally {
      host.remove();
    }
  });

  it('marks the rows of the selected element', async () => {
    const { get, store, diagnostics } = await bootstrap();

    const host = document.createElement('div');

    document.body.append(host);

    try {
      store.set('synthetic', [
        finding('a', { type: 'element', elementId: 'InputData_1' }),
        finding('b', { type: 'element', elementId: 'Decision_Table' })
      ]);

      diagnostics.mountFindingsList(host);

      const current = () => [ ...host.querySelectorAll('[aria-current="true"]') ]
        .map((row) => row.getAttribute('data-finding-key'));

      expect(current()).toEqual([]);

      get('selection').select(get('elementRegistry').get('InputData_1'));

      expect(current()).toEqual([ 'a' ]);

      get('selection').select(null);

      expect(host.querySelector('[aria-current]')).toBeNull();
    } finally {
      host.remove();
    }
  });

  it('puts an application finding before the others of its severity in every view, also with a filter (issue #76)', async () => {
    const { diagnostics, store, openView } = await bootstrap();

    const host = document.createElement('div');

    document.body.append(host);

    try {
      store.set('synthetic', [
        finding('info', { type: 'diagram' }, { severity: 'info' }),
        finding('warning', { type: 'element', elementId: 'Rule_1' }, { severity: 'warning' }),
        finding('error', { type: 'element', elementId: 'InputData_1' })
      ]);
      store.set('z-source', [ finding('server', { type: 'application' }, { severity: 'warning' }) ]);

      const list = diagnostics.mountFindingsList(host);

      const keys = () => [ ...host.querySelectorAll('tbody tr') ].map((row) => row.getAttribute('data-finding-key'));

      for (const type of [ 'drd', 'decisionTable' ]) {
        await openView(type);

        list.setFilter({ severities: [] });
        expect(keys()).toEqual([ 'error', 'server', 'warning', 'info' ]);

        list.setFilter({ severities: [ 'warning' ] });
        expect(keys()).toEqual([ 'server', 'warning' ]);
      }
    } finally {
      host.remove();
    }
  });

  it('shows the action of an application finding in every view (issue #64)', async () => {
    const { diagnostics, store, modeler, openView } = await bootstrap();

    const host = document.createElement('div');

    document.body.append(host);

    try {
      const onClick = vi.fn();
      const onActivate = vi.fn();
      const action = { label: 'Retry', onClick };

      store.set('synthetic', [
        finding('a', { type: 'element', elementId: 'Rule_1' }, { action }),
        finding('b', { type: 'application' }, { action })
      ]);

      diagnostics.mountFindingsList(host, { onActivate });

      for (const type of [ 'drd', 'decisionTable', 'literalExpression' ]) {
        await openView(type);

        const buttons = [ ...host.querySelectorAll('.bpd-list__action') ];

        expect(buttons.map((button) => button.closest('tr').getAttribute('data-finding-key'))).toEqual([ 'b' ]);

        buttons[0].click();

        // No navigation. The view stays.
        expect(modeler.getActiveView().type).toBe(type);
      }

      expect(onClick).toHaveBeenCalledTimes(3);
      expect(onActivate).not.toHaveBeenCalled();
    } finally {
      host.remove();
    }
  });

  describe('collapsing', () => {

    /** @type {HTMLElement} */
    let host;

    beforeEach(() => {
      host = document.createElement('div');

      document.body.append(host);
    });

    afterEach(() => {
      host.remove();
    });

    it('changes nothing for a host that sets none of the options', async () => {
      const { diagnostics, modeler } = await bootstrap();

      const resized = vi.spyOn(modeler.getActiveViewer().get('canvas'), 'resized');

      const list = diagnostics.mountFindingsList(host);

      expect(host.querySelector('.bpd-list__toggle, .bpd-list__counts, [aria-expanded], [aria-controls]')).toBeNull();
      expect(list.toggle()).toBe(false);
      expect(resized).not.toHaveBeenCalled();
    });

    // Option of the call, then option of the coordinator, then default.
    it.each([
      [ { collapsible: true }, undefined, true, false ],
      [ { collapsible: true, collapsed: true }, undefined, true, true ],
      [ { collapsible: true, collapsed: true }, { collapsed: false }, true, false ],
      [ { collapsible: true, collapsed: true }, { collapsible: false }, false, false ],
      [ { collapsible: false, collapsed: true }, { collapsible: true }, true, true ],
      [ null, { collapsible: true, collapsed: true }, true, true ]
    ])('findingsList %j and options %j', async (findingsList, options, collapsible, collapsed) => {
      const { diagnostics } = await bootstrap({ options: { findingsList } });

      const list = diagnostics.mountFindingsList(host, options);

      expect(Boolean(host.querySelector('.bpd-list__toggle'))).toBe(collapsible);
      expect(list.isCollapsed()).toBe(collapsed);
    });

    it('rejects values that are not a boolean', async () => {
      const { modeler } = await bootstrapDmnModeler();

      const store = createDiagnosticsStore();

      for (const name of [ 'collapsible', 'collapsed' ]) {
        expect(() => createDmnDiagnostics(modeler, { store, findingsList: { [name]: 'true' } }))
          .toThrow(new TypeError(`"options.findingsList.${name}" must be a boolean.`));
      }

      // A failed call leaves no listener behind.
      await modeler.importXML(importWarningDmn);

      expect(store.getAll()).toEqual([]);

      const diagnostics = createDmnDiagnostics(modeler, { store });

      expect(() => diagnostics.mountFindingsList(host, { collapsed: 1 }))
        .toThrow(new TypeError('"collapsed" must be a boolean.'));
      expect(diagnostics.getLists()).toEqual([]);
      expect(host.childElementCount).toBe(0);
    });

    it('keeps the state over a change of the view', async () => {
      const { diagnostics, store, openView } = await bootstrap();

      store.set('synthetic', [ finding('a', { type: 'element', elementId: 'Rule_1' }) ]);

      const onToggle = vi.fn();
      const list = diagnostics.mountFindingsList(host, { collapsible: true, onToggle });

      const root = host.querySelector('.bpd-list');

      list.setCollapsed(true);
      onToggle.mockClear();

      for (const type of [ 'decisionTable', 'literalExpression', 'drd' ]) {
        await openView(type);

        expect(host.querySelector('.bpd-list')).toBe(root);
        expect(list.isCollapsed()).toBe(true);
        expect(root.querySelector('.bpd-list__body').hidden).toBe(true);
        expect(root.querySelector('.bpd-list__toggle').getAttribute('aria-expanded')).toBe('false');
      }

      // The navigation of the coordinator opens a view too.
      const result = await diagnostics.navigate(store.getAll()[0]);

      expect(result.view).toMatchObject({ type: 'decisionTable' });
      expect(list.isCollapsed()).toBe(true);
      expect(onToggle).not.toHaveBeenCalled();

      list.setCollapsed(false);
      await openView('drd');

      expect(list.isCollapsed()).toBe(false);
    });

    it('calls canvas.resized of the active DRD after onToggle', async () => {
      const { diagnostics, modeler } = await bootstrap();

      const calls = [];

      vi.spyOn(modeler.getActiveViewer().get('canvas'), 'resized').mockImplementation(() => calls.push('resized'));

      const list = diagnostics.mountFindingsList(host, {
        collapsible: true,
        onToggle: (state) => calls.push(state)
      });

      list.toggle();

      expect(calls).toEqual([ { collapsed: true }, 'resized' ]);
    });

    it('works in a view without a canvas', async () => {
      const { diagnostics, openView } = await bootstrap();

      const viewer = await openView('decisionTable');

      expect(viewer.get('canvas', false)).toBeFalsy();

      const onToggle = vi.fn();
      const list = diagnostics.mountFindingsList(host, { collapsible: true, onToggle });

      expect(list.toggle()).toBe(true);
      expect(onToggle.mock.calls).toEqual([ [ { collapsed: true } ] ]);
    });

    it('works before the first import', async () => {
      const { diagnostics } = await bootstrap({ xml: null });

      const list = diagnostics.mountFindingsList(host, { collapsible: true });

      expect(list.toggle()).toBe(true);
    });

    it('leaves nothing behind on destroy, also inside onToggle', async () => {
      const { diagnostics, modeler } = await bootstrap();

      const resized = vi.spyOn(modeler.getActiveViewer().get('canvas'), 'resized');

      const onToggle = vi.fn(() => diagnostics.destroy());
      const list = diagnostics.mountFindingsList(host, { collapsible: true, onToggle });
      const button = host.querySelector('.bpd-list__toggle');

      button.click();

      expect(host.childElementCount).toBe(0);
      expect(resized).not.toHaveBeenCalled();

      button.click();
      list.toggle();

      expect(onToggle).toHaveBeenCalledTimes(1);
    });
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
