// A row of the findings list next to the palette (issue #93) and to the import
// toast.
//
// The palette covers the left edge of the canvas. With two columns it is wider
// than the distance to the edge that diagram-js keeps. The import toast covers
// the lower right corner. These tests need layout.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'dmn-js/dist/assets/dmn-js-shared.css';
import 'dmn-js/dist/assets/dmn-js-drd.css';
import '../../src/canvas/canvas.css';
import '../../src/findings-list/findings-list.css';
import '../../src/host/host.css';

import CanvasModule from '../../src/canvas/index.js';
import { SERVICES } from '../../src/core/index.js';
import FindingsListModule from '../../src/findings-list/index.js';
import { createImportToast } from '../../src/host/index.js';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  createContainer,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

const CORNERS = [ 'top-right', 'top-left', 'bottom-right', 'bottom-left' ];

// The palette of bpmn-js has one column in the high canvas and two in the low one.
const LOW = { width: 900, height: 600 };
const HIGH = { width: 900, height: 850 };

// The distance to the edge that diagram-js keeps by default.
const DEFAULT_DISTANCE = 100;

beforeAll(async () => {
  await page.viewport(1280, 900);
});

beforeEach(() => {
  window.scrollTo(0, 0);
});

const boxOf = (node) => node.getBoundingClientRect();

/**
 * Tell which part of a node a pointer can reach.
 *
 * @param {Element} node
 *
 * @return {number} from 0 to 1
 */
function reachable(node) {
  const { left, top, width, height } = boxOf(node);

  // The button is round. The corners of its box belong to the canvas.
  const steps = [ 0.2, 0.35, 0.5, 0.65, 0.8 ];

  const hits = steps.flatMap((x) => steps.map((y) => (
    node.contains(document.elementFromPoint(left + width * x, top + height * y))
  )));

  return hits.filter(Boolean).length / hits.length;
}

function setup({ get }, elementIds) {
  const host = document.createElement('div');

  host.style.height = '40px';

  get(SERVICES.FINDINGS_LIST).mount(host);

  get('bpmPlusDiagnostics').set('synthetic', elementIds.map((elementId) => ({
    key: elementId,
    severity: 'error',
    scope: { type: 'element', elementId },
    message: `Synthetic finding at ${elementId}.`
  })));

  const canvas = get('canvas');
  const elementRegistry = get('elementRegistry');
  const container = canvas.getContainer();

  // The distances of a shape to the edges of the canvas, in pixels on the screen.
  function distances(elementId) {
    const { x, y, width, height } = elementRegistry.get(elementId);
    const { scale, ...view } = canvas.viewbox();

    return {
      left: (x - view.x) * scale,
      top: (y - view.y) * scale,
      right: (view.x + view.width - x - width) * scale,
      bottom: (view.y + view.height - y - height) * scale
    };
  }

  return {
    canvas,
    distances,
    palette: () => container.querySelector('.djs-palette'),
    marker: (elementId) => get(SERVICES.MARKERS).getMarker(elementId).querySelector('button'),
    activate: (elementId) => host.querySelector(`tr[data-finding-key="${elementId}"] button`).click(),
    graphics: (elementId) => elementRegistry.getGraphics(elementId),

    // Move the diagram until the shape is out of view on one side.
    hide(elementId, side) {
      const { x, y, width, height } = elementRegistry.get(elementId);
      const view = canvas.viewbox();

      canvas.viewbox({
        x: { left: x + width + 50, right: x - view.width - 50 }[side] ?? x - view.width / 2,
        y: { top: y + height + 50, bottom: y - view.height - 50 }[side] ?? y - view.height / 2,
        width: view.width,
        height: view.height
      });

      expect(distances(elementId)[side]).toBeLessThan(0);
    }
  };
}

async function bootstrap({ size = LOW, corner = 'bottom-left', modules = [] } = {}) {
  const editor = await bootstrapBpmnModeler({
    modules: [ CanvasModule, FindingsListModule, ...modules ],
    xml: simpleBpmn,
    config: { container: createContainer(size), bpmPlusDiagnostics: { markers: { corner } } }
  });

  return setup(editor, [ 'Task_1', 'StartEvent_1' ]);
}

