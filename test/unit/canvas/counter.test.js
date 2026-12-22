// The counter and the toggle of the markers (issue #12, sketch number 3).
//
// jsdom has no layout. The position, real input and the screenshot are
// covered in test/browser/canvas-counter.test.js.
import { describe, expect, it, vi } from 'vitest';

import Diagram from 'diagram-js';

import CanvasModule, {
  BpmPlusDiagnosticsCounter,
  COUNTER_TEXTS,
  CounterModule,
  MARKERS_TOGGLED_EVENT,
  MarkersModule,
  createCounter,
  describeSeverityCounts
} from '../../../src/canvas/index.js';
import {
  CHANGED_EVENT,
  EVENT_PREFIX,
  SERVICES,
  TOGGLE_MARKERS_ACTION
} from '../../../src/core/index.js';

import { bootstrapBpmnModeler, createContainer, simpleBpmn } from '../../helpers/index.js';

const finding = (key, elementId, severity = 'error', extra = {}) => ({
  key,
  severity,
  scope: { type: 'element', elementId },
  message: `Synthetic finding ${key}.`,
  ...extra
});

// One error, two warnings and two infos, as in the sketch.
const sketchFindings = () => [
  finding('s1', 'Task_1', 'error'),
  finding('s2', 'Task_1', 'warning'),
  finding('s3', 'StartEvent_1', 'warning'),
  finding('s4', 'StartEvent_1', 'info'),
  { ...finding('s5', null, 'info'), scope: { type: 'diagram' } }
];

// The counter is off by default (issue #72). These tests turn it on.
const withCounter = (config = {}) => ({
  ...config,
  bpmPlusDiagnostics: { ...config.bpmPlusDiagnostics, displays: { counter: true } }
});

async function bootstrap({ config, ...options } = {}) {
  const result = await bootstrapBpmnModeler({
    modules: [ CanvasModule ],
    xml: simpleBpmn,
    ...options,
    config: withCounter(config)
  });

  const counter = () => result.container.querySelector('.bpd-counter');

  return {
    ...result,
    counter,
    button: () => counter().querySelector('button'),
    text: () => counter().querySelector('.bpd-counter__text').textContent,
    markers: () => [ ...result.container.querySelectorAll('.bpd-marker') ],
    diagnostics: result.get('bpmPlusDiagnostics'),
    markersService: result.get(SERVICES.MARKERS)
  };
}

describe('describeSeverityCounts', () => {

  it('matches the example of the issue', () => {
    expect(describeSeverityCounts({ error: 1, warning: 2, info: 2 })).toBe('1 error, 2 warnings, 2 infos');
  });

  it('leaves out empty severities and orders by severity', () => {
    expect(describeSeverityCounts({ info: 1, error: 3, warning: 0 })).toBe('3 errors, 1 info');
    expect(describeSeverityCounts({ error: 0, warning: 0, info: 0 })).toBe('');
    expect(describeSeverityCounts({})).toBe('');
  });

  it('passes every part through translate', () => {
    const translate = vi.fn((template, { count }) => template
      .replace('{count} errors', `${count} Fehler`)
      .replace('{count} warning', `${count} Warnung`));

    expect(describeSeverityCounts({ error: 2, warning: 1 }, translate)).toBe('2 Fehler, 1 Warnung');
    expect(translate).toHaveBeenCalledWith('{count} errors', { count: '2' });
    expect(translate).toHaveBeenCalledWith('{count} warning', { count: '1' });
  });
});

