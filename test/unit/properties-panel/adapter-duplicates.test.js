// One foreign message at a field and at the entry of its group (issue #84), with
// the adapter, the store, the findings list, the markers and the counter.
//
// The panel is a stand-in. test/browser/panel-duplicates.test.js runs the same
// problem in the real panel.
import { afterEach, describe, expect, it, vi } from 'vitest';

import OverlaysModule from 'diagram-js/lib/features/overlays';

import CanvasModule from '../../../src/canvas/index.js';
import { CHANGED_EVENT, SERVICES } from '../../../src/core/index.js';
import FindingsListModule, { SHOW_ENTRY_EVENT } from '../../../src/findings-list/index.js';
import { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';

import { createDiagram, entryFinding } from './support.js';

const FIELD = 'annotation-search';
const GROUP = 'medical-terminology';
const TEXT = 'Synthetic server is not reachable.';
const OTHER = 'Synthetic id is not valid.';

const KEY = `external:${SET_ERRORS_EVENT}:Task_1:`;

const ORDERS = [
  [ 'the field first', { [FIELD]: TEXT, [GROUP]: TEXT } ],
  [ 'the group first', { [GROUP]: TEXT, [FIELD]: TEXT } ]
];

/** @type {HTMLElement[]} */
const nodes = [];

afterEach(() => {
  while (nodes.length) {
    nodes.pop().remove();
  }
});

function append(html = '') {
  const node = document.createElement('div');

  node.innerHTML = html;
  document.body.append(node);
  nodes.push(node);

  return node;
}

function bootstrap(options = {}) {
  const editor = createDiagram({
    modules: [ OverlaysModule, CanvasModule, FindingsListModule ],
    displays: { counter: true },
    ...options
  });

  const list = append();

  editor.diagram.get(SERVICES.FINDINGS_LIST).mount(list);

  editor.select('Task_1');

  const counter = editor.diagram.get(SERVICES.COUNTER).getElement();
  const marker = () => editor.diagram.get(SERVICES.MARKERS).getMarker('Task_1');

  return {
    ...editor,
    setErrors: (errors) => editor.eventBus.fire(SET_ERRORS_EVENT, { errors }),
    setDiagnostics: (diagnostics) => editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics }),
    external: () => editor.diagnostics.getBySource('external'),
    rows: () => [ ...list.querySelectorAll('tbody tr') ],
    messages: () => [ ...list.querySelectorAll('.bpd-list__message') ].map((node) => node.textContent),
    chip: () => list.querySelector('.bpd-list__filter--error .bpd-list__filter-label').textContent,
    counter: () => counter.querySelector('.bpd-counter__text').textContent,
    markerLabel: () => marker().querySelector('.bpd-marker__button').getAttribute('aria-label'),
    markerItems: () => [ ...marker().querySelectorAll('.bpd-marker__message') ].map((node) => node.textContent)
  };
}

