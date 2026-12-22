// A bare diagram-js diagram with the panel adapter, for the unit tests.
//
// No real properties panel is loaded here. A stand-in listens like the panel
// does: with the default priority, and every event replaces its whole map.
// test/browser/panel-adapter.test.js runs the adapter against the real panel.
import { afterEach } from 'vitest';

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

/**
 * @param {Object} [options]
 * @param {Object | false} [options.propertiesPanel]   the stand-in service. `false` leaves it out.
 * @param {Object} [options.panel]   the adapter options
 * @param {'diagnostics' | 'errors'} [options.panelKind]   what the stand-in panel understands
 * @param {Object} [options.displays]   the display switches
 * @param {Object[]} [options.modules]   further modules. They come first.
 */
export function createDiagram({
  propertiesPanel = {},
  panel,
  panelKind = 'diagnostics',
  translate,
  store,
  displays,
  modules: further = []
} = {}) {
  const container = createContainer();

  const modules = [ ...further, SelectionModule, PanelAdapterModule ];

  if (translate) {
    modules.push({ translate: [ 'value', translate ] });
  }

  if (propertiesPanel) {
    modules.push({ propertiesPanel: [ 'value', propertiesPanel ] });
  }

  const diagram = new Diagram({
    canvas: { container },
    modules,
    bpmPlusDiagnostics: {
      ...(panel ? { propertiesPanel: panel } : {}),
      ...(store ? { store } : {}),
      ...(displays ? { displays } : {})
    }
  });

  let destroyed = false;

  const destroy = () => {
    if (!destroyed) {
      destroyed = true;

      diagram.destroy();
      container.remove();
    }
  };

  cleanups.push(destroy);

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

  // Every panel event that reaches the default priority, in order.
  const events = [];

  // The stand-in panel. `state` is what it would render.
  const panelState = { diagnostics: {} };

  eventBus.on(SET_ERRORS_EVENT, (event) => {
    events.push({ type: SET_ERRORS_EVENT, own: event[PANEL_EVENT_MARKER] === true, errors: event.errors });

    panelState.diagnostics = Object.fromEntries(
      Object.entries(event.errors).map(([ id, message ]) => [ id, { severity: 'error', message } ])
    );
  });

  eventBus.on(SET_DIAGNOSTICS_EVENT, (event) => {
    events.push({
      type: SET_DIAGNOSTICS_EVENT,
      own: event[PANEL_EVENT_MARKER] === true,
      diagnostics: event.diagnostics
    });

    if (panelKind === 'diagnostics') {
      panelState.diagnostics = event.diagnostics;
    }
  });

  return {
    diagram,
    destroy,
    eventBus,
    events,
    panelState,
    shapes,
    root,
    adapter: diagram.get(SERVICES.PANEL_ADAPTER),
    diagnostics: diagram.get('bpmPlusDiagnostics'),
    select: (id) => diagram.get('selection').select(id ? shapes[id] : null),

    // What the legacy hook `useErrors()` returns: the error texts of the panel.
    panelErrors: () => Object.fromEntries(
      Object.entries(panelState.diagnostics)
        .filter(([ , diagnostic ]) => diagnostic.severity === 'error')
        .map(([ id, diagnostic ]) => [ id, diagnostic.message ])
    )
  };
}

export function entryFinding(entryId, extra = {}) {
  return {
    key: `synthetic:Task_1:${entryId}`,
    severity: 'error',
    scope: { type: 'entry', elementId: 'Task_1', entryId },
    message: `Synthetic finding at ${entryId}.`,
    ...extra
  };
}

export function elementFinding(extra = {}) {
  return {
    key: 'synthetic:Task_1',
    severity: 'error',
    scope: { type: 'element', elementId: 'Task_1' },
    message: 'Synthetic finding at the element.',
    ...extra
  };
}
