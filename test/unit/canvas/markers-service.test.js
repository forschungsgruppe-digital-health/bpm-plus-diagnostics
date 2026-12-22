// The markers service: which findings become a marker and when.
//
// jsdom has no layout. Positions, real input and the real lint plugin are
// covered in test/browser/canvas-markers.test.js.
import { describe, expect, it } from 'vitest';

import Diagram from 'diagram-js';

import CanvasModule, {
  BpmPlusDiagnosticsMarkers,
  LINT_SOURCES,
  MARKERS_CONFIG_KEY,
  MARKER_SIZE,
  MarkersModule
} from '../../../src/canvas/index.js';
import { MARKER_OVERLAY_TYPE, SERVICES } from '../../../src/core/index.js';

import { bootstrapBpmnModeler, createContainer, simpleBpmn } from '../../helpers/index.js';

const finding = (key, elementId, severity = 'error', extra = {}) => ({
  key,
  severity,
  scope: { type: 'element', elementId },
  message: `Synthetic finding ${key}.`,
  ...extra
});

// A stand-in for a lint plugin. It has the behaviour that the detection reads.
function fakeLinting(active = true) {
  class Linting {
    constructor(eventBus) {
      this._eventBus = eventBus;
      this._active = active;
    }

    isActive() {
      return this._active;
    }

    toggle(next = !this._active) {
      this._active = next;
      this._eventBus.fire('linting.toggle', { active: next });
    }

    complete(issues = {}) {
      this._eventBus.fire('linting.completed', { issues });
    }
  }

  Linting.$inject = [ 'eventBus' ];

  return { __init__: [ 'linting' ], linting: [ 'type', Linting ] };
}

async function bootstrap(options = {}) {
  const result = await bootstrapBpmnModeler({ modules: [ CanvasModule ], xml: simpleBpmn, ...options });

  const markers = () => [ ...result.container.querySelectorAll('.bpd-marker') ];

  const markerOf = (elementId) => result.container.querySelector(
    `.djs-overlays[data-container-id="${elementId}"] .bpd-marker`
  );

  return { ...result, markers, markerOf, diagnostics: result.get('bpmPlusDiagnostics') };
}

describe('markers module', () => {

  it('registers the reserved service name and brings the core along', async () => {
    const { get } = await bootstrap();

    expect(SERVICES.MARKERS).toBe('bpmPlusDiagnosticsMarkers');
    expect(get(SERVICES.MARKERS)).toBeInstanceOf(BpmPlusDiagnosticsMarkers);
    expect(get('bpmPlusDiagnostics')).toBeDefined();
    expect(MarkersModule.__init__).toEqual([ SERVICES.MARKERS ]);
    expect(MARKERS_CONFIG_KEY).toBe('markers');
  });

  it('does nothing in a diagram without the overlays service', () => {
    const container = createContainer();
    const diagram = new Diagram({ canvas: { container }, modules: [ CanvasModule ] });

    try {
      expect(diagram.get('overlays', false)).toBeFalsy();

      diagram.get('bpmPlusDiagnostics').set('sample-a', [ finding('a', 'Task_1') ]);
      diagram.get(SERVICES.MARKERS).refresh();

      expect(diagram.get(SERVICES.MARKERS).getMarker('Task_1')).toBeNull();
      expect(container.querySelector('.bpd-marker')).toBeNull();
    } finally {
      diagram.destroy();
      container.remove();
    }
  });
});

