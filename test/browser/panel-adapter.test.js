// The panel adapter with the real bpmn-js and bpmn-js-properties-panel.
//
// The tests run against both peer sets. The panel of the `lowest` set has no
// `propertiesPanel.setDiagnostics`. It shows errors only. The tests that need
// warnings or actions run on a panel with `setDiagnostics` only.
import { describe, expect, inject, it, vi } from 'vitest';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import { PANEL_EVENT_MARKER } from '../../src/core/index.js';

import PanelAdapterModule, {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT
} from '../../src/properties-panel/index.js';

import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  collapsedSubprocessBpmn,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

// `setDiagnostics` arrived in @bpmn-io/properties-panel 3.56.0. Library code
// never reads a version. The test does, to know what the panel can render.
const [ major, minor ] = inject('peers')['@bpmn-io/properties-panel'].split('.').map(Number);

const hasDiagnostics = major > 3 || (major === 3 && minor >= 56);

async function waitFor(check, timeout = 2000) {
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
  return new Promise((resolve) => setTimeout(resolve, 150));
}

/**
 * @param {Object} [options]
 * @param {Object} [options.panel]   the adapter options
 * @param {boolean} [options.importDiagram]   `false` leaves the modeler empty
 */
async function bootstrap({ panel, importDiagram = true } = {}) {
  const parent = document.createElement('div');

  parent.className = 'bpd-test-panel';
  document.body.appendChild(parent);

  const { get, modeler, destroy } = await bootstrapBpmnModeler({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, PanelAdapterModule ],
    xml: importDiagram ? simpleBpmn : undefined,
    config: {
      propertiesPanel: { parent },
      bpmPlusDiagnostics: panel ? { propertiesPanel: panel } : {}
    }
  });

  const eventBus = get('eventBus');

  // Every panel event that reaches the panel.
  const events = [];

  eventBus.on([ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ], (event) => {
    events.push({ type: event.type, own: event[PANEL_EVENT_MARKER] === true });
  });

  const label = () => parent.querySelector('.bio-properties-panel-header-label');

  const entry = (entryId) => parent.querySelector(`[data-entry-id="${entryId}"]`);

  const message = (entryId, severity = 'error') => {
    const node = entry(entryId) && entry(entryId).querySelector(`.bio-properties-panel-${severity}`);

    return node ? node.textContent : null;
  };

  return {
    get,
    modeler,
    parent,
    eventBus,
    events,
    entry,
    message,
    diagnostics: get('bpmPlusDiagnostics'),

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

    cleanup() {
      destroy();
      parent.remove();
    }
  };
}

function nameFinding(extra = {}) {
  return {
    key: 'synthetic:Task_1:name',
    severity: 'error',
    scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
    message: 'Synthetic error at the name.',
    ...extra
  };
}

