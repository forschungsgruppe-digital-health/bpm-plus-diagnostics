// Integration matrix, case b: the library next to bpmn-js-bpmnlint.
//
// The real lint plugin runs with the real bpmnlint. The rules are synthetic.
// The case proves K3 and the adoption of the lint results.
import { afterEach, describe, expect, it } from 'vitest';

import LintModule from 'bpmn-js-bpmnlint';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';

import { SERVICES } from '../../../src/core/index.js';

import BpmnlintSourceModule from '../../../src/bpmnlint/index.js';

import { UNCHECKED_MESSAGE, lintConfig, lintResolver } from '../../fixtures/bpmnlint.js';

import {
  bootstrapBpmnHost,
  elementFinding,
  removeHosts,
  settle,
  waitFor
} from './support/host.js';

afterEach(removeHosts);

/**
 * @param {Object} [options]
 * @param {boolean} [options.active]   whether the plugin shows its overlays
 * @param {boolean} [options.panel]   add bpmn-js-properties-panel
 */
async function bootstrap({ active = true, panel = false } = {}) {
  const host = await bootstrapBpmnHost({
    modules: [
      ...(panel ? [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule ] : []),
      LintModule,
      BpmnlintSourceModule
    ],
    withPanel: panel,
    xml: false,
    config: { linting: { active, bpmnlint: { config: lintConfig, resolver: lintResolver } } }
  });

  // Every result that the plugin announced.
  const completed = [];

  host.eventBus.on('linting.completed', (event) => completed.push(event.issues));

  const { default: xml } = await import('../../fixtures/simple.bpmn?raw');

  await host.modeler.importXML(xml);

  // The plugin lints in the background, also while it is switched off.
  if (!completed.length) {
    host.get('linting').update();
  }

  await waitFor(() => completed.length > 0 && host.diagnostics.getBySource('bpmnlint').length > 0);

  return {
    ...host,
    completed,
    linting: host.get('linting'),
    lintOverlays: () => [ ...host.canvas.querySelectorAll('.bjsl-overlay') ],

    // Wait for the next result of the plugin.
    async nextResult(action) {
      const seen = completed.length;

      action();

      await waitFor(() => completed.length > seen);
    }
  };
}

describe('matrix b: next to bpmn-js-bpmnlint', () => {

  it('adopts the lint results of the plugin as findings of the source bpmnlint', async () => {
    const host = await bootstrap();

    expect(host.get(SERVICES.BPMNLINT_SOURCE).getMode()).toBe('adopt');

    const findings = host.diagnostics.getBySource('bpmnlint');

    // error, warn, info and rule-error of the synthetic rules.
    expect(findings.map((finding) => finding.severity).sort()).toEqual([ 'error', 'error', 'info', 'warning' ]);

    expect(findings.find((finding) => finding.message === UNCHECKED_MESSAGE)).toMatchObject({
      source: 'bpmnlint',
      severity: 'error',
      scope: { type: 'element', elementId: 'Task_1' }
    });

    // The list and the counter show them. The plugin has neither.
    expect(host.rows()).toHaveLength(4);
    expect(host.counter().textContent).toContain('2 errors');
    expect(host.counter().textContent).toContain('1 warning');
    expect(host.counter().textContent).toContain('1 info');
  });

  it('draws no second marker for a lint result while the plugin shows its own (K3)', async () => {
    const host = await bootstrap();

    expect(host.linting.isActive()).toBe(true);
    expect(host.diagnostics.getByElement('Task_1')).toHaveLength(1);

    // The task carries the overlay of the plugin and nothing else.
    expect(host.overlaysOf('Task_1')).toHaveLength(1);
    expect(host.overlaysOf('Task_1')[0].querySelector('.bjsl-overlay')).not.toBeNull();
    expect(host.markers()).toEqual([]);
    expect(host.get(SERVICES.MARKERS).getSkippedSources()).toEqual([ 'bpmnlint', 'dmnlint' ]);

    // A finding of another source still gets its marker. The lint result is
    // not counted in it.
    host.diagnostics.set('sample', [ elementFinding('sample:task', 'Task_1', 'warning') ]);

    expect(host.markers()).toHaveLength(1);
    expect(host.markerOf('Task_1').querySelector('button').getAttribute('aria-label')).toBe('1 warning');
    expect(host.overlaysOf('Task_1')).toHaveLength(2);

    // A new lint run removes the overlays of the plugin only.
    const marker = host.markerOf('Task_1');

    await host.nextResult(() => host.linting.update());

    expect(host.markerOf('Task_1')).toBe(marker);
    expect(host.overlaysOf('Task_1')).toHaveLength(2);
    expect(host.lintOverlays().length).toBeGreaterThan(0);
  });

  it('draws the markers itself while the plugin is switched off (K3)', async () => {
    const host = await bootstrap({ active: false });

    expect(host.linting.isActive()).toBe(false);
    expect(host.lintOverlays()).toEqual([]);

    // The plugin still lints. This library shows the results.
    expect(host.markerOf('Task_1')).not.toBeNull();
    expect(host.overlaysOf('Task_1')).toHaveLength(1);

    await host.nextResult(() => host.linting.toggle(true));

    expect(host.lintOverlays().length).toBeGreaterThan(0);
    expect(host.markers()).toEqual([]);
    expect(host.overlaysOf('Task_1')).toHaveLength(1);

    await host.nextResult(() => host.linting.toggle(false));

    expect(host.lintOverlays()).toEqual([]);
    expect(host.markerOf('Task_1')).not.toBeNull();
  });

  it('follows the plugin when the diagram changes', async () => {
    const host = await bootstrap();

    const task = host.get('elementRegistry').get('Task_1');

    // The synthetic rule accepts a name that starts with "Checked".
    await host.nextResult(() => host.get('modeling').updateProperties(task, { name: 'Checked task' }));

    await waitFor(() => host.diagnostics.getByElement('Task_1').length === 0);

    expect(host.rows()).toHaveLength(3);
    expect(host.overlaysOf('Task_1')).toHaveLength(0);
  });

  it('shows a lint error at its entry of the properties panel', async () => {
    const host = await bootstrap({ panel: true });

    await host.select('Task_1', 'Synthetic task');

    // The report names the entry through `propertiesPanel.entryIds`.
    await waitFor(() => host.panelMessage('name') === UNCHECKED_MESSAGE);

    const task = host.get('elementRegistry').get('Task_1');

    await host.nextResult(() => host.get('modeling').updateProperties(task, { name: 'Checked task' }));

    await waitFor(() => host.panelMessage('name') === null);
    await settle();

    expect(host.diagnostics.getBySource('external')).toEqual([]);
  });
});