describe('markers', () => {

  it('draws nothing without findings', async () => {
    const { markers } = await bootstrap();

    expect(markers()).toEqual([]);
  });

  it('draws one marker per element with the most severe severity', async () => {
    const { diagnostics, markers, markerOf, get } = await bootstrap();

    diagnostics.set('sample-a', [
      finding('a1', 'Task_1', 'warning'),
      finding('a2', 'Task_1', 'info'),
      finding('a3', 'StartEvent_1', 'info')
    ]);
    diagnostics.set('sample-b', [
      finding('b1', 'Task_1', 'error'),
      { ...finding('b2', 'Task_1', 'warning'), scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' } }
    ]);

    expect(markers()).toHaveLength(2);
    expect(markerOf('Task_1').dataset.severity).toBe('error');
    expect(markerOf('Task_1').querySelector('button').getAttribute('aria-label')).toBe('1 error, 2 warnings, 1 info');
    expect(markerOf('StartEvent_1').dataset.severity).toBe('info');
    expect(get(SERVICES.MARKERS).getMarker('Task_1')).toBe(markerOf('Task_1'));
    expect(get(SERVICES.MARKERS).getMarker('EndEvent_1')).toBeNull();
  });

  it('uses its own overlay type and never the type of the lint plugins', async () => {
    const { diagnostics, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    expect(MARKER_OVERLAY_TYPE).toBe('bpd-marker');
    expect(get('overlays').get({ element: 'Task_1', type: MARKER_OVERLAY_TYPE })).toHaveLength(1);
    expect(get('overlays').get({ type: 'linting' })).toEqual([]);

    // A lint plugin removes its overlays like this.
    get('overlays').remove({ type: 'linting' });

    expect(get(SERVICES.MARKERS).getMarker('Task_1').isConnected).toBe(true);
  });

  it('leaves the overlays of others alone', async () => {
    const { diagnostics, get, container } = await bootstrap();

    get('overlays').add('Task_1', 'sample-badge', { position: { top: 0, left: 0 }, html: '<i class="sample-badge"></i>' });

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);
    diagnostics.clear('sample-a');

    expect(container.querySelectorAll('.sample-badge')).toHaveLength(1);
  });

  it('ignores findings without an element and findings for unknown elements', async () => {
    const { diagnostics, markers } = await bootstrap();

    diagnostics.set('sample-a', [
      { key: 'diagram', severity: 'error', scope: { type: 'diagram' }, message: 'Synthetic diagram finding.' },
      { key: 'app', severity: 'error', scope: { type: 'application' }, message: 'Synthetic application finding.' },
      finding('gone', 'Task_Unknown'),
      finding('root', 'Process_Synthetic')
    ]);

    expect(markers()).toEqual([]);
  });

  it('counts a finding once that two sources report under one key', async () => {
    const { diagnostics, markerOf } = await bootstrap();

    diagnostics.set('sample-a', [ finding('same', 'Task_1', 'warning') ]);
    diagnostics.set('sample-b', [ finding('same', 'Task_1', 'error') ]);

    expect(markerOf('Task_1').querySelector('button').getAttribute('aria-label')).toBe('1 error');
  });

  it('updates the marker in place when the findings change', async () => {
    const { diagnostics, markerOf } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'error') ]);

    const marker = markerOf('Task_1');
    const button = marker.querySelector('button');

    button.focus();

    diagnostics.set('sample-a', [ finding('a2', 'Task_1', 'warning'), finding('a3', 'Task_1', 'info') ]);

    expect(markerOf('Task_1')).toBe(marker);
    expect(marker.dataset.severity).toBe('warning');
    expect(button.getAttribute('aria-label')).toBe('1 warning, 1 info');

    // Focus and the open list survive the update.
    expect(document.activeElement).toBe(button);
    expect(marker.classList.contains('bpd-marker--open')).toBe(true);
  });

  it('removes the marker when the findings are gone', async () => {
    const { diagnostics, markers, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);
    diagnostics.set('sample-b', [ finding('b1', 'EndEvent_1') ]);

    diagnostics.clear('sample-a');

    expect(markers()).toHaveLength(1);
    expect(get('overlays').get({ element: 'Task_1', type: MARKER_OVERLAY_TYPE })).toEqual([]);

    diagnostics.clearAll();

    expect(markers()).toEqual([]);
    expect(get('overlays').get({ type: MARKER_OVERLAY_TYPE })).toEqual([]);
  });

  it('follows the element through delete, undo and a new ID', async () => {
    const { diagnostics, markerOf, markers, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    get('modeling').removeShape(get('elementRegistry').get('Task_1'));

    expect(markers()).toEqual([]);

    get('commandStack').undo();

    expect(markerOf('Task_1')).not.toBeNull();
    expect(markers()).toHaveLength(1);

    get('modeling').updateProperties(get('elementRegistry').get('Task_1'), { id: 'Task_Renamed' });

    // The finding still names the old ID. Its source has to report again.
    expect(markers()).toEqual([]);

    diagnostics.set('sample-a', [ finding('a1', 'Task_Renamed') ]);

    expect(markerOf('Task_Renamed')).not.toBeNull();
  });

  it('draws the markers again after an import', async () => {
    const { diagnostics, markerOf, markers, modeler } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    const before = markerOf('Task_1');

    await modeler.importXML(simpleBpmn);

    expect(markers()).toHaveLength(1);
    expect(markerOf('Task_1')).not.toBe(before);
    expect(before.isConnected).toBe(false);
  });

  it('draws findings that were reported before the diagram was imported', async () => {
    const { diagnostics, markerOf, modeler } = await bootstrap({ xml: undefined });

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    await modeler.importXML(simpleBpmn);

    expect(markerOf('Task_1')).not.toBeNull();
  });

  it('marks a connection', async () => {
    const { diagnostics, markerOf } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Flow_1', 'warning') ]);

    expect(markerOf('Flow_1').dataset.severity).toBe('warning');
  });

  it('removes everything on destroy', async () => {
    const { diagnostics, get, destroy } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    const service = get(SERVICES.MARKERS);
    const marker = service.getMarker('Task_1');

    marker.querySelector('button').focus();

    destroy();

    expect(service.getMarker('Task_1')).toBeNull();
    expect(marker.classList.contains('bpd-marker--open')).toBe(false);
    expect(() => service.refresh()).not.toThrow();
  });
});

