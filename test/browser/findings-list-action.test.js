// The action of an application finding in the list, with real keys, a real
// pointer and layout (issue #64), and the place of its row (issue #76).
//
// The logic is covered in test/unit/findings-list/action.test.js. The matrix
// cases a and e show the list next to the banner.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';

import 'bpmn-js/dist/assets/diagram-js.css';
import '../../src/findings-list/findings-list.css';

import { SERVICES, createDiagnosticsStore } from '../../src/core/index.js';
import FindingsListModule, { createFindingsList } from '../../src/findings-list/index.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../helpers/index.js';

beforeAll(async () => {
  await page.viewport(1280, 800);
});

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

const server = (action, extra = {}) => ({
  key: 'server',
  severity: 'warning',
  scope: { type: 'application' },
  message: 'Synthetic server is unreachable.',
  action,
  ...extra
});

const element = (key, elementId, severity = 'error') => ({
  key,
  severity,
  scope: { type: 'element', elementId },
  message: `Synthetic finding ${key}.`
});

function createHost(width = '880px') {
  const host = document.createElement('div');

  Object.assign(host.style, { width, height: '190px' });

  document.body.append(host);
  cleanups.push(() => host.remove());

  return host;
}

// A list without an editor. Every row can be activated.
function standalone(findings, { width, ...options } = {}) {
  const host = createHost(width);
  const store = createDiagnosticsStore();
  const onActivate = vi.fn();

  const report = (...items) => store.set('synthetic', items);

  report(...findings);

  const list = createFindingsList({ container: host, diagnostics: store, onActivate, ...options });

  cleanups.push(() => list.destroy());

  return {
    host,
    list,
    report,
    onActivate,
    action: () => host.querySelector('.bpd-list__action'),
    row: (key) => host.querySelector(`tr[data-finding-key="${key}"]`)
  };
}

const KEYS = [ [ 'Enter', '{Enter}' ], [ 'Space', ' ' ] ];

