// Collapsing the findings list to its header (issue #62), without an editor.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createDiagnosticsStore } from '../../../src/core/index.js';
import { createFindingsList } from '../../../src/findings-list/index.js';

import { filterButton, finding, rowsOf, sketchFindings, statusOf } from './support.js';

/** @type {Array<{ destroy: () => void }>} */
const lists = [];

afterEach(() => {
  while (lists.length) {
    lists.pop().destroy();
  }

  document.body.replaceChildren();
});

function create(options = {}) {
  const list = createFindingsList({
    container: document.body,
    findings: sketchFindings(),
    onActivate() {},
    formatTime: () => '10:42',
    ...options
  });

  lists.push(list);

  const root = list.element;

  return { list, root, ...partsOf(root) };
}

function partsOf(root) {
  return {
    button: root.querySelector('.bpd-list__toggle'),
    counts: root.querySelector('.bpd-list__counts'),
    title: root.querySelector('.bpd-list__title'),
    status: root.querySelector('[role="status"]'),
    severities: root.querySelector('.bpd-list__severities'),
    source: root.querySelector('.bpd-list__source'),
    body: root.querySelector('.bpd-list__body')
  };
}

// The markup of a list before issue #62. The icons are pinned in
// test/unit/shared/severity.test.js.
const MARKUP_WITHOUT_COLLAPSING = [
  '<section class="bpd-list" role="region" aria-labelledby="ID-title" tabindex="-1">',
  '<div class="bpd-list__header">',
  '<span class="bpd-list__title" id="ID-title">Findings</span>',
  '<span class="bpd-list__status" role="status">2 findings</span>',
  '<div class="bpd-list__severities" role="group" aria-label="Filter by severity">',
  '<button class="bpd-list__filter" type="button" data-severity="" aria-pressed="true">',
  '<span class="bpd-list__filter-label">All</span>',
  '</button>',
  '<button class="bpd-list__filter bpd-list__filter--error" type="button" data-severity="error" aria-pressed="false">',
  '<svg class="bpd-list__icon bpd-list__icon--error">',
  '</svg>',
  '<span class="bpd-list__filter-label">1 error</span>',
  '</button>',
  '<button class="bpd-list__filter bpd-list__filter--warning" type="button" data-severity="warning" aria-pressed="false">',
  '<svg class="bpd-list__icon bpd-list__icon--warning">',
  '</svg>',
  '<span class="bpd-list__filter-label">0 warnings</span>',
  '</button>',
  '<button class="bpd-list__filter bpd-list__filter--info" type="button" data-severity="info" aria-pressed="false">',
  '<svg class="bpd-list__icon bpd-list__icon--info">',
  '</svg>',
  '<span class="bpd-list__filter-label">1 info</span>',
  '</button>',
  '</div>',
  '<select class="bpd-list__source" aria-label="Filter by source" data-sources="[&quot;synthetic&quot;]">',
  '<option value="">All sources</option>',
  '<option value="synthetic">synthetic</option>',
  '</select>',
  '</div>',
  '<div class="bpd-list__body">',
  '<table class="bpd-list__table" aria-labelledby="ID-title">',
  '<thead>',
  '<tr>',
  '<th class="bpd-list__head bpd-list__head--message" scope="col">Message</th>',
  '<th class="bpd-list__head bpd-list__head--element" scope="col">Element</th>',
  '<th class="bpd-list__head bpd-list__head--source" scope="col">Source</th>',
  '</tr>',
  '</thead>',
  '<tbody>',
  '<tr class="bpd-list__row bpd-list__row--error bpd-list__row--activatable" data-finding-key="a">',
  '<th class="bpd-list__cell bpd-list__cell--message" scope="row">',
  '<button class="bpd-list__finding" type="button">',
  '<svg class="bpd-list__icon bpd-list__icon--error">',
  '</svg>',
  '<span class="bpd-list__severity">Error: </span>',
  '<span class="bpd-list__message">Synthetic finding a</span>',
  '</button>',
  '<span class="bpd-list__detail">Synthetic detail</span>',
  '</th>',
  '<td class="bpd-list__cell bpd-list__cell--element bpd-list__cell--scope-element">Task_1</td>',
  '<td class="bpd-list__cell bpd-list__cell--source">',
  '<span class="bpd-list__source-name">synthetic</span>',
  '</td>',
  '</tr>',
  '<tr class="bpd-list__row bpd-list__row--info" data-finding-key="b">',
  '<th class="bpd-list__cell bpd-list__cell--message" scope="row">',
  '<span class="bpd-list__finding">',
  '<svg class="bpd-list__icon bpd-list__icon--info">',
  '</svg>',
  '<span class="bpd-list__severity">Info: </span>',
  '<span class="bpd-list__message">Synthetic finding b</span>',
  '</span>',
  '</th>',
  '<td class="bpd-list__cell bpd-list__cell--element bpd-list__cell--scope-application">Application</td>',
  '<td class="bpd-list__cell bpd-list__cell--source">',
  '<span class="bpd-list__source-name">synthetic</span>',
  '</td>',
  '</tr>',
  '</tbody>',
  '</table>',
  '<p class="bpd-list__empty" hidden="">',
  '</p>',
  '</div>',
  '</section>'
];

