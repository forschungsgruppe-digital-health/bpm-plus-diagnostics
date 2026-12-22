// The findings list in real editors (issue #13, sketch number 8).
//
// These tests need layout, real keyboard input and the real properties
// panels. The logic is covered in test/unit/findings-list.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';
import '../../src/findings-list/findings-list.css';

import { SERVICES } from '../../src/core/index.js';
import FindingsListModule from '../../src/findings-list/index.js';
import PanelAdapterModule from '../../src/properties-panel/index.js';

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

/** @type {Array<() => void | Promise<void>>} */
const cleanups = [];

afterEach(async () => {
  while (cleanups.length) {
    await cleanups.pop()();
  }
});

async function waitFor(check, timeout = 3000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 150));
}

const finding = (key, scope, severity = 'error', extra = {}) => ({
  key,
  severity,
  scope,
  message: `Synthetic finding ${key}.`,
  ...extra
});

function createHost(className, style) {
  const host = document.createElement('div');

  host.className = className;
  Object.assign(host.style, style);

  document.body.appendChild(host);
  cleanups.push(() => host.remove());

  return host;
}

/**
 * A modeler with the properties panel, the panel adapter and a mounted list.
 */
async function bootstrap({ panel = {}, mount } = {}) {
  const parent = createHost('bpd-test-panel', { width: '300px', height: '400px', overflow: 'auto' });
  const host = createHost('bpd-test-list', { width: '880px', height: '190px' });

  const editor = await bootstrapBpmnModeler({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, PanelAdapterModule, FindingsListModule ],
    xml: simpleBpmn,
    config: {
      propertiesPanel: { parent },
      bpmPlusDiagnostics: { propertiesPanel: panel }
    }
  });

  const list = editor.get(SERVICES.FINDINGS_LIST).mount(host, mount);

  const panelLabel = () => {
    const label = parent.querySelector('.bio-properties-panel-header-label');

    return label ? label.textContent : null;
  };

  // The panels of the lowest peer set register their `selection.changed`
  // listener after the first render. Select again until the panel follows.
  async function select(elementId, name) {
    const selection = editor.get('selection');
    const element = editor.get('elementRegistry').get(elementId);

    await waitFor(() => {
      if (panelLabel() === name) {
        return true;
      }

      selection.select(null);
      selection.select(element);

      return false;
    });
  }

  // Every test starts with a panel that follows the selection.
  await select('StartEvent_1', 'Synthetic start');

  return {
    ...editor,
    parent,
    host,
    list,
    select,
    panelLabel,
    diagnostics: editor.get('bpmPlusDiagnostics'),
    rows: () => [ ...host.querySelectorAll('tbody tr') ],
    button: (key) => host.querySelector(`tr[data-finding-key="${key}"] button`),
    entry: (entryId) => parent.querySelector(`[data-entry-id="${entryId}"]`)
  };
}

// Tell whether the centre of an element lies inside the visible canvas.
function inViewbox(canvas, element) {
  const viewbox = canvas.viewbox();

  const x = element.x + element.width / 2;
  const y = element.y + element.height / 2;

  return x >= viewbox.x && x <= viewbox.x + viewbox.width && y >= viewbox.y && y <= viewbox.y + viewbox.height;
}

