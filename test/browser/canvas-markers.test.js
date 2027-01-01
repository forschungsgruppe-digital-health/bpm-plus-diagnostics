// The canvas markers in real editors (issue #11, sketch number 2).
//
// These tests need layout, real pointer and keyboard input and the real lint
// plugin. The logic is covered in test/unit/canvas.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import LintModule from 'bpmn-js-bpmnlint';

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';
import '../../src/canvas/canvas.css';

import CanvasModule, { MARKER_SIZE } from '../../src/canvas/index.js';
import { MARKER_OVERLAY_TYPE, SERVICES } from '../../src/core/index.js';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

// The default page of the runner is narrower than the canvas of the tests.
// A real pointer can only reach what lies inside the page.
beforeAll(async () => {
  await page.viewport(1280, 800);
});

beforeEach(() => {
  window.scrollTo(0, 0);
});

const finding = (key, elementId, severity = 'error', extra = {}) => ({
  key,
  severity,
  scope: { type: 'element', elementId },
  message: `Synthetic finding ${key}.`,
  ...extra
});

async function waitFor(check, timeout = 2000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

async function bootstrap(options = {}) {
  const result = await bootstrapBpmnModeler({ modules: [ CanvasModule ], xml: simpleBpmn, ...options });

  const markerOf = (elementId) => result.container.querySelector(
    `.djs-overlays[data-container-id="${elementId}"] .bpd-marker`
  );

  return {
    ...result,
    markerOf,
    buttonOf: (elementId) => markerOf(elementId).querySelector('button'),
    listOf: (elementId) => markerOf(elementId).querySelector('.bpd-marker__list'),
    markers: () => [ ...result.container.querySelectorAll('.bpd-marker') ],
    diagnostics: result.get('bpmPlusDiagnostics')
  };
}

const isVisible = (node) => {
  const box = node.getBoundingClientRect();

  return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden';
};

const centre = (node) => {
  const box = node.getBoundingClientRect();

  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

// A rule that reports every task. bpmnlint needs no bundler for it.
const lintConfig = {
  config: { rules: { 'synthetic-task': 'error' } },
  resolver: {
    resolveRule(pkg, ruleName) {
      if (pkg !== 'bpmnlint' || ruleName !== 'synthetic-task') {
        return null;
      }

      return () => ({
        check(node, reporter) {
          if (node.$type === 'bpmn:Task') {
            reporter.report(node.id, 'Synthetic lint finding for a task.');
          }
        }
      });
    },
    resolveConfig() {
      return null;
    }
  }
};

describe('marker geometry', () => {

  it('sits on the top right corner of a shape', async () => {
    const { diagnostics, markerOf, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    const shape = get('elementRegistry').getGraphics('Task_1').querySelector('.djs-visual > rect')
      .getBoundingClientRect();
    const marker = centre(markerOf('Task_1'));

    expect(Math.abs(marker.x - shape.right)).toBeLessThanOrEqual(2);
    expect(Math.abs(marker.y - shape.top)).toBeLessThanOrEqual(2);
  });

  it('sits on the middle of a connection and follows its path', async () => {
    const { diagnostics, markerOf, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Flow_1', 'warning') ]);

    const viewbox = get('canvas').viewbox();
    const origin = get('canvas').getContainer().getBoundingClientRect();

    const toScreen = (point) => ({
      x: origin.left + (point.x - viewbox.x) * viewbox.scale,
      y: origin.top + (point.y - viewbox.y) * viewbox.scale
    });

    // Flow_1 runs from (188, 120) to (240, 120).
    let expected = toScreen({ x: 214, y: 120 });
    let marker = centre(markerOf('Flow_1'));

    expect(Math.abs(marker.x - expected.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(marker.y - expected.y)).toBeLessThanOrEqual(2);

    const before = markerOf('Flow_1');

    get('modeling').updateWaypoints(get('elementRegistry').get('Flow_1'), [
      { x: 188, y: 120 },
      { x: 214, y: 120 },
      { x: 214, y: 220 },
      { x: 240, y: 220 }
    ]);

    expected = toScreen({ x: 214, y: 170 });
    marker = centre(markerOf('Flow_1'));

    expect(markerOf('Flow_1')).toBe(before);
    expect(Math.abs(marker.x - expected.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(marker.y - expected.y)).toBeLessThanOrEqual(2);
  });

  it('keeps the focus and the open list when a connection changes its path', async () => {
    const { diagnostics, buttonOf, listOf, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Flow_1', 'warning') ]);

    const button = buttonOf('Flow_1');

    button.focus();

    expect(isVisible(listOf('Flow_1'))).toBe(true);

    get('modeling').updateWaypoints(get('elementRegistry').get('Flow_1'), [
      { x: 188, y: 120 },
      { x: 214, y: 120 },
      { x: 214, y: 220 },
      { x: 240, y: 220 }
    ]);

    expect(buttonOf('Flow_1')).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(isVisible(listOf('Flow_1'))).toBe(true);
  });

  it('follows a moved shape', async () => {
    const { diagnostics, markerOf, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    const before = centre(markerOf('Task_1'));
    const scale = get('canvas').viewbox().scale;

    get('modeling').moveElements([ get('elementRegistry').get('Task_1') ], { x: 40, y: 60 });

    const after = centre(markerOf('Task_1'));

    expect(after.x - before.x).toBeCloseTo(40 * scale, 0);
    expect(after.y - before.y).toBeCloseTo(60 * scale, 0);
  });

  it('keeps the target size when the user zooms out', async () => {
    const { diagnostics, buttonOf, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    expect(MARKER_SIZE).toBe(24);

    for (const zoom of [ 1, 0.4 ]) {
      get('canvas').zoom(zoom);

      const box = buttonOf('Task_1').getBoundingClientRect();

      expect(box.width).toBeGreaterThanOrEqual(24 - 0.5);
      expect(box.height).toBeGreaterThanOrEqual(24 - 0.5);
    }

    get('canvas').zoom(4);

    // The marker grows a little, not with the full zoom.
    expect(buttonOf('Task_1').getBoundingClientRect().width).toBeCloseTo(36, 0);
  });
});

describe('marker appearance', () => {

  const fill = (marker) => getComputedStyle(marker.querySelector('button .bpd-icon__shape')).fill;

  it('tells the severities apart by colour and by shape or glyph', async () => {
    const { diagnostics, markerOf } = await bootstrap();

    diagnostics.set('sample-a', [
      finding('a1', 'StartEvent_1', 'error'),
      finding('a2', 'Task_1', 'warning'),
      finding('a3', 'EndEvent_1', 'info')
    ]);

    // The fallbacks are the values of @bpmn-io/theme 0.3.0.
    expect(fill(markerOf('StartEvent_1'))).toBe('rgb(230, 0, 0)');
    expect(fill(markerOf('Task_1'))).toBe('rgb(230, 107, 0)');
    expect(fill(markerOf('EndEvent_1'))).toBe('rgb(0, 119, 204)');

    const shapeOf = (elementId) => markerOf(elementId).querySelector('button .bpd-icon__shape').tagName;
    const glyphOf = (elementId) => [ ...markerOf(elementId).querySelectorAll('button .bpd-icon__glyph') ]
      .map((node) => `${node.tagName}@${Math.round(node.getBBox().y)}`).join(',');

    expect(shapeOf('StartEvent_1')).not.toBe(shapeOf('Task_1'));
    expect(glyphOf('StartEvent_1')).not.toBe(glyphOf('EndEvent_1'));

    for (const elementId of [ 'StartEvent_1', 'Task_1', 'EndEvent_1' ]) {
      const glyph = markerOf(elementId).querySelector('button .bpd-icon__glyph');

      expect(getComputedStyle(glyph).fill).toBe('rgb(255, 255, 255)');
      expect(glyph.getBoundingClientRect().height).toBeGreaterThan(0);
    }
  });

  it('reads the colours from the --bio-* tokens of the host', async () => {
    const { diagnostics, markerOf, get } = await bootstrap();

    // Current versions of diagram-js put the class `bio-theme-parent` on the
    // canvas container. A theme defines its tokens there.
    const themeParent = get('canvas').getContainer();

    themeParent.style.setProperty('--bio-danger-marker', 'rgb(1, 2, 3)');
    themeParent.style.setProperty('--bio-info-marker', 'initial');
    themeParent.style.setProperty('--bio-info', 'rgb(4, 5, 6)');

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'error'), finding('a2', 'EndEvent_1', 'info') ]);

    expect(fill(markerOf('Task_1'))).toBe('rgb(1, 2, 3)');
    expect(fill(markerOf('EndEvent_1'))).toBe('rgb(4, 5, 6)');
  });

  it('uses the prefix bpd- for every class it renders', async () => {
    const { diagnostics, get, markers } = await bootstrap();

    diagnostics.set('sample-a', [
      finding('a1', 'Task_1', 'error', { detail: 'Synthetic detail.' }),
      finding('a2', 'Task_1', 'warning'),
      finding('a3', 'EndEvent_1', 'info')
    ]);

    const overlays = get('overlays').get({ type: MARKER_OVERLAY_TYPE });

    expect(overlays).toHaveLength(2);
    expect(markers()).toHaveLength(2);

    const classes = overlays
      .flatMap((overlay) => [ overlay.html, ...overlay.html.querySelectorAll('*') ])
      .flatMap((node) => [ ...node.classList ]);

    expect(classes.length).toBeGreaterThan(20);
    expect(classes.filter((name) => !name.startsWith('bpd-'))).toEqual([]);
  });
});

describe('marker keyboard access', () => {

  it('is reached with Tab and announces its findings', async () => {
    const { diagnostics, buttonOf, listOf, container } = await bootstrap();

    diagnostics.set('sample-a', [
      finding('a1', 'Task_1', 'error'),
      finding('a2', 'Task_1', 'error'),
      finding('a3', 'Task_1', 'warning')
    ]);

    const before = document.createElement('button');

    before.textContent = 'Synthetic control before the canvas';
    container.before(before);

    try {
      before.focus();

      // The canvas of bpmn-js may take a tab stop of its own.
      for (let i = 0; i < 5 && document.activeElement !== buttonOf('Task_1'); i++) {
        await userEvent.keyboard('{Tab}');
      }

      const button = buttonOf('Task_1');
      const list = listOf('Task_1');

      expect(document.activeElement).toBe(button);
      expect(button.tabIndex).toBe(0);

      await expect.element(page.elementLocator(button)).toHaveAccessibleName('2 errors, 1 warning');
      await expect.element(page.elementLocator(button)).toHaveAccessibleDescription(
        'Error: Synthetic finding a1. sample-a '
        + 'Error: Synthetic finding a2. sample-a '
        + 'Warning: Synthetic finding a3. sample-a'
      );

      expect(list.getAttribute('role')).toBe('tooltip');
      expect(isVisible(list)).toBe(true);

      // The focus ring is visible.
      expect(getComputedStyle(button).outlineStyle).toBe('solid');
      expect(parseFloat(getComputedStyle(button).outlineWidth)).toBeGreaterThanOrEqual(2);

      await userEvent.keyboard('{Escape}');

      expect(isVisible(list)).toBe(false);
      expect(document.activeElement).toBe(button);

      await userEvent.keyboard('{Enter}');

      expect(isVisible(list)).toBe(true);

      await userEvent.keyboard('{Shift>}{Tab}{/Shift}');

      expect(document.activeElement).not.toBe(button);
      expect(isVisible(list)).toBe(false);
    } finally {
      before.remove();
    }
  });

  it('returns focus to the marker when Escape closes a scrolling list', async () => {
    const { diagnostics, buttonOf, listOf } = await bootstrap();

    diagnostics.set('sample-a', Array.from({ length: 12 }, (_, i) => finding(`a${i}`, 'Task_1')));

    const button = buttonOf('Task_1');
    const list = listOf('Task_1');

    button.focus();
    await userEvent.keyboard('{Tab}');

    expect(list.contains(document.activeElement)).toBe(true);

    await userEvent.keyboard('{Escape}');

    expect(isVisible(list)).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('keeps Escape away from the editor while it closes the list', async () => {
    const { diagnostics, buttonOf, get } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    get('selection').select(get('elementRegistry').get('Task_1'));

    const seen = [];

    get('eventBus').on('keyboard.keydown', 5000, (context) => {
      seen.push(context.keyEvent.key);
    });

    buttonOf('Task_1').focus();

    await userEvent.keyboard('{Escape}');

    expect(seen).toEqual([]);
    expect(get('selection').get()).toHaveLength(1);
  });
});

describe('marker hover list', () => {

  it('opens on hover, lets the pointer move onto the list and closes after it', async () => {
    const { diagnostics, markerOf, buttonOf, listOf, container, get } = await bootstrap();

    // Leave room above the task. The list opens there.
    get('canvas').scroll({ dx: 0, dy: 200 });

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'error'), finding('a2', 'Task_1', 'info') ]);

    const list = listOf('Task_1');

    expect(isVisible(list)).toBe(false);

    await userEvent.hover(buttonOf('Task_1'));

    expect(isVisible(list)).toBe(true);
    expect(markerOf('Task_1').classList.contains('bpd-marker--open')).toBe(true);
    expect([ ...list.querySelectorAll('li') ].map((item) => item.dataset.severity)).toEqual([ 'error', 'info' ]);

    // The list ends right above the marker. There is no gap to cross.
    expect(list.getBoundingClientRect().bottom).toBeCloseTo(markerOf('Task_1').getBoundingClientRect().top, 0);

    await userEvent.hover(list.querySelector('li:first-child'));

    expect(isVisible(list)).toBe(true);

    await userEvent.keyboard('{Escape}');

    expect(isVisible(list)).toBe(false);

    await userEvent.hover(container, { position: { x: 5, y: 5 } });
    await userEvent.hover(buttonOf('Task_1'));

    expect(isVisible(list)).toBe(true);

    await userEvent.hover(container, { position: { x: 5, y: 5 } });

    await waitFor(() => !isVisible(list));
  });

  it('stays open while the pointer takes the straight way to a message', async () => {
    const { diagnostics, buttonOf, listOf, container, get } = await bootstrap();

    get('canvas').scroll({ dx: 0, dy: 200 });

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'error', { message: 'Synthetic finding with a long text that makes the list wide.' }) ]);

    await userEvent.hover(buttonOf('Task_1'));

    const list = listOf('Task_1');
    const canvas = container.getBoundingClientRect();
    const button = buttonOf('Task_1').getBoundingClientRect();

    // The list is wider than the marker. The way to the middle of its text leaves
    // the marker at the side and crosses the canvas.
    const between = { x: button.right + 6 - canvas.left, y: button.top + 4 - canvas.top };

    await userEvent.hover(container, { position: between, force: true });

    expect(list.parentElement.matches(':hover')).toBe(false);
    expect(isVisible(list)).toBe(true);

    await userEvent.hover(list.querySelector('.bpd-marker__message'));

    // Longer than the list waits for the pointer.
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(isVisible(list)).toBe(true);
  });

  it('lies above the markers of other elements', async () => {
    const { diagnostics, buttonOf, listOf, get } = await bootstrap();

    const elementRegistry = get('elementRegistry');

    get('canvas').scroll({ dx: 0, dy: 200 });

    // The end event moves under the place where the list of the task opens.
    get('modeling').moveElements([ elementRegistry.get('EndEvent_1') ], { x: -30, y: -50 });

    diagnostics.set('sample-a', [
      finding('a1', 'Task_1', 'error', { message: 'Synthetic finding with a long text that makes the list wide.' }),
      finding('a2', 'EndEvent_1', 'warning')
    ]);

    await userEvent.hover(buttonOf('Task_1'));

    const list = listOf('Task_1');
    const other = buttonOf('EndEvent_1').getBoundingClientRect();
    const box = list.getBoundingClientRect();

    // The other marker really lies under the list.
    expect(other.left).toBeGreaterThan(box.left);
    expect(other.right).toBeLessThan(box.right);
    expect(other.top).toBeGreaterThan(box.top);
    expect(other.bottom).toBeLessThan(box.bottom);

    const top = document.elementFromPoint(other.left + other.width / 2, other.top + other.height / 2);

    expect(list.contains(top)).toBe(true);
  });

  it('stays inside the canvas at its right and top edge', async () => {
    const { diagnostics, buttonOf, listOf, get, container } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    const canvas = container.getBoundingClientRect();
    const viewbox = get('canvas').viewbox();

    // Put the top right corner of the task close to the top right corner of
    // the canvas.
    get('canvas').viewbox({
      x: 340 - viewbox.width + 30,
      y: 80 - 30,
      width: viewbox.width,
      height: viewbox.height
    });

    buttonOf('Task_1').focus();

    const list = listOf('Task_1');
    const box = list.getBoundingClientRect();

    expect(list.classList.contains('bpd-marker__list--end')).toBe(true);
    expect(list.classList.contains('bpd-marker__list--below')).toBe(true);
    expect(box.right).toBeLessThanOrEqual(canvas.right);
    expect(box.top).toBeGreaterThanOrEqual(canvas.top);
    expect(box.width).toBeGreaterThan(100);
  });
});

describe('markers next to bpmn-js-bpmnlint (K3)', () => {

  const lintMarkers = (container) => [ ...container.querySelectorAll('.bjsl-overlay') ];

  async function bootstrapWithLint(active, markers) {
    const result = await bootstrap({
      modules: [ CanvasModule, LintModule ],
      config: {
        linting: { active, bpmnlint: lintConfig },
        ...(markers ? { bpmPlusDiagnostics: { markers } } : {})
      }
    });

    const reports = [];

    // The stand-in for the bpmnlint source of issue #8. It hands the results
    // of the plugin to the core service.
    result.get('eventBus').on('linting.completed', ({ issues }) => {
      const findings = Object.entries(issues).flatMap(([ elementId, list ]) => list.map((issue) => ({
        key: `bpmnlint:${issue.rule}:${elementId}`,
        severity: 'error',
        scope: { type: 'element', elementId },
        message: issue.message
      })));

      result.diagnostics.set('bpmnlint', findings);

      reports.push(findings.length);
    });

    result.get('linting').update();

    await waitFor(() => reports.length > 0);

    return { ...result, reports };
  }

  it('draws no second marker while the plugin shows its own', async () => {
    const { diagnostics, markers, markerOf, container, get } = await bootstrapWithLint(true);

    expect(get('linting').isActive()).toBe(true);

    // The plugin marks the task. The core service knows the same finding.
    expect(lintMarkers(container)).toHaveLength(1);
    expect(diagnostics.getBySource('bpmnlint').map((entry) => entry.scope.elementId)).toEqual([ 'Task_1' ]);
    expect(get(SERVICES.MARKERS).getSkippedSources()).toContain('bpmnlint');

    expect(markers()).toEqual([]);

    // A finding of another source still gets its marker, without the lint finding.
    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'warning'), finding('a2', 'EndEvent_1', 'info') ]);

    expect(markers()).toHaveLength(2);
    expect(markerOf('Task_1').querySelector('button').getAttribute('aria-label')).toBe('1 warning');
    expect(lintMarkers(container)).toHaveLength(1);

    // Both markers of the task can be told apart. They do not cover each other.
    const own = markerOf('Task_1').getBoundingClientRect();
    const foreign = lintMarkers(container)[0].querySelector('.bjsl-icon').getBoundingClientRect();

    expect(own.left).toBeGreaterThanOrEqual(foreign.right);
  });

  it('takes over when the plugin is switched off and steps back when it is switched on', async () => {
    const { markers, markerOf, container, get, reports } = await bootstrapWithLint(false);

    // The plugin lints but draws nothing.
    expect(lintMarkers(container)).toEqual([]);
    expect(markers()).toHaveLength(1);
    expect(markerOf('Task_1').querySelector('.bpd-marker__message').textContent)
      .toBe('Synthetic lint finding for a task.');

    let seen = reports.length;

    get('linting').toggle(true);

    await waitFor(() => reports.length > seen);

    expect(lintMarkers(container)).toHaveLength(1);
    expect(markers()).toEqual([]);

    seen = reports.length;

    get('linting').toggle(false);

    await waitFor(() => reports.length > seen);

    expect(lintMarkers(container)).toEqual([]);
    expect(markers()).toHaveLength(1);
  });

  it('survives the overlay clean-up of the plugin', async () => {
    const { diagnostics, markerOf, get, reports } = await bootstrapWithLint(true);

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', 'warning') ]);

    const marker = markerOf('Task_1');
    const seen = reports.length;

    // Every lint run removes all overlays of the type `linting`.
    get('linting').update();

    await waitFor(() => reports.length > seen);

    expect(markerOf('Task_1')).toBe(marker);
    expect(marker.isConnected).toBe(true);
  });

  it('shows both markers when the suppression is switched off', async () => {
    const { markers, container } = await bootstrapWithLint(true, { skipSources: false });

    expect(lintMarkers(container)).toHaveLength(1);
    expect(markers()).toHaveLength(1);
  });
});