function markupOf(root) {
  return root.outerHTML
    .replace(/bpd-list-\d+/g, 'ID')
    .replace(/<svg[^>]*?class="([^"]*)"[^>]*>.*?<\/svg>/g, '<svg class="$1"></svg>')
    .replaceAll('><', '>\n<')
    .split('\n');
}

describe('a list that is not collapsible', () => {

  const pinned = {
    findings: [
      finding('a', { detail: 'Synthetic detail' }),
      finding('b', { severity: 'info', scope: { type: 'application' } })
    ],
    canActivate: (item) => item.key === 'a'
  };

  it.each([
    [ 'without the options', {} ],
    [ 'with collapsible: false', { collapsible: false } ],
    [ 'with missing values', { collapsible: undefined, collapsed: null, onToggle: undefined } ],
    [ 'with collapsed alone', { collapsed: true } ]
  ])('has the same DOM as before: %s', (name, options) => {
    const { root } = create({ ...pinned, ...options });

    expect(markupOf(root)).toEqual(MARKUP_WITHOUT_COLLAPSING);
  });

  it('ignores setCollapsed and toggle', () => {
    const onToggle = vi.fn();
    const { list, root } = create({ ...pinned, collapsed: true, onToggle });

    expect(list.isCollapsed()).toBe(false);
    expect(list.setCollapsed(true)).toBe(false);
    expect(list.toggle()).toBe(false);
    expect(list.isCollapsed()).toBe(false);

    expect(onToggle).not.toHaveBeenCalled();
    expect(markupOf(root)).toEqual(MARKUP_WITHOUT_COLLAPSING);
  });
});

describe('a collapsible list', () => {

  it('starts expanded and shows what a list without the option shows', () => {
    const { list, root, button, counts, severities, source, body } = create({ collapsible: true });

    expect(list.isCollapsed()).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(root.classList.contains('bpd-list--collapsed')).toBe(false);
    expect([ severities, source, body ].map((node) => node.hidden)).toEqual([ false, false, false ]);
    expect(rowsOf(root)).toHaveLength(5);

    // The filter buttons show the counts already.
    expect(counts.hidden).toBe(true);
  });

  it('has a native button whose name is the title', () => {
    const { root, button, title, body } = create({ collapsible: true });

    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.textContent).toBe('Findings');
    expect(button.hasAttribute('aria-label')).toBe(false);
    expect(button.contains(title)).toBe(true);

    // The arrow is decorative.
    expect(button.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
    expect(button.querySelector('svg').getAttribute('focusable')).toBe('false');

    // The button controls the content. The table and the region keep their name.
    expect(document.getElementById(button.getAttribute('aria-controls'))).toBe(body);
    expect(document.getElementById(root.getAttribute('aria-labelledby'))).toBe(title);
    expect(document.getElementById(root.querySelector('table').getAttribute('aria-labelledby'))).toBe(title);
  });

  it('is the first control of the list', () => {
    const { root, button } = create({ collapsible: true });

    expect(root.querySelector('button, select')).toBe(button);
  });

  it('gives two lists different ids', () => {
    const first = create({ collapsible: true });
    const second = create({ collapsible: true });

    expect(first.body.id).not.toBe(second.body.id);
    expect(second.button.getAttribute('aria-controls')).toBe(second.body.id);
  });

  it('collapses and expands on a click', () => {
    const { list, root, button, severities, source, body } = create({ collapsible: true });

    button.click();

    expect(list.isCollapsed()).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.classList.contains('bpd-list--collapsed')).toBe(true);
    expect([ severities, source, body ].map((node) => node.hidden)).toEqual([ true, true, true ]);

    button.click();

    expect(list.isCollapsed()).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(root.classList.contains('bpd-list--collapsed')).toBe(false);
    expect([ severities, source, body ].map((node) => node.hidden)).toEqual([ false, false, false ]);
  });

  it('starts collapsed with the option collapsed', () => {
    const onToggle = vi.fn();
    const { list, root, button, body } = create({ collapsible: true, collapsed: true, onToggle });

    expect(list.isCollapsed()).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.classList.contains('bpd-list--collapsed')).toBe(true);
    expect(body.hidden).toBe(true);

    // The start is no change.
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('uses the prefix bpd-list for every class', () => {
    const { root } = create({ collapsible: true, collapsed: true });

    for (const node of [ root, ...root.querySelectorAll('[class]') ]) {
      for (const name of node.classList) {
        expect(name).toMatch(/^bpd-list(__|--|$)/);
      }
    }
  });
});

