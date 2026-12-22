// Collapsing a list that the service mounted (issue #62): the configuration,
// the canvas and the lifetime. collapse.test.js covers the list itself.
import { describe, expect, it, vi } from 'vitest';

import { SERVICES } from '../../../src/core/index.js';
import FindingsListModule from '../../../src/findings-list/index.js';

import { bootstrapBpmnModeler, bootstrapDmnModeler, simpleBpmn, simpleDmn } from '../../helpers/index.js';

import { rowsOf, sketchFindings } from './support.js';

async function bootstrap({ config = {} } = {}) {
  const { get, modeler } = await bootstrapBpmnModeler({ modules: [ FindingsListModule ], xml: simpleBpmn, config });

  const host = document.createElement('div');

  document.body.append(host);

  return {
    modeler,
    host,
    findingsList: get(SERVICES.FINDINGS_LIST),
    diagnostics: get('bpmPlusDiagnostics'),
    selection: get('selection'),
    canvas: get('canvas'),
    elementRegistry: get('elementRegistry')
  };
}

function report(diagnostics) {
  for (const item of sketchFindings()) {
    diagnostics.set(item.source, [ ...diagnostics.getBySource(item.source), item ]);
  }
}

describe('collapsing through the findings list service', () => {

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