describe('markers in the DRD of dmn-js', () => {

  it('marks a decision and opens its list', async () => {
    const { get, container } = await bootstrapDmnModeler({ modules: [ CanvasModule ], xml: simpleDmn });

    get('bpmPlusDiagnostics').set('sample-a', [
      finding('a1', 'Decision_Table', 'warning'),
      finding('a2', 'Decision_Table', 'info'),
      finding('a3', 'InformationRequirement_1', 'info')
    ]);

    const marker = get(SERVICES.MARKERS).getMarker('Decision_Table');
    const button = marker.querySelector('button');

    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(2);
    expect(marker.dataset.severity).toBe('warning');
    expect(button.getAttribute('aria-label')).toBe('1 warning, 1 info');
    expect(isVisible(button)).toBe(true);

    const shape = get('elementRegistry').getGraphics('Decision_Table').querySelector('.djs-visual > rect')
      .getBoundingClientRect();

    expect(Math.abs(centre(marker).x - shape.right)).toBeLessThanOrEqual(2);
    expect(Math.abs(centre(marker).y - shape.top)).toBeLessThanOrEqual(2);

    button.focus();

    expect(isVisible(marker.querySelector('.bpd-marker__list'))).toBe(true);

    await userEvent.keyboard('{Escape}');

    expect(isVisible(marker.querySelector('.bpd-marker__list'))).toBe(false);

    get('bpmPlusDiagnostics').clearAll();

    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(0);
  });

  it('loads in the views without a canvas and draws nothing there', async () => {
    const { get, openView, container } = await bootstrapDmnModeler({
      modules: { drd: [ CanvasModule ], decisionTable: [ CanvasModule ], literalExpression: [ CanvasModule ] },
      xml: simpleDmn
    });

    get('bpmPlusDiagnostics').set('sample-a', [ finding('a1', 'Decision_Table') ]);

    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(1);

    const table = await openView('decisionTable');

    table.get('bpmPlusDiagnostics').set('sample-a', [ finding('a1', 'Decision_Table') ]);

    expect(table.get(SERVICES.MARKERS).getMarker('Decision_Table')).toBeNull();
    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(0);
  });
});

