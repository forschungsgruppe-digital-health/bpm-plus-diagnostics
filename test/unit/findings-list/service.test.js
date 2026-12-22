// The findings list service in diagram-js, bpmn-js and dmn-js (jsdom).
//
// jsdom has no layout. The browser test proves that the canvas scrolls.
import { describe, expect, it, vi } from 'vitest';

import Diagram from 'diagram-js';

import { SERVICES } from '../../../src/core/index.js';

import FindingsListModule, {
  BpmPlusDiagnosticsFindingsList,
  SHOW_ENTRY_EVENT
} from '../../../src/findings-list/index.js';

import PanelAdapterModule from '../../../src/properties-panel/index.js';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  createContainer,
  simpleBpmn,
  simpleDmn
} from '../../helpers/index.js';

import { applicationFinding, cellsOf, finding, rowsOf, sketchFindings, statusOf } from './support.js';

function nextTask() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function bootstrap({ modules = [], config = {}, xml = simpleBpmn } = {}) {
  const { get, modeler } = await bootstrapBpmnModeler({
    modules: [ FindingsListModule, ...modules ],
    xml,
    config
  });

  const host = document.createElement('div');

  document.body.append(host);

  const eventBus = get('eventBus');

  const shown = [];

  eventBus.on(SHOW_ENTRY_EVENT, (event) => {
    shown.push(event.id);
  });

  return {
    get,
    modeler,
    host,
    shown,
    eventBus,
    findingsList: get(SERVICES.FINDINGS_LIST),
    diagnostics: get('bpmPlusDiagnostics'),
    selection: get('selection'),
    canvas: get('canvas'),
    elementRegistry: get('elementRegistry')
  };
}

function report(diagnostics, findings = sketchFindings()) {
  const bySource = new Map();

  for (const item of findings) {
    bySource.set(item.source, [ ...(bySource.get(item.source) || []), item ]);
  }

  for (const [ source, items ] of bySource) {
    diagnostics.set(source, items);
  }
}