describe('a foreign message at two entries of one element', () => {

  it.each(ORDERS)('takes one row, one place in the marker and one in every count (%s)', (name, errors) => {
    const editor = bootstrap();

    editor.setErrors(errors);

    expect(editor.messages()).toEqual([ TEXT ]);
    expect(editor.chip()).toBe('1 error');
    expect(editor.markerItems()).toEqual([ TEXT ]);
    expect(editor.markerLabel()).toBe('1 error');
    expect(editor.counter()).toBe('1 error');
    expect(editor.diagnostics.getCounts()).toEqual({ error: 1, warning: 0, info: 0 });
  });

  it.each(ORDERS)('still shows at both entries of the panel (%s)', (name, errors) => {
    const editor = bootstrap();

    editor.setErrors(errors);

    expect(editor.panelState.diagnostics).toEqual({
      [FIELD]: { severity: 'error', message: TEXT },
      [GROUP]: { severity: 'error', message: TEXT }
    });
    expect(editor.panelErrors()).toEqual({ [FIELD]: TEXT, [GROUP]: TEXT });
    expect(editor.adapter.getDiagnostics()).toEqual(editor.panelState.diagnostics);
  });

  it('shows at both entries of a panel that knows errors only', () => {
    const editor = bootstrap({ panelKind: 'errors', panel: { channel: 'errors' } });

    editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

    expect(editor.panelErrors()).toEqual({ [FIELD]: TEXT, [GROUP]: TEXT });
    expect(editor.messages()).toEqual([ TEXT ]);
  });

  it('keeps two rows for two texts, two severities, two elements and two events', () => {
    const editor = bootstrap();

    editor.setErrors({ [GROUP]: TEXT, [FIELD]: OTHER });

    expect(editor.messages()).toEqual([ TEXT, OTHER ]);

    editor.setErrors({});
    editor.setDiagnostics({
      [GROUP]: { severity: 'warning', message: TEXT },
      [FIELD]: { severity: 'error', message: TEXT }
    });

    expect(editor.messages()).toEqual([ TEXT, TEXT ]);
    expect(editor.diagnostics.getCounts()).toEqual({ error: 1, warning: 1, info: 0 });

    editor.setDiagnostics({ [FIELD]: TEXT });
    editor.setErrors({ [GROUP]: TEXT });

    expect(editor.messages()).toEqual([ TEXT, TEXT ]);
  });

  it('merges no finding of this library', () => {
    const editor = bootstrap();

    editor.setErrors({ [GROUP]: TEXT });

    editor.diagnostics.set('sample', [
      entryFinding('name', { message: TEXT }),
      entryFinding('id', { message: TEXT })
    ]);

    // A producer can write to the source `external` too.
    editor.diagnostics.set('external', [
      ...editor.external(),
      entryFinding('host-1', { message: TEXT }),
      entryFinding('host-2', { message: TEXT })
    ]);

    editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

    expect(editor.messages()).toEqual([ TEXT, TEXT, TEXT, TEXT, TEXT ]);
    expect(Object.keys(editor.panelState.diagnostics).sort())
      .toEqual([ FIELD, 'host-1', 'host-2', 'id', GROUP, 'name' ].sort());
  });

  it('keeps an action that only one of the two has, in the finding and in the panel', () => {
    const editor = bootstrap();

    const action = { label: 'Retry', onClick: vi.fn(), ariaLabel: 'Retry the search' };

    editor.setDiagnostics({
      [FIELD]: { severity: 'error', message: TEXT },
      [GROUP]: { severity: 'error', message: TEXT, action }
    });

    expect(editor.messages()).toEqual([ TEXT ]);
    expect(editor.external()[0].action).toEqual({ label: 'Retry', onClick: action.onClick });

    // Each entry gets its own diagnostic back, unchanged.
    expect(editor.panelState.diagnostics[GROUP].action).toBe(action);
    expect(editor.panelState.diagnostics[FIELD]).not.toHaveProperty('action');
  });

  it('keeps the first message of an entry with several ones in the panel', () => {
    const editor = bootstrap();

    // The field repeats the second message of the group.
    editor.setDiagnostics({ [FIELD]: TEXT, [GROUP]: [ OTHER, TEXT ] });

    expect(editor.panelState.diagnostics).toMatchObject({ [FIELD]: { message: TEXT }, [GROUP]: { message: OTHER } });
    expect(editor.messages()).toEqual([ TEXT, OTHER ]);
  });

  it('gives a precedence rule the message of its entry', () => {
    const precedence = vi.fn(() => 'merge');

    const editor = bootstrap({ panel: { precedence } });

    editor.diagnostics.set('sample', [ entryFinding(GROUP), entryFinding(FIELD) ]);
    editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

    for (const [ { entryId, foreign } ] of precedence.mock.calls) {
      expect(foreign.map((finding) => finding.scope.entryId)).toEqual([ entryId ]);
    }

    expect(editor.panelState.diagnostics).toMatchObject({
      [GROUP]: { message: `${TEXT} · Synthetic finding at ${GROUP}.` },
      [FIELD]: { message: `${TEXT} · Synthetic finding at ${FIELD}.` }
    });

    // The hook of the terminology extension sends the merged texts back. They are an echo.
    editor.setErrors(editor.panelErrors());

    expect(editor.external().map((finding) => finding.message)).toEqual([ TEXT ]);
    expect(editor.panelState.diagnostics[GROUP].message).toBe(`${TEXT} · Synthetic finding at ${GROUP}.`);
  });

  describe('over time', () => {

    it.each([ FIELD, GROUP ])('keeps the row while one of the two entries is left (%s)', (left) => {
      const editor = bootstrap();

      editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

      const [ row ] = editor.rows();

      row.querySelector('button').focus();

      editor.setErrors({ [left]: TEXT });

      // The same node, so the focus stays too.
      expect(editor.rows()).toEqual([ row ]);
      expect(document.activeElement).toBe(row.querySelector('button'));
      expect(editor.external()[0].scope.entryId).toBe(left);
      expect(Object.keys(editor.panelState.diagnostics)).toEqual([ left ]);

      editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

      expect(editor.rows()).toEqual([ row ]);

      editor.setErrors({});

      expect(editor.rows()).toEqual([]);
      expect(editor.panelState.diagnostics).toEqual({});
      expect(editor.external()).toEqual([]);
    });

    it('keeps the focus on its message while the group shows the problem of another field', () => {
      const editor = bootstrap();

      // The id of the group sorts first, so the key of the first message names it.
      editor.setErrors({ 'a-group': TEXT, 'z-id': TEXT });

      const [ row ] = editor.rows();

      row.querySelector('button').focus();

      editor.setErrors({ 'a-group': OTHER, 'z-id': TEXT, 'z-search': OTHER });

      expect(editor.messages().sort()).toEqual([ OTHER, TEXT ].sort());
      expect(document.activeElement).toBe(row.querySelector('button'));
      expect(row.querySelector('.bpd-list__message').textContent).toBe(TEXT);
    });

    it('tells a subscriber about one finding with a stable key', () => {
      const editor = bootstrap();

      const changes = [];

      editor.eventBus.on(CHANGED_EVENT, ({ added, removed, findings }) => {
        changes.push({
          added: added.map((finding) => finding.key),
          removed: removed.map((finding) => finding.key),
          count: findings.length
        });
      });

      const last = () => changes.splice(0);

      editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

      expect(last()).toEqual([ { added: [ KEY + FIELD ], removed: [], count: 1 } ]);

      // The same map again, in another order. Nothing changed.
      editor.setErrors({ [FIELD]: TEXT, [GROUP]: TEXT });
      editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

      expect(last()).toEqual([]);

      // One entry goes away. The finding changed under its key.
      editor.setErrors({ [GROUP]: TEXT });

      expect(last()).toEqual([ { added: [ KEY + FIELD ], removed: [ KEY + FIELD ], count: 1 } ]);

      editor.setErrors({ [GROUP]: TEXT });

      expect(last()).toEqual([]);

      editor.setErrors({});

      expect(last()).toEqual([ { added: [], removed: [ KEY + FIELD ], count: 0 } ]);
    });
  });

  describe('navigation', () => {

    /** Click the only row and return the entry that the panel gets asked for. */
    function follow(editor) {
      vi.useFakeTimers();

      try {
        const shown = [];

        editor.eventBus.on(SHOW_ENTRY_EVENT, ({ id }) => {
          shown.push(id);
        });

        expect(editor.rows()).toHaveLength(1);

        editor.rows()[0].querySelector('button').click();

        vi.runAllTimers();

        return shown;
      } finally {
        vi.useRealTimers();
      }
    }

    it.each(ORDERS)('leads to the field that the panel renders (%s)', (name, errors) => {
      const editor = bootstrap();

      append(`<div data-group-id="group-${GROUP}"><div data-entry-id="${FIELD}"></div></div>`);

      editor.setErrors(errors);

      expect(follow(editor)).toEqual([ FIELD ]);
    });

    it('leads to the field also if its id sorts last', () => {
      const editor = bootstrap();

      append('<div data-entry-id="a-group"><div data-entry-id="z-field"></div></div>');

      editor.setErrors({ 'a-group': TEXT, 'z-field': TEXT });

      expect(editor.external()[0].scope.entryId).toBe('a-group');
      expect(follow(editor)).toEqual([ 'z-field' ]);
    });

    it('decides when the user clicks, not when the message arrives', () => {
      const editor = bootstrap();

      const panel = append('<div data-entry-id="a-group"></div>');

      editor.setErrors({ 'a-group': TEXT, 'z-field': TEXT });

      panel.innerHTML = '<div data-entry-id="z-field"></div>';

      expect(follow(editor)).toEqual([ 'z-field' ]);
    });

    it('leads to one of two fields after the other, until both are fixed', () => {
      const editor = bootstrap();

      append('<div data-entry-id="name"></div><div data-entry-id="id"></div>');

      editor.setErrors({ id: TEXT, name: TEXT });

      expect(follow(editor)).toEqual([ 'name' ]);

      editor.setErrors({ id: TEXT });

      expect(follow(editor)).toEqual([ 'id' ]);
    });

    it('names every entry of the finding, the target first', () => {
      const editor = bootstrap();

      append(`<div data-entry-id="${GROUP}"></div>`);

      editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

      expect(editor.adapter.resolveEntryIds(editor.external()[0])).toEqual([ GROUP, FIELD ]);
    });

    it('takes the entry of the finding while the panel renders none of them', () => {
      const editor = bootstrap();

      editor.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

      expect(follow(editor)).toEqual([ FIELD ]);
    });
  });
});