describe('a palette with two columns', () => {

  it.each(CORNERS)('leaves the marker at %s free after a click on a row', async (corner) => {
    const { palette, marker, activate, hide } = await bootstrap({ corner });

    expect(boxOf(palette()).width).toBeGreaterThan(90);

    hide('Task_1', 'left');
    activate('Task_1');

    expect(reachable(marker('Task_1'))).toBe(1);
    expect(boxOf(marker('Task_1')).left).toBeGreaterThan(boxOf(palette()).right);
  });

  it.each([ 0.5, 1, 2 ])('leaves the marker and the shape free at the zoom %s', async (zoom) => {
    const { canvas, palette, marker, activate, hide, graphics } = await bootstrap();

    canvas.zoom(zoom);

    hide('Task_1', 'left');
    activate('Task_1');

    expect(reachable(marker('Task_1'))).toBe(1);
    expect(boxOf(graphics('Task_1').querySelector('.djs-visual > rect')).left).toBeGreaterThan(boxOf(palette()).right);
  });

  it('leaves the label below an event free', async () => {
    const { palette, activate, hide, graphics } = await bootstrap();

    hide('StartEvent_1', 'left');
    activate('StartEvent_1');

    expect(boxOf(graphics('StartEvent_1_label').querySelector('text')).left).toBeGreaterThan(boxOf(palette()).right);
  });

  it('brings out a shape that lies partly behind it', async () => {
    const { canvas, palette, marker, activate, distances } = await bootstrap();

    // The shape starts behind the palette. Its end is in view.
    canvas.scroll({ dx: 95 - distances('Task_1').left, dy: 0 });

    expect(distances('Task_1').left).toBeCloseTo(95, 0);
    expect(reachable(marker('Task_1'))).toBeLessThan(1);

    activate('Task_1');

    expect(reachable(marker('Task_1'))).toBe(1);
    expect(boxOf(palette()).right).toBeLessThan(boxOf(marker('Task_1')).left);
  });

  it.each([ 'right', 'top', 'bottom' ])('keeps the usual distance to the other edges (%s)', async (side) => {
    const { activate, hide, distances } = await bootstrap();

    hide('Task_1', side);
    activate('Task_1');

    expect(distances('Task_1')[side]).toBeCloseTo(DEFAULT_DISTANCE, 0);
  });
});

describe('every other palette keeps the usual distance', () => {

  function expectDefault({ canvas, activate, hide, distances }) {
    const scrollToElement = vi.spyOn(canvas, 'scrollToElement');

    hide('Task_1', 'left');
    activate('Task_1');

    // No padding is given. diagram-js uses its default.
    expect(scrollToElement.mock.calls.map((args) => args.length)).toEqual([ 1 ]);
    expect(distances('Task_1').left).toBeCloseTo(DEFAULT_DISTANCE, 0);
  }

  it('one column', async () => {
    const host = await bootstrap({ size: HIGH });

    expect(boxOf(host.palette()).width).toBeLessThan(50);

    expectDefault(host);

    expect(reachable(host.marker('Task_1'))).toBe(1);
  });

  it('no palette', async () => {
    const host = await bootstrap({ modules: [ { paletteProvider: [ 'value', {} ] } ] });

    expect(host.palette()).toBeNull();

    expectDefault(host);
  });

  it('a palette that the host hides', async () => {
    const host = await bootstrap();

    host.palette().style.display = 'none';

    expectDefault(host);
  });

  it('a palette that the host puts at the right edge', async () => {
    const host = await bootstrap();

    Object.assign(host.palette().style, { left: 'auto', right: '20px' });

    expectDefault(host);
  });

  it('a palette that the host lays along the upper edge', async () => {
    const host = await bootstrap();

    host.palette().style.width = '400px';

    expect(boxOf(host.palette()).height).toBeLessThan(200);

    expectDefault(host);
  });
});

describe('the DRD of dmn-js', () => {

  it.each([
    [ 'two columns', 300 ],
    [ 'one column', 800 ]
  ])('leaves the marker free next to a palette with %s', async (name, height) => {
    const editor = await bootstrapDmnModeler({
      modules: [ CanvasModule, FindingsListModule ],
      xml: simpleDmn,
      config: {
        container: createContainer({ width: 900, height }),
        common: { bpmPlusDiagnostics: { markers: { corner: 'bottom-left' } } }
      }
    });

    const { palette, marker, activate, hide, distances } = setup(editor, [ 'Decision_Table' ]);

    expect(boxOf(palette()).width > 90).toBe(name === 'two columns');

    hide('Decision_Table', 'left');
    activate('Decision_Table');

    expect(reachable(marker('Decision_Table'))).toBe(1);

    if (name === 'one column') {
      expect(distances('Decision_Table').left).toBeCloseTo(DEFAULT_DISTANCE, 0);
    }
  });
});

