// The option `precedence` of the panel adapter with the real bpmn-js and the
// real bpmn-js-properties-panel (issue #45).
//
// A foreign sender and this library claim the same entry. The tests read what
// the panel renders, for every named strategy, the function form and the
// default. They run against both peer sets. The panel of the `lowest` set has
// no `propertiesPanel.setDiagnostics`. It renders errors only. The tests that
// need a warning run on a panel with `setDiagnostics` only.
//
// test/unit/properties-panel/adapter-precedence.test.js covers the maps and
// the echo handling in detail.
import { afterEach, describe, expect, inject, it } from 'vitest';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import { PANEL_EVENT_MARKER, SERVICES } from '../../src/core/index.js';

import CanvasModule from '../../src/canvas/index.js';
import FindingsListModule from '../../src/findings-list/index.js';

import PanelAdapterModule, {
  PANEL_PRECEDENCES,
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT
} from '../../src/properties-panel/index.js';

import '../../src/canvas/canvas.css';
import '../../src/findings-list/findings-list.css';

import { bootstrapBpmnModeler, simpleBpmn } from '../helpers/index.js';

import { createEchoingProvider } from './support/legacy-errors-hook.js';

// `setDiagnostics` arrived in @bpmn-io/properties-panel 3.56.0. Library code
// never reads a version. The test does, to know what the panel can render.
const [ major, minor ] = inject('peers')['@bpmn-io/properties-panel'].split('.').map(Number);

const hasDiagnostics = major > 3 || (major === 3 && minor >= 56);

const OWN = 'Own error at the name.';
const FOREIGN = 'Foreign error at the name.';
const MERGED = `${FOREIGN} · ${OWN}`;

const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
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

// Long enough for the panel to render an event that it received.
function settle() {
  return new Promise((resolve) => setTimeout(resolve, 200));
}

/**
 * bpmn-js with the panel, the adapter, the markers and the findings list.
 *
 * @param {Object} [panel]   the adapter options
 */