describe('createCounter', () => {

  it('builds a toggle button that is pressed and empty at first', () => {
    const { root, button, text } = createCounter({ document });

    expect(root.className).toBe('bpd-counter');
    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.title).toBe(COUNTER_TEXTS.toggle);
    expect(text.textContent).toBe('No findings');
    expect(root.querySelector('.bpd-icon')).toBeNull();
    expect(root.dataset.severity).toBeUndefined();
  });

  it('shows the counts as the text of the button', () => {
    const { root, button, update } = createCounter({ document });

    update({ counts: { error: 1, warning: 2, info: 2 }, pressed: true });

    expect(button.textContent).toBe('1 error, 2 warnings, 2 infos');
    expect(root.dataset.severity).toBe('error');
    expect(root.classList.contains('bpd-counter--error')).toBe(true);
    expect(root.querySelectorAll('.bpd-icon')).toHaveLength(1);
    expect(root.querySelector('.bpd-icon--error').getAttribute('aria-hidden')).toBe('true');
  });

  it('shows the icon of the most severe severity and swaps it on a change', () => {
    const { root, update } = createCounter({ document });

    update({ counts: { warning: 1, info: 4 }, pressed: true });

    const icon = root.querySelector('.bpd-icon');

    expect(icon.classList.contains('bpd-icon--warning')).toBe(true);

    update({ counts: { warning: 3 }, pressed: true });

    expect(root.querySelector('.bpd-icon')).toBe(icon);

    update({ counts: { info: 1 }, pressed: true });

    expect(root.querySelectorAll('.bpd-icon')).toHaveLength(1);
    expect(root.querySelector('.bpd-icon--info')).not.toBeNull();
    expect(root.classList.contains('bpd-counter--warning')).toBe(false);

    update({ counts: {}, pressed: true });

    expect(root.querySelector('.bpd-icon')).toBeNull();
    expect(root.dataset.severity).toBeUndefined();
  });

  it('exposes the state through aria-pressed and a class', () => {
    const { root, button, update } = createCounter({ document });

    update({ counts: { error: 1 }, pressed: false });

    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(root.classList.contains('bpd-counter--off')).toBe(true);

    update({ counts: { error: 1 }, pressed: true });

    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(root.classList.contains('bpd-counter--off')).toBe(false);
  });

  it('calls onToggle on a click and stops after destroy', () => {
    const onToggle = vi.fn();
    const { button, destroy } = createCounter({ document, onToggle });

    button.click();

    expect(onToggle).toHaveBeenCalledTimes(1);

    destroy();
    button.click();

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('translates every text', () => {
    const translate = (template, replacements = {}) => `[${template.replace('{count}', replacements.count)}]`;
    const { button, text, update } = createCounter({ document, translate });

    expect(text.textContent).toBe('[No findings]');
    expect(button.title).toBe('[Show or hide the markers]');

    update({ counts: { error: 2 }, pressed: true });

    expect(text.textContent).toBe('[2 errors]');
  });
});

describe('counter module', () => {

  it('registers the reserved service name and brings markers and core along', async () => {
    const { get } = await bootstrapBpmnModeler({ modules: [ CounterModule ], xml: simpleBpmn });

    expect(SERVICES.COUNTER).toBe('bpmPlusDiagnosticsCounter');
    expect(get(SERVICES.COUNTER)).toBeInstanceOf(BpmPlusDiagnosticsCounter);
    expect(get(SERVICES.MARKERS)).toBeDefined();
    expect(get('bpmPlusDiagnostics')).toBeDefined();
    expect(CounterModule.__init__).toEqual([ SERVICES.COUNTER ]);
  });

  it('is part of the canvas module', async () => {
    const { get, counter } = await bootstrap();

    expect(CanvasModule.__depends__).toContain(CounterModule);
    expect(counter()).not.toBeNull();
    expect(get(SERVICES.COUNTER).getElement()).toBe(counter());
  });

  it('is not part of the markers module', async () => {
    const { get, container } = await bootstrap({ modules: [ MarkersModule ] });

    expect(get(SERVICES.COUNTER, false)).toBeFalsy();
    expect(container.querySelector('.bpd-counter')).toBeNull();
  });

  it('works in a plain diagram without overlays and editor actions', () => {
    const container = createContainer();
    const diagram = new Diagram(withCounter({ canvas: { container }, modules: [ CanvasModule ] }));

    try {
      expect(diagram.get('overlays', false)).toBeFalsy();
      expect(diagram.get('editorActions', false)).toBeFalsy();

      diagram.get('bpmPlusDiagnostics').set('sample-a', [ finding('a', 'Task_1') ]);

      const button = container.querySelector('.bpd-counter button');

      expect(button.textContent).toBe('1 error');

      button.click();

      expect(button.getAttribute('aria-pressed')).toBe('false');
      expect(diagram.get(SERVICES.MARKERS).isVisible()).toBe(false);
    } finally {
      diagram.destroy();
      container.remove();
    }
  });

  it('adds no button in an editor without a canvas', () => {
    const on = vi.fn();
    const counter = new BpmPlusDiagnosticsCounter(
      { on },
      { get: () => null },
      { getCounts: () => ({ error: 1, warning: 0, info: 0 }) },
      { isVisible: () => true, toggle: () => false },
      withCounter()
    );

    expect(counter.getElement()).toBeNull();
    expect(() => counter.refresh()).not.toThrow();
    expect(on).not.toHaveBeenCalled();
  });
});

describe('counter', () => {

  it('sits in the container of the canvas, once', async () => {
    const { container, counter, get } = await bootstrap();

    expect(container.querySelectorAll('.bpd-counter')).toHaveLength(1);
    expect(counter().parentNode).toBe(get('canvas').getContainer());
  });

  it('reads "No findings" without findings', async () => {
    const { text, button } = await bootstrap();

    expect(text()).toBe('No findings');
    expect(button().getAttribute('aria-pressed')).toBe('true');
  });

  it('reads like "1 error, 2 warnings, 2 infos"', async () => {
    const { diagnostics, text, button } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());

    expect(text()).toBe('1 error, 2 warnings, 2 infos');
    expect(button().textContent).toBe('1 error, 2 warnings, 2 infos');
  });

  it('counts findings without an element too', async () => {
    const { diagnostics, text, markers } = await bootstrap();

    diagnostics.set('sample-a', [
      { ...finding('d1', null, 'warning'), scope: { type: 'diagram' } },
      { ...finding('a1', null, 'error'), scope: { type: 'application' } }
    ]);

    expect(text()).toBe('1 error, 1 warning');
    expect(markers()).toEqual([]);
  });

  it('counts a finding once that two sources report under one key', async () => {
    const { diagnostics, text } = await bootstrap();

    diagnostics.set('sample-a', [ finding('shared', 'Task_1', 'warning') ]);
    diagnostics.set('sample-b', [ finding('shared', 'Task_1', 'warning') ]);

    expect(text()).toBe('1 warning');
  });

  it('updates on every change event', async () => {
    const { diagnostics, text, get } = await bootstrap();

    const seen = [];

    // Runs after the counter. It reads what the user sees after each event.
    get('eventBus').on(CHANGED_EVENT, 1, () => seen.push(text()));

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'error') ]);
    diagnostics.set('sample-b', [ finding('b1', 'Task_1', 'warning'), finding('b2', 'Task_1', 'warning') ]);
    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'info') ]);
    diagnostics.clear('sample-b');
    diagnostics.clearAll();

    expect(seen).toEqual([
      '1 error',
      '1 error, 2 warnings',
      '2 warnings, 1 info',
      '1 info',
      'No findings'
    ]);
  });

  it('shows findings that were reported before the diagram was imported', async () => {
    const { diagnostics, text, modeler } = await bootstrap({ xml: undefined });

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    await modeler.importXML(simpleBpmn);

    expect(text()).toBe('1 error');
  });

  it('keeps the button and its focus through updates and imports', async () => {
    const { diagnostics, button, modeler } = await bootstrap();

    const before = button();

    before.focus();

    diagnostics.set('sample-a', sketchFindings());

    await modeler.importXML(simpleBpmn);

    expect(button()).toBe(before);
    expect(document.activeElement).toBe(before);
  });

  it('uses the translate service of the editor', async () => {
    const texts = {
      '{count} error': '{count} Fehler',
      '{count} warnings': '{count} Warnungen',
      'No findings': 'Keine Befunde',
      'Show or hide the markers': 'Marker ein- oder ausblenden'
    };

    const translateModule = {
      translate: [ 'value', (template, replacements = {}) => {
        return (texts[template] || template).replace(/{([^}]+)}/g, (_, key) => replacements[key]);
      } ]
    };

    const { diagnostics, text, button } = await bootstrap({ modules: [ CanvasModule, translateModule ] });

    expect(text()).toBe('Keine Befunde');
    expect(button().title).toBe('Marker ein- oder ausblenden');

    diagnostics.set('sample-a', [ finding('a1', 'Task_1'), finding('a2', 'Task_1', 'warning'), finding('a3', 'Task_1', 'warning') ]);

    expect(text()).toBe('1 Fehler, 2 Warnungen');
  });

  it('is removed on destroy', async () => {
    const { container, get, destroy } = await bootstrap();

    const service = get(SERVICES.COUNTER);

    destroy();

    expect(container.querySelector('.bpd-counter')).toBeNull();
    expect(service.getElement()).toBeNull();
    expect(() => service.refresh()).not.toThrow();
  });
});

