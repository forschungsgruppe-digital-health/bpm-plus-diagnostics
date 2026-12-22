// Runs the before and after example of docs/migration-guide.md inside the
// real bpmn-js-properties-panel, and the lint rule with its provider.
// test/unit/docs-samples/migration.test.js runs the pure helpers.
//
// The tests run against both peer sets. An assertion that needs a newer panel
// asks the installed panel, not a version number.
import { afterEach, describe, expect, it } from 'vitest';

import { Linter } from 'bpmnlint';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import 'bpmn-js/dist/assets/diagram-js.css';

import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import '../../../src/canvas/canvas.css';

import { CodeEntry as CodeEntryAfter } from '../../../examples/migration/after/CodeEntry.js';
import { SOURCE } from '../../../examples/migration/after/findings.js';
import { CodeEntry as CodeEntryBefore } from '../../../examples/migration/before/CodeEntry.js';

import {
  SamplePropertiesProvider,
  taskRequiresName,
  taskRequiresNamePathOnly
} from '../../../examples/migration/lint-rule.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../../helpers/index.js';

import { createApp, removeHosts, settle, waitFor } from '../matrix/support/host.js';

const ENTRY_ID = 'sample-code';
const MESSAGE = 'The code could not be checked.';

// The elements that get the sample entry. The end event gets none.
const ENTRY_TYPES = [ 'bpmn:Task', 'bpmn:StartEvent' ];

afterEach(() => {
  removeHosts();
});

/**
 * The extension around the sample entry: a provider that adds the entry to
 * the general group, and a lookup that rejects every code that starts with
 * "bad".
 */
function sampleExtension(CodeEntry) {
  class SampleCodeProvider {

    constructor(propertiesPanel) {
      propertiesPanel.registerProvider(400, this);
    }

    getGroups(element) {
      return (groups) => {
        const general = groups.find((group) => group.id === 'general');

        if (general && ENTRY_TYPES.includes(element.type)) {
          general.entries.push({ id: ENTRY_ID, component: CodeEntry });
        }

        return groups;
      };
    }
  }

  SampleCodeProvider.$inject = [ 'propertiesPanel' ];

  return {
    __init__: [ 'sampleCodeProvider' ],
    sampleCodeProvider: [ 'type', SampleCodeProvider ],
    sampleCodeLookup: [ 'value', {
      find: (code) => (code.startsWith('bad') ? Promise.reject(new Error('synthetic failure')) : Promise.resolve())
    } ]
  };
}