describe('findings list in bpmn-js', () => {

  it('activating a row with the keyboard selects the element, scrolls the canvas and opens the entry', async () => {
    const editor = await bootstrap();

    const canvas = editor.get('canvas');
    const task = editor.get('elementRegistry').get('Task_1');

    editor.diagnostics.set('synthetic', [
      finding('name', { type: 'entry', elementId: 'Task_1', entryId: 'name' })
    ]);

    // Move the task out of sight.
    canvas.viewbox({ x: 2000, y: 2000, width: 900, height: 600 });

    expect(inViewbox(canvas, task)).toBe(false);
    expect(editor.panelLabel()).not.toBe('Synthetic task');

    editor.button('name').focus();

    await userEvent.keyboard('{Enter}');

    expect(editor.get('selection').get()).toEqual([ task ]);
    expect(inViewbox(canvas, task)).toBe(true);

    await waitFor(() => editor.panelLabel() === 'Synthetic task');

    // The panel focuses the field of the entry.
    await waitFor(() => editor.entry('name') && editor.entry('name').contains(document.activeElement));

    expect(editor.host.querySelector('tr[data-finding-key="name"]').getAttribute('aria-current')).toBe('true');
  });

  it('opens an entry in a collapsed group', async () => {
    const editor = await bootstrap();

    editor.diagnostics.set('synthetic', [
      finding('doc', { type: 'entry', elementId: 'Task_1', entryId: 'documentation' })
    ]);

    editor.button('doc').focus();

    await userEvent.keyboard(' ');

    await waitFor(() => editor.entry('documentation') && editor.entry('documentation').contains(document.activeElement));

    expect(editor.entry('documentation').getBoundingClientRect().height).toBeGreaterThan(0);
  });

  it('opens the fallback entry of the panel adapter for an element finding', async () => {
    const editor = await bootstrap({ panel: { fallbackEntryId: 'id' } });

    editor.diagnostics.set('synthetic', [ finding('element', { type: 'element', elementId: 'Task_1' }) ]);

    editor.button('element').click();

    await waitFor(() => editor.entry('id') && editor.entry('id').contains(document.activeElement));
  });

  it('selects the element without an entry and keeps the focus in the list', async () => {
    const editor = await bootstrap();

    editor.diagnostics.set('synthetic', [ finding('element', { type: 'element', elementId: 'EndEvent_1' }) ]);

    const button = editor.button('element');

    button.focus();

    await userEvent.keyboard('{Enter}');
    await waitFor(() => editor.panelLabel() === 'Synthetic end');
    await settle();

    expect(editor.get('selection').get()).toEqual([ editor.get('elementRegistry').get('EndEvent_1') ]);
    expect(document.activeElement).toBe(button);
  });

  it('navigates to the target of a label', async () => {
    const editor = await bootstrap();

    editor.diagnostics.set('synthetic', [ finding('label', { type: 'element', elementId: 'EndEvent_1_label' }) ]);

    editor.button('label').click();

    expect(editor.get('selection').get()).toEqual([ editor.get('elementRegistry').get('EndEvent_1') ]);
  });

  it('shows the root element in the panel for a finding of the diagram', async () => {
    const editor = await bootstrap();

    editor.diagnostics.set('synthetic', [ finding('diagram', { type: 'diagram' }, 'warning') ]);

    await editor.select('Task_1', 'Synthetic task');

    expect(editor.rows()[0].children[1].textContent).toBe('Diagram');

    editor.button('diagram').click();

    expect(editor.get('selection').get()).toEqual([]);

    await waitFor(() => editor.panelLabel() !== 'Synthetic task');
  });

  it('reaches the filters and every row with the Tab key', async () => {
    const editor = await bootstrap();

    editor.diagnostics.set('synthetic', [
      finding('a', { type: 'element', elementId: 'Task_1' }),
      finding('b', { type: 'diagram' }, 'warning'),
      finding('c', { type: 'application' }, 'info')
    ]);

    const before = document.createElement('button');

    before.textContent = 'before';
    editor.host.before(before);
    cleanups.push(() => before.remove());

    before.focus();

    const stops = [];

    for (let index = 0; index < 7; index++) {
      await userEvent.keyboard('{Tab}');

      stops.push(document.activeElement.textContent || document.activeElement.getAttribute('aria-label'));
    }

    expect(stops).toEqual([
      'All',
      '1 error',
      '1 warning',
      '1 info',

      // The select reports the text of its options.
      'All sourcessynthetic',
      'Error: Synthetic finding a.',
      'Warning: Synthetic finding b.'
    ]);

    // The application finding has no button. The focus leaves the list.
    await userEvent.keyboard('{Tab}');

    expect(editor.host.contains(document.activeElement)).toBe(false);
  });

  it('moves between rows with the arrow keys', async () => {
    const editor = await bootstrap();

    editor.diagnostics.set('synthetic', [
      finding('a', { type: 'element', elementId: 'Task_1' }),
      finding('b', { type: 'element', elementId: 'EndEvent_1' }),
      finding('c', { type: 'diagram' })
    ]);

    editor.button('a').focus();

    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(editor.button('b'));

    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(editor.button('c'));

    await userEvent.keyboard('{ArrowUp}{Home}');
    expect(document.activeElement).toBe(editor.button('a'));
  });

  it('toggles a severity filter with the keyboard and combines it with the source', async () => {
    const editor = await bootstrap();

    editor.diagnostics.set('one', [
      finding('a', { type: 'element', elementId: 'Task_1' }),
      finding('b', { type: 'diagram' }, 'warning')
    ]);
    editor.diagnostics.set('two', [ finding('c', { type: 'application' }, 'warning') ]);

    const warning = editor.host.querySelector('.bpd-list__filter[data-severity="warning"]');
    const status = editor.host.querySelector('[role="status"]');

    warning.focus();

    await userEvent.keyboard('{Enter}');

    expect(warning.getAttribute('aria-pressed')).toBe('true');
    expect(editor.rows().map((row) => row.getAttribute('data-finding-key'))).toEqual([ 'c', 'b' ]);
    expect(status.textContent).toBe('2 of 3 findings');

    // The count changed. The focus did not move.
    expect(document.activeElement).toBe(warning);

    await userEvent.selectOptions(editor.host.querySelector('select'), 'two');

    expect(editor.rows().map((row) => row.getAttribute('data-finding-key'))).toEqual([ 'c' ]);
    expect(status.textContent).toBe('1 of 3 findings');
  });

  it('announces a new count without moving the focus', async () => {
    const editor = await bootstrap();

    // A field of the host application, outside of the list.
    const field = document.createElement('input');

    editor.host.before(field);
    cleanups.push(() => field.remove());

    field.focus();

    await userEvent.keyboard('abc');

    expect(document.activeElement).toBe(field);

    const status = editor.host.querySelector('[role="status"]');

    expect(status.textContent).toBe('No findings');

    editor.diagnostics.set('synthetic', [ finding('a', { type: 'element', elementId: 'Task_1' }) ]);

    expect(status.textContent).toBe('1 finding');
    expect(editor.host.querySelector('[role="status"]')).toBe(status);

    await userEvent.keyboard('d');

    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('abcd');
  });
});

