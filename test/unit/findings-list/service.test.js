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

import { cellsOf, finding, rowsOf, sketchFindings, statusOf } from './support.js';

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

  describe('collapsing', () => {

    const configure = (findingsList) => ({ bpmPlusDiagnostics: { findingsList } });

    it('changes nothing for a host that sets none of the options', async () => {
      for (const config of [ {}, { bpmPlusDiagnostics: {} }, configure(null), configure({}) ]) {
        const { findingsList, diagnostics, host, canvas } = await bootstrap({ config });

        const resized = vi.spyOn(canvas, 'resized');

        report(diagnostics);

        const list = findingsList.mount(host);

        expect(host.querySelector('.bpd-list__toggle, .bpd-list__counts, [aria-expanded], [aria-controls]')).toBeNull();
        expect(host.querySelector('.bpd-list__body').hasAttribute('id')).toBe(false);
        expect(host.querySelector('.bpd-list__header').firstElementChild.className).toBe('bpd-list__title');

        expect(list.toggle()).toBe(false);
        expect(rowsOf(host)).toHaveLength(5);
        expect(resized).not.toHaveBeenCalled();
      }
    });

    // Option of the call, then configuration, then default.
    it.each([
      [ undefined, undefined, false, false ],
      [ { collapsible: true }, undefined, true, false ],
      [ { collapsible: true, collapsed: true }, undefined, true, true ],
      [ { collapsed: true }, undefined, false, false ],
      [ { collapsible: true, collapsed: true }, { collapsed: false }, true, false ],
      [ { collapsible: true, collapsed: true }, { collapsible: false }, false, false ],
      [ { collapsible: true }, { collapsed: true }, true, true ],
      [ { collapsible: false, collapsed: true }, { collapsible: true }, true, true ],
      [ { collapsible: true, collapsed: true }, { collapsible: undefined, collapsed: null }, true, true ],
      [ undefined, { collapsible: true, collapsed: true }, true, true ]
    ])('config %j and options %j', async (configured, options, collapsible, collapsed) => {
      const { findingsList, host } = await bootstrap({ config: configure(configured) });

      const list = findingsList.mount(host, options);

      expect(Boolean(host.querySelector('.bpd-list__toggle'))).toBe(collapsible);
      expect(list.isCollapsed()).toBe(collapsed);
    });

    it('rejects a configuration that is not a boolean', async () => {
      for (const name of [ 'collapsible', 'collapsed' ]) {
        for (const value of [ 'true', 1, 0, {} ]) {
          await expect(bootstrap({ config: configure({ [name]: value }) }))
            .rejects.toThrow(`"config.bpmPlusDiagnostics.findingsList.${name}" must be a boolean.`);
        }
      }
    });

    it('rejects an option that is not a boolean and mounts nothing', async () => {
      const { findingsList, host } = await bootstrap();

      expect(() => findingsList.mount(host, { collapsible: 'yes' }))
        .toThrow(new TypeError('"collapsible" must be a boolean.'));
      expect(() => findingsList.mount(host, { collapsible: true, collapsed: 1 }))
        .toThrow(new TypeError('"collapsed" must be a boolean.'));

      expect(findingsList.getLists()).toEqual([]);
      expect(host.childElementCount).toBe(0);
    });

    it('calls canvas.resized after onToggle, for the user and for code', async () => {
      const { findingsList, host, canvas } = await bootstrap();

      const calls = [];

      vi.spyOn(canvas, 'resized').mockImplementation(() => calls.push('resized'));

      const list = findingsList.mount(host, {
        collapsible: true,
        onToggle: (state) => calls.push(state)
      });

      expect(calls).toEqual([]);

      host.querySelector('.bpd-list__toggle').click();

      expect(calls).toEqual([ { collapsed: true }, 'resized' ]);

      list.setCollapsed(true);

      // No change, no call.
      expect(calls).toHaveLength(2);

      list.setCollapsed(false);

      expect(calls.slice(2)).toEqual([ { collapsed: false }, 'resized' ]);
    });

    it('calls canvas.resized without onToggle', async () => {
      const { findingsList, host, canvas } = await bootstrap();

      const resized = vi.spyOn(canvas, 'resized');

      findingsList.mount(host, { collapsible: true }).toggle();

      expect(resized).toHaveBeenCalledTimes(1);
    });

    it('calls canvas.resized if onToggle throws', async () => {
      const { findingsList, host, canvas } = await bootstrap();

      const resized = vi.spyOn(canvas, 'resized');

      const list = findingsList.mount(host, {
        collapsible: true,
        onToggle() {
          throw new Error('synthetic failure');
        }
      });

      expect(() => list.toggle()).toThrow('synthetic failure');
      expect(resized).toHaveBeenCalledTimes(1);
      expect(list.isCollapsed()).toBe(true);
    });

    it('leaves the canvas alone if onToggle removes the list or the editor', async () => {
      for (const remove of [ ({ list }) => list.destroy(), ({ modeler }) => modeler.destroy() ]) {
        const { findingsList, modeler, host, canvas } = await bootstrap();

        const resized = vi.spyOn(canvas, 'resized');

        const list = findingsList.mount(host, { collapsible: true, onToggle: () => remove({ list, modeler }) });

        expect(() => list.toggle()).not.toThrow();
        expect(resized).not.toHaveBeenCalled();
        expect(host.childElementCount).toBe(0);
      }
    });

    it('a navigation and a selection keep the list collapsed', async () => {
      const { findingsList, diagnostics, host, selection, elementRegistry } = await bootstrap();

      report(diagnostics);

      const list = findingsList.mount(host, { collapsible: true, collapsed: true });

      const task = elementRegistry.get('Task_1');

      selection.select(task);

      expect(list.isCollapsed()).toBe(true);

      selection.select(null);

      const target = diagnostics.getAll().find((item) => item.key === 'error:lint');

      expect(findingsList.navigate(target).selected).toBe(true);
      expect(selection.get()).toEqual([ task ]);

      expect(list.isCollapsed()).toBe(true);
      expect(host.querySelector('.bpd-list__body').hidden).toBe(true);
    });

    it('unmount leaves nothing behind', async () => {
      const { findingsList, diagnostics, host, canvas } = await bootstrap();

      const onToggle = vi.fn();
      const resized = vi.spyOn(canvas, 'resized');

      const list = findingsList.mount(host, { collapsible: true, onToggle });
      const button = host.querySelector('.bpd-list__toggle');

      findingsList.unmount();

      expect(host.childElementCount).toBe(0);
      expect(findingsList.getLists()).toEqual([]);

      button.click();
      list.toggle();
      report(diagnostics);

      expect(list.isCollapsed()).toBe(false);
      expect(onToggle).not.toHaveBeenCalled();
      expect(resized).not.toHaveBeenCalled();
    });

    it('works in an editor without a canvas', async () => {
      const { openView } = await bootstrapDmnModeler({
        modules: { decisionTable: [ FindingsListModule ] },
        xml: simpleDmn,
        config: { decisionTable: configure({ collapsible: true }) }
      });

      const viewer = await openView('decisionTable');

      const host = document.createElement('div');

      document.body.append(host);

      expect(viewer.get('canvas', false)).toBeFalsy();

      const onToggle = vi.fn();
      const list = viewer.get(SERVICES.FINDINGS_LIST).mount(host, { onToggle });

      expect(list.toggle()).toBe(true);
      expect(onToggle).toHaveBeenCalledWith({ collapsed: true });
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
