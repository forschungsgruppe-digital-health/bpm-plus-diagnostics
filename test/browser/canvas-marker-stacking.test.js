// What lies on top of what while the list of a marker is open (issue #92).
//
// diagram-js moves the box of all overlays with a transform. So the box has a
// stacking order of its own, and a z-index inside of it never reaches the context
// pad. These tests ask the browser with `elementFromPoint` which node is on top.
// They run in a real BPMN editor and in the DRD of dmn-js.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import LintModule from 'bpmn-js-bpmnlint';

import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';
import 'dmn-js/dist/assets/diagram-js.css';
import 'dmn-js/dist/assets/dmn-js-shared.css';
import 'dmn-js/dist/assets/dmn-js-drd.css';
import '../../src/canvas/canvas.css';

import CanvasModule from '../../src/canvas/index.js';
import { SERVICES } from '../../src/core/index.js';

import { lintResolver } from '../fixtures/bpmnlint.js';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

const CORNERS = [ 'top-right', 'top-left', 'bottom-right', 'bottom-left' ];

const LONG = 'Synthetic finding with a long text that makes the list as wide as it can get.';

// The space between the shape and the edge of the canvas that is too small for the list.
const NARROW = 40;

const EDITORS = [
  {
    name: 'bpmn-js',
    elementId: 'Task_1',
    neighbourId: 'EndEvent_1',
    replaceMenu: 'bpmn-replace',
    start: (config) => bootstrapBpmnModeler({
      modules: [ CanvasModule ],
      xml: simpleBpmn,
      config: { bpmPlusDiagnostics: config }
    })
  },
  {
    name: 'the DRD of dmn-js',
    elementId: 'Decision_Table',
    neighbourId: 'Decision_Literal',
    replaceMenu: 'dmn-replace',
    start: (config) => bootstrapDmnModeler({
      modules: [ CanvasModule ],
      xml: simpleDmn,
      config: { common: { bpmPlusDiagnostics: config } }
    })
  }
];

// The BPMN editor with the badges of bpmn-js-bpmnlint. The task and the end event
// have one each.
const LINTED = {
  elementId: 'Task_1',
  start: async (config) => {
    const result = await bootstrapBpmnModeler({
      modules: [ CanvasModule, LintModule ],
      xml: simpleBpmn,
      config: {
        bpmPlusDiagnostics: config,
        linting: {
          active: true,
          bpmnlint: { config: { rules: { 'bpd-unchecked': 'error', 'bpd-hint': 'warn' } }, resolver: lintResolver }
        }
      }
    });

    result.get('linting').update();

    await waitFor(() => result.container.querySelectorAll('.bjsl-overlay').length === 2);

    return result;
  }
};

// A real pointer can only reach what lies inside the page.
beforeAll(async () => {
  await page.viewport(1280, 800);
});

beforeEach(async () => {
  window.scrollTo(0, 0);

  // The pointer rests where no editor of these tests has a marker.
  await userEvent.hover(document.body, { position: { x: 1270, y: 5 } }).catch(() => {});
});

const boxOf = (node) => node.getBoundingClientRect();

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

// The box that two nodes share, `null` if they share none.
function sharedBox(a, b) {
  const [ first, second ] = [ boxOf(a), boxOf(b) ];

  const left = Math.max(first.left, second.left);
  const top = Math.max(first.top, second.top);
  const right = Math.min(first.right, second.right);
  const bottom = Math.min(first.bottom, second.bottom);

  return right - left > 2 && bottom - top > 2 ? { left, top, right, bottom } : null;
}

// The points of a box, 6 pixels apart. The outermost pixel is left out.
function pointsOf({ left, top, right, bottom }) {
  const points = [];

  for (let x = left + 1; x < right - 1; x += 6) {
    for (let y = top + 1; y < bottom - 1; y += 6) {
      points.push([ x, y ]);
    }
  }

  return points;
}