describe('action of an application finding in the list', () => {

  it.each(KEYS)('runs with %s and navigates nowhere, next to a row button', async (name, key) => {
    const onClick = vi.fn();

    const { action, onActivate, row } = standalone([ server({ label: 'Retry', onClick }) ]);

    row('server').querySelector('.bpd-list__finding').focus();

    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(action());

    await userEvent.keyboard(key);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onActivate).not.toHaveBeenCalled();

    // The row button keeps its own reaction to the same key.
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    await userEvent.keyboard(key);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it('runs with the pointer and navigates nowhere', async () => {
    const onClick = vi.fn();

    const { action, onActivate, row } = standalone([ server({ label: 'Retry', onClick }) ]);

    await userEvent.click(action());

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onActivate).not.toHaveBeenCalled();

    await userEvent.click(row('server').children[1]);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it('is a tab stop of the list of the service and leaves the selection alone', async () => {
    const host = createHost();
    const onClick = vi.fn();

    const { get } = await bootstrapBpmnModeler({ modules: [ FindingsListModule ], xml: simpleBpmn });

    get(SERVICES.CORE).set('synthetic', [ element('a', 'Task_1'), server({ label: 'Retry', onClick }) ]);
    get(SERVICES.FINDINGS_LIST).mount(host);

    host.querySelector('tr[data-finding-key="a"] button').focus();
    await userEvent.keyboard('{Enter}');

    const selected = get('selection').get().map(({ id }) => id);

    expect(selected).toEqual([ 'Task_1' ]);

    // The row of the application finding is plain text. Its action follows.
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement.textContent).toBe('Retry');

    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');

    expect(onClick).toHaveBeenCalledTimes(2);
    expect(get('selection').get().map(({ id }) => id)).toEqual(selected);
    expect(document.activeElement.textContent).toBe('Retry');

    // The last stop of the list.
    await userEvent.keyboard('{Tab}');
    expect(host.contains(document.activeElement)).toBe(false);
  });

  it.each(KEYS)('moves the focus to the list when it removes its finding, and a second %s starts nothing', async (name, key) => {
    const other = vi.fn();

    const rest = [ element('a', 'Task_1'), server({ label: 'Sign in', onClick: other }, { key: 'other' }) ];

    const { list, report, row, onActivate } = standalone([]);

    report(...rest, server({ label: 'Retry', onClick: () => report(...rest) }));

    row('server').querySelector('.bpd-list__action').focus();

    await userEvent.keyboard(key);

    expect(row('server')).toBeNull();
    expect(document.activeElement).toBe(list.element);

    // The user sees where the focus is.
    expect(getComputedStyle(list.element).outlineStyle).toBe('solid');
    expect(parseFloat(getComputedStyle(list.element).outlineWidth)).toBeGreaterThanOrEqual(2);

    await userEvent.keyboard(key);

    expect(other).not.toHaveBeenCalled();
    expect(onActivate).not.toHaveBeenCalled();

    // The Tab key continues in the list.
    await userEvent.keyboard('{Tab}');

    expect(document.activeElement).toBe(list.element.querySelector('.bpd-list__filter'));
  });

  // The table header is sticky. Without a scroll padding the browser scrolls a
  // control to the top edge of the content. The header covers it there.
  it('is not covered by the table header when the focus moves up, and neither is a row button', async () => {
    const findings = Array.from({ length: 12 }, (_, index) => (
      server({ label: 'Retry', onClick() {} }, { key: `server-${index}` })
    ));

    const { host } = standalone(findings);

    const controls = [ ...host.querySelectorAll('tbody button') ].reverse();
    const covered = [];

    controls[0].focus();

    // The rows do not fit. The way up has to scroll.
    expect(host.querySelector('.bpd-list__body').scrollTop).toBeGreaterThan(0);

    for (const control of controls.slice(1)) {
      await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
      expect(document.activeElement).toBe(control);

      const { outlineOffset, outlineWidth } = getComputedStyle(control);
      const ring = parseFloat(outlineOffset) + parseFloat(outlineWidth);

      if (control.getBoundingClientRect().top - ring < host.querySelector('thead th').getBoundingClientRect().bottom) {
        covered.push(control.className);
      }
    }

    expect(controls).toHaveLength(24);
    expect(covered).toEqual([]);
  });

  // Issue #76. Ten warnings do not fit into the list.
  describe('with more findings than the list can show', () => {

    const warnings = () => Array.from({ length: 10 }, (_, index) => element(`w${index}`, 'Task_1', 'warning'));

    const unreachable = () => server({ label: 'Retry', onClick() {} });

    it('is in view without scrolling, below the errors and below the table header', () => {
      const { host, action, row } = standalone([ ...warnings(), unreachable(), element('e', 'Task_1') ]);

      const body = host.querySelector('.bpd-list__body');

      expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
      expect(body.scrollTop).toBe(0);

      const top = host.querySelector('thead th').getBoundingClientRect().bottom;
      const bottom = body.getBoundingClientRect().top + body.clientHeight;

      for (const node of [ row('server'), action() ]) {
        expect(node.getBoundingClientRect().top).toBeGreaterThanOrEqual(top);
        expect(node.getBoundingClientRect().bottom).toBeLessThanOrEqual(bottom);
      }

      expect(row('server').previousElementSibling).toBe(row('e'));
    });

    it('leaves the focus on the finding of the user when it appears and goes away', async () => {
      const { report, row, onActivate } = standalone(warnings());

      const button = row('w2').querySelector('button');

      button.focus();

      report(...warnings(), unreachable());

      expect(row('server').nextElementSibling).toBe(row('w0'));
      expect(document.activeElement).toBe(button);

      await userEvent.keyboard('{Enter}');

      report(...warnings());

      expect(document.activeElement).toBe(button);

      await userEvent.keyboard('{Enter}');

      expect(onActivate.mock.calls.map(([ finding ]) => finding.key)).toEqual([ 'w2', 'w2' ]);
    });
  });

  it('has the label as its name and the finding as its description', async () => {
    const { host } = standalone([
      server({ label: 'Retry', onClick() {} }),
      server({ label: 'Retry', onClick() {} }, { key: 'registry', message: 'Synthetic registry is unreachable.' })
    ]);

    const buttons = page.elementLocator(host).getByRole('button', { name: 'Retry', exact: true });

    expect(buttons.elements()).toHaveLength(2);

    const descriptions = [];

    for (const button of buttons.elements()) {
      await expect.element(page.elementLocator(button)).toHaveAccessibleDescription(/unreachable/);

      descriptions.push(document.getElementById(button.getAttribute('aria-describedby')).textContent);
    }

    expect(new Set(descriptions).size).toBe(2);

    // The header of the row is the message, without the action.
    await expect.element(page.elementLocator(host).getByRole('rowheader', {
      name: 'Warning: Synthetic server is unreachable.',
      exact: true
    })).toBeVisible();
  });

  describe('styles', () => {

    afterEach(async () => {
      await cdp().send('Emulation.setEmulatedMedia', { features: [] });
    });

    it.each([
      [ 'the source', {}, '.bpd-list__source-name' ],
      [ 'the time', { checkedAt: 0 }, '.bpd-list__time' ]
    ])('is a target of at least 24 px on a line of its own below %s', (name, extra, above) => {
      const { action, row } = standalone([ server({ label: 'Go', onClick() {} }, extra) ]);

      const box = action().getBoundingClientRect();

      expect(box.height).toBeGreaterThanOrEqual(24);
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.top).toBeGreaterThanOrEqual(row('server').querySelector(above).getBoundingClientRect().bottom);
    });

    it('leaves the height of the other rows as it is', () => {
      const rows = [ element('a', 'Task_1'), server(undefined) ];

      const before = standalone(rows);
      const after = standalone([ rows[0], server({ label: 'Retry', onClick() {} }) ]);

      const heightOf = ({ row }, key) => row(key).getBoundingClientRect().height;

      expect(heightOf(after, 'a')).toBe(heightOf(before, 'a'));
      expect(heightOf(after, 'server')).toBeGreaterThan(heightOf(before, 'server'));
    });

    it('stays inside its cell with a long label in a narrow list', () => {
      const { action, list } = standalone([
        server({ label: 'Verbindung zum synthetischen Terminologieserver erneut versuchen', onClick() {} })
      ], { width: '360px' });

      const box = action().getBoundingClientRect();
      const cell = action().parentElement.getBoundingClientRect();
      const body = list.element.querySelector('.bpd-list__body');

      expect(box.left).toBeGreaterThanOrEqual(cell.left);
      expect(box.right).toBeLessThanOrEqual(cell.right);
      expect(box.bottom).toBeLessThanOrEqual(cell.bottom);
      expect(action().scrollWidth).toBeLessThanOrEqual(action().clientWidth);
      expect(body.scrollWidth).toBe(body.clientWidth);
    });

    it('shows a focus ring', async () => {
      const { action, row } = standalone([ server({ label: 'Retry', onClick() {} }) ]);

      row('server').querySelector('.bpd-list__finding').focus();

      await userEvent.keyboard('{Tab}');

      expect(document.activeElement).toBe(action());
      expect(getComputedStyle(action()).outlineStyle).toBe('solid');
      expect(parseFloat(getComputedStyle(action()).outlineWidth)).toBeGreaterThanOrEqual(2);
    });

    it('stays visible in the forced colours mode', async () => {
      await cdp().send('Emulation.setEmulatedMedia', {
        features: [ { name: 'forced-colors', value: 'active' } ]
      });

      expect(matchMedia('(forced-colors: active)').matches).toBe(true);

      const { action, list } = standalone([ server({ label: 'Retry', onClick() {} }) ]);

      const style = getComputedStyle(action());

      expect(style.borderTopStyle).toBe('solid');
      expect(style.borderTopColor).not.toBe(getComputedStyle(list.element).backgroundColor);
      expect(style.color).not.toBe(style.backgroundColor);
    });
  });
});