describe('panel adapter in bpmn-js, mode owner', () => {

  it('renders an error at its entry for the selected element only', async () => {
    const editor = await bootstrap();

    try {
      editor.diagnostics.set('sample', [ nameFinding() ]);

      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.message('name') === 'Synthetic error at the name.');

      expect(editor.entry('name').classList.contains('has-error')).toBe(true);
      expect(editor.events.every((event) => event.own)).toBe(true);

      await editor.select('StartEvent_1', 'Synthetic start');
      await waitFor(() => editor.message('name') === null);

      editor.diagnostics.clear('sample');

      await editor.select('Task_1', 'Synthetic task');
      await settle();

      expect(editor.message('name')).toBeNull();
    } finally {
      editor.cleanup();
    }
  });

  it('renders a finding that was reported before the diagram and the panel existed', async () => {
    const editor = await bootstrap({ importDiagram: false });

    try {
      editor.diagnostics.set('sample', [ nameFinding() ]);

      await editor.modeler.importXML(simpleBpmn);

      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.message('name') === 'Synthetic error at the name.');
    } finally {
      editor.cleanup();
    }
  });

  // Nothing is selected after the user opens a collapsed sub-process. The
  // panel shows the root of the plane, and the adapter sends its findings.
  it('shows the findings of the plane that the user opens', async () => {
    const editor = await bootstrap({ importDiagram: false });

    try {
      await editor.modeler.importXML(collapsedSubprocessBpmn);

      const canvas = editor.get('canvas');
      const root = canvas.getRootElement();
      const plane = canvas.getRootElements().find((element) => element !== root);

      expect(plane).toBeDefined();

      editor.diagnostics.set('sample', [ root, plane ].map(({ id }) => {
        return nameFinding({ key: id, message: id, scope: { type: 'entry', elementId: id, entryId: 'name' } });
      }));

      for (const shown of [ root, plane, root ]) {
        canvas.setRootElement(shown);

        await waitFor(() => editor.message('name') === shown.id);
      }
    } finally {
      editor.cleanup();
    }
  });

  it('resolves an element finding through the fallback entry', async () => {
    const editor = await bootstrap({ panel: { fallbackEntryId: 'id' } });

    try {
      editor.diagnostics.set('sample', [
        {
          key: 'synthetic:Task_1',
          severity: 'error',
          scope: { type: 'element', elementId: 'Task_1' },
          message: 'Synthetic error at the element.'
        }
      ]);

      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.message('id') === 'Synthetic error at the element.');
    } finally {
      editor.cleanup();
    }
  });

  it('resolves the path of a report through propertiesPanel.getEntryId where it exists', async () => {
    const editor = await bootstrap({ panel: { fallbackEntryId: 'id' } });

    try {
      editor.diagnostics.set('sample', [
        {
          key: 'synthetic:Task_1:documentation',
          severity: 'error',
          scope: { type: 'element', elementId: 'Task_1' },
          message: 'Synthetic error at the documentation.',
          report: { path: [ 'documentation' ] }
        }
      ]);

      await editor.select('Task_1', 'Synthetic task');

      // `getEntryId` arrived in bpmn-js-properties-panel 5.63.0. Without it
      // the resolution continues with the fallback entry.
      const expected = typeof editor.get('propertiesPanel').getEntryId === 'function' ? 'documentation' : 'id';

      await waitFor(() => editor.message(expected) === 'Synthetic error at the documentation.');
    } finally {
      editor.cleanup();
    }
  });

  it('keeps a foreign setErrors sender visible next to the own finding (K2)', async () => {
    const editor = await bootstrap();

    try {
      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('sample', [ nameFinding() ]);
      editor.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error at the id.' } });

      await waitFor(() => editor.message('id') === 'Foreign error at the id.');

      expect(editor.message('name')).toBe('Synthetic error at the name.');

      // The own finding changes after the foreign event. Both stay.
      editor.diagnostics.set('sample', [ nameFinding({ message: 'Changed error at the name.' }) ]);

      await waitFor(() => editor.message('name') === 'Changed error at the name.');

      expect(editor.message('id')).toBe('Foreign error at the id.');

      // The foreign sender removes its error. The own finding stays.
      editor.eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

      await waitFor(() => editor.message('id') === null);

      expect(editor.message('name')).toBe('Changed error at the name.');
      expect(editor.events.every((event) => event.own)).toBe(true);
    } finally {
      editor.cleanup();
    }
  });

  it('keeps a foreign setDiagnostics sender visible next to the own finding (K2)', async () => {
    const editor = await bootstrap();

    try {
      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('sample', [ nameFinding() ]);

      editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { id: [ { severity: 'error', message: 'Foreign error at the id.' } ] }
      });

      // A panel without `setDiagnostics` gets the foreign error through
      // `setErrors`. Without the adapter it would not show it at all.
      await waitFor(() => editor.message('id') === 'Foreign error at the id.');

      expect(editor.message('name')).toBe('Synthetic error at the name.');

      editor.diagnostics.clear('sample');

      await waitFor(() => editor.message('name') === null);

      expect(editor.message('id')).toBe('Foreign error at the id.');
    } finally {
      editor.cleanup();
    }
  });

  it('keeps both foreign senders and the own finding at the same time (K2)', async () => {
    const editor = await bootstrap();

    try {
      await editor.select('Task_1', 'Synthetic task');

      editor.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error at the id.' } });

      editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { documentation: { severity: 'error', message: 'Foreign error at the documentation.' } }
      });

      editor.diagnostics.set('sample', [ nameFinding() ]);

      await waitFor(() => editor.message('name') === 'Synthetic error at the name.');
      await waitFor(() => editor.message('id') === 'Foreign error at the id.');
      await waitFor(() => editor.message('documentation') === 'Foreign error at the documentation.');
    } finally {
      editor.cleanup();
    }
  });

  it.skipIf(!hasDiagnostics)('renders a warning with its action and a hint', async () => {
    const editor = await bootstrap();

    try {
      const onClick = vi.fn();

      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('sample', [
        nameFinding({
          severity: 'warning',
          message: 'Synthetic warning at the name.',
          action: { label: 'Check again', onClick }
        }),
        nameFinding({
          key: 'synthetic:Task_1:id',
          severity: 'info',
          scope: { type: 'entry', elementId: 'Task_1', entryId: 'id' },
          message: 'Synthetic hint at the id.'
        })
      ]);

      await waitFor(() => editor.message('name', 'warning') !== null);

      expect(editor.message('name', 'warning')).toContain('Synthetic warning at the name.');
      expect(editor.entry('name').classList.contains('has-warning')).toBe(true);
      expect(editor.message('id', 'info')).toContain('Synthetic hint at the id.');

      const button = [ ...editor.entry('name').querySelectorAll('.bio-properties-panel-warning button') ]
        .find((candidate) => candidate.textContent === 'Check again');

      expect(button).toBeDefined();

      button.click();

      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      editor.cleanup();
    }
  });

  it.skipIf(!hasDiagnostics)('shows the most severe of several findings on one entry', async () => {
    const editor = await bootstrap();

    try {
      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('sample', [
        nameFinding({ key: 'a', severity: 'warning', message: 'Synthetic warning at the name.' }),
        nameFinding({ key: 'b', severity: 'error', message: 'Synthetic error at the name.' })
      ]);

      await waitFor(() => editor.message('name') === 'Synthetic error at the name.');

      expect(editor.message('name', 'warning')).toBeNull();
    } finally {
      editor.cleanup();
    }
  });

  it.skipIf(!hasDiagnostics)('keeps a foreign warning with its action', async () => {
    const editor = await bootstrap();

    try {
      const onClick = vi.fn();

      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('sample', [ nameFinding() ]);

      editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: {
          id: { severity: 'warning', message: 'Foreign warning at the id.', action: { label: 'Fix', onClick } }
        }
      });

      await waitFor(() => editor.message('id', 'warning') !== null);

      expect(editor.message('id', 'warning')).toContain('Foreign warning at the id.');
      expect(editor.message('name')).toBe('Synthetic error at the name.');

      editor.entry('id').querySelector('.bio-properties-panel-warning button').click();

      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      editor.cleanup();
    }
  });

  // The baseline panel 3.35.1 of the `lowest` peer set.
  it.skipIf(hasDiagnostics)('shows errors through setErrors on a panel without setDiagnostics', async () => {
    const editor = await bootstrap();

    try {
      await editor.select('Task_1', 'Synthetic task');

      editor.eventBus.fire(SET_ERRORS_EVENT, { errors: { documentation: 'Foreign error at the documentation.' } });

      editor.diagnostics.set('sample', [
        nameFinding(),
        nameFinding({
          key: 'synthetic:Task_1:id',
          severity: 'warning',
          scope: { type: 'entry', elementId: 'Task_1', entryId: 'id' },
          message: 'Synthetic warning at the id.'
        })
      ]);

      await waitFor(() => editor.message('name') === 'Synthetic error at the name.');
      await settle();

      // The own error and the foreign error show.
      expect(editor.message('documentation')).toBe('Foreign error at the documentation.');

      // The legacy channel carries no warning. The warning stays in the store.
      expect(editor.entry('id').textContent).not.toContain('Synthetic warning at the id.');
      expect(editor.entry('id').classList.contains('has-error')).toBe(false);
      expect(editor.diagnostics.getByElement('Task_1')).toHaveLength(3);

      // A later foreign error does not remove the own one.
      editor.eventBus.fire(SET_ERRORS_EVENT, {
        errors: {
          documentation: 'Foreign error at the documentation.',
          id: 'Foreign error at the id.'
        }
      });

      await waitFor(() => editor.message('id') === 'Foreign error at the id.');

      expect(editor.message('name')).toBe('Synthetic error at the name.');
      expect(editor.message('documentation')).toBe('Foreign error at the documentation.');
    } finally {
      editor.cleanup();
    }
  });
});

