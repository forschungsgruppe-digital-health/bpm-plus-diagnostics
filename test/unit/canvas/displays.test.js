// The switches of the markers and of the counter (issue #63) and their defaults
// (issue #72). The markers are on by default, the counter is off.
//
// A display that is off is inert. Its service exists and keeps its methods.
// test/browser/displays.test.js runs the switches in a whole host.
import { describe, expect, it, vi } from 'vitest';

import CanvasModule, {
  BpmPlusDiagnosticsCounter,
  BpmPlusDiagnosticsMarkers,
  CounterModule,
  MARKERS_TOGGLED_EVENT,
  MarkersModule
} from '../../../src/canvas/index.js';
import BpmPlusDiagnosticsModule, { SERVICES, TOGGLE_MARKERS_ACTION } from '../../../src/core/index.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../../helpers/index.js';

const FINDINGS = [
  {
    key: 'sample:task',
    severity: 'error',
    scope: { type: 'element', elementId: 'Task_1' },
    message: 'Synthetic error at the task.'
  },
  {
    key: 'sample:start',
    severity: 'warning',
    scope: { type: 'element', elementId: 'StartEvent_1' },
    message: 'Synthetic warning at the start event.'
  }
];

async function bootstrap({ modules = [ CanvasModule ], options } = {}) {
  const editor = await bootstrapBpmnModeler({
    modules,
    xml: simpleBpmn,
    config: options === undefined ? {} : { bpmPlusDiagnostics: options }
  });

  const toggled = [];

  editor.get('eventBus').on(MARKERS_TOGGLED_EVENT, (event) => {
    toggled.push(event.visible);
  });

  editor.get(SERVICES.CORE).set('sample', FINDINGS);

  return {
    ...editor,
    toggled,
    diagnostics: editor.get(SERVICES.CORE),
    markers: editor.get(SERVICES.MARKERS),
    counter: editor.get(SERVICES.COUNTER, false),
    markerNodes: () => editor.container.querySelectorAll('.bpd-marker'),
    counterNodes: () => editor.container.querySelectorAll('.bpd-counter')
  };
}

// What the library adds to the canvas. The ids of the lists count up.
const libraryDom = ({ container }) => [ ...container.querySelectorAll('.bpd-marker, .bpd-counter') ]
  .map((node) => node.outerHTML.replace(/bpd-[\w-]*\d+/g, 'bpd-id'));

describe('defaults', () => {

  it('shows the markers and no counter to a host that sets no switch', async () => {
    const { markers, counter, markerNodes, counterNodes } = await bootstrap();

    expect(markerNodes()).toHaveLength(2);
    expect(markers.isVisible()).toBe(true);

    // The counter comes with the canvas module. It stays inert.
    expect(counter).toBeInstanceOf(BpmPlusDiagnosticsCounter);
    expect(counterNodes()).toHaveLength(0);
    expect(counter.getElement()).toBeNull();
    expect(counter.refresh()).toBeUndefined();
  });

  it('draws the same without the option, with an empty one and with the defaults written out', async () => {
    const without = libraryDom(await bootstrap());

    expect(without).toHaveLength(2);

    for (const displays of [ {}, { markers: true, counter: false }, { banner: true, toast: true, findingsList: false } ]) {
      expect(libraryDom(await bootstrap({ options: { displays } }))).toEqual(without);
    }
  });

  it('toggles the markers through the service and the editor action without the counter', async () => {
    const { get, markers, markerNodes, counterNodes, toggled } = await bootstrap();

    expect(markers.toggle()).toBe(false);
    expect(markerNodes()).toHaveLength(0);

    expect(get('editorActions').trigger(TOGGLE_MARKERS_ACTION)).toBe(true);
    expect(markerNodes()).toHaveLength(2);

    expect(toggled).toEqual([ false, true ]);
    expect(counterNodes()).toHaveLength(0);
  });
});