describe('the import toast', () => {

  // The canvas of a window that is about 660 pixels high.
  const FLAT = { width: 880, height: 290 };

  // Show the toast the way a host does. Its element is no child of the canvas.
  function showToast(host) {
    const container = host.canvas.getContainer().closest('.bpd-test-container');

    container.style.position = 'relative';

    const toast = createImportToast({ container });

    toast.show({
      message: 'Import finished with 1 warning',
      detail: 'synthetic warning\nline: 5\ncolumn: 6\nnested error: synthetic',
      warningCount: 1
    });

    // Higher than a shape with its markers.
    expect(boxOf(toast.element).height).toBeGreaterThan(100);

    return toast;
  }

  const shapeOf = (host, elementId) => host.graphics(elementId).querySelector('.djs-visual > rect');

  // Scroll until the shape lies behind the toast.
  function moveBehind(host, toast, elementId) {
    const cover = boxOf(toast.element);
    const shape = boxOf(shapeOf(host, elementId));

    host.canvas.scroll({
      dx: cover.left + 20 - shape.left,
      dy: cover.top + cover.height / 2 - shape.top - shape.height / 2
    });
  }

  function overlaps(a, b) {
    return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  }

  function expectFree(host, toast, elementId) {
    expect(overlaps(boxOf(shapeOf(host, elementId)), boxOf(toast.element))).toBe(false);
    expect(reachable(host.marker(elementId))).toBe(1);
  }

  it.each(CORNERS)('does not cover the element nor its marker at %s after a click on a row', async (corner) => {
    const host = await bootstrap({ size: FLAT, corner });
    const toast = showToast(host);

    moveBehind(host, toast, 'Task_1');

    expect(reachable(host.marker('Task_1'))).toBeLessThan(1);

    host.activate('Task_1');

    expectFree(host, toast, 'Task_1');

    // The element does not get behind the palette instead.
    expect(boxOf(host.palette()).right).toBeLessThan(boxOf(host.marker('Task_1')).left);
  });

  it.each([ 0.5, 2 ])('does not cover the element at the zoom %s', async (zoom) => {
    const host = await bootstrap({ size: LOW });
    const toast = showToast(host);

    host.canvas.zoom(zoom);

    moveBehind(host, toast, 'Task_1');
    host.activate('Task_1');

    expectFree(host, toast, 'Task_1');
  });

  it('leaves the context pad of the element free', async () => {
    const host = await bootstrap({ size: FLAT });
    const toast = showToast(host);

    moveBehind(host, toast, 'Task_1');
    host.activate('Task_1');

    const pad = document.querySelector('.djs-context-pad');

    // The editor puts it at the element in the next frame.
    await expect.poll(() => boxOf(pad).left).toBeGreaterThan(boxOf(shapeOf(host, 'Task_1')).right);

    expect(overlaps(boxOf(pad), boxOf(toast.element))).toBe(false);
  });

  it('brings out an element that comes back from below', async () => {
    const host = await bootstrap({ size: FLAT });
    const toast = showToast(host);

    moveBehind(host, toast, 'Task_1');
    host.canvas.scroll({ dx: 0, dy: 400 });

    host.activate('Task_1');

    expectFree(host, toast, 'Task_1');
  });

  it('moves the element above the toast, if the canvas is high enough', async () => {
    const host = await bootstrap({ size: LOW });
    const toast = showToast(host);

    moveBehind(host, toast, 'Task_1');

    const { left } = host.distances('Task_1');

    host.activate('Task_1');

    expectFree(host, toast, 'Task_1');

    // It does not move to the side.
    expect(host.distances('Task_1').left).toBeCloseTo(left, 0);
  });

  it('uses the upper left corner, if the canvas is too small for both', async () => {
    const host = await bootstrap({ size: { width: 460, height: 350 } });

    moveBehind(host, showToast(host), 'Task_1');
    host.activate('Task_1');

    expect(host.distances('Task_1').top).toBeCloseTo(DEFAULT_DISTANCE, 0);
    expect(boxOf(host.palette()).right).toBeLessThan(boxOf(shapeOf(host, 'Task_1')).left);
  });

  it('moves the canvas once and not again on the next click', async () => {
    const host = await bootstrap({ size: FLAT });

    moveBehind(host, showToast(host), 'Task_1');
    host.activate('Task_1');

    const view = host.canvas.viewbox();

    host.activate('Task_1');

    expect(host.canvas.viewbox()).toMatchObject({ x: view.x, y: view.y });
  });

  it('does not move an element that it leaves free', async () => {
    const host = await bootstrap({ size: LOW });
    const toast = showToast(host);

    // Above the toast, with the usual distance to the edges.
    const { left, top } = host.distances('Task_1');

    host.canvas.scroll({ dx: 600 - left, dy: 150 - top });

    const before = host.canvas.viewbox();

    host.activate('Task_1');

    expect(host.canvas.viewbox()).toMatchObject({ x: before.x, y: before.y });
    expectFree(host, toast, 'Task_1');
  });

  it('takes no room once it is closed', async () => {
    const host = await bootstrap({ size: FLAT });
    const toast = showToast(host);

    toast.close();

    host.hide('Task_1', 'right');
    host.activate('Task_1');

    expect(host.distances('Task_1').right).toBeCloseTo(DEFAULT_DISTANCE, 0);
  });

  it('keeps an element of the DRD of dmn-js free', async () => {
    const editor = await bootstrapDmnModeler({
      modules: [ CanvasModule, FindingsListModule ],
      xml: simpleDmn,
      config: { container: createContainer(FLAT) }
    });

    const host = setup(editor, [ 'Decision_Table' ]);
    const toast = showToast(host);

    moveBehind(host, toast, 'Decision_Table');

    expect(reachable(host.marker('Decision_Table'))).toBeLessThan(1);

    host.activate('Decision_Table');

    expectFree(host, toast, 'Decision_Table');
  });
});
