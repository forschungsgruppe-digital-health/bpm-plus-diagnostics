// The mirror rules and the check time in the panel adapter (issue #15).
//
// A bare diagram-js diagram with a stand-in panel, like in adapter.test.js.
// test/browser/panel-mirror.test.js runs the same cases in the real panel.
import { afterEach, describe, expect, it } from 'vitest';

import Diagram from 'diagram-js';
import SelectionModule from 'diagram-js/lib/features/selection';

import { PANEL_EVENT_MARKER, SERVICES } from '../../../src/core/index.js';

import PanelAdapterModule, {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT
} from '../../../src/properties-panel/index.js';

import { createContainer } from '../../helpers/index.js';

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

function createDiagram({ panel, translate } = {}) {
  const container = createContainer();

  const modules = [ SelectionModule, PanelAdapterModule, { propertiesPanel: [ 'value', {} ] } ];

  if (translate) {
    modules.push({ translate: [ 'value', translate ] });
  }

  const diagram = new Diagram({
    canvas: { container },
    modules,
    bpmPlusDiagnostics: panel ? { propertiesPanel: panel } : {}
  });

  cleanups.push(() => {
    diagram.destroy();
    container.remove();
  });

  const eventBus = diagram.get('eventBus');
  const canvas = diagram.get('canvas');
  const elementFactory = diagram.get('elementFactory');

  const root = canvas.setRootElement(elementFactory.createRoot({ id: 'Process_1' }));

  const shapes = {};

  [ 'Task_1', 'Task_2' ].forEach((id, index) => {
    shapes[id] = canvas.addShape(
      elementFactory.createShape({ id, x: 100 + index * 200, y: 100, width: 100, height: 80 }),
      root
    );
  });

  const events = [];
  const panelState = { diagnostics: {}, errors: {} };

  eventBus.on(SET_ERRORS_EVENT, (event) => {
    events.push({ type: SET_ERRORS_EVENT, own: event[PANEL_EVENT_MARKER] === true });
    panelState.errors = event.errors;
  });

  eventBus.on(SET_DIAGNOSTICS_EVENT, (event) => {
    events.push({ type: SET_DIAGNOSTICS_EVENT, own: event[PANEL_EVENT_MARKER] === true });
    panelState.diagnostics = event.diagnostics;
  });

  return {
    eventBus,
    events,
    panelState,
    shapes,
    adapter: diagram.get(SERVICES.PANEL_ADAPTER),
    diagnostics: diagram.get('bpmPlusDiagnostics'),
    select: (id) => diagram.get('selection').select(id ? shapes[id] : null)
  };
}

function applicationFinding(extra = {}) {
  return {
    key: 'network:terminology.example.test',
    severity: 'warning',
    scope: { type: 'application' },
    message: 'Synthetic server is not reachable.',
    ...extra
  };
}

function entryFinding(entryId, extra = {}) {
  return {
    key: `synthetic:Task_1:${entryId}`,
    severity: 'error',
    scope: { type: 'entry', elementId: 'Task_1', entryId },
    message: `Synthetic finding at ${entryId}.`,
    ...extra
  };
}

const mirror = [ { source: 'synthetic-terminology', key: /^network:/, entryIds: [ 'code' ] } ];