describe('findings list service', () => {

  describe('module', () => {

    it('registers the reserved service name and brings the core along', async () => {
      const { get, findingsList } = await bootstrap();

      expect(SERVICES.FINDINGS_LIST).toBe('bpmPlusDiagnosticsFindingsList');
      expect(findingsList).toBeInstanceOf(BpmPlusDiagnosticsFindingsList);
      expect(get('bpmPlusDiagnostics')).toBeDefined();

      // The panel adapter is not part of the module.
      expect(get(SERVICES.PANEL_ADAPTER, false)).toBeFalsy();
    });

    it('renders nothing until a list is mounted', async () => {
      const { diagnostics } = await bootstrap();

      report(diagnostics);

      expect(document.querySelector('.bpd-list')).toBeNull();
    });

    it('works in a bare diagram-js diagram', () => {
      const container = createContainer();

      const diagram = new Diagram({ canvas: { container }, modules: [ FindingsListModule ] });

      try {
        const list = diagram.get(SERVICES.FINDINGS_LIST).mount(container);

        diagram.get('bpmPlusDiagnostics').set('synthetic', [ finding('a', { scope: { type: 'application' } }) ]);

        expect(rowsOf(list.element).map(cellsOf)).toEqual([
          [ 'Error: Synthetic finding a', 'Application', 'synthetic' ]
        ]);
      } finally {
        diagram.destroy();
        container.remove();
      }
    });
  });

  describe('mount', () => {

    it('appends a list that shows the findings of the service', async () => {
      const { findingsList, diagnostics, host } = await bootstrap();

      report(diagnostics);

      const list = findingsList.mount(host);

      expect(host.firstElementChild).toBe(list.element);
      expect(findingsList.getLists()).toEqual([ list ]);
      expect(statusOf(host)).toBe('5 findings');

      diagnostics.clear('import');

      expect(statusOf(host)).toBe('4 findings');
    });

    // Issue #76. The service keeps its own order.
    it('puts an application finding before the others of its severity, also with a filter', async () => {
      const { findingsList, diagnostics, host } = await bootstrap();

      report(diagnostics, [
        ...sketchFindings(),
        applicationFinding('warning:server', { label: 'Retry', onClick() {} }, { source: 'z-source' })
      ]);

      const list = findingsList.mount(host);

      const keys = () => rowsOf(host).map((row) => row.getAttribute('data-finding-key'));

      expect(keys()).toEqual([
        'error:lint', 'warning:server', 'warning:import', 'warning:code', 'info:server', 'info:histology'
      ]);

      list.setFilter({ severities: [ 'warning' ] });

      expect(keys()).toEqual([ 'warning:server', 'warning:import', 'warning:code' ]);

      expect(diagnostics.getAll().map(({ key }) => key)).toEqual([
        'error:lint', 'warning:import', 'info:histology', 'warning:code', 'info:server', 'warning:server'
      ]);
    });

    it('labels elements by their name, the diagram and the application', async () => {
      const { findingsList, diagnostics, host } = await bootstrap();

      report(diagnostics, [
        ...sketchFindings(),
        finding('root', { scope: { type: 'element', elementId: 'Process_Synthetic' }, severity: 'info' }),
        finding('unknown', { scope: { type: 'element', elementId: 'Gone_1' }, severity: 'info' })
      ]);

      findingsList.mount(host);

      const labels = Object.fromEntries(rowsOf(host).map((row) => [
        row.getAttribute('data-finding-key'),
        row.children[1].textContent
      ]));

      expect(labels).toEqual({
        'error:lint': 'Synthetic task',
        'warning:import': 'Diagram',
        'warning:code': 'Synthetic task',
        'info:histology': 'Synthetic end',
        'info:server': 'Application',

        // No name. The id stands for the element.
        'root': 'Process_Synthetic',
        'unknown': 'Gone_1'
      });
    });

    it('offers a button for every finding it can navigate to', async () => {
      const { findingsList, diagnostics, host } = await bootstrap();

      report(diagnostics, [
        ...sketchFindings(),
        finding('unknown', { scope: { type: 'element', elementId: 'Gone_1' }, severity: 'info' })
      ]);

      findingsList.mount(host);

      const buttons = Object.fromEntries(rowsOf(host).map((row) => [
        row.getAttribute('data-finding-key'),
        Boolean(row.querySelector('button'))
      ]));

      expect(buttons).toEqual({
        'error:lint': true,
        'warning:import': true,
        'warning:code': true,
        'info:histology': true,

        // Application and an element that the diagram does not have.
        'info:server': false,
        'unknown': false
      });
    });

    it('passes the initial filter and the labels of sources', async () => {
      const { findingsList, diagnostics, host } = await bootstrap();

      report(diagnostics);

      const list = findingsList.mount(host, {
        filter: { severities: [ 'warning' ] },
        describeSource: (source) => (source === 'import' ? 'Import' : null),
        formatTime: () => '10:42'
      });

      expect(list.getFilter().severities).toEqual([ 'warning' ]);
      expect(rowsOf(host).map((row) => row.children[2].textContent)).toEqual([ 'Import', 'terminology-checkchecked at 10:42' ]);
    });

    it('uses the translate service of the editor', async () => {
      const translations = { 'Findings': 'Befunde', '{count} findings': '{count} Befunde', 'Diagram': 'Diagramm' };

      const { findingsList, diagnostics, host } = await bootstrap({
        modules: [ {
          translate: [ 'value', (template, replacements = {}) =>
            (translations[template] || template).replace(/{([^}]+)}/g, (match, name) => replacements[name] || match) ]
        } ]
      });

      report(diagnostics);
      findingsList.mount(host);

      expect(host.querySelector('.bpd-list__title').textContent).toBe('Befunde');
      expect(statusOf(host)).toBe('5 Befunde');
      expect(rowsOf(host)[1].children[1].textContent).toBe('Diagramm');
    });

    it('rejects a container that is no element', async () => {
      const { findingsList } = await bootstrap();

      expect(() => findingsList.mount()).toThrow(TypeError);
      expect(() => findingsList.mount('#list')).toThrow(/container/);
    });

    it('mounts several lists and removes one or all', async () => {
      const { findingsList, host } = await bootstrap();

      const first = findingsList.mount(host);
      const second = findingsList.mount(host);

      expect(host.querySelectorAll('.bpd-list')).toHaveLength(2);

      first.destroy();

      expect(findingsList.getLists()).toEqual([ second ]);

      findingsList.unmount();

      expect(findingsList.getLists()).toEqual([]);
      expect(host.querySelector('.bpd-list')).toBeNull();
    });

    it('removes its lists when the editor is destroyed', async () => {
      const { findingsList, modeler, host } = await bootstrap();

      findingsList.mount(host);

      modeler.destroy();

      expect(host.querySelector('.bpd-list')).toBeNull();
    });
  });

  describe('editor changes', () => {

    it('marks the rows of the selected element', async () => {
      const { findingsList, diagnostics, host, selection, elementRegistry, eventBus } = await bootstrap();

      report(diagnostics);
      findingsList.mount(host);

      const current = () => rowsOf(host).map((row) => row.getAttribute('aria-current'));

      selection.select(elementRegistry.get('Task_1'));

      expect(current()).toEqual([ 'true', null, 'true', null, null ]);

      // Several elements are no current element.
      // jsdom cannot draw the selection of a second shape. The event stands for it.
      eventBus.fire('selection.changed', {
        oldSelection: selection.get(),
        newSelection: [ elementRegistry.get('Task_1'), elementRegistry.get('Process_Synthetic') ]
      });

      expect(current()).toEqual([ null, null, null, null, null ]);

      selection.select(null);

      expect(current()).toEqual([ null, null, null, null, null ]);
    });

    it('a list that is mounted later knows the selection', async () => {
      const { findingsList, diagnostics, host, selection, elementRegistry } = await bootstrap();

      report(diagnostics);
      selection.select(elementRegistry.get('Task_1'));

      findingsList.mount(host);

      expect(rowsOf(host)[0].getAttribute('aria-current')).toBe('true');
      expect(rowsOf(host)[3].getAttribute('aria-current')).toBeNull();
    });

    it('follows a renamed element', async () => {
      const { findingsList, diagnostics, host, get, elementRegistry } = await bootstrap();

      report(diagnostics);
      findingsList.mount(host);

      get('modeling').updateProperties(elementRegistry.get('Task_1'), { name: 'Renamed synthetic task' });

      expect(rowsOf(host)[0].children[1].textContent).toBe('Renamed synthetic task');
    });

    it('follows a removed element', async () => {
      const { findingsList, diagnostics, host, get, elementRegistry } = await bootstrap();

      report(diagnostics);
      findingsList.mount(host);

      get('modeling').removeElements([ elementRegistry.get('Task_1') ]);

      const row = rowsOf(host)[0];

      expect(row.children[1].textContent).toBe('Task_1');
      expect(row.querySelector('button')).toBeNull();
    });

    it('follows an import', async () => {
      const { findingsList, diagnostics, host, modeler } = await bootstrap({ xml: null });

      report(diagnostics);
      findingsList.mount(host);

      expect(rowsOf(host)[0].children[1].textContent).toBe('Task_1');
      expect(rowsOf(host)[0].querySelector('button')).toBeNull();

      await modeler.importXML(simpleBpmn);

      expect(rowsOf(host)[0].children[1].textContent).toBe('Synthetic task');
      expect(rowsOf(host)[0].querySelector('button')).not.toBeNull();
    });
  });

  describe('navigate', () => {

    it('activating a row selects the element, scrolls to it and opens the entry', async () => {
      const { findingsList, diagnostics, host, selection, canvas, elementRegistry, shown } = await bootstrap();

      const scrollToElement = vi.spyOn(canvas, 'scrollToElement');
      const onActivate = vi.fn();

      report(diagnostics);
      findingsList.mount(host, { onActivate });

      rowsOf(host)[0].querySelector('button').click();

      const task = elementRegistry.get('Task_1');

      expect(selection.get()).toEqual([ task ]);
      expect(scrollToElement).toHaveBeenCalledTimes(1);
      expect(scrollToElement).toHaveBeenCalledWith(task);

      // The entry opens in the next task, after the panel rendered.
      expect(shown).toEqual([]);

      await nextTask();

      expect(shown).toEqual([ 'name' ]);

      expect(onActivate).toHaveBeenCalledTimes(1);
      expect(onActivate.mock.calls[0][0].key).toBe('error:lint');
      expect(onActivate.mock.calls[0][1]).toEqual({
        finding: onActivate.mock.calls[0][0],
        element: task,
        selected: true,
        scrolled: true,
        entryId: 'name'
      });
    });

    it('scrolls before it selects', async () => {
      const { findingsList, selection, canvas } = await bootstrap();

      const calls = [];

      vi.spyOn(canvas, 'scrollToElement').mockImplementation(() => calls.push('scroll'));
      vi.spyOn(selection, 'select').mockImplementation(() => calls.push('select'));

      findingsList.navigate(finding('a'));

      expect(calls).toEqual([ 'scroll', 'select' ]);
    });

    it('opens no entry for a finding that resolves to none', async () => {
      const { findingsList, selection, elementRegistry, shown } = await bootstrap();

      const result = findingsList.navigate(finding('a'));

      await nextTask();

      expect(result.entryId).toBeNull();
      expect(result.selected).toBe(true);
      expect(selection.get()).toEqual([ elementRegistry.get('Task_1') ]);
      expect(shown).toEqual([]);
    });

    it('resolves the entry of a lint report without the panel adapter', async () => {
      const { findingsList, shown } = await bootstrap();

      const result = findingsList.navigate(finding('a', {
        report: { propertiesPanel: { entryIds: [ 'id', 'name' ] } }
      }));

      await nextTask();

      expect(result.entryId).toBe('id');
      expect(shown).toEqual([ 'id' ]);
    });

    it('resolves the entry through propertiesPanel.getEntryId without the panel adapter', async () => {
      const getEntryId = vi.fn(() => 'documentation');

      const { findingsList, elementRegistry } = await bootstrap({
        modules: [ { propertiesPanel: [ 'value', { getEntryId } ] } ]
      });

      const result = findingsList.navigate(finding('a', { report: { path: [ 'documentation', 0, 'text' ] } }));

      expect(result.entryId).toBe('documentation');
      expect(getEntryId).toHaveBeenCalledWith(elementRegistry.get('Task_1'), [ 'documentation', 0, 'text' ]);
    });

    it('resolves the entry through the panel adapter, with its fallback entry', async () => {
      const { findingsList, get, shown } = await bootstrap({
        modules: [ PanelAdapterModule, { propertiesPanel: [ 'value', {} ] } ],
        config: { bpmPlusDiagnostics: { propertiesPanel: { fallbackEntryId: 'id' } } }
      });

      const resolve = vi.spyOn(get(SERVICES.PANEL_ADAPTER), 'resolveEntryIds');

      const result = findingsList.navigate(finding('a'));

      await nextTask();

      expect(resolve).toHaveBeenCalledTimes(1);
      expect(result.entryId).toBe('id');
      expect(shown).toEqual([ 'id' ]);
    });

    it('a later navigation replaces the entry that is about to open', async () => {
      const { findingsList, shown } = await bootstrap();

      findingsList.navigate(finding('a', { scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' } }));
      findingsList.navigate(finding('b', { scope: { type: 'entry', elementId: 'Process_Synthetic', entryId: 'id' } }));

      await nextTask();

      expect(shown).toEqual([ 'id' ]);
    });

    it('opens no entry after the editor was destroyed', async () => {
      const { findingsList, modeler, shown } = await bootstrap();

      findingsList.navigate(finding('a', { scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' } }));

      modeler.destroy();

      await nextTask();

      expect(shown).toEqual([]);
    });

    it('clears the selection for the root element', async () => {
      const { findingsList, selection, canvas, elementRegistry, shown } = await bootstrap();

      selection.select(elementRegistry.get('Task_1'));

      const result = findingsList.navigate(finding('a', {
        scope: { type: 'entry', elementId: 'Process_Synthetic', entryId: 'name' }
      }));

      await nextTask();

      expect(result).toMatchObject({ element: canvas.getRootElement(), selected: true, scrolled: false, entryId: 'name' });
      expect(selection.get()).toEqual([]);
      expect(shown).toEqual([ 'name' ]);
    });

    it('clears the selection for the scope diagram', async () => {
      const { findingsList, selection, canvas, elementRegistry, shown } = await bootstrap();

      const scrollToElement = vi.spyOn(canvas, 'scrollToElement');

      selection.select(elementRegistry.get('Task_1'));

      const result = findingsList.navigate(finding('a', { scope: { type: 'diagram' } }));

      await nextTask();

      expect(result).toMatchObject({ element: null, selected: true, scrolled: false, entryId: null });
      expect(selection.get()).toEqual([]);
      expect(scrollToElement).not.toHaveBeenCalled();
      expect(shown).toEqual([]);
    });

    it('does nothing for the scope application and for an unknown element', async () => {
      const { findingsList, selection, elementRegistry } = await bootstrap();

      const task = elementRegistry.get('Task_1');

      selection.select(task);

      for (const scope of [ { type: 'application' }, { type: 'element', elementId: 'Gone_1' } ]) {
        const item = finding('a', { scope });

        expect(findingsList.canNavigate(item)).toBe(false);
        expect(findingsList.navigate(item)).toEqual({
          finding: item,
          element: null,
          selected: false,
          scrolled: false,
          entryId: null
        });
      }

      expect(selection.get()).toEqual([ task ]);
    });
  });

  describe('dmn-js', () => {

    it('navigates in the DRD view', async () => {
      const { get } = await bootstrapDmnModeler({ modules: [ FindingsListModule ], xml: simpleDmn });

      const host = document.createElement('div');

      document.body.append(host);

      get('bpmPlusDiagnostics').set('synthetic', [
        finding('a', { scope: { type: 'element', elementId: 'Decision_Table' } })
      ]);

      get(SERVICES.FINDINGS_LIST).mount(host);

      expect(rowsOf(host)[0].children[1].textContent).toBe('Synthetic table decision');

      rowsOf(host)[0].querySelector('button').click();

      expect(get('selection').get()).toEqual([ get('elementRegistry').get('Decision_Table') ]);
    });

    it('lists findings in the decision table view without navigation', async () => {
      const { openView } = await bootstrapDmnModeler({
        modules: { decisionTable: [ FindingsListModule ] },
        xml: simpleDmn
      });

      const viewer = await openView('decisionTable');

      const host = document.createElement('div');

      document.body.append(host);

      viewer.get('bpmPlusDiagnostics').set('synthetic', [
        finding('a', { scope: { type: 'element', elementId: 'Rule_1' } }),
        finding('b', { scope: { type: 'diagram' }, severity: 'info' })
      ]);

      const findingsList = viewer.get(SERVICES.FINDINGS_LIST);

      findingsList.mount(host);

      expect(rowsOf(host).map((row) => row.children[1].textContent)).toEqual([ 'Rule_1', 'Diagram' ]);
      expect(host.querySelector('tbody button')).toBeNull();

      // A view never opens another view. The DMN coordinator of `./dmn` does.
      expect(findingsList.navigate(viewer.get('bpmPlusDiagnostics').getAll()[0]).selected).toBe(false);
    });
  });
});