// The screenshot for the comparison with sketch number 2.
//
//   VITE_BPD_SCREENSHOTS=1 npm run test:browser -- canvas-markers
//
// It writes docs/screenshots/canvas-markers.png. A normal run skips it, so
// the working tree stays clean.
describe('screenshot', () => {

  const sketchBpmn = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Synthetic diagram after the editor mockup. It holds no real process data. -->
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_Sketch" targetNamespace="http://example.test/bpd/synthetic">
  <bpmn:process id="Process_Sketch" isExecutable="false">
    <bpmn:startEvent id="Start"><bpmn:outgoing>F1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:task id="Staging" name="Record clinical staging (synthetic)"><bpmn:incoming>F1</bpmn:incoming><bpmn:outgoing>F2</bpmn:outgoing></bpmn:task>
    <bpmn:task id="Histology" name="Code histology (synthetic)"><bpmn:incoming>F2</bpmn:incoming><bpmn:outgoing>F3</bpmn:outgoing></bpmn:task>
    <bpmn:endEvent id="End"><bpmn:incoming>F3</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="F1" sourceRef="Start" targetRef="Staging" />
    <bpmn:sequenceFlow id="F2" sourceRef="Staging" targetRef="Histology" />
    <bpmn:sequenceFlow id="F3" sourceRef="Histology" targetRef="End" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_Sketch">
    <bpmndi:BPMNPlane id="Plane_Sketch" bpmnElement="Process_Sketch">
      <bpmndi:BPMNShape id="Start_di" bpmnElement="Start"><dc:Bounds x="62" y="102" width="36" height="36" /></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Staging_di" bpmnElement="Staging"><dc:Bounds x="170" y="80" width="150" height="80" /></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Histology_di" bpmnElement="Histology"><dc:Bounds x="400" y="80" width="150" height="80" /></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_di" bpmnElement="End"><dc:Bounds x="622" y="102" width="36" height="36" /></bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="F1_di" bpmnElement="F1"><di:waypoint x="98" y="120" /><di:waypoint x="170" y="120" /></bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="F2_di" bpmnElement="F2"><di:waypoint x="320" y="120" /><di:waypoint x="400" y="120" /></bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="F3_di" bpmnElement="F3"><di:waypoint x="550" y="120" /><di:waypoint x="622" y="120" /></bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

  it.runIf(import.meta.env.VITE_BPD_SCREENSHOTS)('shows sketch number 2', async () => {
    const { diagnostics, buttonOf, listOf, container, get } = await bootstrap({ xml: sketchBpmn });

    container.style.width = '800px';
    container.style.height = '300px';
    container.style.background = '#ffffff';

    get('canvas').resized();
    get('canvas').viewbox({ x: -100, y: -70, width: 800, height: 300 });

    diagnostics.set('bpmnlint', [
      finding('lint:Staging', 'Staging', 'error', { message: 'mt:Annotation requires a valid id' })
    ]);
    diagnostics.set('terminology-check', [
      finding('check:Staging', 'Staging', 'warning', { message: 'Code DEMO-042 is inactive' }),
      finding('check:Histology', 'Histology', 'info', {
        message: 'Code system version 2025 not available, using 2024'
      })
    ]);

    buttonOf('Staging').focus();

    expect(isVisible(listOf('Staging'))).toBe(true);

    await page.screenshot({
      element: container,
      path: '../../docs/screenshots/canvas-markers.png'
    });
  });
});