async function bootstrap({ modules, xml = simpleBpmn, config = {} }) {
  const app = createApp();

  const editor = await bootstrapBpmnModeler({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, ...modules ],
    xml,
    config: { ...config, container: app.canvas, propertiesPanel: { parent: app.panel } }
  });

  // The id field tells which element the panel shows.
  const shownId = () => {
    const field = app.panel.querySelector('[data-entry-id="id"] input');

    return field ? field.value : null;
  };

  const input = () => app.panel.querySelector(`[data-entry-id="${ENTRY_ID}"] input`);

  return {
    ...editor,
    ...app,

    diagnostics: editor.get('bpmPlusDiagnostics', false),

    panelMessage(entryId) {
      const node = app.panel.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-error`);

      return node ? node.textContent : null;
    },

    // The panels of the `lowest` set listen to the selection after their
    // first render only. Select again until the panel shows the element.
    async select(elementId) {
      await waitFor(() => {
        if (shownId() === elementId) {
          return true;
        }

        const selection = editor.get('selection');

        selection.select(null);
        selection.select(editor.get('elementRegistry').get(elementId));

        return false;
      });
    },

    // Type a code into the entry, the way a user does.
    async type(code) {
      await waitFor(() => input() !== null);

      input().value = code;
      input().dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
}

describe('docs samples: migration guide (browser)', () => {

  describe('before/CodeEntry.js', () => {

    it('shows its error through the hook in a host without this library', async () => {
      const host = await bootstrap({ modules: [ sampleExtension(CodeEntryBefore) ] });

      expect(host.diagnostics).toBeFalsy();

      await host.select('Task_1');
      await host.type('bad code');

      await waitFor(() => host.panelMessage(ENTRY_ID) === MESSAGE);

      await host.type('good code');

      await waitFor(() => host.panelMessage(ENTRY_ID) === null);
    });

    it('shows no error of the element before at the same entry of another element', async () => {
      const host = await bootstrap({ modules: [ sampleExtension(CodeEntryBefore) ] });

      await host.select('Task_1');
      await host.type('bad code');

      await waitFor(() => host.panelMessage(ENTRY_ID) === MESSAGE);

      // The start event has the entry too. The panel keeps the component.
      await host.select('StartEvent_1');
      await waitFor(() => host.panelMessage(ENTRY_ID) === null);
      await settle();

      expect(host.panelMessage(ENTRY_ID)).toBeNull();
    });

    it('keeps working next to the panel adapter, as a foreign message (K2)', async () => {
      const host = await bootstrap({ modules: [ sampleExtension(CodeEntryBefore), PanelAdapterModule ] });

      await host.select('Task_1');
      await host.type('bad code');

      await waitFor(() => host.panelMessage(ENTRY_ID) === MESSAGE);

      // The adapter took the message over. The extension reported no finding.
      expect(host.diagnostics.getBySource('external').map(({ message }) => message)).toEqual([ MESSAGE ]);
      expect(host.diagnostics.getBySource(SOURCE)).toEqual([]);
    });
  });

  describe('after/CodeEntry.js', () => {

    it('reports a finding that shows at the entry and in the canvas', async () => {
      const host = await bootstrap({
        modules: [ sampleExtension(CodeEntryAfter), PanelAdapterModule, CanvasModule ]
      });

      await host.select('Task_1');
      await host.type('bad code');

      await waitFor(() => host.diagnostics.getBySource(SOURCE).length === 1);

      expect(host.diagnostics.getBySource(SOURCE)[0]).toMatchObject({
        key: 'sample-extension:Task_1:sample-code',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: ENTRY_ID },
        message: MESSAGE
      });

      // The panel adapter sends the map. The panel renders the message.
      await waitFor(() => host.panelMessage(ENTRY_ID) === MESSAGE);

      // The hook sent nothing. No foreign message exists.
      expect(host.diagnostics.getBySource('external')).toEqual([]);

      // The finding reaches the other displays too.
      expect(host.canvas.querySelectorAll('.bpd-marker')).toHaveLength(1);

      await host.type('good code');

      await waitFor(() => host.diagnostics.getBySource(SOURCE).length === 0);
      await waitFor(() => host.panelMessage(ENTRY_ID) === null);

      expect(host.canvas.querySelectorAll('.bpd-marker')).toHaveLength(0);
    });

    it('withdraws the finding when the entry leaves the panel', async () => {
      const host = await bootstrap({ modules: [ sampleExtension(CodeEntryAfter), PanelAdapterModule ] });

      await host.select('Task_1');
      await host.type('bad code');

      await waitFor(() => host.diagnostics.getBySource(SOURCE).length === 1);

      await host.select('EndEvent_1');

      await waitFor(() => host.diagnostics.getBySource(SOURCE).length === 0);
    });

    it('reports no finding for another element that shows the same entry', async () => {
      const host = await bootstrap({ modules: [ sampleExtension(CodeEntryAfter), PanelAdapterModule ] });

      const reported = [];

      host.get('eventBus').on('bpmPlusDiagnostics.changed', ({ findings }) => {
        reported.push(...findings.map(({ scope }) => scope.elementId));
      });

      await host.select('Task_1');
      await host.type('bad code');

      await waitFor(() => host.diagnostics.getBySource(SOURCE).length === 1);

      // The start event has the entry too. The panel keeps the component.
      await host.select('StartEvent_1');

      await waitFor(() => host.diagnostics.getBySource(SOURCE).length === 0);
      await settle();

      expect(host.diagnostics.getBySource(SOURCE)).toEqual([]);
      expect(host.panelMessage(ENTRY_ID)).toBeNull();

      // Not even for a moment.
      expect(reported).not.toContain('StartEvent_1');
    });

    it('stays functional in a host without the diagnostics service', async () => {
      const host = await bootstrap({ modules: [ sampleExtension(CodeEntryAfter) ] });

      expect(host.diagnostics).toBeFalsy();

      await host.select('Task_1');
      await host.type('bad code');

      // The hook sends the error, as before the migration.
      await waitFor(() => host.panelMessage(ENTRY_ID) === MESSAGE);

      await host.type('good code');

      await waitFor(() => host.panelMessage(ENTRY_ID) === null);
    });
  });

  describe('lint-rule.js', () => {

    const unnamedTask = simpleBpmn.replace(' name="Synthetic task"', '');

    const sampleProviderModule = {
      __init__: [ 'samplePropertiesProvider' ],
      samplePropertiesProvider: [ 'type', SamplePropertiesProvider ]
    };

    function bootstrapLint(rule, modules = []) {
      const resolver = {
        resolveRule: () => rule,
        resolveConfig() {
          throw new Error('no synthetic config');
        }
      };

      return bootstrap({
        modules: [ BpmnlintSourceModule, PanelAdapterModule, ...modules ],
        xml: unnamedTask,
        config: {
          bpmPlusDiagnostics: {
            bpmnlint: { Linter, config: { rules: { 'sample/task-requires-name': 'error' } }, resolver, debounce: 20 }
          }
        }
      });
    }

    async function lintFinding(host) {
      await waitFor(() => host.diagnostics.getBySource('bpmnlint').length > 0);

      const findings = host.diagnostics.getBySource('bpmnlint');

      expect(findings).toHaveLength(1);
      expect(findings[0].scope).toEqual({ type: 'element', elementId: 'Task_1' });

      return findings[0];
    }

    it('the test diagram really has a task without a name', () => {
      expect(unnamedTask).not.toBe(simpleBpmn);
    });

    it('a report with an entry id shows at the entry on every panel version', async () => {
      const host = await bootstrapLint(taskRequiresName);

      const finding = await lintFinding(host);

      expect(finding.report.path).toEqual([ 'name' ]);

      const task = host.get('elementRegistry').get('Task_1');

      expect(host.get('bpmPlusDiagnosticsPanelAdapter').resolveEntryIds(finding, task)).toEqual([ 'name' ]);

      await host.select('Task_1');
      await waitFor(() => host.panelMessage('name') === 'A task requires a name');
    });

    it('a report with a path resolves through getEntryId of the provider, where the panel has it', async () => {
      const host = await bootstrapLint(taskRequiresNamePathOnly, [ sampleProviderModule ]);

      const finding = await lintFinding(host);

      expect(finding.report.path).toEqual([ 'name' ]);
      expect(finding.report.propertiesPanel).toBeUndefined();

      const task = host.get('elementRegistry').get('Task_1');
      const entryIds = host.get('bpmPlusDiagnosticsPanelAdapter').resolveEntryIds(finding, task);

      if (typeof host.get('propertiesPanel').getEntryId === 'function') {
        expect(entryIds).toEqual([ 'name' ]);

        await host.select('Task_1');
        await waitFor(() => host.panelMessage('name') === 'A task requires a name');
      } else {

        // bpmn-js-properties-panel before 5.63.0. The finding stays in the
        // canvas and in the list.
        expect(entryIds).toEqual([]);
      }
    });

    it('a path alone resolves to no entry without a provider that maps it', async () => {
      const host = await bootstrapLint(taskRequiresNamePathOnly);

      const finding = await lintFinding(host);
      const task = host.get('elementRegistry').get('Task_1');

      expect(host.get('bpmPlusDiagnosticsPanelAdapter').resolveEntryIds(finding, task)).toEqual([]);
    });
  });
});
