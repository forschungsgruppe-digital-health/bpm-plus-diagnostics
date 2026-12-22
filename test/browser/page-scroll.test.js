// The displays never make the page of the host scrollable (issue #91).
//
// The severity of a finding is a text that only a screen reader gets. It has
// `position: absolute`. Such a node leaves every scroll container that has no
// `position`. It then counts for the scroll height of the page. The list, the
// markers and the notices all hold such a text. The counter holds none.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import '../../src/canvas/canvas.css';
import '../../src/findings-list/findings-list.css';
import '../../src/host/host.css';

import CanvasModule, { createMarker } from '../../src/canvas/index.js';
import { SERVICES } from '../../src/core/index.js';
import FindingsListModule from '../../src/findings-list/index.js';
import { createBanner, createImportToast } from '../../src/host/index.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../helpers/index.js';

const MANY = 40;

beforeAll(async () => {
  await page.viewport(1280, 800);
});

beforeEach(() => {
  window.scrollTo(0, 0);
});

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

function createHost(style, parent = document.body) {
  const host = document.createElement('div');

  Object.assign(host.style, style);

  parent.append(host);
  cleanups.push(() => host.remove());

  return host;
}

const findings = (count, scope = { type: 'element', elementId: 'Task_1' }) => (
  Array.from({ length: count }, (_, index) => ({
    key: `f${index}`,
    source: 'synthetic',
    severity: 'error',
    scope,
    message: `Synthetic finding f${index}.`
  }))
);

const pageHeight = () => document.documentElement.scrollHeight;

const boxOf = (node) => node.getBoundingClientRect();

describe('findings list with many findings', () => {

  // A host page as high as the window. The list is its last row, as in most editors.
  async function bootstrap() {
    const app = createHost({
      position: 'absolute',
      inset: '0',
      display: 'flex',
      flexDirection: 'column',
      height: '800px'
    });

    const container = createHost({ flex: '1 1 auto', minHeight: '0' }, app);
    const host = createHost({ flex: 'none', height: '190px' }, app);

    const { get } = await bootstrapBpmnModeler({
      modules: [ FindingsListModule ],
      xml: simpleBpmn,
      config: { container }
    });

    const list = get(SERVICES.FINDINGS_LIST).mount(host, { collapsible: true });

    return {
      host,
      list,
      body: host.querySelector('.bpd-list__body'),
      head: host.querySelector('.bpd-list__head'),
      report: (count) => get(SERVICES.CORE).set('synthetic', findings(count)),
      select: (elementId) => get('selection').select(get('elementRegistry').get(elementId))
    };
  }

  it('leaves the scroll height of the page alone, expanded and collapsed', async () => {
    const { list, body, report } = await bootstrap();

    report(1);

    const heights = { expanded: pageHeight() };

    list.setCollapsed(true);
    heights.collapsed = pageHeight();

    expect(heights).toEqual({ expanded: 800, collapsed: 800 });

    report(MANY);
    expect(pageHeight()).toBe(heights.collapsed);

    list.setCollapsed(false);
    expect(pageHeight()).toBe(heights.expanded);

    // The rows do not fit. Only the list scrolls.
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);

    window.scrollTo(0, 1000);
    expect(window.scrollY).toBe(0);
  });

  it('scrolls its rows below the table header', async () => {
    const { host, body, head, report } = await bootstrap();

    report(MANY);

    const top = boxOf(head).top;

    host.querySelector(`tr[data-finding-key="f${MANY - 1}"] button`).focus();

    expect(body.scrollTop).toBeGreaterThan(0);
    expect(boxOf(head).top).toBe(top);

    // Move a row button below the header. The header covers it.
    const button = host.querySelector('tr[data-finding-key="f10"] button');

    body.scrollTop += boxOf(button).top - top - 2;

    const { left, top: y, height } = boxOf(button);

    expect(y).toBeLessThan(boxOf(head).bottom);
    expect(document.elementFromPoint(left + 8, y + height / 2)).toBe(head);
  });

  it('names the severity of every row for a screen reader', async () => {
    const { host, report } = await bootstrap();

    report(MANY);

    const buttons = page.elementLocator(host).getByRole('button', { name: /^Error: Synthetic finding f\d+\.$/ });

    expect(buttons.elements()).toHaveLength(MANY);
  });

  // The list takes the focus when the focused row goes away. A box with a CSS
  // position around all rows would paint the marked rows over its focus ring.
  it('keeps its focus ring above the marked rows', async () => {
    const { host, list, report, select } = await bootstrap();

    report(MANY);
    select('Task_1');

    list.element.focus();
    await userEvent.keyboard('{Shift}');

    expect(list.element.matches(':focus-visible')).toBe(true);
    expect(host.querySelectorAll('tr[aria-current="true"]')).toHaveLength(MANY);

    const frame = boxOf(host);
    const cell = boxOf(host.querySelector('tr[data-finding-key="f1"] .bpd-list__cell--element'));

    const colourAt = await screenshotOf(host);

    const ring = getComputedStyle(list.element).outlineColor.match(/\d+/g).map(Number);

    // The left edge proves nothing. A marked row has a bar in the same colour there.
    expect(colourAt(frame.width - 1, cell.top + cell.height / 2 - frame.top), 'right edge').toEqual(ring);
    expect(colourAt(cell.right - 4 - frame.left, frame.height - 1), 'bottom edge').toEqual(ring);
  });

  /**
   * Take a screenshot of an element.
   *
   * @param {HTMLElement} element
   *
   * @return {Promise<(x: number, y: number) => number[]>} reads the colour of a pixel
   */
  async function screenshotOf(element) {
    const image = new Image();

    image.src = `data:image/png;base64,${await page.screenshot({ element, save: false })}`;
    await image.decode();

    const canvas = document.createElement('canvas');

    canvas.width = image.width;
    canvas.height = image.height;

    const context = canvas.getContext('2d');

    context.drawImage(image, 0, 0);

    return (x, y) => [ ...context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data ].slice(0, 3);
  }
});