// The share of the points of a box where the node is on top.
function shareOnTop(node, box) {
  const points = pointsOf(box);

  expect(points.length).toBeGreaterThan(0);

  return points.filter(([ x, y ]) => node.contains(document.elementFromPoint(x, y))).length / points.length;
}

async function open(editor, corner) {
  const { get, container } = await editor.start({ markers: { corner } });

  get('bpmPlusDiagnostics').set('sample-a', [ 'a1', 'a2', 'a3' ].map((key) => ({
    key,
    severity: 'error',
    scope: { type: 'element', elementId: editor.elementId },
    message: `${LONG} ${key}`
  })));

  const canvas = get('canvas');
  const element = get('elementRegistry').get(editor.elementId);
  const marker = get(SERVICES.MARKERS).getMarker(editor.elementId);
  const button = marker.querySelector('button');
  const list = marker.querySelector('.bpd-marker__list');

  const host = {
    get,
    container,
    element,
    marker,
    button,
    list,

    entries: () => [ ...container.querySelectorAll('.djs-context-pad.open .entry') ],

    // Put the top left corner of the shape at a point of the canvas.
    async place({ left, top, zoom = 1 }) {
      const { outer } = canvas.viewbox();

      canvas.viewbox({
        x: element.x - left / zoom,
        y: element.y - top / zoom,
        width: outer.width / zoom,
        height: outer.height / zoom
      });

      await nextFrame();
    },

    // Put the shape where the list only has room on one side of the marker.
    async placeForList(side, zoom = 1) {
      const { outer } = canvas.viewbox();

      await host.place({
        left: 300,
        top: side === 'below' ? NARROW : outer.height - NARROW - element.height * zoom,
        zoom
      });
    },

    async select() {
      get('selection').select(element);

      // The context pad is placed in the next frame.
      await waitFor(() => host.entries().length);
      await nextFrame();
    },

    // A real pointer on the part of the marker that lies outside of the shape.
    async hover() {
      await userEvent.hover(button, {
        position: { x: corner.endsWith('left') ? 4 : 20, y: corner.startsWith('top') ? 4 : 20 }
      });

      expect(list.hidden).toBe(false);
    }
  };

  return host;
}

// The entries of the context pad that the list shares a place with. A test about the
// order of the two needs at least one.
function sharedEntries({ entries, list }) {
  const shared = entries().map((entry) => sharedBox(entry, list)).filter(Boolean);

  expect(shared.length).toBeGreaterThan(0);

  return shared;
}