describe('panel adapter in bpmn-js, mode consumer', () => {

  it('sends nothing and leaves foreign senders alone', async () => {
    const editor = await bootstrap({ panel: { mode: 'consumer' } });

    try {
      editor.diagnostics.set('sample', [ nameFinding() ]);

      await editor.select('Task_1', 'Synthetic task');

      editor.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error at the id.' } });

      await waitFor(() => editor.message('id') === 'Foreign error at the id.');

      // The own finding is not in the panel. The owner of the map merges it.
      expect(editor.message('name')).toBeNull();
      expect(editor.events).toEqual([ { type: SET_ERRORS_EVENT, own: false } ]);

      expect(get(editor).getDiagnostics()).toEqual({
        name: { severity: 'error', message: 'Synthetic error at the name.' }
      });

      if (hasDiagnostics) {
        editor.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
          diagnostics: { ...get(editor).getDiagnostics(), id: { severity: 'warning', message: 'Foreign warning at the id.' } }
        });

        await waitFor(() => editor.message('name') === 'Synthetic error at the name.');

        expect(editor.message('id', 'warning')).toContain('Foreign warning at the id.');
        expect(editor.events.every((event) => !event.own)).toBe(true);
      }
    } finally {
      editor.cleanup();
    }
  });
});

describe('panel adapter in the DRD of dmn-js', () => {

  // This proves that the adapter works with dmn-js-properties-panel as it is.
  // test/browser/dmn.test.js covers the views and the shared store.
  it('renders an error next to a foreign error', async () => {
    const parent = document.createElement('div');

    document.body.appendChild(parent);

    try {
      const editor = await bootstrapDmnModeler({
        modules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule, PanelAdapterModule ],
        xml: simpleDmn,
        config: { drd: { propertiesPanel: { parent } } }
      });

      const label = () => parent.querySelector('.bio-properties-panel-header-label');

      const message = (entryId) => {
        const node = parent.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-error`);

        return node ? node.textContent : null;
      };

      const selection = editor.get('selection');
      const element = editor.get('elementRegistry').get('Decision_Table');

      await waitFor(() => {
        if (label() && label().textContent === 'Synthetic table decision') {
          return true;
        }

        selection.select(null);
        selection.select(element);

        return false;
      });

      editor.get('bpmPlusDiagnostics').set('sample', [
        {
          key: 'synthetic:Decision_Table:name',
          severity: 'error',
          scope: { type: 'entry', elementId: 'Decision_Table', entryId: 'name' },
          message: 'Synthetic error at the name.'
        }
      ]);

      editor.get('eventBus').fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error at the id.' } });

      await waitFor(() => message('name') === 'Synthetic error at the name.');
      await waitFor(() => message('id') === 'Foreign error at the id.');
    } finally {
      parent.remove();
    }
  });
});

function get(editor) {
  return editor.get('bpmPlusDiagnosticsPanelAdapter');
}