describe('panel adapter, mirror rules (number 7)', () => {

  it.each([
    [ { mirror: 'code' }, /mirror\[0\]/ ],
    [ { mirror: [ { entryIds: 'code' } ] }, /config\.bpmPlusDiagnostics\.propertiesPanel\.mirror\[0\]/ ],
    [ { mirror: [ { source: 'a' } ] }, /entryIds/ ],
    [ { formatCheckedAt: 'short' }, /formatCheckedAt/ ]
  ])('rejects the options %j', (panel, message) => {
    expect(() => createDiagram({ panel })).toThrow(message);
  });

  it('mirrors nothing without a rule', () => {
    const { diagnostics, panelState, select } = createDiagram();

    select('Task_1');

    diagnostics.set('synthetic-terminology', [ applicationFinding() ]);

    expect(panelState.diagnostics).toEqual({});
  });

  it('shows an application finding as an info hint at the configured entry only', () => {
    const { diagnostics, panelState, select } = createDiagram({ panel: { mirror } });

    select('Task_1');

    diagnostics.set('synthetic-terminology', [ applicationFinding() ]);

    expect(panelState.diagnostics).toEqual({
      code: { severity: 'info', message: 'Synthetic server is not reachable.' }
    });

    // The legacy event carries errors only.
    expect(panelState.errors).toEqual({});

    diagnostics.clear('synthetic-terminology');

    expect(panelState.diagnostics).toEqual({});
  });

  it('shows the hint for every element and for the root element', () => {
    const { diagnostics, panelState, select } = createDiagram({ panel: { mirror } });

    diagnostics.set('synthetic-terminology', [ applicationFinding() ]);

    expect(Object.keys(panelState.diagnostics)).toEqual([ 'code' ]);

    select('Task_2');

    expect(Object.keys(panelState.diagnostics)).toEqual([ 'code' ]);
  });

  it('lets a rule pick the entries per element', () => {
    const { diagnostics, panelState, select } = createDiagram({
      panel: {
        mirror: {
          source: 'synthetic-terminology',
          entryIds: (finding, element) => (element.id === 'Task_1' ? 'code' : null)
        }
      }
    });

    diagnostics.set('synthetic-terminology', [ applicationFinding() ]);

    expect(panelState.diagnostics).toEqual({});

    select('Task_1');

    expect(Object.keys(panelState.diagnostics)).toEqual([ 'code' ]);

    select('Task_2');

    expect(panelState.diagnostics).toEqual({});
  });

  it('asks the function of a rule after the function fallbackEntryId', () => {
    const calls = [];

    const { diagnostics, select } = createDiagram({
      panel: {
        fallbackEntryId: () => {
          calls.push('fallbackEntryId');

          return 'name';
        },
        mirror: {
          source: 'synthetic-terminology',
          entryIds: () => {
            calls.push('entryIds');

            return 'code';
          }
        }
      }
    });

    diagnostics.set('synthetic-terminology', [ applicationFinding() ]);
    diagnostics.set('sample', [ {
      key: 'element', severity: 'error', scope: { type: 'element', elementId: 'Task_1' }, message: 'Synthetic.'
    } ]);

    calls.length = 0;

    select('Task_1');

    expect(calls).toEqual([ 'fallbackEntryId', 'entryIds' ]);
  });

  it('ignores findings that match no rule', () => {
    const { diagnostics, panelState, select } = createDiagram({ panel: { mirror } });

    select('Task_1');

    diagnostics.set('synthetic-terminology', [
      applicationFinding({ key: 'timeout:terminology.example.test' }),
      applicationFinding({ key: 'network:diagram', scope: { type: 'diagram' } })
    ]);

    diagnostics.set('other', [ applicationFinding({ key: 'network:other' }) ]);

    expect(panelState.diagnostics).toEqual({});
  });

  it('mirrors a cause once, even if two sources report the same key', () => {
    const { diagnostics, panelState, adapter, select } = createDiagram({
      panel: { mirror: [ { key: /^network:/, entryIds: [ 'code', 'system' ] } ] }
    });

    select('Task_1');

    diagnostics.set('synthetic-a', [ applicationFinding() ]);
    diagnostics.set('synthetic-b', [ applicationFinding() ]);

    expect(panelState.diagnostics).toEqual({
      code: { severity: 'info', message: 'Synthetic server is not reachable.' },
      system: { severity: 'info', message: 'Synthetic server is not reachable.' }
    });

    // The hint is no finding of its own. The banner, the list and the counter
    // still see one finding for this key.
    expect(diagnostics.getAll()).toHaveLength(1);
    expect(diagnostics.getCounts()).toEqual({ error: 0, warning: 1, info: 0 });
    expect(adapter.getMirrorEntryIds(diagnostics.getAll()[0])).toEqual([ 'code', 'system' ]);
  });

  it('shows the most severe application finding of an entry, without its action', () => {
    const { diagnostics, panelState, select } = createDiagram({
      panel: { mirror: { source: 'synthetic-terminology', entryIds: 'code' } }
    });

    select('Task_1');

    diagnostics.set('synthetic-terminology', [
      applicationFinding(),
      applicationFinding({
        key: 'authorization:terminology.example.test',
        severity: 'error',
        message: 'Synthetic access denied.',
        action: { label: 'Sign in', onClick() {} }
      })
    ]);

    expect(panelState.diagnostics).toEqual({
      code: { severity: 'info', message: 'Synthetic access denied.' }
    });
  });

  it('lets a finding of the entry itself cover the hint', () => {
    const { diagnostics, panelState, select } = createDiagram({ panel: { mirror } });

    select('Task_1');

    diagnostics.set('synthetic-terminology', [ applicationFinding() ]);
    diagnostics.set('sample', [ entryFinding('code', { severity: 'info' }) ]);

    expect(panelState.diagnostics).toEqual({
      code: { severity: 'info', message: 'Synthetic finding at code.' }
    });

    diagnostics.clear('sample');

    expect(panelState.diagnostics).toEqual({
      code: { severity: 'info', message: 'Synthetic server is not reachable.' }
    });
  });

  it('keeps a foreign panel message next to the hint and takes no echo of the hint over', () => {
    const { diagnostics, eventBus, panelState, select } = createDiagram({
      panel: { mirror, channel: 'diagnostics' }
    });

    select('Task_1');

    diagnostics.set('synthetic-terminology', [ applicationFinding() ]);

    // A sender that reads the map of the panel and sends it back with its own entry.
    eventBus.fire(SET_DIAGNOSTICS_EVENT, {
      diagnostics: {
        ...panelState.diagnostics,
        name: { severity: 'error', message: 'Synthetic foreign error.' }
      }
    });

    expect(panelState.diagnostics).toEqual({
      code: { severity: 'info', message: 'Synthetic server is not reachable.' },
      name: { severity: 'error', message: 'Synthetic foreign error.' }
    });

    expect(diagnostics.getBySource('external')).toHaveLength(1);

    diagnostics.clear('synthetic-terminology');

    expect(Object.keys(panelState.diagnostics)).toEqual([ 'name' ]);
  });

  it('offers the hints in the mode consumer and sends nothing', () => {
    const { adapter, diagnostics, events, shapes } = createDiagram({
      panel: { mirror, mode: 'consumer' }
    });

    diagnostics.set('synthetic-terminology', [ applicationFinding() ]);

    expect(events).toEqual([]);

    expect(adapter.getDiagnostics(shapes.Task_1)).toEqual({
      code: { severity: 'info', message: 'Synthetic server is not reachable.' }
    });
  });
});