describe('marker corner (issue #83)', () => {

  const HALF = MARKER_SIZE / 2;

  const positionOf = ({ get }, elementId) => get('overlays')
    .get({ element: elementId, type: MARKER_OVERLAY_TYPE })[0].position;

  const withCorner = (corner) => bootstrap({ config: { bpmPlusDiagnostics: { markers: { corner } } } });

  it('is the top right one by default', async () => {
    for (const result of [ await bootstrap(), await withCorner(undefined), await withCorner(null) ]) {
      result.diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

      expect(positionOf(result, 'Task_1')).toEqual({ top: -HALF, right: HALF });
    }
  });

  it('is the one that the host names', async () => {
    const expected = {
      'top-right': { top: -HALF, right: HALF },
      'top-left': { top: -HALF, left: -HALF },
      'bottom-right': { bottom: HALF, right: HALF },
      'bottom-left': { bottom: HALF, left: -HALF }
    };

    for (const [ corner, position ] of Object.entries(expected)) {
      const result = await withCorner(corner);

      result.diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

      expect(positionOf(result, 'Task_1')).toEqual(position);
    }
  });

  it('keeps the marker and its overlay while the findings and the diagram change', async () => {
    const result = await withCorner('bottom-left');
    const { diagnostics, get, markerOf } = result;

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    const marker = markerOf('Task_1');
    const [ overlay ] = get('overlays').get({ element: 'Task_1', type: MARKER_OVERLAY_TYPE });

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'warning') ]);
    get('modeling').moveElements([ get('elementRegistry').get('Task_1') ], { x: 10, y: 10 });

    expect(markerOf('Task_1')).toBe(marker);
    expect(get('overlays').get({ element: 'Task_1', type: MARKER_OVERLAY_TYPE })).toEqual([ overlay ]);
  });

  it('comes out of a configuration that several editors share', async () => {
    const shared = Object.freeze({ markers: Object.freeze({ corner: 'bottom-left' }) });

    for (const result of [
      await bootstrap({ config: { bpmPlusDiagnostics: shared } }),
      await bootstrap({ config: { bpmPlusDiagnostics: shared } })
    ]) {
      result.diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

      expect(positionOf(result, 'Task_1')).toEqual({ bottom: HALF, left: -HALF });
    }
  });

  it('rejects an unknown corner and names the option', async () => {
    for (const corner of [ 'top', 'left-top', 'Top-Right', 'constructor', '', 0, true, {}, [ 'top-left' ] ]) {
      const error = await withCorner(corner).catch((reason) => reason);

      expect(error).toBeInstanceOf(TypeError);
      expect(error.message).toBe(
        '"config.bpmPlusDiagnostics.markers.corner" must be one of '
        + '\'top-right\', \'top-left\', \'bottom-right\', \'bottom-left\'.'
      );
    }
  });
});

