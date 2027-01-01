// The findings list as a plain DOM component, without an editor.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createDiagnosticsStore } from '../../../src/core/index.js';
import { TEXTS, createFindingsList } from '../../../src/findings-list/index.js';

import {
  actionOf,
  applicationFinding,
  cellsOf,
  filterButton,
  finding,
  press,
  rowsOf,
  sketchFindings,
  statusOf
} from './support.js';

/** @type {Array<{ destroy: () => void }>} */
const lists = [];

afterEach(() => {
  while (lists.length) {
    lists.pop().destroy();
  }

  document.body.replaceChildren();
  vi.useRealTimers();
});

function create(options = {}) {
  const store = options.findings ? null : createDiagnosticsStore();

  if (store) {
    for (const item of options.initial || sketchFindings()) {
      store.set(item.source, [ ...store.getBySource(item.source), item ]);
    }
  }

  const onActivate = vi.fn();

  const rest = { ...options };

  delete rest.initial;

  const list = createFindingsList({
    ...(store ? { diagnostics: store } : {}),
    container: document.body,
    onActivate,
    describeElement: (elementId) => ({ Task_1: 'Record clinical staging', EndEvent_1: 'Code histology' })[elementId],
    formatTime: () => '10:42',
    ...rest
  });

  lists.push(list);

  return { list, store, root: list.element, onActivate };
}

const messages = (root) => rowsOf(root).map((row) => row.querySelector('.bpd-list__message').textContent);