describe.each(EDITORS)('the open list of a marker in $name', (editor) => {

  // Every place at which the list and the context pad meet. A list that opens above
  // a top corner never reaches the pad.
  it.each([
    [ 'top-right', 'below', 1 ],
    [ 'top-left', 'below', 1 ],
    [ 'bottom-right', 'above', 1 ],
    [ 'bottom-left', 'above', 1 ],
    [ 'top-right', 'below', 0.5 ],
    [ 'top-left', 'below', 0.5 ],
    [ 'bottom-right', 'below', 0.5 ],
    [ 'bottom-left', 'below', 0.5 ]
  ])('lies in front of the context pad (%s, list %s, zoom %s)', async (corner, side, zoom) => {
    const host = await open(editor, corner);

    await host.placeForList(side, zoom);
    await host.select();

    host.button.focus({ preventScroll: true });

    // The set-up is right: the list opened on the wanted side and meets the pad.
    expect(host.list.classList.contains('bpd-marker__list--below')).toBe(side === 'below');

    for (const box of sharedEntries(host)) {
      expect(shareOnTop(host.list, box)).toBe(1);
    }

    // Nothing else covers a part of it.
    expect(shareOnTop(host.list, boxOf(host.list))).toBe(1);
  });

  it.each(CORNERS)('takes the pointer where the context pad lies (%s)', async (corner) => {
    const host = await open(editor, corner);

    await host.placeForList(corner.startsWith('top') ? 'below' : 'above');
    await host.select();
    await host.hover();

    const [ box ] = sharedEntries(host);
    const list = boxOf(host.list);

    await userEvent.hover(host.list, {
      position: { x: (box.left + box.right) / 2 - list.left, y: (box.top + box.bottom) / 2 - list.top }
    });

    expect(host.list.hidden).toBe(false);
    expect(host.list.matches(':hover')).toBe(true);
  });

  it.each(CORNERS)('leaves the context pad usable as soon as it is closed (%s)', async (corner) => {
    const host = await open(editor, corner);

    // At this zoom a marker on a right corner shares a place with the pad.
    await host.placeForList('below', 0.5);
    await host.select();

    const usable = () => {
      expect(host.list.hidden).toBe(true);

      for (const entry of host.entries()) {
        expect(shareOnTop(entry, boxOf(entry)), entry.dataset.action).toBe(1);
      }
    };

    expect(host.entries().some((entry) => sharedBox(entry, host.marker))).toBe(corner.endsWith('right'));

    usable();

    host.button.focus({ preventScroll: true });

    expect(host.list.hidden).toBe(false);

    await userEvent.keyboard('{Escape}');

    usable();

    // A real click reaches an entry.
    await userEvent.click(host.entries().find((entry) => entry.dataset.action === 'delete'));

    expect(host.get('elementRegistry').get(editor.elementId)).toBeUndefined();
  });

  it.each(CORNERS)('lies behind a popup menu (%s)', async (corner) => {
    const host = await open(editor, corner);

    await host.placeForList(corner.startsWith('top') ? 'below' : 'above');
    await host.select();
    await host.hover();

    const list = boxOf(host.list);

    // The menu opens over the list and away from the pointer.
    host.get('popupMenu').open(host.element, editor.replaceMenu, { x: list.left + 60, y: list.top + 30 });

    await waitFor(() => document.querySelector('.djs-popup .entry'));
    await nextFrame();

    const popup = document.querySelector('.djs-popup');

    expect(host.list.hidden).toBe(false);
    expect(sharedBox(popup, host.list)).not.toBe(null);
    expect(shareOnTop(popup, sharedBox(popup, host.list))).toBe(1);
  });

  it.each(CORNERS)('lies between the direct editing box and the context pad (%s)', async (corner) => {
    const host = await open(editor, corner);

    await host.placeForList(corner.startsWith('top') ? 'below' : 'above');
    await host.select();

    host.get('directEditing').activate(host.element);

    const box = host.container.querySelector('.djs-direct-editing-parent');

    await host.hover();

    expect(host.get('directEditing').isActive()).toBe(true);
    expect(sharedBox(box, host.list)).not.toBe(null);
    expect(shareOnTop(box, sharedBox(box, host.list))).toBe(1);

    for (const shared of sharedEntries(host)) {
      expect(shareOnTop(host.list, shared)).toBe(1);
    }
  });

  // The focus keeps one list open, for example after a click. The pointer opens a
  // second one. The marker with the focus comes later in the document.
  it.each(CORNERS)('lies in front of the list of another marker that has the focus (%s)', async (corner) => {
    const host = await open(editor, corner);

    host.get('bpmPlusDiagnostics').set('sample-b', [ 'b1', 'b2' ].map((key) => ({
      key,
      severity: 'warning',
      scope: { type: 'element', elementId: editor.neighbourId },
      message: `${LONG} ${key}`
    })));

    await host.placeForList(corner.startsWith('top') ? 'above' : 'below');

    const other = host.get(SERVICES.MARKERS).getMarker(editor.neighbourId);
    const otherList = other.querySelector('.bpd-marker__list');

    other.querySelector('button').focus({ preventScroll: true });

    await host.hover();

    expect(otherList.hidden).toBe(false);
    expect(sharedBox(otherList, host.list)).not.toBe(null);
    expect(shareOnTop(host.list, boxOf(host.list))).toBe(1);
  });

  it('lies behind the search pad', async () => {
    const host = await open(editor, 'top-left');

    host.button.focus({ preventScroll: true });

    const { height } = boxOf(host.list);

    host.button.blur();

    // The list opens above the marker. It starts 10 pixels below the upper edge.
    await host.place({ left: 330, top: 10 + height + 12 });

    host.get('searchPad').open();

    const pad = host.container.querySelector('.djs-search-container.open');

    await host.hover();

    expect(sharedBox(pad, host.list)).not.toBe(null);
    expect(shareOnTop(pad, sharedBox(pad, host.list))).toBe(1);
  });

  // The licence of bpmn.io asks for a logo that nothing covers. The logo has the
  // same z-index as the context pad.
  it.each(CORNERS)('lies behind the logo of bpmn.io (%s)', async (corner) => {
    const host = await open(editor, corner);
    const logo = host.container.querySelector('.bjs-powered-by');
    const canvas = boxOf(host.get('canvas').getContainer());

    host.button.focus({ preventScroll: true });

    const { height } = boxOf(host.list);

    host.button.blur();

    // The marker sits 35 pixels from the right edge. The list ends 4 pixels above
    // the lower edge.
    const x = canvas.width - 35;
    const y = corner.startsWith('top') ? canvas.height + 8 : canvas.height - 4 - height - 12;

    await host.place({
      left: corner.endsWith('left') ? x : x - host.element.width,
      top: corner.startsWith('top') ? y : y - host.element.height
    });

    host.button.focus({ preventScroll: true });

    expect(host.list.hidden).toBe(false);
    expect(sharedBox(logo, host.list)).not.toBe(null);
    expect(shareOnTop(logo, sharedBox(logo, host.list))).toBe(1);
  });

  it('changes the order of the editor only while it is open', async () => {
    const host = await open(editor, 'top-right');

    await host.select();

    host.get('directEditing').activate(host.element);

    const order = () => [ '.djs-overlay-container', '.djs-context-pad', '.djs-direct-editing-parent' ]
      .map((selector) => getComputedStyle(host.container.querySelector(selector)).zIndex);

    const before = order();

    expect(before).toEqual([ 'auto', '100', 'auto' ]);

    await host.hover();

    expect(order()).not.toEqual(before);

    await userEvent.hover(host.container, { position: { x: 5, y: 595 } });

    await waitFor(() => host.list.hidden);

    expect(order()).toEqual(before);
  });
});

