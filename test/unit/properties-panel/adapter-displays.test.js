// The switch `displays.propertiesPanel` (issue #63).
//
// The adapter is inert while the display is switched off, in both modes. The
// messages of foreign plugins stay in the panel. The panel here is a stand-in.
// test/browser/displays.test.js repeats the main cases with the real panels.
import { describe, expect, it, vi } from 'vitest';

import { PANEL_EVENT_MARKER, SERVICES, createDiagnosticsStore } from '../../../src/core/index.js';
import FindingsListModule, { SHOW_ENTRY_EVENT } from '../../../src/findings-list/index.js';
import {
  PANEL_MODES,
  PanelAdapter,
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT
} from '../../../src/properties-panel/index.js';

import { createDiagram, elementFinding, entryFinding } from './support.js';

const OFF = { propertiesPanel: false };

const MODES = Object.values(PANEL_MODES);

const applicationFinding = {
  key: 'network:tx.example.test',
  severity: 'warning',
  scope: { type: 'application' },
  message: 'The sample server is not reachable.'
};

const mirror = { source: 'sample-server', entryIds: 'code' };

describe('defaults', () => {

  it('sends the same without the option, with an empty one and with the switch on', () => {
    const record = (displays) => {
      const { diagnostics, eventBus, events, panelState, select } = createDiagram({ displays, panel: { mirror } });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);
      diagnostics.set('sample-server', [ applicationFinding ]);
      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });
      select('Task_2');

      return { events, panel: panelState.diagnostics };
    };

    const without = record(undefined);

    expect(without.events.length).toBeGreaterThan(4);
    expect(without.events.every((event) => event.own)).toBe(true);
    expect(without.panel).toEqual({ code: { severity: 'info', message: 'The sample server is not reachable.' } });

    for (const displays of [ {}, { propertiesPanel: true }, { markers: false, banner: false } ]) {
      expect(record(displays)).toEqual(without);
    }
  });
});

for (const mode of MODES) {

  describe(`displays.propertiesPanel: false, mode ${mode}`, () => {

    it('sends nothing to the panel', () => {
      const { adapter, diagnostics, eventBus, events, select } = createDiagram({
        displays: OFF,
        panel: { mode, mirror }
      });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);
      diagnostics.set('sample-server', [ applicationFinding ]);
      eventBus.fire('import.done', {});
      eventBus.fire('propertiesPanel.attach');
      eventBus.fire('propertiesPanel.rendered');
      adapter.refresh();
      select(null);

      expect(events).toEqual([]);
      expect(adapter.isActive()).toBe(false);
    });

    it('leaves the messages of a foreign plugin in the panel', () => {
      const { diagnostics, eventBus, events, panelState, select } = createDiagram({ displays: OFF, panel: { mode } });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);

      const foreign = { severity: 'warning', message: 'Foreign warning.', custom: 'kept' };

      eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { id: foreign } });

      // The panel holds the object of the plugin itself. Nobody copied it.
      expect(panelState.diagnostics.id).toBe(foreign);

      // Neither a change of the findings nor a selection overwrites it.
      diagnostics.set('sample', [ entryFinding('name', { severity: 'info' }) ]);
      select('Task_2');

      expect(panelState.diagnostics).toEqual({ id: foreign });

      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Foreign error.' } });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: 'Foreign error.' } });
      expect(events.map((event) => event.own)).toEqual([ false, false ]);

      // The adapter takes nothing over. No listener writes to the core service.
      expect(diagnostics.getBySource('external')).toEqual([]);
      expect(diagnostics.getAll()).toHaveLength(1);
    });

    it('merges nothing into a foreign map, so the owner of the map sends its own messages', () => {
      const precedence = vi.fn(() => 'own-first');

      const { adapter, diagnostics, select, shapes } = createDiagram({
        displays: OFF,
        panel: { mode, mirror, precedence }
      });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name'), entryFinding('id', { key: 'sample:id' }) ]);
      diagnostics.set('sample-server', [ applicationFinding ]);

      const foreign = { name: { severity: 'warning', message: 'Foreign warning.' }, code: 'Foreign error.' };

      const expected = {
        name: { severity: 'warning', message: 'Foreign warning.' },
        code: { severity: 'error', message: 'Foreign error.' }
      };

      expect(adapter.mergeDiagnostics(foreign)).toEqual(expected);
      expect(adapter.mergeDiagnostics(foreign, shapes.Task_1)).toEqual(expected);
      expect(adapter.mergeErrors({ name: 'Foreign error.' })).toEqual({ name: 'Foreign error.' });

      expect(adapter.mergeDiagnostics(null)).toEqual({});
      expect(adapter.mergeErrors(undefined)).toEqual({});
      expect(adapter.getDiagnostics()).toEqual({});
      expect(adapter.getDiagnostics(shapes.Task_1)).toEqual({});
      expect(precedence).not.toHaveBeenCalled();
    });

    it('keeps the other methods of the service', () => {
      const getEntryId = vi.fn((element, path) => (path[0] === 'documentation' ? 'documentation' : null));

      const { adapter, select, shapes } = createDiagram({
        displays: OFF,
        propertiesPanel: { getEntryId },
        panel: { mode, mirror, fallbackEntryId: 'id', channel: 'errors', precedence: 'merge' }
      });

      select('Task_1');

      expect(adapter.getMode()).toBe(mode);
      expect(adapter.getChannel()).toBe('errors');
      expect(adapter.getPrecedence()).toBe('merge');
      expect(adapter.getPanelElement()).toBe(shapes.Task_1);

      select(null);

      expect(adapter.getPanelElement().id).toBe('Process_1');

      expect(adapter.resolveEntryIds(elementFinding(), shapes.Task_1)).toEqual([ 'id' ]);
      expect(adapter.resolveEntryIds(elementFinding({ report: { path: [ 'documentation' ] } }), shapes.Task_1))
        .toEqual([ 'documentation' ]);
      expect(adapter.getMirrorEntryIds({ ...applicationFinding, source: 'sample-server' })).toEqual([ 'code' ]);
    });
  });
}

