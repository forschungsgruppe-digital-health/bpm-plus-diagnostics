// The panel adapter next to a sender that echoes the panel map.
//
// The sender is a copy of the hook `usePropertiesPanelErrors` of
// bpmn-extension-medical-terminology. It runs inside the real panel, so the
// tests see the real render timing of `useErrors()`.
import { describe, expect, inject, it } from 'vitest';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import { PANEL_EVENT_MARKER } from '../../src/core/index.js';

import PanelAdapterModule, {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT
} from '../../src/properties-panel/index.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../helpers/index.js';

import { createEchoingProvider } from './support/legacy-errors-hook.js';

async function waitFor(check, timeout = 2000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

// Long enough for the panel to render and for the effects of the hook to run.
function settle() {
  return new Promise((resolve) => setTimeout(resolve, 200));
}

async function bootstrap(panel) {
  const parent = document.createElement('div');

  document.body.appendChild(parent);

  const { get, destroy } = await bootstrapBpmnModeler({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, PanelAdapterModule ],
    xml: simpleBpmn,
    config: {
      propertiesPanel: { parent },
      bpmPlusDiagnostics: panel ? { propertiesPanel: panel } : {}
    }
  });

  const eventBus = get('eventBus');

  // Only the task has the entry. It unmounts when another element is selected.
  const sender = createEchoingProvider(eventBus, { appliesTo: (element) => element.id === 'Task_1' });

  get('propertiesPanel').registerProvider(500, sender.provider);

  // Every panel event that reaches the default priority.
  const events = [];

  eventBus.on([ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ], (event) => {
    events.push({ type: event.type, own: event[PANEL_EVENT_MARKER] === true });
  });

  const label = () => parent.querySelector('.bio-properties-panel-header-label');

  return {
    get,
    events,
    sender,
    diagnostics: get('bpmPlusDiagnostics'),

    message(entryId) {
      const node = parent.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-error`);

      return node ? node.textContent : null;
    },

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

const nameFinding = {
  key: 'synthetic:Task_1:name',
  severity: 'error',
  scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
  message: 'Synthetic error at the name.'
};

// `setDiagnostics` arrived in @bpmn-io/properties-panel 3.56.0. An older panel
// shows nothing in the channel `diagnostics`.
const [ major, minor ] = inject('peers')['@bpmn-io/properties-panel'].split('.').map(Number);

const hasDiagnostics = major > 3 || (major === 3 && minor >= 56);

const channels = hasDiagnostics ? [ 'auto', 'errors', 'diagnostics' ] : [ 'auto', 'errors' ];

describe.each(channels)('panel adapter next to an echoing setErrors sender, channel %s', (channel) => {

  it('keeps the errors of the sender and takes no echo of its own findings', async () => {
    const editor = await bootstrap({ channel });

    try {
      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.sender.isMounted());

      editor.diagnostics.set('sample', [ nameFinding ]);

      await waitFor(() => editor.message('name') === 'Synthetic error at the name.');

      // The sender reports two errors, one after the other. Each time it sends
      // the complete panel map back, with the error of the adapter in it.
      editor.sender.setLocalErrors({ id: 'Echo error at the id.' });

      await waitFor(() => editor.message('id') === 'Echo error at the id.');

      editor.sender.setLocalErrors({
        id: 'Echo error at the id.',
        documentation: 'Echo error at the documentation.'
      });

      await waitFor(() => editor.message('documentation') === 'Echo error at the documentation.');
      await settle();

      expect(editor.message('id')).toBe('Echo error at the id.');
      expect(editor.message('name')).toBe('Synthetic error at the name.');

      expect(editor.diagnostics.getBySource('external').map((finding) => finding.scope.entryId).sort())
        .toEqual([ 'documentation', 'id' ]);

      // The own finding goes away. No foreign copy of it stays behind.
      editor.diagnostics.clear('sample');

      await waitFor(() => editor.message('name') === null);
      await settle();

      expect(editor.message('id')).toBe('Echo error at the id.');
      expect(editor.message('documentation')).toBe('Echo error at the documentation.');
      expect(editor.diagnostics.getAll().every((finding) => finding.source === 'external')).toBe(true);
      expect(editor.diagnostics.getAll()).toHaveLength(2);

      // The sender removes its errors.
      editor.sender.setLocalErrors({});

      await waitFor(() => editor.message('id') === null && editor.message('documentation') === null);
      await settle();

      expect(editor.diagnostics.getAll()).toEqual([]);

      // No foreign event reached the panel, and the exchange came to rest.
      expect(editor.events.every((event) => event.own)).toBe(true);

      const count = editor.events.length;

      await settle();

      expect(editor.events).toHaveLength(count);
    } finally {
      editor.cleanup();
    }
  });

  // The sender and a producer report an error at the same entry. The sender
  // withdraws its error only while the panel shows it, and it restores the
  // message that it displaced. Neither may leave a stale message behind.
  // `bpmnlint` sorts before the source `external`, `sample` sorts after it.
  describe.each([ 'bpmnlint', 'sample' ])('one entry shared with a finding of the source %s', (source) => {

    const ownFinding = { ...nameFinding, key: 'synthetic:shared', message: 'Own error at the name.' };

    async function start() {
      const editor = await bootstrap({ channel });

      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.sender.isMounted());

      return editor;
    }

    it('shows the own finding again after the sender withdrew an earlier error', async () => {
      const editor = await start();

      try {
        editor.sender.setLocalErrors({ name: 'Echo error at the name.' });

        await waitFor(() => editor.message('name') === 'Echo error at the name.');

        editor.diagnostics.set(source, [ ownFinding ]);

        await settle();

        // Same severity. The message of the sender stays.
        expect(editor.message('name')).toBe('Echo error at the name.');

        editor.sender.setLocalErrors({});

        await waitFor(() => editor.message('name') === 'Own error at the name.');

        editor.diagnostics.clear(source);

        await waitFor(() => editor.message('name') === null);
        await settle();

        expect(editor.message('name')).toBeNull();
        expect(editor.diagnostics.getAll()).toEqual([]);
      } finally {
        editor.cleanup();
      }
    });

    it('takes the restored own message as an echo while the finding exists', async () => {
      const editor = await start();

      try {
        editor.diagnostics.set(source, [ ownFinding ]);

        await waitFor(() => editor.message('name') === 'Own error at the name.');

        editor.sender.setLocalErrors({ name: 'Echo error at the name.' });

        await waitFor(() => editor.message('name') === 'Echo error at the name.');

        // The sender restores the message that it displaced.
        editor.sender.setLocalErrors({});

        await waitFor(() => editor.message('name') === 'Own error at the name.');
        await settle();

        expect(editor.diagnostics.getBySource('external')).toEqual([]);

        editor.diagnostics.clear(source);

        await waitFor(() => editor.message('name') === null);
        await settle();

        expect(editor.message('name')).toBeNull();
        expect(editor.diagnostics.getAll()).toEqual([]);
      } finally {
        editor.cleanup();
      }
    });

    it('takes the restored own message as an echo after the finding went away', async () => {
      const editor = await start();

      try {
        editor.diagnostics.set(source, [ ownFinding ]);

        await waitFor(() => editor.message('name') === 'Own error at the name.');

        editor.sender.setLocalErrors({ name: 'Echo error at the name.' });

        await waitFor(() => editor.message('name') === 'Echo error at the name.');

        editor.diagnostics.clear(source);

        await settle();

        expect(editor.message('name')).toBe('Echo error at the name.');

        // The sender restores a message whose finding is gone.
        editor.sender.setLocalErrors({});

        await waitFor(() => editor.message('name') === null);
        await settle();

        expect(editor.message('name')).toBeNull();
        expect(editor.diagnostics.getAll()).toEqual([]);
      } finally {
        editor.cleanup();
      }
    });
  });

  // In the channel `diagnostics` the sender never sees the map of the adapter.
  // When its entry unmounts it sends the map of the previous element back.
  // docs/properties-panel-adapter.md lists this as a known limit.
  it.skipIf(channel === 'diagnostics')('leaves nothing stale behind when the selection changes', async () => {
    const editor = await bootstrap({ channel });

    try {
      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.sender.isMounted());

      editor.diagnostics.set('sample', [ nameFinding ]);
      editor.sender.setLocalErrors({ id: 'Echo error at the id.' });

      await waitFor(() => editor.message('id') === 'Echo error at the id.');

      // The entry of the sender unmounts with its error still set. Its cleanup
      // may send the map of the task once more.
      await editor.select('StartEvent_1', 'Synthetic start');
      await waitFor(() => !editor.sender.isMounted());
      await settle();

      expect(editor.message('id')).toBeNull();
      expect(editor.message('name')).toBeNull();
      expect(editor.diagnostics.getBySource('external')).toEqual([]);

      // Back at the task the entry mounts again and reports its error again.
      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.message('id') === 'Echo error at the id.');
      await settle();

      expect(editor.message('name')).toBe('Synthetic error at the name.');

      expect(editor.diagnostics.getBySource('external').map((finding) => finding.scope))
        .toEqual([ { type: 'entry', elementId: 'Task_1', entryId: 'id' } ]);
    } finally {
      editor.cleanup();
    }
  });
});
