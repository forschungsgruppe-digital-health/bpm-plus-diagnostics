// The counter and the toggle in real editors (issue #12, sketch number 3).
//
// These tests need layout, real pointer and keyboard input and the real lint
// plugin. The logic is covered in test/unit/canvas/counter.test.js.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import LintModule from 'bpmn-js-bpmnlint';

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';
import 'dmn-js/dist/assets/dmn-js-shared.css';
import 'dmn-js/dist/assets/dmn-js-drd.css';
import '../../src/canvas/canvas.css';

import CanvasModule from '../../src/canvas/index.js';
import { SERVICES, TOGGLE_MARKERS_ACTION } from '../../src/core/index.js';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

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
    markers: () => [ ...result.container.querySelectorAll('.bpd-marker') ],
    diagnostics: result.get('bpmPlusDiagnostics')
  };
}

const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// The relative luminance and the contrast ratio of WCAG 2.
function luminance(colour) {
  const [ r, g, b ] = colour.match(/[\d.]+/g).slice(0, 3).map((value) => {
    const channel = Number(value) / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [ light, dark ] = [ luminance(a), luminance(b) ].sort((x, y) => y - x);

  return (light + 0.05) / (dark + 0.05);
}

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

describe('counter geometry', () => {

  it('sits in the bottom left corner of the canvas', async () => {
    const { diagnostics, button, container } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());

    const box = button().getBoundingClientRect();
    const canvas = container.getBoundingClientRect();

    expect(Math.round(box.left - canvas.left)).toBe(16);
    expect(Math.round(canvas.bottom - box.bottom)).toBe(16);
    expect(box.right).toBeLessThan(canvas.left + canvas.width / 2);
  });

  it('is a target of at least 24 by 24 pixels (WCAG 2.5.8)', async () => {
    const { button } = await bootstrap();

    const box = button().getBoundingClientRect();

    expect(box.height).toBeGreaterThanOrEqual(24);
    expect(box.width).toBeGreaterThanOrEqual(24);
  });

  it('stays inside a narrow canvas', async () => {
    const { diagnostics, button, container, get } = await bootstrap();

    container.style.width = '160px';
    get('canvas').resized();

    diagnostics.set('sample-a', sketchFindings());

    const box = button().getBoundingClientRect();
    const canvas = container.getBoundingClientRect();

    expect(box.left).toBeGreaterThanOrEqual(canvas.left);
    expect(box.right).toBeLessThanOrEqual(canvas.right);
    expect(button().textContent).toBe('1 error, 2 warnings, 2 infos');
  });

  it('does not move when the canvas scrolls or zooms', async () => {
    const { button, get } = await bootstrap();

    const before = button().getBoundingClientRect();

    get('canvas').zoom(2);
    get('canvas').scroll({ dx: 120, dy: 80 });

    const after = button().getBoundingClientRect();

    expect(after.left).toBe(before.left);
    expect(after.top).toBe(before.top);
  });
});

describe('counter appearance', () => {

  it('shows icon and text, never colour alone', async () => {
    const { diagnostics, button, counter } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());

    const icon = button().querySelector('.bpd-icon--error');
    const box = icon.getBoundingClientRect();

    expect(box.width).toBe(16);
    expect(box.height).toBe(16);
    expect(icon.querySelectorAll('.bpd-icon__glyph').length).toBeGreaterThan(0);

    await expect.element(page.elementLocator(button())).toHaveTextContent('1 error, 2 warnings, 2 infos');

    // The border takes the colour of the most severe severity.
    expect(getComputedStyle(button()).borderTopColor)
      .toBe(getComputedStyle(icon.querySelector('.bpd-icon__shape')).fill);
    expect(counter().dataset.severity).toBe('error');
  });

  it('has a text contrast of at least 4.5 : 1 in both states', async () => {
    const { diagnostics, button } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());

    const on = getComputedStyle(button());

    expect(contrast(on.color, on.backgroundColor)).toBeGreaterThanOrEqual(4.5);

    button().click();

    const off = getComputedStyle(button());

    expect(contrast(off.color, off.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it('has a border contrast of at least 3 : 1 for every severity and without findings (WCAG 1.4.11)', async () => {
    const { diagnostics, button } = await bootstrap();

    const check = () => {
      const style = getComputedStyle(button());

      expect(contrast(style.borderTopColor, style.backgroundColor)).toBeGreaterThanOrEqual(3);
    };

    check();

    for (const severity of [ 'error', 'warning', 'info' ]) {
      diagnostics.set('sample-a', [ finding('a1', 'Task_1', severity) ]);

      check();
    }
  });

  it('shows the hidden state by the line style, not only by colour', async () => {
    const { button } = await bootstrap();

    expect(getComputedStyle(button()).borderTopStyle).toBe('solid');

    button().click();

    expect(getComputedStyle(button()).borderTopStyle).toBe('dashed');
  });

  it('has no motion', async () => {
    const { button } = await bootstrap();

    expect(getComputedStyle(button()).transitionDuration).toBe('0s');
    expect(getComputedStyle(button()).animationName).toBe('none');
  });
});

describe('counter input', () => {

  it('toggles the markers with a real click', async () => {
    const { diagnostics, button, markers } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());

    expect(markers()).toHaveLength(2);

    await userEvent.click(button());

    expect(markers()).toHaveLength(0);
    expect(button().getAttribute('aria-pressed')).toBe('false');

    await userEvent.click(button());

    expect(markers()).toHaveLength(2);
    expect(button().getAttribute('aria-pressed')).toBe('true');
  });

  it('is reached with Tab and toggles with Enter and Space', async () => {
    const { diagnostics, button, markers, container } = await bootstrap();

    diagnostics.set('sample-a', [ { ...finding('d1', null, 'warning'), scope: { type: 'diagram' } }, finding('a1', 'Task_1') ]);

    const before = document.createElement('button');

    before.textContent = 'Synthetic control before the canvas';
    container.before(before);

    try {
      before.focus();

      // The canvas of bpmn-js and the marker take tab stops of their own.
      for (let i = 0; i < 8 && document.activeElement !== button(); i++) {
        await userEvent.keyboard('{Tab}');
      }

      expect(document.activeElement).toBe(button());
      expect(button().tabIndex).toBe(0);

      await expect.element(page.elementLocator(button())).toHaveRole('button');
      await expect.element(page.elementLocator(button())).toHaveAccessibleName('1 error, 1 warning');
      await expect.element(page.elementLocator(button())).toHaveAccessibleDescription('Show or hide the markers');
      await expect.element(page.getByRole('button', { name: '1 error, 1 warning', pressed: true })).toBeVisible();

      // The focus ring is visible.
      expect(getComputedStyle(button()).outlineStyle).toBe('solid');
      expect(parseFloat(getComputedStyle(button()).outlineWidth)).toBeGreaterThanOrEqual(2);

      await userEvent.keyboard('{Enter}');

      expect(markers()).toHaveLength(0);
      expect(button().getAttribute('aria-pressed')).toBe('false');
      await expect.element(page.getByRole('button', { name: '1 error, 1 warning', pressed: false })).toBeVisible();

      await userEvent.keyboard(' ');

      expect(markers()).toHaveLength(1);
      expect(button().getAttribute('aria-pressed')).toBe('true');

      // The toggle never moves the focus.
      expect(document.activeElement).toBe(button());
    } finally {
      before.remove();
    }
  });

  it('follows the editor action', async () => {
    const { diagnostics, button, markers, get } = await bootstrap();

    diagnostics.set('sample-a', sketchFindings());

    get('editorActions').trigger(TOGGLE_MARKERS_ACTION);

    expect(markers()).toHaveLength(0);
    expect(button().getAttribute('aria-pressed')).toBe('false');
    expect(getComputedStyle(button()).borderTopStyle).toBe('dashed');
  });

  it('does not select or drag anything in the diagram', async () => {
    const { button, get } = await bootstrap();

    const viewbox = get('canvas').viewbox();

    await userEvent.click(button());

    expect(get('selection').get()).toEqual([]);
    expect(get('canvas').viewbox().x).toBe(viewbox.x);
    expect(get('canvas').viewbox().y).toBe(viewbox.y);
  });
});

describe('counter next to bpmn-js-bpmnlint', () => {

  it('does not cover the button of the plugin and keeps both toggles apart', async () => {
    const { diagnostics, button, markers, container, get } = await bootstrap({
      modules: [ CanvasModule, LintModule ],
      config: { linting: { active: true, bpmnlint: lintConfig } }
    });

    const lintButton = container.querySelector('.bjsl-button');

    diagnostics.set('sample-a', sketchFindings());

    expect(lintButton).not.toBeNull();
    expect(overlap(button().getBoundingClientRect(), lintButton.getBoundingClientRect())).toBe(false);

    // Both actions exist side by side.
    expect(get('editorActions').isRegistered('toggleLinting')).toBe(true);
    expect(get('editorActions').isRegistered(TOGGLE_MARKERS_ACTION)).toBe(true);

    await userEvent.click(button());

    // The counter hides the markers of this library only.
    expect(markers()).toHaveLength(0);
    expect(get('linting').isActive()).toBe(true);

    get('editorActions').trigger('toggleLinting');

    expect(get('linting').isActive()).toBe(false);
    expect(get(SERVICES.MARKERS).isVisible()).toBe(false);
    expect(button().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('counter in dmn-js', () => {

  it('counts and toggles in the DRD', async () => {
    const { get, container } = await bootstrapDmnModeler({
      modules: [ CanvasModule ],
      xml: simpleDmn,
      config: { drd: withCounter() }
    });

    get('bpmPlusDiagnostics').set('sample-a', [
      finding('a1', 'Decision_Table', 'warning'),
      finding('a2', 'Decision_Table', 'info')
    ]);

    const button = get(SERVICES.COUNTER).getElement().querySelector('button');

    expect(button.textContent).toBe('1 warning, 1 info');
    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(1);

    await userEvent.click(button);

    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(0);
    expect(button.getAttribute('aria-pressed')).toBe('false');

    get('editorActions').trigger(TOGGLE_MARKERS_ACTION);

    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(1);
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('loads in the decision table and adds no button there', async () => {
    const { openView, container } = await bootstrapDmnModeler({
      modules: { drd: [ CanvasModule ], decisionTable: [ CanvasModule ] },
      xml: simpleDmn,
      config: { drd: withCounter(), decisionTable: withCounter() }
    });

    expect(container.querySelectorAll('.bpd-counter')).toHaveLength(1);

    const table = await openView('decisionTable');

    table.get('bpmPlusDiagnostics').set('sample-a', [ finding('a1', 'Decision_Table') ]);

    expect(table.get(SERVICES.COUNTER).getElement()).toBeNull();
    expect(container.querySelector('.dmn-decision-table-container .bpd-counter')).toBeNull();
  });
});

// The screenshot for the comparison with sketch number 3.
//
//   VITE_BPD_SCREENSHOTS=1 npm run test:browser -- canvas-counter
//
// It writes docs/screenshots/canvas-counter.png and
// docs/screenshots/canvas-counter-off.png. A normal run skips it, so the
// working tree stays clean.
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

  it.runIf(import.meta.env.VITE_BPD_SCREENSHOTS)('shows sketch number 3', async () => {
    const { diagnostics, button, container, get } = await bootstrap({ xml: sketchBpmn });

    // The canvas is high enough for the palette to end above the counter.
    container.style.width = '800px';
    container.style.height = '480px';
    container.style.background = '#ffffff';

    get('canvas').resized();
    get('canvas').viewbox({ x: -110, y: -120, width: 800, height: 480 });

    // The counts of the sketch: one error, two warnings, two infos.
    diagnostics.set('bpmnlint', [
      finding('lint:Staging', 'Staging', 'error', { message: 'mt:Annotation requires a valid id' })
    ]);
    diagnostics.set('terminology-check', [
      finding('check:Staging', 'Staging', 'warning', { message: 'Code DEMO-042 is inactive' }),
      finding('check:Staging:display', 'Staging', 'warning', { message: 'Display text differs from the code system' }),
      finding('check:Histology', 'Histology', 'info', {
        message: 'Code system version 2025 not available, using 2024'
      }),
      finding('check:End', 'End', 'info', { message: 'Synthetic hint for the end event' })
    ]);

    expect(button().textContent).toBe('1 error, 2 warnings, 2 infos');

    await page.screenshot({
      element: container,
      path: '../../docs/screenshots/canvas-counter.png'
    });

    button().focus();
    await userEvent.keyboard('{Enter}');

    expect(button().getAttribute('aria-pressed')).toBe('false');

    await page.screenshot({
      element: container,
      path: '../../docs/screenshots/canvas-counter-off.png'
    });
  });
});