describe('displays.propertiesPanel: false', () => {

  it('still checks the options of the adapter', () => {
    expect(() => createDiagram({ displays: OFF, panel: { mode: 'boss' } })).toThrow(/propertiesPanel\.mode"/);
  });

  it('listens to the root element only and fires nothing', () => {
    const on = vi.fn();
    const fire = vi.fn();

    const adapter = new PanelAdapter(
      { on, fire },
      { get: (name) => (name === 'propertiesPanel' ? {} : null) },
      { getAll: () => [], getByElement: () => [ entryFinding('name') ], getBySource: () => [], set: vi.fn() },
      { bpmPlusDiagnostics: { displays: OFF } }
    );

    adapter.refresh();

    expect(on.mock.calls.map(([ event ]) => event)).toEqual([ 'root.set' ]);
    expect(fire).not.toHaveBeenCalled();
  });

  it('leaves the navigation of the findings list to the entry intact', async () => {
    const navigate = async (displays) => {
      const { diagram, diagnostics, eventBus } = createDiagram({
        displays,
        modules: [ FindingsListModule ],
        propertiesPanel: { getEntryId: () => 'documentation' }
      });

      const shown = [];

      eventBus.on(SHOW_ENTRY_EVENT, (event) => {
        shown.push(event.id);
      });

      diagnostics.set('sample', [ elementFinding({ report: { path: [ 'documentation', 0 ] } }) ]);

      const result = diagram.get(SERVICES.FINDINGS_LIST).navigate(diagnostics.getAll()[0]);

      await new Promise((resolve) => setTimeout(resolve, 0));

      return { entryId: result.entryId, shown };
    };

    expect(await navigate(undefined)).toEqual({ entryId: 'documentation', shown: [ 'documentation' ] });
    expect(await navigate(OFF)).toEqual({ entryId: 'documentation', shown: [ 'documentation' ] });
  });

  it('does not touch the foreign snapshot of another diagram on the same store', () => {
    const store = createDiagnosticsStore();

    const on = createDiagram({ store });
    const off = createDiagram({ store, displays: OFF });

    on.select('Task_1');
    on.eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Foreign error.' } });

    expect(store.getBySource('external')).toHaveLength(1);

    off.select('Task_1');
    off.select('Task_2');

    expect(off.adapter.getDiagnostics(off.shapes.Task_1)).toEqual({});

    off.destroy();

    expect(store.getBySource('external')).toHaveLength(1);
  });

  it('passes a marked event of another copy of the library', () => {
    const { eventBus, panelState } = createDiagram({ displays: OFF });

    eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Other copy.' }, [PANEL_EVENT_MARKER]: true });

    expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: 'Other copy.' } });
  });
});