describe('findings list component', () => {

  describe('structure', () => {

    it('is a labelled region with a table', () => {
      const { root } = create();

      expect(root.getAttribute('role')).toBe('region');
      expect(document.getElementById(root.getAttribute('aria-labelledby')).textContent).toBe('Findings');
      expect(root.classList.contains('bpd-list')).toBe(true);
      expect(root.parentNode).toBe(document.body);

      const table = root.querySelector('table');

      expect(document.getElementById(table.getAttribute('aria-labelledby')).textContent).toBe('Findings');

      // No ARIA role overrides the native table semantics.
      for (const node of table.querySelectorAll('*')) {
        expect(node.hasAttribute('role')).toBe(false);
      }
    });

    it('has the columns message, element and source', () => {
      const { root } = create();

      const heads = [ ...root.querySelectorAll('thead th') ];

      expect(heads.map((head) => head.textContent)).toEqual([ 'Message', 'Element', 'Source' ]);
      expect(heads.every((head) => head.getAttribute('scope') === 'col')).toBe(true);
    });

    it('shows one row per finding, the most severe first', () => {
      const { root } = create();

      expect(rowsOf(root).map(cellsOf)).toEqual([
        [ 'Error: mt:Annotation requires a non-empty valid "id" attribute', 'Record clinical staging', 'bpmnlint' ],
        [ 'Warning: Unparsable content <mt:Foo> detected, line 42', 'Diagram', 'import' ],
        [ 'Warning: Code DEMO-042 is inactive on tx.example.org', 'Record clinical staging', 'terminology-checkchecked at 10:42' ],
        [ 'Info: Terminology server tx.example.org unreachabletx.example.org, HTTP 503', 'Application', 'terminology-request' ],
        [ 'Info: Code system version 2025 not available, using 2024', 'Code histology', 'terminology-check' ]
      ]);
    });

    it('returns the visible findings in the order of the rows', () => {
      const { root, list } = create();

      const keys = () => rowsOf(root).map((row) => row.getAttribute('data-finding-key'));

      expect(list.getVisibleFindings().map(({ key }) => key)).toEqual(keys());

      list.setFilter({ severities: [ 'info' ] });

      expect(keys()).toEqual([ 'info:server', 'info:histology' ]);
      expect(list.getVisibleFindings().map(({ key }) => key)).toEqual(keys());
    });

    it('lists findings with the scope diagram and application with a readable label', () => {
      const { root } = create();

      const [ , diagram, , application ] = rowsOf(root);

      expect(diagram.children[1].textContent).toBe('Diagram');
      expect(diagram.children[1].classList.contains('bpd-list__cell--scope-diagram')).toBe(true);
      expect(application.children[1].textContent).toBe('Application');
      expect(application.children[1].classList.contains('bpd-list__cell--scope-application')).toBe(true);
    });

    it('makes the message the header of its row', () => {
      const { root } = create();

      for (const row of rowsOf(root)) {
        expect(row.children[0].tagName).toBe('TH');
        expect(row.children[0].getAttribute('scope')).toBe('row');
        expect(row.children[1].tagName).toBe('TD');
      }
    });

    it('names the severity as text and hides the icon from assistive technology', () => {
      const { root } = create();

      const button = rowsOf(root)[0].querySelector('button');

      expect(button.textContent).toBe('Error: mt:Annotation requires a non-empty valid "id" attribute');
      expect(button.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
      expect(button.querySelector('svg').classList.contains('bpd-list__icon--error')).toBe(true);
      expect(button.hasAttribute('aria-label')).toBe(false);
    });

    it('shows the time of the check as a time element', () => {
      const { root } = create();

      const time = root.querySelector('time');

      expect(time.textContent).toBe('checked at 10:42');
      expect(time.getAttribute('datetime')).toBe('2026-01-15T10:42:00.000Z');
      expect(root.querySelectorAll('time')).toHaveLength(1);
    });

    it('writes messages as text, never as markup', () => {
      const { root } = create({
        initial: [ finding('x', { message: '<img src=x onerror=alert(1)>', detail: '<b>bold</b>' }) ]
      });

      expect(root.querySelector('tbody img, tbody b')).toBeNull();
      expect(messages(root)).toEqual([ '<img src=x onerror=alert(1)>' ]);
    });

    it('uses the prefix bpd-list for every class', () => {
      const { root } = create();

      for (const node of [ root, ...root.querySelectorAll('*') ]) {
        for (const name of node.classList) {
          expect(name).toMatch(/^bpd-list(__|$)/);
        }
      }
    });

    it('gives two lists different ids', () => {
      const first = create().root;
      const second = create().root;

      expect(first.getAttribute('aria-labelledby')).not.toBe(second.getAttribute('aria-labelledby'));
    });

    it('labels sources through describeSource', () => {
      const { root } = create({ describeSource: (source) => ({ bpmnlint: 'Lint rules' })[source] });

      expect(rowsOf(root)[0].children[2].textContent).toBe('Lint rules');
      expect([ ...root.querySelectorAll('option') ].map((option) => [ option.value, option.textContent ])).toEqual([
        [ '', 'All sources' ],
        [ 'bpmnlint', 'Lint rules' ],
        [ 'import', 'import' ],
        [ 'terminology-check', 'terminology-check' ],
        [ 'terminology-request', 'terminology-request' ]
      ]);
    });
  });

  describe('filters', () => {

    it('offers one toggle button per severity with its count', () => {
      const { root } = create();

      const group = root.querySelector('[role="group"]');

      expect(group.getAttribute('aria-label')).toBe('Filter by severity');

      expect([ ...group.querySelectorAll('button') ].map((button) => [ button.textContent, button.getAttribute('aria-pressed') ]))
        .toEqual([ [ 'All', 'true' ], [ '1 error', 'false' ], [ '2 warnings', 'false' ], [ '2 infos', 'false' ] ]);

      expect([ ...group.querySelectorAll('button') ].every((button) => button.type === 'button')).toBe(true);
    });

    it('filters by severity', () => {
      const { root, list } = create();

      filterButton(root, 'warning').click();

      expect(filterButton(root, 'warning').getAttribute('aria-pressed')).toBe('true');
      expect(filterButton(root, '').getAttribute('aria-pressed')).toBe('false');
      expect(list.getFilter()).toEqual({ severities: [ 'warning' ], source: null });
      expect(messages(root)).toEqual([
        'Unparsable content <mt:Foo> detected, line 42',
        'Code DEMO-042 is inactive on tx.example.org'
      ]);
    });

    it('combines several severities', () => {
      const { root, list } = create();

      filterButton(root, 'info').click();
      filterButton(root, 'error').click();

      expect(list.getFilter().severities).toEqual([ 'error', 'info' ]);
      expect(rowsOf(root)).toHaveLength(3);

      filterButton(root, 'info').click();

      expect(list.getFilter().severities).toEqual([ 'error' ]);
      expect(rowsOf(root)).toHaveLength(1);
    });

    it('"All" clears the severity filter and keeps the source filter', () => {
      const { root, list } = create({ filter: { severities: [ 'error' ], source: 'terminology-check' } });

      expect(rowsOf(root)).toHaveLength(0);

      filterButton(root, '').click();

      expect(list.getFilter()).toEqual({ severities: [], source: 'terminology-check' });
      expect(rowsOf(root)).toHaveLength(2);
    });

    it('keeps the filter on a click between the buttons', () => {
      const { root, list } = create();

      filterButton(root, 'warning').click();
      filterButton(root, 'warning').parentElement.click();

      expect(list.getFilter()).toEqual({ severities: [ 'warning' ], source: null });
      expect(filterButton(root, 'warning').getAttribute('aria-pressed')).toBe('true');
    });

    it('filters by source through a labelled select', () => {
      const { root, list } = create();

      const select = root.querySelector('select');

      expect(select.getAttribute('aria-label')).toBe('Filter by source');

      select.value = 'terminology-check';
      select.dispatchEvent(new Event('change', { bubbles: true }));

      expect(list.getFilter().source).toBe('terminology-check');
      expect(messages(root)).toEqual([
        'Code DEMO-042 is inactive on tx.example.org',
        'Code system version 2025 not available, using 2024'
      ]);

      // The counts follow the source filter.
      expect(filterButton(root, 'error').textContent).toBe('0 errors');
      expect(filterButton(root, 'warning').textContent).toBe('1 warning');
    });

    it('combines the severity filter with the source filter', () => {
      const { root } = create();

      const select = root.querySelector('select');

      select.value = 'terminology-check';
      select.dispatchEvent(new Event('change', { bubbles: true }));

      filterButton(root, 'info').click();

      expect(messages(root)).toEqual([ 'Code system version 2025 not available, using 2024' ]);
      expect(statusOf(root)).toBe('1 of 5 findings');

      select.value = '';
      select.dispatchEvent(new Event('change', { bubbles: true }));

      expect(messages(root)).toEqual([
        'Terminology server tx.example.org unreachable',
        'Code system version 2025 not available, using 2024'
      ]);
    });

    it('keeps the selected source when its findings go away', () => {
      const { root, list, store } = create({ filter: { source: 'import' } });

      store.clear('import');

      expect(list.getFilter().source).toBe('import');
      expect(root.querySelector('select').value).toBe('import');
      expect(rowsOf(root)).toHaveLength(0);
      expect(statusOf(root)).toBe('0 of 4 findings');
    });

    it('explains an empty list', () => {
      const { root, store } = create({ filter: { severities: [ 'error' ], source: 'import' } });

      const empty = root.querySelector('.bpd-list__empty');

      expect(root.querySelector('table').hidden).toBe(true);
      expect(empty.hidden).toBe(false);
      expect(empty.textContent).toBe(TEXTS.EMPTY_FILTERED);

      store.clearAll();

      expect(empty.textContent).toBe(TEXTS.EMPTY);
      expect(statusOf(root)).toBe('No findings');
    });

    it('setFilter changes the filter from outside', () => {
      const { root, list } = create();

      list.setFilter({ severities: [ 'error' ] });
      list.setFilter({ source: 'bpmnlint' });

      expect(list.getFilter()).toEqual({ severities: [ 'error' ], source: 'bpmnlint' });
      expect(rowsOf(root)).toHaveLength(1);

      list.setFilter({ severities: [], source: null });

      expect(rowsOf(root)).toHaveLength(5);
    });
  });

  describe('status', () => {

    it('announces the count in a status region', () => {
      const { root } = create();

      const status = root.querySelector('[role="status"]');

      expect(status.textContent).toBe('5 findings');
      expect(root.querySelectorAll('[role="status"]')).toHaveLength(1);
      expect(root.querySelector('[role="alert"]')).toBeNull();
    });

    it('updates the count after a change and leaves the focus alone', () => {
      const { root, store } = create();

      const outside = document.createElement('button');

      document.body.append(outside);
      outside.focus();

      const status = root.querySelector('[role="status"]');

      store.set('synthetic', [ finding('new') ]);

      expect(status.textContent).toBe('6 findings');
      expect(root.querySelector('[role="status"]')).toBe(status);
      expect(document.activeElement).toBe(outside);

      store.clearAll();

      expect(status.textContent).toBe('No findings');
      expect(document.activeElement).toBe(outside);
    });

    it('keeps the focus on the filter button that changed the count', () => {
      const { root } = create();

      const button = filterButton(root, 'error');

      button.focus();
      button.click();

      expect(statusOf(root)).toBe('1 of 5 findings');
      expect(document.activeElement).toBe(button);
    });

    it('does not touch the status text if the count stays the same', () => {
      const { root, list } = create();

      const text = root.querySelector('[role="status"]').firstChild;

      list.update();
      list.setCurrentElement('Task_1');

      expect(root.querySelector('[role="status"]').firstChild).toBe(text);
    });
  });

  describe('activation', () => {

    it('offers a native button in every row', () => {
      const { root } = create();

      for (const row of rowsOf(root)) {
        const buttons = row.querySelectorAll('button');

        expect(buttons).toHaveLength(1);
        expect(buttons[0].type).toBe('button');
        expect(buttons[0].tabIndex).toBe(0);
        expect(buttons[0].disabled).toBe(false);
      }
    });

    it('activates a row through its button', () => {
      const { root, onActivate } = create();

      rowsOf(root)[2].querySelector('button').click();

      expect(onActivate).toHaveBeenCalledTimes(1);
      expect(onActivate.mock.calls[0][0].key).toBe('warning:code');
      expect(onActivate.mock.calls[0][1]).toBeInstanceOf(Event);
    });

    it('activates a row through a click on any cell', () => {
      const { root, onActivate } = create();

      rowsOf(root)[0].children[1].click();

      expect(onActivate).toHaveBeenCalledTimes(1);
      expect(onActivate.mock.calls[0][0].key).toBe('error:lint');
    });

    it('renders plain text for a row that cannot be activated', () => {
      const { root, onActivate } = create({ canActivate: (item) => item.scope.type !== 'application' });

      const row = rowsOf(root)[3];

      expect(row.querySelector('button')).toBeNull();
      expect(row.classList.contains('bpd-list__row--activatable')).toBe(false);
      expect(row.children[0].textContent).toContain('Info: Terminology server tx.example.org unreachable');

      row.children[0].click();

      expect(onActivate).not.toHaveBeenCalled();
      expect(root.querySelectorAll('tbody button')).toHaveLength(4);
    });

    it('has no buttons without onActivate', () => {
      const { root } = create({ onActivate: undefined });

      expect(root.querySelectorAll('tbody button')).toHaveLength(0);
      expect(rowsOf(root)).toHaveLength(5);
    });
  });

  describe('keyboard', () => {

    it('moves between rows with the arrow keys, Home and End', () => {
      const { root } = create();

      const buttons = [ ...root.querySelectorAll('tbody button') ];

      buttons[0].focus();

      expect(press(buttons[0], 'ArrowDown').defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(buttons[1]);

      press(buttons[1], 'End');
      expect(document.activeElement).toBe(buttons[4]);

      // The last row has no successor. The focus stays.
      press(buttons[4], 'ArrowDown');
      expect(document.activeElement).toBe(buttons[4]);

      press(buttons[4], 'ArrowUp');
      expect(document.activeElement).toBe(buttons[3]);

      press(buttons[3], 'Home');
      expect(document.activeElement).toBe(buttons[0]);
    });

    it('skips rows that cannot be activated', () => {
      const { root } = create({ canActivate: (item) => item.severity !== 'warning' });

      const buttons = [ ...root.querySelectorAll('tbody button') ];

      expect(buttons).toHaveLength(3);

      buttons[0].focus();
      press(buttons[0], 'ArrowDown');

      expect(document.activeElement).toBe(buttons[1]);
      expect(document.activeElement.textContent).toContain('Info: Terminology server');
    });

    it('leaves other keys and modified keys to the browser', () => {
      const { root } = create();

      const button = root.querySelector('tbody button');

      button.focus();

      expect(press(button, 'Tab').defaultPrevented).toBe(false);
      expect(press(button, 'Enter').defaultPrevented).toBe(false);
      expect(press(button, ' ').defaultPrevented).toBe(false);
      expect(press(button, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(button);
    });

    it('does not handle keys of the filter controls', () => {
      const { root } = create();

      expect(press(filterButton(root, 'error'), 'ArrowDown').defaultPrevented).toBe(false);
      expect(press(root.querySelector('select'), 'ArrowDown').defaultPrevented).toBe(false);
    });
  });

  describe('updates', () => {

    it('follows the changes of a store', () => {
      const { root, store } = create();

      store.set('bpmnlint', []);

      expect(rowsOf(root)).toHaveLength(4);
      expect(filterButton(root, 'error').textContent).toBe('0 errors');
      expect([ ...root.querySelectorAll('option') ].map((option) => option.value))
        .toEqual([ '', 'import', 'terminology-check', 'terminology-request' ]);
    });

    it('follows the service through its store', () => {
      const store = createDiagnosticsStore();

      // The shape of the service: `getAll` and `getStore`, no `subscribe`.
      const service = { getAll: () => store.getAll(), getStore: () => store };

      const list = createFindingsList({ diagnostics: service });

      lists.push(list);

      store.set('synthetic', [ finding('a') ]);

      expect(rowsOf(list.element)).toHaveLength(1);
    });

    it('shows a snapshot of a provider that announces no change', () => {
      const findings = [ finding('a') ];

      const list = createFindingsList({ diagnostics: { getAll: () => findings } });

      lists.push(list);

      findings.push(finding('b'));

      expect(rowsOf(list.element)).toHaveLength(1);

      list.update();

      expect(rowsOf(list.element)).toHaveLength(2);
    });

    it('keeps the rows of findings that did not change', () => {
      const { root, store } = create();

      const before = rowsOf(root);

      store.set('synthetic', [ finding('new', { severity: 'warning' }) ]);

      const after = rowsOf(root);

      expect(after).toHaveLength(6);
      expect(before.every((row) => after.includes(row))).toBe(true);
    });

    it('keeps the focus on a row when other findings change', () => {
      const { root, store } = create();

      const button = rowsOf(root)[2].querySelector('button');

      button.focus();

      store.set('bpmnlint', []);
      store.set('synthetic', [ finding('new') ]);

      expect(document.activeElement).toBe(button);
      expect(button.isConnected).toBe(true);
    });

    // Issue #76. Such a finding stands above the others of its severity.
    it('keeps the focus on a row when an application finding appears above it and goes away', () => {
      const { root, store } = create();

      const button = rowsOf(root)[1].querySelector('button');

      button.focus();

      store.set('synthetic', [ applicationFinding('server', { label: 'Retry', onClick() {} }) ]);

      expect(rowsOf(root)[1].getAttribute('data-finding-key')).toBe('server');
      expect(rowsOf(root)[2].contains(button)).toBe(true);
      expect(document.activeElement).toBe(button);

      store.clear('synthetic');

      expect(rowsOf(root)[1].contains(button)).toBe(true);
      expect(document.activeElement).toBe(button);
    });

    it('keeps the focus on an action when another application finding appears above it and goes away', () => {
      const { root, store } = create();

      const retry = { label: 'Retry', onClick() {} };

      store.set('synthetic', [ applicationFinding('server', retry) ]);

      const action = actionOf(root, 'server');

      action.focus();

      store.set('a-source', [ applicationFinding('registry', retry, { source: 'a-source' }) ]);

      expect(rowsOf(root).slice(1, 3).map((row) => row.getAttribute('data-finding-key'))).toEqual([ 'registry', 'server' ]);
      expect(document.activeElement).toBe(action);

      store.clear('a-source');

      expect(document.activeElement).toBe(action);
    });

    it('moves the focus to a neighbour when the focused row goes away', () => {
      const { root, store } = create();

      rowsOf(root)[1].querySelector('button').focus();

      store.clear('import');

      expect(root.contains(document.activeElement)).toBe(true);
      expect(document.activeElement.textContent).toBe('Warning: Code DEMO-042 is inactive on tx.example.org');
    });

    it('moves the focus to the list when the last row goes away', () => {
      const { root, store } = create();

      rowsOf(root)[0].querySelector('button').focus();

      store.clearAll();

      expect(document.activeElement).toBe(root);
      expect(root.tabIndex).toBe(-1);
    });

    it('keeps the focus on a finding whose row is rendered again', () => {
      const { root, store } = create();

      rowsOf(root)[0].querySelector('button').focus();

      store.set('bpmnlint', [ { ...sketchFindings()[2], message: 'Changed synthetic message' } ]);

      expect(document.activeElement.textContent).toBe('Error: Changed synthetic message');
      expect(rowsOf(root)[0].contains(document.activeElement)).toBe(true);
    });

    it('update() computes the labels again', () => {
      const labels = { Task_1: 'Before' };

      const { root, list } = create({ describeElement: (elementId) => labels[elementId] });

      labels.Task_1 = 'After';
      list.update();

      expect(rowsOf(root)[0].children[1].textContent).toBe('After');
    });

    it('marks the rows of the current element', () => {
      const { root, list } = create();

      list.setCurrentElement('Task_1');

      expect(rowsOf(root).map((row) => row.getAttribute('aria-current')))
        .toEqual([ 'true', null, 'true', null, null ]);

      list.setCurrentElement(null);

      expect(root.querySelector('[aria-current]')).toBeNull();
    });
  });

  describe('fixed findings', () => {

    it('renders a fixed list and replaces it', () => {
      const { root, list } = create({ findings: sketchFindings() });

      expect(rowsOf(root)).toHaveLength(5);

      list.setFindings([ finding('only') ]);

      expect(messages(root)).toEqual([ 'Synthetic finding only' ]);
      expect(list.getVisibleFindings().map(({ key }) => key)).toEqual([ 'only' ]);

      list.setFindings(null);

      expect(statusOf(root)).toBe('No findings');
    });

    it('shows two findings with the same key', () => {
      const { root } = create({ findings: [ finding('same'), finding('same', { message: 'Second' }) ] });

      expect(messages(root)).toEqual([ 'Synthetic finding same', 'Second' ]);
      expect(rowsOf(root).map((row) => row.getAttribute('data-finding-key'))).toEqual([ 'same', 'same#2' ]);
    });
  });

  describe('options', () => {

    it('translates every text', () => {
      const translate = (template, replacements = {}) =>
        `«${template.replace(/{([^}]+)}/g, (match, name) => replacements[name])}»`;

      const { root } = create({ translate });

      const texts = [
        root.querySelector('.bpd-list__title').textContent,
        statusOf(root),
        root.querySelector('[role="group"]').getAttribute('aria-label'),
        root.querySelector('select').getAttribute('aria-label'),
        ...[ ...root.querySelectorAll('.bpd-list__filter-label, thead th, option:first-child, time') ]
          .map((node) => node.textContent),
        ...rowsOf(root).map((row) => row.querySelector('.bpd-list__severity').textContent.replace(/: $/, '')),
        rowsOf(root)[1].children[1].textContent,
        rowsOf(root)[3].children[1].textContent
      ];

      for (const text of texts) {
        expect(text).toMatch(/^«.*»$/);
      }

      expect(statusOf(root)).toBe('«5 findings»');
    });

    it('rejects diagnostics without getAll', () => {
      expect(() => createFindingsList({ diagnostics: {} })).toThrow(TypeError);
      expect(() => createFindingsList({ diagnostics: 'store' })).toThrow(/bpmPlusDiagnostics/);
    });

    it('renders without a container', () => {
      const list = createFindingsList({ findings: sketchFindings() });

      lists.push(list);

      expect(list.element.isConnected).toBe(false);
      expect(rowsOf(list.element)).toHaveLength(5);
    });

    it('adds the date to the time of a check on another day', () => {
      vi.useFakeTimers({ now: new Date(2026, 11, 22, 9, 0), toFake: [ 'Date' ] });

      const textOf = (checkedAt, format) => `checked at ${new Intl.DateTimeFormat(undefined, format).format(checkedAt)}`;

      const yesterday = new Date(2026, 11, 21, 17, 40);
      const today = new Date(2026, 11, 22, 8, 55);

      const list = createFindingsList({
        findings: [ finding('a', { checkedAt: yesterday.getTime() }), finding('b', { checkedAt: today.getTime() }) ]
      });

      lists.push(list);

      expect([ ...list.element.querySelectorAll('time') ].map((time) => time.textContent)).toEqual([
        textOf(yesterday, { dateStyle: 'short', timeStyle: 'short' }),
        textOf(today, { timeStyle: 'short' })
      ]);
    });

    it('ignores a checkedAt that is no time', () => {
      const list = createFindingsList({
        findings: [ finding('a', { checkedAt: Number.NaN }), finding('b', { checkedAt: 8.7e15 }) ]
      });

      lists.push(list);

      expect(list.element.querySelector('time')).toBeNull();
    });
  });

  describe('destroy', () => {

    it('removes the list and stops following the store', () => {
      const { root, list, store } = create();

      list.destroy();
      list.destroy();

      expect(root.isConnected).toBe(false);

      store.clearAll();

      expect(rowsOf(root)).toHaveLength(5);
    });

    it('ignores update() of a host that still holds the list', () => {
      const { root, list, store } = create();

      list.destroy();
      store.clearAll();
      list.update();

      expect(rowsOf(root)).toHaveLength(5);
    });

    // A shared store outlives the list. It must not keep the list alive.
    it('removes its listener from the store, once', () => {
      const unsubscribe = vi.fn();

      const subscribe = vi.fn(() => unsubscribe);

      const list = createFindingsList({ diagnostics: { getAll: () => [], subscribe } });

      expect(subscribe).toHaveBeenCalledTimes(1);
      expect(unsubscribe).not.toHaveBeenCalled();

      list.destroy();
      list.destroy();

      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });
  });
});