async function bootstrap(panel) {
  const parent = document.createElement('div');
  const list = document.createElement('div');

  parent.className = 'bpd-test-panel';

  document.body.append(parent, list);

  const { get, container, destroy } = await bootstrapBpmnModeler({
    modules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      PanelAdapterModule,
      CanvasModule,
      FindingsListModule
    ],
    xml: simpleBpmn,
    config: {
      propertiesPanel: { parent },
      bpmPlusDiagnostics: panel ? { propertiesPanel: panel } : {}
    }
  });

  get(SERVICES.FINDINGS_LIST).mount(list);

  cleanups.push(() => {
    destroy();
    parent.remove();
    list.remove();
  });

  const eventBus = get('eventBus');

  // Every panel event that reaches the panel.
  const events = [];

  eventBus.on([ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ], (event) => {
    events.push({ type: event.type, own: event[PANEL_EVENT_MARKER] === true });
  });

  const label = () => parent.querySelector('.bio-properties-panel-header-label');

  const diagnostics = get(SERVICES.CORE);

  const editor = {
    get,
    eventBus,
    events,
    diagnostics,
    adapter: get(SERVICES.PANEL_ADAPTER),

    message(entryId, severity = 'error') {
      const node = parent.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-${severity}`);

      return node ? node.textContent : null;
    },

    marker: () => container.querySelector('.djs-overlays[data-container-id="Task_1"] .bpd-marker'),

    rows: () => [ ...list.querySelectorAll('tbody tr') ].map((row) => row.textContent),

    // The panels of the lowest set register their `selection.changed`
    // listener after the first render. Select again until the panel follows.
    async select(elementId, name) {
      const selection = get('selection');
      const element = get('elementRegistry').get(elementId);

      await waitFor(() => {
        if (label() && label().textContent === name) {
          return true;
        }

        selection.select(null);
        selection.select(element);

        return false;
      });
    },

    setOwn(severity = 'error', message = OWN) {
      diagnostics.set('sample', [
        {
          key: 'synthetic:Task_1:name',
          severity,
          scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
          message
        }
      ]);
    },

    /** A foreign sender reports an error at the name, the legacy way. */
    sendForeignError(message = FOREIGN) {
      eventBus.fire(SET_ERRORS_EVENT, { errors: message ? { name: message } : {} });
    }
  };

  await editor.select('Task_1', 'Synthetic task');

  return editor;
}

/** Both sides report an error at the entry `name` of the selected task. */
async function conflict(panel) {
  const editor = await bootstrap(panel);

  editor.setOwn();
  editor.sendForeignError();

  return editor;
}

// Whatever the panel shows, both messages stay findings. The marker counts
// them and the list has a row for each.
function expectNothingLost(editor) {
  expect(editor.diagnostics.getByElement('Task_1').map((finding) => [ finding.source, finding.message ])).toEqual([
    [ 'external', FOREIGN ],
    [ 'sample', OWN ]
  ]);

  expect(editor.marker().querySelector('button').getAttribute('aria-label')).toBe('2 errors');

  const rows = editor.rows();

  expect(rows.some((row) => row.includes(FOREIGN))).toBe(true);
  expect(rows.some((row) => row.includes(OWN))).toBe(true);
}

describe('names', () => {

  it('lists the strategies', () => {
    expect(Object.values(PANEL_PRECEDENCES)).toEqual([ 'foreign-first', 'own-first', 'most-severe', 'merge' ]);
  });
});

describe.each([
  [ 'the default', undefined ],
  [ 'foreign-first', { precedence: 'foreign-first' } ]
])('precedence in the real panel, %s', (name, panel) => {

  it('shows the foreign message and gives the entry back when it goes away', async () => {
    const editor = await conflict(panel);

    await waitFor(() => editor.message('name') === FOREIGN);
    await settle();

    expect(editor.adapter.getPrecedence()).toBe('foreign-first');
    expect(editor.message('name')).toBe(FOREIGN);
    expectNothingLost(editor);

    // Only the adapter sent to the panel.
    expect(editor.events.every((event) => event.own)).toBe(true);

    editor.sendForeignError(null);

    await waitFor(() => editor.message('name') === OWN);

    expect(editor.diagnostics.getBySource('external')).toEqual([]);
  });

  it.skipIf(!hasDiagnostics)('keeps a foreign warning in front of an own error', async () => {
    const editor = await bootstrap(panel);

    editor.setOwn();

    editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
      diagnostics: { name: { severity: 'warning', message: 'Foreign warning at the name.' } }
    });

    await waitFor(() => editor.message('name', 'warning') !== null);
    await settle();

    expect(editor.message('name', 'warning')).toContain('Foreign warning at the name.');
    expect(editor.message('name')).toBeNull();

    // The own error is not lost. The marker shows it.
    expect(editor.marker().dataset.severity).toBe('error');
    expect(editor.marker().querySelector('button').getAttribute('aria-label')).toBe('1 error, 1 warning');
  });

  it.skipIf(hasDiagnostics)('shows the own error where the panel cannot render the foreign warning', async () => {
    const editor = await bootstrap(panel);

    editor.setOwn();

    editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
      diagnostics: { name: { severity: 'warning', message: 'Foreign warning at the name.' } }
    });

    await waitFor(() => editor.message('name') === OWN);
    await settle();

    // The legacy event carries errors only. The precedence is decided among
    // the errors, so the entry is not left empty.
    expect(editor.message('name')).toBe(OWN);
    expect(editor.marker().querySelector('button').getAttribute('aria-label')).toBe('1 error, 1 warning');
  });
});

describe('precedence in the real panel, own-first', () => {

  it('shows the own finding and the foreign message once the own one is gone', async () => {
    const editor = await conflict({ precedence: 'own-first' });

    await waitFor(() => editor.message('name') === OWN);
    await settle();

    expect(editor.message('name')).toBe(OWN);
    expectNothingLost(editor);
    expect(editor.events.every((event) => event.own)).toBe(true);

    editor.diagnostics.clear('sample');

    await waitFor(() => editor.message('name') === FOREIGN);
  });

  it.skipIf(!hasDiagnostics)('keeps an own warning in front of a foreign error', async () => {
    const editor = await bootstrap({ precedence: 'own-first' });

    editor.setOwn('warning', 'Own warning at the name.');
    editor.sendForeignError();

    await waitFor(() => editor.message('name', 'warning') !== null);
    await settle();

    expect(editor.message('name', 'warning')).toContain('Own warning at the name.');
    expect(editor.message('name')).toBeNull();
    expect(editor.marker().querySelector('button').getAttribute('aria-label')).toBe('1 error, 1 warning');
  });
});

// The documented limit of docs/properties-panel-adapter.md. The hook of
// bpmn-extension-medical-terminology withdraws an error only while the panel
// shows exactly its text.
describe('precedence next to a copy of the hook usePropertiesPanelErrors', () => {

  async function withHook(precedence) {
    const editor = await bootstrap({ precedence });

    const sender = createEchoingProvider(editor.eventBus, {
      entryId: 'name',
      appliesTo: (element) => element.id === 'Task_1'
    });

    editor.get('propertiesPanel').registerProvider(500, sender.provider);

    await waitFor(() => sender.isMounted());

    editor.setOwn();

    await waitFor(() => editor.message('name') === OWN);

    // The hook reports an error at the entry of the own finding.
    sender.setLocalErrors({ name: FOREIGN });

    await waitFor(() => editor.diagnostics.getBySource('external').length === 1);
    await settle();

    return { editor, sender };
  }

  it.each([ 'foreign-first', 'most-severe' ])('%s shows the text of the hook, and the hook can withdraw it', async (precedence) => {
    const { editor, sender } = await withHook(precedence);

    expect(editor.message('name')).toBe(FOREIGN);

    sender.setLocalErrors({});

    await waitFor(() => editor.message('name') === OWN);
    await settle();

    expect(editor.diagnostics.getBySource('external')).toEqual([]);
  });

  it.each([
    [ 'own-first', OWN ],
    [ 'merge', MERGED ]
  ])('%s covers the text of the hook, and its error stays a finding (known limit)', async (precedence, shown) => {
    const { editor, sender } = await withHook(precedence);

    expect(editor.message('name')).toBe(shown);

    // The hook sends nothing, because the panel does not show its text.
    sender.setLocalErrors({});

    await settle();
    await settle();

    expect(editor.diagnostics.getBySource('external')).toMatchObject([ { message: FOREIGN } ]);

    // The stale message goes when the panel shows another element.
    await editor.select('StartEvent_1', 'Synthetic start');

    await waitFor(() => editor.diagnostics.getBySource('external').length === 0);
  });
});

describe('precedence in the real panel, most-severe', () => {

  it('gives a tie to the foreign message', async () => {
    const editor = await conflict({ precedence: 'most-severe' });

    await waitFor(() => editor.message('name') === FOREIGN);
    await settle();

    expect(editor.message('name')).toBe(FOREIGN);
    expectNothingLost(editor);
  });

  it('shows the own error in front of a weaker foreign message', async () => {
    const editor = await bootstrap({ precedence: 'most-severe' });

    editor.setOwn();

    editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
      diagnostics: { name: { severity: 'warning', message: 'Foreign warning at the name.' } }
    });

    await waitFor(() => editor.message('name') === OWN);
    await settle();

    expect(editor.message('name')).toBe(OWN);
    expect(editor.message('name', 'warning')).toBeNull();
  });
});

describe('precedence in the real panel, merge', () => {

  it('shows both messages as one and takes it apart again', async () => {
    const editor = await conflict({ precedence: 'merge' });

    await waitFor(() => editor.message('name') === MERGED);
    await settle();

    expect(editor.message('name')).toBe(MERGED);
    expectNothingLost(editor);
    expect(editor.events.every((event) => event.own)).toBe(true);

    // The sender repeats its message. Nothing grows.
    editor.sendForeignError();

    await settle();

    expect(editor.message('name')).toBe(MERGED);
    expect(editor.diagnostics.getBySource('external')).toHaveLength(1);

    editor.sendForeignError(null);

    await waitFor(() => editor.message('name') === OWN);

    editor.sendForeignError();
    editor.diagnostics.clear('sample');

    await waitFor(() => editor.message('name') === FOREIGN);
  });

  it.skipIf(!hasDiagnostics)('shows a foreign warning and an own error as one error', async () => {
    const editor = await bootstrap({ precedence: 'merge' });

    editor.setOwn();

    editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
      diagnostics: { name: { severity: 'warning', message: 'Foreign warning at the name.' } }
    });

    await waitFor(() => editor.message('name') === `Foreign warning at the name. · ${OWN}`);

    expect(editor.message('name', 'warning')).toBeNull();
  });

  it('comes to rest next to a sender that sends the whole panel map back', async () => {
    const editor = await bootstrap({ precedence: 'merge' });

    // A copy of the hook of bpmn-extension-medical-terminology. It reports
    // at another entry and echoes the merged message of the entry `name`.
    const sender = createEchoingProvider(editor.eventBus, { appliesTo: (element) => element.id === 'Task_1' });

    editor.get('propertiesPanel').registerProvider(500, sender.provider);

    await waitFor(() => sender.isMounted());

    editor.setOwn();
    editor.sendForeignError();

    await waitFor(() => editor.message('name') === MERGED);

    sender.setLocalErrors({ id: 'Echo error at the id.' });

    await waitFor(() => editor.message('id') === 'Echo error at the id.');
    await settle();

    expect(editor.message('name')).toBe(MERGED);

    expect(editor.diagnostics.getBySource('external').map((finding) => [ finding.scope.entryId, finding.message ]).sort())
      .toEqual([ [ 'id', 'Echo error at the id.' ], [ 'name', FOREIGN ] ]);

    const count = editor.events.length;

    await settle();

    expect(editor.events).toHaveLength(count);
    expect(editor.events.every((event) => event.own)).toBe(true);
  });
});

describe('precedence in the real panel, a rule function', () => {

  it('decides per entry', async () => {
    const calls = [];

    const editor = await bootstrap({
      precedence(context) {
        calls.push(context);

        return context.entryId === 'name' ? 'own-first' : 'merge';
      }
    });

    editor.diagnostics.set('sample', [
      {
        key: 'synthetic:Task_1:name',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
        message: OWN
      },
      {
        key: 'synthetic:Task_1:id',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'id' },
        message: 'Own error at the id.'
      }
    ]);

    editor.eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN, id: 'Foreign error at the id.' } });

    await waitFor(() => editor.message('id') === 'Foreign error at the id. · Own error at the id.');

    expect(editor.message('name')).toBe(OWN);

    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((context) => context.element.id === 'Task_1')).toBe(true);
    expect(calls.every((context) => context.foreign.length === 1 && context.own.length === 1)).toBe(true);
  });

  it('can return the finding to show', async () => {
    const editor = await conflict({ precedence: ({ own }) => own[0] });

    await waitFor(() => editor.message('name') === OWN);
    await settle();

    expect(editor.message('name')).toBe(OWN);
    expectNothingLost(editor);
  });
});

describe('precedence in the mode consumer', () => {

  it.each([
    [ 'foreign-first', FOREIGN ],
    [ 'own-first', OWN ],
    [ 'most-severe', FOREIGN ],
    [ 'merge', MERGED ]
  ])('lets the owner of the panel map apply %s', async (precedence, expected) => {
    const editor = await bootstrap({ mode: 'consumer', precedence });

    editor.setOwn();

    await settle();

    // The adapter sends nothing in this mode.
    expect(editor.message('name')).toBeNull();
    expect(editor.events).toEqual([]);

    // The owner merges its map with the findings and sends the result.
    const own = { name: FOREIGN, id: 'Foreign error at the id.' };

    if (hasDiagnostics) {
      editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: editor.adapter.mergeDiagnostics({
          name: { severity: 'error', message: FOREIGN },
          id: { severity: 'error', message: 'Foreign error at the id.' }
        })
      });
    } else {
      editor.eventBus.fire(SET_ERRORS_EVENT, { errors: editor.adapter.mergeErrors(own) });
    }

    await waitFor(() => editor.message('name') === expected);

    expect(editor.message('id')).toBe('Foreign error at the id.');
    expect(editor.events.every((event) => !event.own)).toBe(true);

    // The call stored nothing.
    expect(editor.diagnostics.getBySource('external')).toEqual([]);
  });
});
