// Integration matrix, case d: the library next to `@camunda/linting/modeler`.
//
// The real package runs here. It is a devDependency for this test only.
// The library never imports it.
//
// `@camunda/linting/modeler` owns a panel map of its own. On every
// `selection.changed` it sends the map of the selected element and replaces
// what the panel held before.
//
// - The `latest` set runs @camunda/linting 4.x. It sends
//   `propertiesPanel.setDiagnostics`.
// - The `lowest` set runs @camunda/linting 3.45.0, the version of the
//   one-year baseline. It sends `propertiesPanel.setErrors`. Version 4 needs
//   @bpmn-io/properties-panel 3.56.0 or later and cannot join that set.
//
// The case proves K2 for a foreign sender that tracks the selection, in the
// modes `owner` and `consumer`.
import { afterEach, describe, expect, it } from 'vitest';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import CamundaLintingModule from '@camunda/linting/modeler';

import '@camunda/linting/assets/linting.css';

import '../../../src/properties-panel/properties-panel.css';

import { PANEL_EVENT_MARKER, SERVICES } from '../../../src/core/index.js';

import BpmnlintSourceModule from '../../../src/bpmnlint/index.js';

import { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';

import {
  bootstrapBpmnHost,
  elementFinding,
  entryFinding,
  hasSetDiagnostics,
  panelIcons,
  removeHosts,
  settle,
  waitFor
} from './support/host.js';

afterEach(removeHosts);

const CAMUNDA_MESSAGE = 'Synthetic report of the foreign linter at the id.';

// A report in the shape of bpmnlint. `propertiesPanel.entryIds` names the
// entry, so the report needs no Camunda specific data.
const camundaReport = {
  id: 'Task_1',
  message: CAMUNDA_MESSAGE,
  category: 'error',
  rule: 'bpd-synthetic-foreign',
  propertiesPanel: { entryIds: [ 'id' ] }
};

const OWN_MESSAGE = 'Synthetic error own:name.';

async function bootstrap(mode, options = {}) {
  const host = await bootstrapBpmnHost({
    modules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      CamundaLintingModule,
      BpmnlintSourceModule
    ],
    withPanel: true,
    config: {
      linting: { active: true },
      bpmPlusDiagnostics: { ...options, propertiesPanel: { mode } }
    }
  });

  // What the foreign linter sends, seen before the adapter takes it over.
  const foreignEvents = [];

  host.eventBus.on([ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ], 10000, (event) => {
    if (event[PANEL_EVENT_MARKER] !== true) {
      foreignEvents.push(event.type);
    }
  });

  return { ...host, foreignEvents, linting: host.get('linting') };
}