describe('panel adapter, check time (number 6)', () => {

  const checkedAt = new Date(2026, 11, 21, 14, 5).getTime();

  it('appends the check time to the message and keeps exactly one action', () => {
    const onClick = () => {};

    const { diagnostics, panelState, select } = createDiagram({
      panel: { formatCheckedAt: (time) => `T${time - checkedAt}` }
    });

    select('Task_1');

    diagnostics.set('sample', [
      entryFinding('code', {
        severity: 'warning',
        message: 'Synthetic code could not be checked.',
        action: { label: 'Check again', onClick },
        checkedAt
      })
    ]);

    expect(panelState.diagnostics).toEqual({
      code: {
        severity: 'warning',
        message: 'Synthetic code could not be checked. (checked at T0)',
        action: { label: 'Check again', onClick }
      }
    });

    // A newer check changes the message. The adapter sends again.
    diagnostics.set('sample', [
      entryFinding('code', { severity: 'warning', message: 'Synthetic code could not be checked.', checkedAt: checkedAt + 5 })
    ]);

    expect(panelState.diagnostics.code.message).toBe('Synthetic code could not be checked. (checked at T5)');
  });

  it('formats the time with the locale of the runtime by default', () => {
    const { diagnostics, panelState, select } = createDiagram();

    select('Task_1');

    const now = Date.now();

    diagnostics.set('sample', [ entryFinding('code', { checkedAt: now }) ]);

    const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(now));

    expect(panelState.diagnostics.code.message).toBe(`Synthetic finding at code. (checked at ${time})`);

    // The legacy channel shows the same text.
    expect(panelState.errors.code).toBe(panelState.diagnostics.code.message);
  });

  it('sends the text through the translate service', () => {
    const translate = (template, replacements = {}) => (
      template === '{message} (checked at {time})'
        ? `${replacements.message} (geprüft um ${replacements.time})`
        : template
    );

    const { diagnostics, panelState, select } = createDiagram({
      translate,
      panel: { formatCheckedAt: () => '14:05' }
    });

    select('Task_1');

    diagnostics.set('sample', [ entryFinding('code', { checkedAt }) ]);

    expect(panelState.diagnostics.code.message).toBe('Synthetic finding at code. (geprüft um 14:05)');
  });

  it('hides the check time with formatCheckedAt false', () => {
    const { diagnostics, panelState, select } = createDiagram({ panel: { formatCheckedAt: false } });

    select('Task_1');

    diagnostics.set('sample', [ entryFinding('code', { checkedAt }) ]);

    expect(panelState.diagnostics.code.message).toBe('Synthetic finding at code.');
  });

  it('shows the check time at a mirrored hint', () => {
    const { diagnostics, panelState, select } = createDiagram({
      panel: { mirror, formatCheckedAt: () => '14:05' }
    });

    select('Task_1');

    diagnostics.set('synthetic-terminology', [ applicationFinding({ checkedAt }) ]);

    expect(panelState.diagnostics).toEqual({
      code: { severity: 'info', message: 'Synthetic server is not reachable. (checked at 14:05)' }
    });
  });

  it('leaves a foreign panel message untouched', () => {
    const { eventBus, panelState, select } = createDiagram({ panel: { formatCheckedAt: () => '14:05' } });

    select('Task_1');

    eventBus.fire(SET_DIAGNOSTICS_EVENT, {
      diagnostics: { name: { severity: 'warning', message: 'Synthetic foreign warning.', checkedAt } }
    });

    expect(panelState.diagnostics.name.message).toBe('Synthetic foreign warning.');
  });
});