describe('the header of a collapsed list', () => {

  it('shows the title, the total and the counts per severity', () => {
    const { title, status, counts } = create({ collapsible: true, collapsed: true });

    expect(title.textContent).toBe('Findings');
    expect(status.textContent).toBe('5 findings');
    expect(counts.hidden).toBe(false);
    expect(counts.textContent).toBe('1 error, 2 warnings, 2 infos');
  });

  it('counts every finding, also the ones that a filter hides', () => {
    const { list, status, counts } = create({
      collapsible: true,
      collapsed: true,
      filter: { severities: [ 'info' ], source: 'terminology-request' }
    });

    // The filter must not hide the error from the header.
    expect(status.textContent).toBe('1 of 5 findings');
    expect(counts.textContent).toBe('1 error, 2 warnings, 2 infos');

    list.setFilter(null);

    expect(counts.textContent).toBe('1 error, 2 warnings, 2 infos');
  });

  it('is empty without findings', () => {
    const { status, counts } = create({ collapsible: true, collapsed: true, findings: [] });

    expect(status.textContent).toBe('No findings');
    expect(counts.textContent).toBe('');
  });

  it('ignores what the table ignores', () => {
    const { list, status, counts } = create({ collapsible: true, collapsed: true });

    list.setFindings([ finding('a'), null, finding('b', { severity: 'fatal' }) ]);

    expect(status.textContent).toBe('1 finding');
    expect(counts.textContent).toBe('1 error');
  });

  it('keeps the counts out of the live region', () => {
    const { status, counts } = create({ collapsible: true, collapsed: true });

    // The status announces the total. The counts would repeat it.
    expect(status.contains(counts)).toBe(false);
    expect(counts.closest('[aria-live], [role="status"]')).toBeNull();
  });
});