describe('collapsible findings list', () => {

  const threeFindings = [
    finding('a', { type: 'element', elementId: 'Task_1' }),
    finding('b', { type: 'diagram' }, 'warning'),
    finding('c', { type: 'application' }, 'info')
  ];

  async function collapsible(mount) {
    const editor = await bootstrap({ mount: { collapsible: true, ...mount } });

    editor.diagnostics.set('synthetic', threeFindings);

    return {
      ...editor,
      toggle: editor.host.querySelector('.bpd-list__toggle'),
      body: editor.host.querySelector('.bpd-list__body'),
      status: editor.host.querySelector('[role="status"]')
    };
  }

  // The texts of the controls that the Tab key reaches in the list.
  async function tabStops(host) {
    const before = document.createElement('button');

    host.before(before);
    cleanups.push(() => before.remove());

    before.focus();

    const stops = [];

    for (let index = 0; index < 20; index++) {
      await userEvent.keyboard('{Tab}');

      if (!host.contains(document.activeElement)) {
        break;
      }

      stops.push(document.activeElement.textContent);
    }

    return stops;
  }

  it('collapses and expands with Enter and Space and keeps the focus on the button', async () => {
    const states = [];

    const { list, toggle, body } = await collapsible({ onToggle: ({ collapsed }) => states.push(collapsed) });

    toggle.focus();

    for (const [ key, collapsed ] of [ [ '{Enter}', true ], [ ' ', false ], [ ' ', true ], [ '{Enter}', false ] ]) {
      await userEvent.keyboard(key);

      expect(list.isCollapsed()).toBe(collapsed);
      expect(toggle.getAttribute('aria-expanded')).toBe(String(!collapsed));
      expect(body.getBoundingClientRect().height > 0).toBe(!collapsed);
      expect(document.activeElement).toBe(toggle);
    }

    expect(states).toEqual([ true, false, true, false ]);
  });

  it('takes the table and the filters out of the tab order', async () => {
    const { host, list } = await collapsible({ collapsed: true });

    expect(await tabStops(host)).toEqual([ 'Findings' ]);

    list.setCollapsed(false);

    expect(await tabStops(host)).toEqual([
      'Findings',
      'All',
      '1 error',
      '1 warning',
      '1 info',
      'All sourcessynthetic',
      'Error: Synthetic finding a.',
      'Warning: Synthetic finding b.'
    ]);
  });

  it('hides them next to a host stylesheet that sets display for tags', async () => {
    const style = document.createElement('style');

    style.textContent = 'div, span, select { display: block; }';

    document.head.append(style);
    cleanups.push(() => style.remove());

    const { host, list } = await collapsible({ collapsed: true });

    const isShown = (name) => host.querySelector(`.bpd-list__${name}`).getClientRects().length > 0;

    expect([ 'severities', 'source', 'body', 'counts' ].map(isShown)).toEqual([ false, false, false, true ]);
    expect(await tabStops(host)).toEqual([ 'Findings' ]);

    list.setCollapsed(false);

    expect([ 'severities', 'source', 'body', 'counts' ].map(isShown)).toEqual([ true, true, true, false ]);
  });

  it('shows the button, the total and the counts to assistive technology, and nothing else', async () => {
    const { host } = await collapsible({ collapsed: true });

    const list = page.elementLocator(host);

    await expect.element(list.getByRole('button', { name: 'Findings', exact: true, expanded: false })).toBeVisible();
    await expect.element(list.getByRole('status')).toHaveTextContent('3 findings');
    await expect.element(list.getByText('1 error, 1 warning, 1 info')).toBeVisible();

    expect(list.getByRole('button').elements()).toHaveLength(1);

    for (const role of [ 'table', 'combobox', 'group' ]) {
      expect(list.getByRole(role).elements(), role).toEqual([]);
    }
  });

  it('moves the focus of a hidden control to the button', async () => {
    const { list, toggle, button, host } = await collapsible();

    for (const node of [ button('a'), host.querySelector('.bpd-list__source'), host.querySelector('.bpd-list__filter') ]) {
      node.focus();

      expect(document.activeElement).toBe(node);

      list.setCollapsed(true);

      expect(document.activeElement).toBe(toggle);

      list.setCollapsed(false);
    }
  });

  it('announces a new count while it is collapsed and leaves the focus alone', async () => {
    const { list, status, diagnostics } = await collapsible({ collapsed: true });

    const field = document.createElement('input');

    document.body.append(field);
    cleanups.push(() => field.remove());

    field.focus();

    diagnostics.set('import', [ finding('d', { type: 'diagram' }, 'warning') ]);

    expect(status.textContent).toBe('4 findings');

    // A live region that is not rendered announces nothing.
    expect(status.getBoundingClientRect().height).toBeGreaterThan(0);
    expect(list.isCollapsed()).toBe(true);
    expect(document.activeElement).toBe(field);
  });

  it('a navigation after expanding shows the element inside the canvas', async () => {
    const heights = { collapsed: 600, expanded: 380 };

    let container = null;

    const editor = await bootstrap({
      mount: {
        collapsible: true,

        // The host gives the space of the list to the canvas.
        onToggle({ collapsed }) {
          container.style.height = `${collapsed ? heights.collapsed : heights.expanded}px`;
        }
      }
    });

    container = editor.container;
    container.style.height = `${heights.expanded}px`;

    editor.diagnostics.set('synthetic', threeFindings);

    const canvas = editor.get('canvas');
    const task = editor.get('elementRegistry').get('Task_1');

    editor.list.setCollapsed(true);

    // The task lies in the part of the canvas that the list takes again.
    canvas.viewbox({ x: task.x - 100, y: task.y - 460, width: 900, height: 600 });

    const box = () => canvas.getGraphics(task).getBoundingClientRect();
    const frame = () => container.getBoundingClientRect();

    expect(box().bottom).toBeLessThan(frame().bottom);

    editor.list.setCollapsed(false);

    expect(box().top).toBeGreaterThan(frame().bottom);

    editor.button('a').click();

    expect(editor.get('selection').get()).toEqual([ task ]);
    expect(box().top).toBeGreaterThanOrEqual(frame().top);
    expect(box().bottom).toBeLessThanOrEqual(frame().bottom);
  });
});