describe('the other displays', () => {

  it('an open marker list and the counter do not enlarge the canvas or the page', async () => {
    const { container, get } = await bootstrapBpmnModeler({
      modules: [ CanvasModule ],
      xml: simpleBpmn,
      config: { bpmPlusDiagnostics: { displays: { counter: true } } }
    });

    const canvas = get('canvas').getContainer();
    const sizes = () => ({ page: pageHeight(), canvas: canvas.scrollHeight });

    const before = sizes();

    get(SERVICES.CORE).set('synthetic', findings(MANY));

    expect(container.querySelector('.bpd-counter').textContent).toBe(`${MANY} errors`);
    expect(sizes()).toEqual(before);

    container.querySelector('.bpd-marker__button').focus();

    const items = container.querySelector('.bpd-marker__items');

    expect(items.clientHeight).toBeGreaterThan(0);
    expect(items.scrollHeight).toBeGreaterThan(items.clientHeight);

    // The box of the list fits into the canvas.
    expect(boxOf(items).bottom).toBeLessThan(boxOf(canvas).bottom);
    expect(sizes()).toEqual(before);
  });

  // `createMarker` is public. A host can show a marker outside of a canvas.
  it('an open list of a marker outside of a canvas does not enlarge the page', () => {
    const host = createHost({ position: 'absolute', top: '400px', left: '20px' });
    const marker = createMarker({ document });

    host.append(marker.root);

    marker.update(findings(MANY));
    marker.button.focus();

    expect(marker.list.hidden).toBe(false);
    expect(pageHeight()).toBe(800);
  });

  it('a banner in a scrolling area of the host does not enlarge the page', () => {
    const area = createHost({ width: '600px', height: '300px', overflow: 'auto' });

    // The content of the host moves the banner out of the visible part.
    createHost({ height: '2000px' }, area);

    const banner = createBanner({ container: area });

    cleanups.push(() => banner.destroy());

    banner.set(findings(1, { type: 'application' }));

    expect(boxOf(banner.element).top).toBeGreaterThan(800);
    expect(area.scrollHeight).toBeGreaterThan(2000);
    expect(pageHeight()).toBe(800);
  });

  it('a toast does not enlarge the page, with open details and in a scrolling area of the host', () => {
    const area = createHost({ width: '600px', height: '300px', overflow: 'auto' });

    // The container of the toast needs a CSS position. See docs/host-renderers.md.
    const container = createHost({ position: 'relative', height: '2000px' }, area);

    const toast = createImportToast({ container });

    cleanups.push(() => toast.destroy());

    toast.show({
      message: `Import finished with ${MANY} warnings`,
      detail: 'Synthetic warning',
      warningCount: MANY,
      findings: findings(MANY, { type: 'diagram' })
    });

    expect(boxOf(toast.element).top).toBeGreaterThan(800);
    expect(pageHeight()).toBe(800);

    toast.element.querySelector('.bpd-notice__action').click();

    expect(toast.element.querySelector('.bpd-notice__list').hidden).toBe(false);
    expect(pageHeight()).toBe(800);
  });
});