describe('toggle', () => {

  it('hides and shows the markers on a click', async () => {
    const { diagnostics, button, markers, markersService } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());

    expect(markers()).toHaveLength(2);
    expect(button().getAttribute('aria-pressed')).toBe('true');

    button().click();

    expect(markers()).toEqual([]);
    expect(markersService.isVisible()).toBe(false);
    expect(markersService.getMarker('Task_1')).toBeNull();
    expect(button().getAttribute('aria-pressed')).toBe('false');

    button().click();

    expect(markers()).toHaveLength(2);
    expect(markersService.isVisible()).toBe(true);
    expect(button().getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps counting while the markers are hidden', async () => {
    const { diagnostics, button, text, markers } = await bootstrap();

    button().click();

    diagnostics.set('sample-a', sketchFindings());

    expect(text()).toBe('1 error, 2 warnings, 2 infos');
    expect(markers()).toEqual([]);

    button().click();

    expect(markers()).toHaveLength(2);
  });

  it('keeps the markers hidden through an import and a command', async () => {
    const { diagnostics, markers, markersService, modeler, get } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());
    markersService.setVisible(false);

    await modeler.importXML(simpleBpmn);

    get('modeling').moveElements([ get('elementRegistry').get('Task_1') ], { x: 10, y: 10 });

    expect(markers()).toEqual([]);
    expect(markersService.isVisible()).toBe(false);
  });

  it('follows a change that comes from the service', async () => {
    const { button, markersService } = await bootstrap();

    expect(markersService.setVisible(false)).toBe(false);
    expect(button().getAttribute('aria-pressed')).toBe('false');

    expect(markersService.toggle()).toBe(true);
    expect(button().getAttribute('aria-pressed')).toBe('true');
  });

  it('fires an event with the prefix of the library, once per effective change', async () => {
    const { markersService, get } = await bootstrap();

    const events = [];

    get('eventBus').on(MARKERS_TOGGLED_EVENT, (event) => events.push(event.visible));

    markersService.setVisible(true);
    markersService.setVisible(false);
    markersService.setVisible(false);
    markersService.toggle();

    expect(MARKERS_TOGGLED_EVENT).toBe('bpmPlusDiagnostics.markers.toggled');
    expect(MARKERS_TOGGLED_EVENT.startsWith(EVENT_PREFIX)).toBe(true);
    expect(events).toEqual([ false, true ]);
  });

  it('rejects a value that is not a boolean', async () => {
    const { markersService } = await bootstrap();

    expect(() => markersService.setVisible()).toThrow(TypeError);
    expect(() => markersService.setVisible('false')).toThrow(TypeError);
    expect(markersService.isVisible()).toBe(true);
  });

  it('can start with hidden markers', async () => {
    const { diagnostics, button, markers } = await bootstrap({
      config: { bpmPlusDiagnostics: { markers: { visible: false } } }
    });

    diagnostics.set('sample-a', sketchFindings());

    expect(markers()).toEqual([]);
    expect(button().getAttribute('aria-pressed')).toBe('false');

    button().click();

    expect(markers()).toHaveLength(2);
  });

  it('rejects a start value that is not a boolean', async () => {
    await expect(bootstrap({
      config: { bpmPlusDiagnostics: { markers: { visible: 'no' } } }
    })).rejects.toThrow(/markers\.visible/);
  });
});