describe('matrix d: next to @camunda/linting/modeler', () => {

  it('runs the real foreign linter, which sends its panel map on every selection change', async () => {
    const host = await bootstrap('owner');

    // The service `linting` is the one of @camunda/linting. It has no `lint`.
    expect(typeof host.linting.setErrors).toBe('function');
    expect(typeof host.linting.lint).toBe('undefined');

    host.linting.setErrors([ camundaReport ]);

    await host.select('Task_1', 'Synthetic task');

    const seen = host.foreignEvents.length;

    expect(seen).toBeGreaterThan(0);

    await host.select('StartEvent_1', 'Synthetic start');

    expect(host.foreignEvents.length).toBeGreaterThan(seen);

    // Version 4 sends diagnostics. Version 3 sends errors.
    expect(new Set(host.foreignEvents)).toEqual(
      new Set([ hasSetDiagnostics ? SET_DIAGNOSTICS_EVENT : SET_ERRORS_EVENT ])
    );
  });

  it('does not take the foreign service `linting` for bpmn-js-bpmnlint', async () => {
    const host = await bootstrap('owner');

    host.linting.setErrors([ camundaReport ]);

    // The bpmnlint source has nothing to adopt and no linter of its own.
    expect(host.get(SERVICES.BPMNLINT_SOURCE).getMode()).toBeNull();
    expect(host.diagnostics.getBySource('bpmnlint')).toEqual([]);

    // The foreign linter draws its annotation. A finding of this library gets
    // its marker next to it.
    await waitFor(() => host.canvas.querySelector('.cl-overlay-root'));

    host.diagnostics.set('sample', [ elementFinding('own:task', 'Task_1', 'warning') ]);

    expect(host.markers()).toHaveLength(1);
    expect(host.canvas.querySelectorAll('.cl-overlay-root')).toHaveLength(1);
    expect(host.get(SERVICES.MARKERS).getSkippedSources()).toEqual([]);
  });

  // The detection of K3 looks for `linting.completed`. The foreign linter
  // never fires it. A host that hands the same reports to both sides names
  // the source to skip.
  it('draws no second marker for the reports of the foreign linter with skipSources', async () => {
    const host = await bootstrap('owner', { markers: { skipSources: [ 'bpmnlint' ] } });

    host.linting.setErrors([ camundaReport ]);
    host.diagnostics.set('bpmnlint', [ elementFinding('lint:task', 'Task_1') ]);

    await waitFor(() => host.canvas.querySelector('.cl-overlay-root'));

    expect(host.markers()).toEqual([]);
    expect(host.overlaysOf('Task_1')).toHaveLength(1);

    // The list still shows the finding.
    expect(host.row('lint:task')).not.toBeNull();
  });

  describe('mode owner', () => {

    it('keeps the foreign message next to the own finding through selection changes (K2)', async () => {
      const host = await bootstrap('owner');

      host.diagnostics.set('sample', [ entryFinding('own:name', 'Task_1', 'name') ]);
      host.linting.setErrors([ camundaReport ]);

      await host.select('Task_1', 'Synthetic task');

      await waitFor(() => host.panelMessage('id') === CAMUNDA_MESSAGE);
      await waitFor(() => host.panelMessage('name') === OWN_MESSAGE);

      // The foreign message is a finding of the source `external`.
      expect(host.diagnostics.getBySource('external')).toHaveLength(1);
      expect(host.diagnostics.getBySource('external')[0]).toMatchObject({
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'id' },
        message: CAMUNDA_MESSAGE
      });

      // Another element shows neither message.
      await host.select('StartEvent_1', 'Synthetic start');
      await settle();

      expect(host.panelMessage('id')).toBeNull();
      expect(host.panelMessage('name')).toBeNull();
      expect(host.diagnostics.getBySource('external')).toEqual([]);

      // Back at the task both senders show their message again.
      await host.select('Task_1', 'Synthetic task');

      await waitFor(() => host.panelMessage('id') === CAMUNDA_MESSAGE);
      await waitFor(() => host.panelMessage('name') === OWN_MESSAGE);
      await settle();

      expect(host.panelMessage('id')).toBe(CAMUNDA_MESSAGE);
      expect(host.panelMessage('name')).toBe(OWN_MESSAGE);

      // Both messages have the icon of the severity (issue #73).
      expect(panelIcons(host.panel)).toEqual([ 'error: library', 'error: library' ]);

      // The panel never rendered the partial foreign map.
      expect(host.panelEvents.length).toBeGreaterThan(0);
      expect(host.panelEvents.filter((event) => !event.own)).toEqual([]);
    });

    it('lists the foreign message and removes it when the foreign linter withdraws it', async () => {
      const host = await bootstrap('owner');

      host.diagnostics.set('sample', [ entryFinding('own:name', 'Task_1', 'name') ]);
      host.linting.setErrors([ camundaReport ]);

      await host.select('Task_1', 'Synthetic task');
      await waitFor(() => host.panelMessage('id') === CAMUNDA_MESSAGE);

      expect(host.rows().map((row) => row.children[0].textContent)).toEqual(
        expect.arrayContaining([ expect.stringContaining(CAMUNDA_MESSAGE), expect.stringContaining(OWN_MESSAGE) ])
      );

      host.linting.setErrors([]);

      await waitFor(() => host.panelMessage('id') === null);
      await settle();

      expect(host.panelMessage('name')).toBe(OWN_MESSAGE);
      expect(host.diagnostics.getBySource('external')).toEqual([]);
      expect(host.rows()).toHaveLength(1);
    });

    it.skipIf(!hasSetDiagnostics)('keeps an own warning that the foreign map does not hold (K2)', async () => {
      const host = await bootstrap('owner');

      host.diagnostics.set('sample', [ entryFinding('own:name', 'Task_1', 'name', 'warning') ]);
      host.linting.setErrors([ camundaReport ]);

      await host.select('Task_1', 'Synthetic task');

      await waitFor(() => host.panelMessage('name', 'warning') === 'Synthetic warning own:name.');
      await waitFor(() => host.panelMessage('id') === CAMUNDA_MESSAGE);

      // The foreign linter sends again. The warning stays.
      host.linting.setErrors([ camundaReport ]);

      await settle();

      expect(host.panelMessage('name', 'warning')).toBe('Synthetic warning own:name.');
      expect(host.panelMessage('id')).toBe(CAMUNDA_MESSAGE);
    });
  });

  describe('mode consumer', () => {

    it('sends nothing, leaves the foreign map alone and offers its own map to the owner', async () => {
      const host = await bootstrap('consumer');

      const adapter = host.get(SERVICES.PANEL_ADAPTER);

      host.diagnostics.set('sample', [ entryFinding('own:name', 'Task_1', 'name') ]);
      host.linting.setErrors([ camundaReport ]);

      await host.select('Task_1', 'Synthetic task');
      await waitFor(() => host.panelMessage('id') === CAMUNDA_MESSAGE);
      await settle();

      // The adapter sent nothing. The panel shows the map of the owner only.
      expect(host.panelEvents.length).toBeGreaterThan(0);
      expect(host.panelEvents.every((event) => !event.own)).toBe(true);
      expect(host.panelMessage('name')).toBeNull();
      expect(host.diagnostics.getBySource('external')).toEqual([]);

      // The finding is still there for the canvas and the list.
      expect(host.markers()).toHaveLength(1);
      expect(host.rows()).toHaveLength(1);

      // The owner merges the map of the adapter into its own map.
      expect(adapter.getDiagnostics()).toEqual({
        name: { severity: 'error', message: OWN_MESSAGE }
      });
    });
  });
});