describe('a change while the list is collapsed', () => {

  function createWithStore(options) {
    const store = createDiagnosticsStore();

    store.set('synthetic', [ finding('a') ]);

    return {
      store,
      ...create({ findings: undefined, diagnostics: store, collapsible: true, collapsed: true, ...options })
    };
  }

  function expectCollapsed({ list, button, body, severities, source, root }) {
    expect(list.isCollapsed()).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.classList.contains('bpd-list--collapsed')).toBe(true);
    expect([ severities, source, body ].map((node) => node.hidden)).toEqual([ true, true, true ]);
  }

  it('new findings update the header and never expand the list', () => {
    const onToggle = vi.fn();
    const created = createWithStore({ onToggle });
    const { store, root, status, counts } = created;

    expect(statusOf(root)).toBe('1 finding');

    store.set('import', [ finding('b', { source: 'import', severity: 'warning' }) ]);

    // The same live region has a new text. It is not hidden.
    expect(root.querySelector('[role="status"]')).toBe(status);
    expect(status.textContent).toBe('2 findings');
    expect(status.closest('[hidden]')).toBeNull();
    expect(counts.textContent).toBe('1 error, 1 warning');

    expectCollapsed(created);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('setFilter, setFindings, setCurrentElement and update never expand the list', () => {
    const onToggle = vi.fn();
    const created = create({ collapsible: true, collapsed: true, onToggle });
    const { list, status } = created;

    list.setFilter({ severities: [ 'error' ] });

    expect(status.textContent).toBe('1 of 5 findings');
    expectCollapsed(created);

    list.setCurrentElement('Task_1');
    expectCollapsed(created);

    list.update();
    expectCollapsed(created);

    list.setFindings([ finding('a'), finding('b') ]);

    expect(status.textContent).toBe('2 findings');
    expectCollapsed(created);

    expect(onToggle).not.toHaveBeenCalled();
  });

  it('shows the current rows after it expands', () => {
    const { store, list, root } = createWithStore();

    store.set('import', [ finding('b', { source: 'import', severity: 'warning' }) ]);
    list.setCurrentElement('Task_1');
    list.setCollapsed(false);

    expect(rowsOf(root).map((row) => row.dataset.findingKey)).toEqual([ 'a', 'b' ]);
    expect(rowsOf(root).every((row) => row.getAttribute('aria-current') === 'true')).toBe(true);
  });
});

describe('the focus', () => {

  it.each([
    [ 'a row', (root) => root.querySelector('.bpd-list__finding') ],
    [ 'a filter button', (root) => filterButton(root, 'warning') ],
    [ 'the source filter', (root) => root.querySelector('.bpd-list__source') ],
    [ 'the list itself', (root) => root ]
  ])('moves from %s to the button when code collapses the list', (name, pick) => {
    const { list, root, button, body } = create({ collapsible: true });

    pick(root).focus();

    expect(document.activeElement).toBe(pick(root));

    // The focus moves before the content is hidden. A browser drops the focus
    // of a hidden element.
    const hiddenOnFocus = [];

    button.addEventListener('focus', () => hiddenOnFocus.push(body.hidden));

    list.setCollapsed(true);

    expect(document.activeElement).toBe(button);
    expect(hiddenOnFocus).toEqual([ false ]);
  });

  it('stays outside the list when code collapses it', () => {
    const outside = document.createElement('input');

    document.body.append(outside);

    const { list } = create({ collapsible: true });

    outside.focus();
    list.setCollapsed(true);

    expect(document.activeElement).toBe(outside);

    list.setCollapsed(false);

    expect(document.activeElement).toBe(outside);
  });

  it('stays on the button when the user collapses and expands', () => {
    const { button } = create({ collapsible: true });

    button.focus();
    button.click();

    expect(document.activeElement).toBe(button);

    button.click();

    expect(document.activeElement).toBe(button);
  });
});

describe('setCollapsed, toggle and onToggle', () => {

  it('return the new state and report every change once', () => {
    const onToggle = vi.fn();
    const { list, button } = create({ collapsible: true, onToggle });

    expect(list.setCollapsed(true)).toBe(true);
    expect(list.setCollapsed(true)).toBe(true);
    expect(onToggle.mock.calls).toEqual([ [ { collapsed: true } ] ]);

    expect(list.toggle()).toBe(false);
    expect(list.setCollapsed(false)).toBe(false);
    expect(onToggle.mock.calls).toEqual([ [ { collapsed: true } ], [ { collapsed: false } ] ]);

    button.click();

    expect(onToggle).toHaveBeenCalledTimes(3);
    expect(onToggle).toHaveBeenLastCalledWith({ collapsed: true });
  });

  it('onToggle runs after the DOM has the new state', () => {
    const seen = [];

    const { list, body, button } = create({
      collapsible: true,
      onToggle: ({ collapsed }) => seen.push([ collapsed, list.isCollapsed(), body.hidden, button.getAttribute('aria-expanded') ])
    });

    list.toggle();
    list.toggle();

    expect(seen).toEqual([ [ true, true, true, 'false' ], [ false, false, false, 'true' ] ]);
  });

  it('ignores an onToggle that is no function', () => {
    const { list } = create({ collapsible: true, onToggle: 'no function' });

    expect(list.toggle()).toBe(true);
  });

  it.each([ undefined, null, 0, 1, '', 'true', {} ])('setCollapsed rejects %j', (value) => {
    const onToggle = vi.fn();

    for (const collapsible of [ true, false ]) {
      const { list } = create({ collapsible, onToggle });

      expect(() => list.setCollapsed(value)).toThrow(new TypeError('"collapsed" must be a boolean.'));
      expect(list.isCollapsed()).toBe(false);
    }

    expect(onToggle).not.toHaveBeenCalled();
  });

  it.each([ 'collapsible', 'collapsed' ])('the option %s must be a boolean', (name) => {
    const store = createDiagnosticsStore();

    const subscribe = vi.spyOn(store, 'subscribe');

    for (const value of [ 0, 1, '', 'true', {} ]) {
      expect(() => createFindingsList({ container: document.body, diagnostics: store, [name]: value }))
        .toThrow(new TypeError(`"${name}" must be a boolean.`));
    }

    // A failed call leaves nothing behind.
    expect(subscribe).not.toHaveBeenCalled();
    expect(document.body.childElementCount).toBe(0);
  });
});

describe('destroy', () => {

  it('leaves nothing behind and makes the controls silent', () => {
    const onToggle = vi.fn();
    const { list, root, button } = create({ collapsible: true, onToggle });

    list.setCollapsed(true);
    onToggle.mockClear();

    list.destroy();

    expect(document.body.childElementCount).toBe(0);

    button.click();

    expect(list.setCollapsed(false)).toBe(true);
    expect(list.toggle()).toBe(true);
    expect(list.isCollapsed()).toBe(true);
    expect(root.classList.contains('bpd-list--collapsed')).toBe(true);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('can run inside onToggle', () => {
    const { list } = create({ collapsible: true, onToggle: () => list.destroy() });

    expect(() => list.toggle()).not.toThrow();
    expect(document.body.childElementCount).toBe(0);
  });
});