describe('editor action', () => {

  it('has the reserved name', () => {
    expect(TOGGLE_MARKERS_ACTION).toBe('toggleBpmPlusDiagnosticsMarkers');
  });

  it('is registered once in an editor with editor actions', async () => {
    const { get } = await bootstrap();

    const actions = get('editorActions').getActions();

    expect(get('editorActions').isRegistered(TOGGLE_MARKERS_ACTION)).toBe(true);
    expect(actions.filter((name) => name === TOGGLE_MARKERS_ACTION)).toHaveLength(1);
  });

  it('collides with no action of the editor', async () => {
    const plain = await bootstrapBpmnModeler({ xml: simpleBpmn });
    const before = plain.get('editorActions').getActions();

    expect(before.length).toBeGreaterThan(10);
    expect(before).not.toContain(TOGGLE_MARKERS_ACTION);

    const { get } = await bootstrap();

    expect(get('editorActions').getActions().sort()).toEqual([ ...before, TOGGLE_MARKERS_ACTION ].sort());
  });

  it('toggles the markers and the counter', async () => {
    const { diagnostics, button, markers, markersService, get } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());

    expect(get('editorActions').trigger(TOGGLE_MARKERS_ACTION)).toBe(false);

    expect(markers()).toEqual([]);
    expect(markersService.isVisible()).toBe(false);
    expect(button().getAttribute('aria-pressed')).toBe('false');

    expect(get('editorActions').trigger(TOGGLE_MARKERS_ACTION)).toBe(true);

    expect(markers()).toHaveLength(2);
    expect(button().getAttribute('aria-pressed')).toBe('true');
  });

  it('comes with the markers module alone', async () => {
    const { get } = await bootstrapBpmnModeler({ modules: [ MarkersModule ], xml: simpleBpmn });

    get('editorActions').trigger(TOGGLE_MARKERS_ACTION);

    expect(get(SERVICES.MARKERS).isVisible()).toBe(false);
  });

  it('leaves an action alone that another module registered under the name', async () => {
    const foreign = vi.fn();

    class Squatter {
      constructor(editorActions) {
        editorActions.register(TOGGLE_MARKERS_ACTION, foreign);
      }
    }

    Squatter.$inject = [ 'editorActions' ];

    const { get, markersService } = await bootstrap({
      modules: [ { __init__: [ 'sampleSquatter' ], sampleSquatter: [ 'type', Squatter ] }, CanvasModule ]
    });

    get('editorActions').trigger(TOGGLE_MARKERS_ACTION);

    expect(foreign).toHaveBeenCalledTimes(1);
    expect(markersService.isVisible()).toBe(true);
  });

  it('is skipped in a viewer, which has no editor actions', async () => {
    const { default: Viewer } = await import('bpmn-js/lib/Viewer');

    const container = createContainer();
    const viewer = new Viewer(withCounter({ container, additionalModules: [ CanvasModule ] }));

    try {
      await viewer.importXML(simpleBpmn);

      expect(viewer.get('editorActions', false)).toBeFalsy();

      viewer.get('bpmPlusDiagnostics').set('sample-a', [ finding('a1', 'Task_1') ]);

      const button = container.querySelector('.bpd-counter button');

      expect(container.querySelectorAll('.bpd-marker')).toHaveLength(1);

      button.click();

      expect(container.querySelectorAll('.bpd-marker')).toHaveLength(0);
      expect(button.getAttribute('aria-pressed')).toBe('false');
    } finally {
      viewer.destroy();
      container.remove();
    }
  });
});
