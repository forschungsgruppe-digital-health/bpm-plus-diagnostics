// The corner of the canvas markers (issue #83).
//
// bpmn-extension-medical-terminology draws a round badge of 24 pixels on the top
// right corner of a shape. These tests put such a badge there and prove that a
// host can keep the marker and the badge apart. They also prove what
// docs/canvas-markers.md says about the four corners.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import LintModule from 'bpmn-js-bpmnlint';

import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';
import '../../src/canvas/canvas.css';

import CanvasModule from '../../src/canvas/index.js';
import { SERVICES } from '../../src/core/index.js';

import { lintResolver } from '../fixtures/bpmnlint.js';
import { collapsedSubprocessBpmn } from '../fixtures/index.js';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

const CORNERS = [ 'top-right', 'top-left', 'bottom-right', 'bottom-left' ];

// A real pointer can only reach what lies inside the page.
beforeAll(async () => {
  await page.viewport(1280, 800);
});

beforeEach(() => {
  window.scrollTo(0, 0);
});

const finding = (key, elementId, extra = {}) => ({
  key,
  severity: 'error',
  scope: { type: 'element', elementId },
  message: `Synthetic finding ${key}.`,
  ...extra
});

const boxOf = (node) => node.getBoundingClientRect();

const centre = (node) => {
  const box = boxOf(node);

  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

function overlap(a, b) {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);

  return width > 0.5 && height > 0.5;
}

// The node that a pointer hits in the middle of another node.
const hitAt = (node) => {
  const { x, y } = centre(node);

  return document.elementFromPoint(x, y);
};