describe('findings list styles', () => {

  // Relative luminance and contrast ratio of WCAG 2.
  function luminance([ red, green, blue ]) {
    const [ r, g, b ] = [ red, green, blue ].map((value) => {
      const channel = value / 255;

      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function parse(color) {
    const parts = color.match(/[\d.]+/g).map(Number);

    return { rgb: parts.slice(0, 3), alpha: parts.length > 3 ? parts[3] : 1 };
  }

  // The first background of the node or of an ancestor that is not transparent.
  function backgroundOf(node) {
    for (let current = node; current; current = current.parentElement) {
      const { rgb, alpha } = parse(getComputedStyle(current).backgroundColor);

      if (alpha > 0) {
        return rgb;
      }
    }

    return [ 255, 255, 255 ];
  }

  function contrast(node) {
    const text = luminance(parse(getComputedStyle(node).color).rgb);
    const background = luminance(backgroundOf(node));

    return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05);
  }

  async function styled(mount) {
    const editor = await bootstrap({ mount });

    editor.diagnostics.set('synthetic', [
      finding('a', { type: 'element', elementId: 'Task_1' }, 'error', { detail: 'Synthetic detail', checkedAt: Date.now() }),
      finding('b', { type: 'diagram' }, 'warning'),
      finding('c', { type: 'application' }, 'info')
    ]);

    return editor;
  }

  it('has a text contrast of at least 4.5:1, also in the row of the selected element', async () => {
    const editor = await styled();

    editor.get('selection').select(editor.get('elementRegistry').get('Task_1'));
    editor.host.querySelector('.bpd-list__filter[data-severity="error"]').click();
    editor.host.querySelector('.bpd-list__filter[data-severity=""]').click();

    expect(editor.host.querySelector('tr[aria-current="true"]')).not.toBeNull();

    const nodes = editor.host.querySelectorAll([
      '.bpd-list__title',
      '.bpd-list__status',
      '.bpd-list__filter',
      '.bpd-list__source',
      '.bpd-list__head',
      '.bpd-list__message',
      '.bpd-list__detail',
      '.bpd-list__time',
      '.bpd-list__cell'
    ].join(', '));

    expect(nodes.length).toBeGreaterThan(20);

    for (const node of nodes) {
      expect(contrast(node), node.className).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('shows a focus ring on a row button and on a filter', async () => {
    const editor = await styled();

    editor.host.querySelector('.bpd-list__filter').focus();

    await userEvent.keyboard('{Tab}');

    expect(getComputedStyle(document.activeElement).outlineStyle).toBe('solid');
    expect(parseFloat(getComputedStyle(document.activeElement).outlineWidth)).toBeGreaterThanOrEqual(2);

    editor.button('a').focus();

    await userEvent.keyboard('{ArrowDown}');

    expect(document.activeElement).toBe(editor.button('b'));
    expect(getComputedStyle(document.activeElement).outlineStyle).toBe('solid');
  });

  it('hides the severity text on screen only', async () => {
    const editor = await styled();

    const severity = editor.host.querySelector('.bpd-list__severity');
    const box = severity.getBoundingClientRect();

    expect(severity.textContent).toBe('Error: ');
    expect(box.width).toBeLessThanOrEqual(1);
    expect(getComputedStyle(severity).display).not.toBe('none');
    expect(getComputedStyle(severity).visibility).toBe('visible');
  });

  it('shows an icon with its own shape per severity', async () => {
    const editor = await styled();

    const icons = [ ...editor.host.querySelectorAll('tbody .bpd-list__icon') ];

    expect(icons).toHaveLength(3);

    for (const icon of icons) {
      expect(icon.getBoundingClientRect().width).toBe(16);
    }

    const fills = icons.map((icon) => getComputedStyle(icon.querySelector('.bpd-list__icon-shape')).fill);

    expect(new Set(fills).size).toBe(3);
    expect(icons.map((icon) => icon.querySelector('.bpd-list__icon-shape').tagName)).toEqual([ 'circle', 'path', 'circle' ]);
  });

  it('draws the icons in the system colours in the forced colours mode', async () => {
    cleanups.push(() => cdp().send('Emulation.setEmulatedMedia', { features: [] }));

    await cdp().send('Emulation.setEmulatedMedia', {
      features: [ { name: 'forced-colors', value: 'active' } ]
    });

    const editor = await styled();

    const icons = [ ...editor.host.querySelectorAll('.bpd-list__icon') ];
    const text = getComputedStyle(editor.host.querySelector('.bpd-list__message')).color;

    // Three filters and three rows.
    expect(icons).toHaveLength(6);

    for (const icon of icons) {
      const { fill } = getComputedStyle(icon.querySelector('.bpd-list__icon-shape'));
      const glyph = getComputedStyle(icon.querySelector('.bpd-list__icon-glyph')).fill;

      expect(fill).toBe(text);
      expect(glyph).not.toBe(fill);
    }
  });

  it('scrolls its rows inside the container and keeps the header in place', async () => {
    const editor = await bootstrap();

    editor.diagnostics.set('synthetic', Array.from({ length: 30 }, (_, index) =>
      finding(`f${index}`, { type: 'element', elementId: 'Task_1' })));

    const body = editor.host.querySelector('.bpd-list__body');

    expect(editor.list.element.getBoundingClientRect().height).toBe(190);
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);

    editor.button('f29').focus();

    const header = editor.host.querySelector('.bpd-list__header').getBoundingClientRect();
    const focused = editor.button('f29').getBoundingClientRect();
    const host = editor.host.getBoundingClientRect();

    expect(header.top).toBe(host.top);
    expect(focused.bottom).toBeLessThanOrEqual(host.bottom);
    expect(focused.top).toBeGreaterThanOrEqual(header.bottom);
  });

  describe('collapsed', () => {

    afterEach(async () => {
      await cdp().send('Emulation.setEmulatedMedia', { features: [] });
    });

    const partsOf = (host) => ({
      toggle: host.querySelector('.bpd-list__toggle'),
      icon: host.querySelector('.bpd-list__toggle-icon'),
      header: host.querySelector('.bpd-list__header'),
      counts: host.querySelector('.bpd-list__counts')
    });

    it('is as high as its header, in a container with and without a height', async () => {
      const { host, list } = await styled({ collapsible: true, collapsed: true });
      const { header } = partsOf(host);

      const heightOf = (node) => node.getBoundingClientRect().height;

      expect(heightOf(list.element)).toBe(heightOf(header));
      expect(heightOf(header)).toBeLessThan(60);

      host.style.height = 'auto';

      expect(heightOf(host)).toBe(heightOf(header));

      list.setCollapsed(false);
      host.style.height = '190px';

      expect(heightOf(list.element)).toBe(190);
    });

    it('has a text contrast of at least 4.5:1 and a target of at least 24 px', async () => {
      const { host } = await styled({ collapsible: true, collapsed: true });
      const { toggle, counts } = partsOf(host);

      for (const node of [ toggle, host.querySelector('.bpd-list__title'), counts, host.querySelector('.bpd-list__status') ]) {
        expect(contrast(node), node.className).toBeGreaterThanOrEqual(4.5);
      }

      expect(toggle.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
      expect(toggle.getBoundingClientRect().width).toBeGreaterThanOrEqual(24);
    });

    it('shows a focus ring on the button', async () => {
      const { host } = await styled({ collapsible: true });
      const { toggle } = partsOf(host);

      toggle.focus();

      await userEvent.keyboard('{Enter}');

      expect(document.activeElement).toBe(toggle);
      expect(getComputedStyle(toggle).outlineStyle).toBe('solid');
      expect(parseFloat(getComputedStyle(toggle).outlineWidth)).toBeGreaterThanOrEqual(2);
    });

    it('turns the arrow at once, without a motion', async () => {
      const { host, list } = await styled({ collapsible: true });
      const { icon } = partsOf(host);

      const expanded = getComputedStyle(icon).transform;

      list.setCollapsed(true);

      expect(getComputedStyle(icon).transform).not.toBe(expanded);

      // Reduced motion needs no rule of its own.
      for (const node of [ list.element, ...list.element.querySelectorAll('*') ]) {
        expect(node.getAnimations()).toEqual([]);
        expect(getComputedStyle(node).transitionDuration).toBe('0s');
        expect(getComputedStyle(node).animationName).toBe('none');
      }
    });

    it('stays visible in the forced colours mode', async () => {
      await cdp().send('Emulation.setEmulatedMedia', {
        features: [ { name: 'forced-colors', value: 'active' } ]
      });

      expect(matchMedia('(forced-colors: active)').matches).toBe(true);

      const { host } = await styled({ collapsible: true, collapsed: true });
      const { toggle, icon, counts } = partsOf(host);

      // The arrow follows the forced colour of the button.
      expect(getComputedStyle(icon).stroke).toBe(getComputedStyle(toggle).color);

      const ratio = (color) => {
        const [ light, dark ] = [ parse(color).rgb, backgroundOf(toggle) ].map(luminance).sort((a, b) => b - a);

        return (light + 0.05) / (dark + 0.05);
      };

      expect(ratio(getComputedStyle(icon).stroke)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(counts)).toBeGreaterThanOrEqual(4.5);
      expect(getComputedStyle(host.querySelector('.bpd-list__body')).display).toBe('none');

      toggle.focus();

      await userEvent.keyboard('{Enter}');

      expect(getComputedStyle(toggle).outlineStyle).toBe('solid');
      expect(ratio(getComputedStyle(toggle).outlineColor)).toBeGreaterThanOrEqual(3);
    });
  });
});

describe('findings list in dmn-js', () => {

  it('navigates in the DRD and opens the entry of dmn-js-properties-panel', async () => {
    const parent = createHost('bpd-test-panel', { width: '300px', height: '400px', overflow: 'auto' });
    const host = createHost('bpd-test-list', { width: '880px', height: '190px' });

    const { get } = await bootstrapDmnModeler({
      modules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule, FindingsListModule ],
      xml: simpleDmn,
      config: { drd: { propertiesPanel: { parent } } }
    });

    get('bpmPlusDiagnostics').set('synthetic', [
      finding('name', { type: 'entry', elementId: 'Decision_Table', entryId: 'name' })
    ]);

    get(SERVICES.FINDINGS_LIST).mount(host);

    expect(host.querySelector('tbody tr').children[1].textContent).toBe('Synthetic table decision');

    host.querySelector('tbody button').focus();

    await userEvent.keyboard('{Enter}');

    expect(get('selection').get()).toEqual([ get('elementRegistry').get('Decision_Table') ]);

    const entry = () => parent.querySelector('[data-entry-id="name"]');

    await waitFor(() => entry() && entry().contains(document.activeElement));
  });
});

// The screenshot for the comparison with sketch number 8.
//
//   VITE_BPD_SCREENSHOTS=1 npm run test:browser -- findings-list
//
// It writes docs/screenshots/findings-list.png. A normal run skips it, so
// the working tree stays clean.
describe('screenshot', () => {

  const sketchBpmn = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Synthetic diagram after the editor mockup. It holds no real process data. -->
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_Sketch" targetNamespace="http://example.test/bpd/synthetic">
  <bpmn:process id="Process_Sketch" isExecutable="false">
    <bpmn:startEvent id="Start"><bpmn:outgoing>F1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:task id="Staging" name="Record clinical staging"><bpmn:incoming>F1</bpmn:incoming><bpmn:outgoing>F2</bpmn:outgoing></bpmn:task>
    <bpmn:task id="Histology" name="Code histology"><bpmn:incoming>F2</bpmn:incoming><bpmn:outgoing>F3</bpmn:outgoing></bpmn:task>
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

  it.runIf(import.meta.env.VITE_BPD_SCREENSHOTS)('shows sketch number 8', async () => {
    const frame = createHost('bpd-test-frame', {
      display: 'flex',
      flexDirection: 'column',
      width: '880px',
      background: '#ffffff'
    });

    const canvasHost = document.createElement('div');
    const host = document.createElement('div');

    Object.assign(canvasHost.style, { width: '880px', height: '220px' });
    Object.assign(host.style, { width: '880px', height: '226px', borderTop: '1px solid #d9dbe1' });

    frame.append(canvasHost, host);

    const { get } = await bootstrapBpmnModeler({
      modules: [ FindingsListModule ],
      xml: sketchBpmn,
      config: { container: canvasHost }
    });

    get('canvas').viewbox({ x: 0, y: 10, width: 880, height: 220 });

    const diagnostics = get('bpmPlusDiagnostics');

    diagnostics.set('bpmnlint', [
      finding('lint', { type: 'element', elementId: 'Staging' }, 'error', {
        message: 'mt:Annotation requires a non-empty valid "id" attribute'
      })
    ]);
    diagnostics.set('import', [
      finding('import', { type: 'diagram' }, 'warning', {
        message: 'Unparsable content <mt:Foo> detected, line 42'
      })
    ]);
    diagnostics.set('terminology check', [
      finding('inactive', { type: 'element', elementId: 'Staging' }, 'warning', {
        message: 'Code DEMO-042 is inactive on tx.example.org',
        checkedAt: new Date(2026, 0, 15, 10, 42).getTime()
      }),
      finding('version', { type: 'element', elementId: 'Histology' }, 'info', {
        message: 'Code system version 2025 not available, using 2024'
      })
    ]);
    diagnostics.set('terminology request', [
      finding('server', { type: 'application' }, 'info', {
        message: 'Terminology server tx.example.org unreachable'
      })
    ]);

    get(SERVICES.FINDINGS_LIST).mount(host, { formatTime: () => '10:42' });

    host.querySelector('tr[data-finding-key="lint"] button').click();

    await settle();

    expect(host.querySelectorAll('tr[aria-current="true"]')).toHaveLength(2);

    await page.screenshot({
      element: frame,
      path: '../../docs/screenshots/findings-list.png'
    });
  });
});