describe('the open list of a marker on a top corner', () => {

  it('lies in front of the palette', async () => {
    const [ editor ] = EDITORS;
    const host = await open(editor, 'top-left');
    const palette = host.container.querySelector('.djs-palette');

    await host.place({ left: 40, top: NARROW });

    const shared = () => sharedBox(palette, host.list);

    host.button.focus({ preventScroll: true });

    const box = shared();

    expect(box).not.toBe(null);
    expect(shareOnTop(host.list, box)).toBe(1);

    host.button.blur();

    expect(shareOnTop(palette, box)).toBe(1);
  });
});

describe('the open list of a marker next to bpmn-js-bpmnlint', () => {

  const badgesOf = (host) => [ ...host.container.querySelectorAll('.bjsl-overlay') ];

  it.each(CORNERS)('lies in front of the badges (%s)', async (corner) => {
    const host = await open(LINTED, corner);

    await host.placeForList(corner.startsWith('top') ? 'below' : 'above');

    host.button.focus({ preventScroll: true });

    expect(badgesOf(host).filter((badge) => sharedBox(badge, host.list)).length).toBeGreaterThan(0);
    expect(shareOnTop(host.list, boxOf(host.list))).toBe(1);
  });

  // The list of the badge is what the user points at.
  it('lies behind the list of a badge under the pointer', async () => {
    const host = await open(LINTED, 'top-right');

    await host.placeForList('above');

    host.button.focus({ preventScroll: true });

    const badge = badgesOf(host).find((node) => !sharedBox(node, host.list));

    await userEvent.hover(badge.querySelector('.bjsl-icon'));

    const issues = badge.querySelector('.bjsl-issues');

    expect(host.list.hidden).toBe(false);
    expect(sharedBox(issues, host.list)).not.toBe(null);
    expect(shareOnTop(issues, sharedBox(issues, host.list))).toBe(1);
  });
});