const isVisible = (node) => boxOf(node).width > 0 && getComputedStyle(node).visibility !== 'hidden';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function waitFor(check, timeout = 2000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

async function bootstrap(corner, { modules = [], config = {}, options = {}, xml = simpleBpmn } = {}) {

  // The option comes out of a JSON file, like in a host.
  const file = JSON.parse(JSON.stringify({ ...options, markers: corner ? { corner } : {} }));

  const result = await bootstrapBpmnModeler({
    modules: [ CanvasModule, ...modules ],
    xml,
    config: { ...config, bpmPlusDiagnostics: file }
  });

  const { get } = result;

  const markerOf = (elementId) => get(SERVICES.MARKERS).getMarker(elementId);

  return {
    ...result,
    markerOf,
    buttonOf: (elementId) => markerOf(elementId).querySelector('button'),
    listOf: (elementId) => markerOf(elementId).querySelector('.bpd-marker__list'),
    shapeOf: (elementId) => boxOf(get('elementRegistry').getGraphics(elementId).querySelector('.djs-visual > *')),
    diagnostics: get('bpmPlusDiagnostics')
  };
}

const cornerOf = (box, corner) => ({
  x: corner.endsWith('right') ? box.right : box.left,
  y: corner.startsWith('bottom') ? box.bottom : box.top
});

function expectAt(node, point) {
  const { x, y } = centre(node);

  expect(Math.abs(x - point.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(y - point.y)).toBeLessThanOrEqual(2);
}

describe('the corner of a shape', () => {

  it.each(CORNERS)('carries the marker at %s', async (corner) => {
    const { diagnostics, markerOf, shapeOf } = await bootstrap(corner);

    diagnostics.set('sample-a', [ finding('a1', 'Task_1'), finding('a2', 'StartEvent_1') ]);

    expectAt(markerOf('Task_1'), cornerOf(shapeOf('Task_1'), corner));
    expectAt(markerOf('StartEvent_1'), cornerOf(shapeOf('StartEvent_1'), corner));
  });

  it('is the top right one without the option', async () => {
    const { diagnostics, markerOf, shapeOf } = await bootstrap();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    expectAt(markerOf('Task_1'), cornerOf(shapeOf('Task_1'), 'top-right'));
  });

  it.each(CORNERS)('keeps the marker at %s when the shape moves and changes its size', async (corner) => {
    const { diagnostics, markerOf, shapeOf, get } = await bootstrap(corner);

    diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    const task = get('elementRegistry').get('Task_1');

    get('modeling').moveElements([ task ], { x: 30, y: 50 });
    get('modeling').resizeShape(task, { x: task.x - 20, y: task.y, width: 180, height: 120 });

    expectAt(markerOf('Task_1'), cornerOf(shapeOf('Task_1'), corner));
  });

  it.each(CORNERS)('leaves a connection alone (%s)', async (corner) => {
    const { diagnostics, markerOf, buttonOf, listOf, get } = await bootstrap(corner);

    diagnostics.set('sample-a', [ finding('a1', 'Flow_1') ]);

    const { x, y, scale } = get('canvas').viewbox();
    const origin = boxOf(get('canvas').getContainer());

    // Flow_1 runs from (188, 120) to (240, 120).
    expectAt(markerOf('Flow_1'), { x: origin.left + (214 - x) * scale, y: origin.top + (120 - y) * scale });

    // The list keeps its side too.
    get('canvas').scroll({ dx: 0, dy: 200 });
    buttonOf('Flow_1').focus();

    expect(boxOf(listOf('Flow_1')).bottom).toBeCloseTo(boxOf(markerOf('Flow_1')).top, 0);
  });
});

describe('next to a badge on the top right corner', () => {

  // An overlay of another extension. It takes clicks.
  function addOverlayBadge({ get }, elementId) {
    const badge = document.createElement('button');

    badge.className = 'sample-badge';
    badge.textContent = 'MT';
    badge.style.cssText = 'width:24px;height:24px;padding:0;border:1px solid #333;border-radius:50%;background:#fff';

    get('overlays').add(elementId, 'sample-badge', { position: { top: -12, right: 12 }, html: badge });

    return badge;
  }

  // What bpmn-extension-medical-terminology does: SVG inside of the graphics.
  function addSvgBadge({ get }, elementId) {
    const element = get('elementRegistry').get(elementId);
    const badge = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    badge.setAttribute('transform', `translate(${element.width}, 0)`);
    badge.innerHTML = '<circle r="12" fill="#fff" stroke="#333" stroke-width="1.5"></circle>';

    get('elementRegistry').getGraphics(elementId).append(badge);

    return badge;
  }

  it.each([ [ 'an overlay', addOverlayBadge ], [ 'a drawn badge', addSvgBadge ] ])(
    'the marker covers %s without the option',
    async (name, addBadge) => {
      const host = await bootstrap();
      const badge = addBadge(host, 'Task_1');

      host.diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

      expect(overlap(boxOf(host.markerOf('Task_1')), boxOf(badge))).toBe(true);
      expect(host.markerOf('Task_1').contains(hitAt(badge))).toBe(true);
    }
  );

  it.each(CORNERS.filter((corner) => corner !== 'top-right'))(
    'both are visible and usable with the marker at %s',
    async (corner) => {
      const host = await bootstrap(corner);
      const { diagnostics, markerOf, buttonOf, listOf, container, get } = host;

      get('canvas').scroll({ dx: 0, dy: 150 });

      const badge = addOverlayBadge(host, 'Task_1');

      diagnostics.set('sample-a', [ finding('a1', 'Task_1'), finding('a2', 'Task_1'), finding('a3', 'Task_1') ]);

      const clicks = [];

      badge.addEventListener('click', () => clicks.push('badge'));

      expect(overlap(boxOf(markerOf('Task_1')), boxOf(badge))).toBe(false);
      expect(badge.contains(hitAt(badge))).toBe(true);
      expect(buttonOf('Task_1').contains(hitAt(buttonOf('Task_1')))).toBe(true);

      await userEvent.click(badge);

      expect(clicks).toEqual([ 'badge' ]);
      expect(isVisible(listOf('Task_1'))).toBe(false);

      await userEvent.click(buttonOf('Task_1'));
      await userEvent.hover(container, { position: { x: 5, y: 5 } });

      // The focus keeps the list open. The list covers neither the badge nor the
      // shape, so both stay usable.
      const shape = boxOf(get('elementRegistry').getGraphics('Task_1').querySelector('.djs-visual > rect'));

      expect(isVisible(listOf('Task_1'))).toBe(true);
      expect(overlap(boxOf(listOf('Task_1')), boxOf(badge))).toBe(false);
      expect(overlap(boxOf(listOf('Task_1')), shape)).toBe(false);
      expect(badge.contains(hitAt(badge))).toBe(true);

      await userEvent.click(badge);

      expect(clicks).toEqual([ 'badge', 'badge' ]);
    }
  );

  it('both stay apart on small shapes and when the user zooms out, at bottom-left', async () => {
    const host = await bootstrap('bottom-left');
    const { diagnostics, markerOf, get } = host;

    // An event is the smallest shape of BPMN. A drawn badge shrinks with it, the
    // marker keeps its 24 pixels.
    const badges = [ 'Task_1', 'StartEvent_1' ].map((elementId) => [ elementId, addSvgBadge(host, elementId) ]);

    diagnostics.set('sample-a', badges.map(([ elementId ]) => finding(elementId, elementId)));

    for (const zoom of [ 2, 1, 0.5, 0.2 ]) {
      get('canvas').zoom(zoom);

      for (const [ elementId, badge ] of badges) {
        expect(overlap(boxOf(markerOf(elementId)), boxOf(badge)), `${elementId} at zoom ${zoom}`).toBe(false);
      }
    }
  });

  it('both meet on a small shape when the user zooms out, at top-left', async () => {
    const host = await bootstrap('top-left');
    const badge = addSvgBadge(host, 'StartEvent_1');

    host.diagnostics.set('sample-a', [ finding('a1', 'StartEvent_1') ]);

    expect(overlap(boxOf(host.markerOf('StartEvent_1')), boxOf(badge))).toBe(false);

    host.get('canvas').zoom(0.5);

    expect(overlap(boxOf(host.markerOf('StartEvent_1')), boxOf(badge))).toBe(true);
  });
});

describe('the list of a marker on a corner', () => {

  const LONG = 'Synthetic finding with a long text that makes the list as wide as it can get.';

  // With the gap 0 the shape touches the edges of the canvas, like after
  // `zoom('fit-viewport')` of a large diagram. The canvas then cuts the marker.
  it.each(CORNERS)('stays inside of the canvas with the marker at %s', async (corner) => {
    const { diagnostics, buttonOf, listOf, shapeOf, get } = await bootstrap(corner);

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', { message: LONG }), finding('a2', 'Task_1') ]);

    const task = get('elementRegistry').get('Task_1');
    const canvas = boxOf(get('canvas').getContainer());
    const { outer } = get('canvas').viewbox();

    for (const zoom of [ 1, 0.5, 1.5 ]) {
      for (const edge of CORNERS) {
        for (const gap of [ 0, 20 ]) {
          const width = outer.width / zoom;
          const height = outer.height / zoom;

          get('canvas').viewbox({
            x: edge.endsWith('left') ? task.x - gap : task.x + task.width - width + gap,
            y: edge.startsWith('top') ? task.y - gap : task.y + task.height - height + gap,
            width,
            height
          });

          // The shape really lies at the edge.
          const place = cornerOf(shapeOf('Task_1'), edge);
          const target = cornerOf(canvas, edge);

          expect(Math.abs(place.x - target.x)).toBeLessThanOrEqual(gap * zoom + 3);
          expect(Math.abs(place.y - target.y)).toBeLessThanOrEqual(gap * zoom + 3);

          buttonOf('Task_1').focus({ preventScroll: true });

          const box = boxOf(listOf('Task_1'));
          const where = `shape at the ${edge} of the canvas, gap ${gap}, zoom ${zoom}`;

          expect(box.width, where).toBeGreaterThan(200);
          expect(box.left, where).toBeGreaterThanOrEqual(canvas.left - 0.5);
          expect(box.right, where).toBeLessThanOrEqual(canvas.right + 0.5);
          expect(box.top, where).toBeGreaterThanOrEqual(canvas.top - 0.5);
          expect(box.bottom, where).toBeLessThanOrEqual(canvas.bottom + 0.5);

          buttonOf('Task_1').blur();
        }
      }
    }
  });

  it('keeps the start of a list that is wider than the canvas', async () => {
    const { diagnostics, buttonOf, listOf, container, get } = await bootstrap('bottom-left');

    container.style.width = '280px';
    get('canvas').resized();

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', { message: LONG }) ]);

    const task = get('elementRegistry').get('Task_1');

    // The marker lies 100 pixels from the left edge. Only the end of the list is cut.
    get('canvas').viewbox({ x: task.x - 100, y: task.y - 50, width: 280, height: 600 });

    buttonOf('Task_1').focus({ preventScroll: true });

    const box = boxOf(listOf('Task_1'));

    expect(box.width).toBeGreaterThan(280);
    expect(box.left).toBeCloseTo(boxOf(get('canvas').getContainer()).left, 0);
  });

  // The counter and the button of bpmn-js-bpmnlint sit at the lower edge of the
  // canvas. A list that opens below a marker can reach them.
  it.each([
    [ 'the counter', '.bpd-counter', { displays: { counter: true } }, {} ],
    [ 'the button of bpmn-js-bpmnlint', '.bjsl-button', {}, { modules: [ LintModule ] } ]
  ])('opens in front of %s', async (name, selector, options, extra) => {
    const { diagnostics, buttonOf, listOf, container, get } = await bootstrap('bottom-left', { ...extra, options });

    diagnostics.set('sample-a', [ finding('a1', 'Task_1', { message: LONG }), finding('a2', 'Task_1') ]);

    const task = get('elementRegistry').get('Task_1');
    const { outer } = get('canvas').viewbox();
    const node = container.querySelector(selector);
    const offset = boxOf(node).left - boxOf(container).left;

    buttonOf('Task_1').focus({ preventScroll: true });

    const { height } = boxOf(listOf('Task_1'));

    buttonOf('Task_1').blur();

    // The list ends 10 pixels above the lower edge of the canvas.
    get('canvas').viewbox({
      x: task.x - offset - 12,
      y: task.y + task.height + 12 + height + 10 - outer.height,
      width: outer.width,
      height: outer.height
    });

    const a = boxOf(node);
    const hit = () => document.elementFromPoint(
      Math.max(a.left, offset + boxOf(container).left) + 10,
      a.top + 5
    );

    expect(node.contains(hit())).toBe(true);

    buttonOf('Task_1').focus({ preventScroll: true });

    expect(overlap(boxOf(listOf('Task_1')), a)).toBe(true);
    expect(listOf('Task_1').contains(hit())).toBe(true);

    // The button is back as soon as the list is closed.
    buttonOf('Task_1').blur();

    expect(node.contains(hit())).toBe(true);
  });

  it('lets the pointer move onto a list that opens below the marker', async () => {
    const { diagnostics, markerOf, buttonOf, listOf, container } = await bootstrap('bottom-left');

    diagnostics.set('sample-a', [ finding('a1', 'Task_1'), finding('a2', 'Task_1') ]);

    await userEvent.hover(buttonOf('Task_1'));

    const list = listOf('Task_1');

    // The list starts right below the marker. There is no gap to cross.
    expect(isVisible(list)).toBe(true);
    expect(boxOf(list).top).toBeCloseTo(boxOf(markerOf('Task_1')).bottom, 0);

    await userEvent.hover(list.querySelector('li:last-child'));

    expect(isVisible(list)).toBe(true);

    await userEvent.hover(container, { position: { x: 5, y: 5 } });

    await waitFor(() => !isVisible(list));
  });
});

// The table "Which corner is free" of docs/canvas-markers.md.
describe('what else sits on the corners', () => {

  async function select(host, elementId) {
    host.get('selection').select(host.get('elementRegistry').get(elementId));

    // The context pad is placed in the next frame.
    await waitFor(() => host.container.querySelector('.djs-context-pad.open .entry'));
    await nextFrame();
  }

  const touches = (host, elementId, selector) => {
    const nodes = [ ...host.container.querySelectorAll(selector) ];

    expect(nodes.length, selector).toBeGreaterThan(0);

    return nodes.some((node) => overlap(boxOf(host.markerOf(elementId)), boxOf(node)));
  };

  it('bpmn-js-bpmnlint takes the top left one', async () => {
    const taken = {};

    for (const corner of CORNERS) {
      const host = await bootstrap(corner, {
        modules: [ LintModule ],
        config: {
          linting: { active: true, bpmnlint: { config: { rules: { 'bpd-unchecked': 'error' } }, resolver: lintResolver } }
        }
      });

      const icon = '.djs-overlays[data-container-id="Task_1"] .bjsl-icon';

      host.get('linting').update();

      await waitFor(() => host.container.querySelector(icon));

      host.diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

      taken[corner] = touches(host, 'Task_1', icon);

      host.destroy();
    }

    expect(taken).toEqual({ 'top-right': false, 'top-left': true, 'bottom-right': false, 'bottom-left': false });
  });

  it('the drill-down button of a collapsed sub-process takes the bottom right one', async () => {
    const taken = {};

    for (const corner of CORNERS) {
      const host = await bootstrap(corner, { xml: collapsedSubprocessBpmn });

      host.diagnostics.set('sample-a', [ finding('a1', 'SubProcess_1') ]);

      taken[corner] = touches(host, 'SubProcess_1', '.djs-overlays[data-container-id="SubProcess_1"] .bjs-drilldown');

      host.destroy();
    }

    expect(taken).toEqual({ 'top-right': false, 'top-left': false, 'bottom-right': true, 'bottom-left': false });
  });

  it('the label below an event reaches the bottom ones', async () => {
    const taken = {};

    for (const corner of CORNERS) {
      const host = await bootstrap(corner);
      const label = host.get('elementRegistry').getGraphics('StartEvent_1_label').querySelector('text');

      host.diagnostics.set('sample-a', [ finding('a1', 'StartEvent_1') ]);

      taken[corner] = overlap(boxOf(host.markerOf('StartEvent_1')), boxOf(label));

      host.destroy();
    }

    expect(taken).toEqual({ 'top-right': false, 'top-left': false, 'bottom-right': true, 'bottom-left': true });
  });

  it('the context pad reaches the right ones when the user zooms out', async () => {
    const taken = {};

    for (const corner of CORNERS) {
      const host = await bootstrap(corner);

      host.diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

      taken[corner] = [];

      for (const zoom of [ 1, 0.5 ]) {
        host.get('canvas').zoom(zoom);

        await select(host, 'Task_1');

        taken[corner].push(touches(host, 'Task_1', '.djs-context-pad.open .entry'));
      }

      host.destroy();
    }

    expect(taken).toEqual({
      'top-right': [ false, true ],
      'top-left': [ false, false ],
      'bottom-right': [ false, true ],
      'bottom-left': [ false, false ]
    });
  });

  it.each(CORNERS)('the resize handle at %s stays usable', async (corner) => {
    const host = await bootstrap(corner, {
      xml: simpleBpmn.replace(/<bpmn:task /g, '<bpmn:subProcess ').replace(/<\/bpmn:task>/g, '</bpmn:subProcess>')
        .replace('bpmnElement="Task_1"', 'bpmnElement="Task_1" isExpanded="true"')
    });

    host.diagnostics.set('sample-a', [ finding('a1', 'Task_1') ]);

    await select(host, 'Task_1');

    const direction = { 'top-right': 'ne', 'top-left': 'nw', 'bottom-right': 'se', 'bottom-left': 'sw' }[corner];
    const handle = host.container.querySelector(`.djs-resizer-${direction} .djs-resizer-hit`);
    const box = boxOf(handle);

    // The marker covers a part of the handle on every corner. The outer edge of
    // the handle stays free.
    expect(overlap(boxOf(host.markerOf('Task_1')), box)).toBe(true);

    const x = corner.endsWith('right') ? box.right - 2 : box.left + 2;
    const y = corner.startsWith('bottom') ? box.bottom - 2 : box.top + 2;

    expect(document.elementFromPoint(x, y)).toBe(handle);
  });
});

describe('the DRD of dmn-js', () => {

  it.each(CORNERS)('takes the option (%s)', async (corner) => {
    const { get, container } = await bootstrapDmnModeler({
      modules: [ CanvasModule ],
      xml: simpleDmn,
      config: { common: { bpmPlusDiagnostics: { markers: { corner } } } }
    });

    get('bpmPlusDiagnostics').set('sample-a', [ finding('a1', 'Decision_Table') ]);

    const marker = get(SERVICES.MARKERS).getMarker('Decision_Table');
    const shape = boxOf(get('elementRegistry').getGraphics('Decision_Table').querySelector('.djs-visual > rect'));

    expectAt(marker, cornerOf(shape, corner));

    // dmn-js puts the button that opens the table on the top left corner.
    const drillDown = [ ...container.querySelectorAll('.djs-overlays[data-container-id="Decision_Table"] .djs-overlay') ]
      .find((node) => !node.contains(marker));

    expect(overlap(boxOf(marker), boxOf(drillDown))).toBe(corner === 'top-left');

    marker.querySelector('button').focus();

    expect(isVisible(marker.querySelector('.bpd-marker__list'))).toBe(true);
  });
});