describe('displays.counter: true', () => {

  it('adds the counter and changes nothing at the markers', async () => {
    const { counter, markers, markerNodes, counterNodes } = await bootstrap({
      options: { displays: { counter: true } }
    });

    expect(counterNodes()).toHaveLength(1);
    expect(counter.getElement()).toBe(counterNodes()[0]);
    expect(counter.getElement().textContent).toBe('1 error, 1 warning');
    expect(markerNodes()).toHaveLength(2);

    counter.getElement().querySelector('button').click();

    expect(markers.isVisible()).toBe(false);
    expect(markerNodes()).toHaveLength(0);
  });

  it('works with the counter module alone', async () => {
    const { counterNodes, markerNodes } = await bootstrap({
      modules: [ CounterModule ],
      options: { displays: { counter: true } }
    });

    expect(counterNodes()).toHaveLength(1);
    expect(markerNodes()).toHaveLength(2);
  });
});

describe('displays.markers: false', () => {

  it('draws no marker and no counter, and keeps the findings', async () => {
    const { diagnostics, markers, counter, markerNodes, counterNodes, get } = await bootstrap({
      options: { displays: { markers: false } }
    });

    expect(markers).toBeInstanceOf(BpmPlusDiagnosticsMarkers);
    expect(counter).toBeInstanceOf(BpmPlusDiagnosticsCounter);

    expect(markerNodes()).toHaveLength(0);
    expect(counterNodes()).toHaveLength(0);
    expect(get('overlays').get({ element: 'Task_1' })).toEqual([]);

    expect(diagnostics.getCounts()).toEqual({ error: 1, warning: 1, info: 0 });
  });

  it('leaves the counter off, also if its own switch is on', async () => {
    const { counter, counterNodes } = await bootstrap({ options: { displays: { markers: false, counter: true } } });

    expect(counterNodes()).toHaveLength(0);
    expect(counter.getElement()).toBeNull();
  });

  it('keeps every method of the service with its return type, and none of them draws', async () => {
    const { markers, markerNodes, toggled } = await bootstrap({ options: { displays: { markers: false } } });

    expect(markers.isVisible()).toBe(false);
    expect(markers.setVisible(true)).toBe(false);
    expect(markers.setVisible(false)).toBe(false);
    expect(markers.toggle()).toBe(false);
    expect(markers.isVisible()).toBe(false);
    expect(markers.refresh()).toBeUndefined();
    expect(markers.getMarker('Task_1')).toBeNull();
    expect(markers.getSkippedSources()).toEqual([]);

    // The argument is checked as before.
    expect(() => markers.setVisible('yes')).toThrow(TypeError);

    expect(markerNodes()).toHaveLength(0);
    expect(toggled).toEqual([]);
  });

  it('keeps the editor action, so a shortcut of the host does not fail', async () => {
    const { get, markerNodes, toggled } = await bootstrap({ options: { displays: { markers: false } } });

    const editorActions = get('editorActions');

    expect(editorActions.isRegistered(TOGGLE_MARKERS_ACTION)).toBe(true);
    expect(editorActions.trigger(TOGGLE_MARKERS_ACTION)).toBe(false);
    expect(markerNodes()).toHaveLength(0);
    expect(toggled).toEqual([]);
  });

  it('wins over the option "visible" and still checks the marker options', async () => {
    const { markers, markerNodes } = await bootstrap({
      options: { displays: { markers: false }, markers: { visible: true, skipSources: [ 'sample' ] } }
    });

    expect(markers.isVisible()).toBe(false);
    expect(markers.getSkippedSources()).toEqual([ 'sample' ]);
    expect(markerNodes()).toHaveLength(0);

    await expect(bootstrap({ options: { displays: { markers: false }, markers: { visible: 'no' } } }))
      .rejects.toThrow(/markers\.visible" must be a boolean/);

    await expect(bootstrap({ options: { displays: { markers: false }, markers: { corner: 'middle' } } }))
      .rejects.toThrow(/markers\.corner" must be one of/);
  });

  it('leaves the overlays of an active lint plugin alone and does not watch the plugin', async () => {
    const lintPlugin = { linting: [ 'value', { isActive: () => true } ] };

    const run = async (displays) => {
      const { get, markers, markerNodes } = await bootstrap({
        modules: [ CanvasModule, lintPlugin ],
        options: { displays }
      });

      get('overlays').add('Task_1', 'linting', { position: { top: 0, left: 0 }, html: '<div></div>' });
      get('eventBus').fire('linting.completed', { issues: {} });
      markers.refresh();

      expect(get('overlays').get({ element: 'Task_1', type: 'linting' })).toHaveLength(1);

      return { markers: markerNodes().length, skipped: markers.getSkippedSources() };
    };

    expect(await run({ markers: true })).toEqual({ markers: 2, skipped: [ 'bpmnlint', 'dmnlint' ] });
    expect(await run({ markers: false })).toEqual({ markers: 0, skipped: [] });
  });

  it('registers no listener and fires nothing', () => {
    const eventBus = { on: vi.fn(), fire: vi.fn() };
    const injector = { get: () => null };
    const core = { getSources: () => [ 'sample' ], getBySource: () => FINDINGS, getCounts: vi.fn() };

    const config = { bpmPlusDiagnostics: { displays: { markers: false, counter: true } } };

    const markers = new BpmPlusDiagnosticsMarkers(eventBus, injector, core, config);
    const counter = new BpmPlusDiagnosticsCounter(eventBus, injector, core, markers, config);

    markers.toggle();
    counter.refresh();

    expect(eventBus.on).not.toHaveBeenCalled();
    expect(eventBus.fire).not.toHaveBeenCalled();
    expect(core.getCounts).not.toHaveBeenCalled();

    // Negative control: switched on, both listen.
    const on = new BpmPlusDiagnosticsMarkers(eventBus, injector, core, {});

    expect(on.isVisible()).toBe(true);
    expect(eventBus.on).toHaveBeenCalled();
  });
});

describe('displays.counter: false', () => {

  it('says the same as the default: no counter, and the markers stay', async () => {
    const { markers, counter, markerNodes, counterNodes, toggled } = await bootstrap({
      options: { displays: { counter: false } }
    });

    expect(counter).toBeInstanceOf(BpmPlusDiagnosticsCounter);
    expect(counter.getElement()).toBeNull();
    expect(counter.refresh()).toBeUndefined();
    expect(counterNodes()).toHaveLength(0);

    expect(markerNodes()).toHaveLength(2);

    // The toggle still works. The host can bind it to a control of its own.
    expect(markers.toggle()).toBe(false);
    expect(markerNodes()).toHaveLength(0);
    expect(markers.toggle()).toBe(true);
    expect(markerNodes()).toHaveLength(2);
    expect(toggled).toEqual([ false, true ]);
    expect(counterNodes()).toHaveLength(0);
  });

  it('survives the end of the diagram', async () => {
    const { destroy } = await bootstrap({ options: { displays: { counter: false, markers: false } } });

    expect(destroy).not.toThrow();
  });
});

describe('order of the modules', () => {

  const ORDERS = {
    'the bundle': [ CanvasModule ],
    'counter first': [ CounterModule, MarkersModule, BpmPlusDiagnosticsModule ],
    'core first': [ BpmPlusDiagnosticsModule, MarkersModule, CounterModule ],
    'a module twice': [ MarkersModule, CanvasModule, CounterModule, CanvasModule ]
  };

  for (const [ name, modules ] of Object.entries(ORDERS)) {

    it(`does not matter: ${name}`, async () => {
      const defaults = await bootstrap({ modules });

      expect(defaults.markerNodes()).toHaveLength(2);
      expect(defaults.counterNodes()).toHaveLength(0);

      const both = await bootstrap({ modules, options: { displays: { counter: true } } });

      expect(both.markerNodes()).toHaveLength(2);
      expect(both.counterNodes()).toHaveLength(1);

      const noMarkers = await bootstrap({ modules, options: { displays: { markers: false, counter: true } } });

      expect(noMarkers.markerNodes()).toHaveLength(0);
      expect(noMarkers.counterNodes()).toHaveLength(0);
    });
  }
});