describe('markers next to a lint plugin (K3)', () => {

  const lintFindings = [ finding('lint-1', 'Task_1', 'error'), finding('lint-2', 'EndEvent_1', 'warning') ];

  it('knows the lint sources', () => {
    expect(LINT_SOURCES).toEqual([ 'bpmnlint', 'dmnlint' ]);
  });

  it('skips nothing without a lint plugin', async () => {
    const { diagnostics, markers, get } = await bootstrap();

    diagnostics.set('bpmnlint', lintFindings);

    expect(get(SERVICES.MARKERS).getSkippedSources()).toEqual([]);
    expect(markers()).toHaveLength(2);
  });

  it('skips the lint sources while the plugin is active and has reported', async () => {
    const { diagnostics, markers, markerOf, get } = await bootstrap({
      modules: [ CanvasModule, fakeLinting(true) ]
    });

    get('linting').complete();

    diagnostics.set('bpmnlint', lintFindings);
    diagnostics.set('dmnlint', [ finding('dmn-1', 'StartEvent_1') ]);
    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'info') ]);

    expect(get(SERVICES.MARKERS).getSkippedSources()).toEqual([ 'bpmnlint', 'dmnlint' ]);
    expect(markers()).toHaveLength(1);

    // The element keeps the marker for its other findings.
    expect(markerOf('Task_1').querySelector('button').getAttribute('aria-label')).toBe('1 info');
    expect(markerOf('Task_1').dataset.severity).toBe('info');
  });

  it('takes the flag from the event before a source reports in the same event', async () => {
    const { diagnostics, markers, get } = await bootstrap({
      modules: [ CanvasModule, fakeLinting(true) ]
    });

    // This is what a lint source does.
    get('eventBus').on('linting.completed', () => {
      diagnostics.set('bpmnlint', lintFindings);
    });

    get('linting').complete({ Task_1: [] });

    expect(markers()).toEqual([]);
  });

  it('shows the lint findings while the plugin is switched off', async () => {
    const { diagnostics, markers, get } = await bootstrap({
      modules: [ CanvasModule, fakeLinting(false) ]
    });

    get('linting').complete();
    diagnostics.set('bpmnlint', lintFindings);

    expect(markers()).toHaveLength(2);

    get('linting').toggle(true);

    expect(markers()).toEqual([]);

    get('linting').toggle(false);

    expect(markers()).toHaveLength(2);
  });

  it('does not trust the service name alone', async () => {

    // A service named `linting` that never announces results.
    const { diagnostics, markers } = await bootstrap({
      modules: [ CanvasModule, fakeLinting(true) ]
    });

    diagnostics.set('bpmnlint', lintFindings);

    expect(markers()).toHaveLength(2);
  });

  it('ignores a service named linting that has no active state', async () => {
    const { diagnostics, markers, get } = await bootstrap({
      modules: [ CanvasModule, { linting: [ 'value', { setErrors() {} } ] } ]
    });

    get('eventBus').fire('linting.completed', { issues: {} });
    diagnostics.set('bpmnlint', lintFindings);

    expect(markers()).toHaveLength(2);
  });

  it('shows the lint findings when the plugin fails to tell its active state', async () => {
    const isActive = () => {
      throw new Error('synthetic plugin error');
    };

    const { diagnostics, markers, get } = await bootstrap({
      modules: [ CanvasModule, { linting: [ 'value', { isActive } ] } ]
    });

    get('eventBus').fire('linting.completed', { issues: {} });
    diagnostics.set('bpmnlint', lintFindings);

    expect(get(SERVICES.MARKERS).getSkippedSources()).toEqual([]);
    expect(markers()).toHaveLength(2);
  });

  // dmn-js-dmnlint keeps the configuration in `linting` and the active state
  // in `drdLinting`. Read in dist/index.esm.js of version 0.2.0.
  it('reads the active state of dmn-js-dmnlint from the service drdLinting', async () => {
    let active = true;

    const { diagnostics, markers, get } = await bootstrap({
      modules: [
        CanvasModule,
        {
          linting: [ 'value', { lint() {}, getConfig() {}, setConfig() {} } ],
          drdLinting: [ 'value', { isActive: () => active } ]
        }
      ]
    });

    diagnostics.set('dmnlint', lintFindings);

    // The plugin has not reported yet.
    expect(markers()).toHaveLength(2);

    get('eventBus').fire('linting.completed', { issues: {} });

    expect(get(SERVICES.MARKERS).getSkippedSources()).toEqual([ 'bpmnlint', 'dmnlint' ]);
    expect(markers()).toEqual([]);

    active = false;

    get('eventBus').fire('linting.toggle', { active });

    expect(markers()).toHaveLength(2);
  });

  it('keeps a finding of another source that shares its key with a lint finding', async () => {
    const { diagnostics, markerOf, get } = await bootstrap({
      modules: [ CanvasModule, fakeLinting(true) ]
    });

    get('linting').complete();

    diagnostics.set('bpmnlint', [ finding('same', 'Task_1', 'error') ]);
    diagnostics.set('sample-a', [ finding('same', 'Task_1', 'warning') ]);

    expect(markerOf('Task_1').querySelector('button').getAttribute('aria-label')).toBe('1 warning');
  });

  it('can be told to skip nothing', async () => {
    const { diagnostics, markers, get } = await bootstrap({
      modules: [ CanvasModule, fakeLinting(true) ],
      config: { bpmPlusDiagnostics: { markers: { skipSources: false } } }
    });

    get('linting').complete();
    diagnostics.set('bpmnlint', lintFindings);

    expect(get(SERVICES.MARKERS).getSkippedSources()).toEqual([]);
    expect(markers()).toHaveLength(2);
  });

  it('can be told which sources to skip', async () => {
    const { diagnostics, markers, markerOf, get } = await bootstrap({
      config: { bpmPlusDiagnostics: { markers: { skipSources: [ 'sample-a' ] } } }
    });

    diagnostics.set('bpmnlint', [ lintFindings[0] ]);
    diagnostics.set('sample-a', [ finding('a1', 'StartEvent_1') ]);

    expect(get(SERVICES.MARKERS).getSkippedSources()).toEqual([ 'sample-a' ]);
    expect(markers()).toHaveLength(1);
    expect(markerOf('Task_1')).not.toBeNull();
  });

  it('rejects an invalid option', async () => {
    for (const skipSources of [ true, 'bpmnlint', [ '' ], [ 1 ], {} ]) {
      await expect(bootstrap({
        config: { bpmPlusDiagnostics: { markers: { skipSources } } }
      })).rejects.toThrow(/skipSources/);
    }
  });
});
