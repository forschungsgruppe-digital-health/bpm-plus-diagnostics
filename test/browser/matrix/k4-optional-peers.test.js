// Integration matrix, K4: the library works with and without a properties
// panel and with and without a lint plugin.
//
// The same host starts in all four combinations. Every module of the library
// is loaded each time. A module whose peer is missing stays inert.
import { afterEach, describe, expect, it } from 'vitest';

import LintModule from 'bpmn-js-bpmnlint';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import { SERVICES } from '../../../src/core/index.js';

import BpmnlintSourceModule from '../../../src/bpmnlint/index.js';

import { UNCHECKED_MESSAGE, lintConfig, lintResolver } from '../../fixtures/bpmnlint.js';

import {
  applicationFinding,
  bootstrapBpmnHost,
  entryFinding,
  removeHosts,
  waitFor
} from './support/host.js';

afterEach(removeHosts);

const combinations = [
  { panel: false, lint: false },
  { panel: true, lint: false },
  { panel: false, lint: true },
  { panel: true, lint: true }
];

describe.each(combinations)('K4: properties panel $panel, lint plugin $lint', ({ panel, lint }) => {

  async function bootstrap() {
    return bootstrapBpmnHost({
      modules: [
        ...(panel ? [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule ] : []),
        ...(lint ? [ LintModule ] : []),
        BpmnlintSourceModule
      ],
      withPanel: panel,
      config: lint
        ? { linting: { active: true, bpmnlint: { config: lintConfig, resolver: lintResolver } } }
        : {}
    });
  }

  it('starts and tells which optional peers it found', async () => {
    const host = await bootstrap();

    expect(Boolean(host.get('propertiesPanel', false))).toBe(panel);
    expect(Boolean(host.get('linting', false))).toBe(lint);

    expect(host.get(SERVICES.PANEL_ADAPTER).isActive()).toBe(panel);
    expect(host.get(SERVICES.BPMNLINT_SOURCE).getMode()).toBe(lint ? 'adopt' : null);
  });

  it('shows the finding of a producer in the canvas, the list, the banner and the panel if there is one', async () => {
    const host = await bootstrap();

    if (lint) {
      await waitFor(() => host.diagnostics.getBySource('bpmnlint').length > 0);
    }

    const lintFindings = host.diagnostics.getBySource('bpmnlint').length;

    host.diagnostics.set('sample', [
      entryFinding('sample:id', 'Task_1', 'id'),
      applicationFinding('sample:server', 'error')
    ]);

    expect(host.markerOf('Task_1')).not.toBeNull();
    expect(host.markerOf('Task_1').querySelector('button').getAttribute('aria-label')).toBe('1 error');
    expect(host.rows()).toHaveLength(2 + lintFindings);
    expect(host.banner.getFinding().key).toBe('sample:server');
    expect(host.banner.element.getAttribute('role')).toBe('alert');

    if (panel) {
      await host.select('Task_1', 'Synthetic task');
      await waitFor(() => host.panelMessage('id') === 'Synthetic error sample:id.');

      if (lint) {

        // The lint result of the plugin reaches the panel next to it.
        await waitFor(() => host.panelMessage('name') === UNCHECKED_MESSAGE);
      }
    } else {
      expect(host.panel.childElementCount).toBe(0);
    }

    host.diagnostics.clear('sample');

    expect(host.markerOf('Task_1')).toBeNull();
    expect(host.rows()).toHaveLength(lintFindings);
    expect(host.banner.getFinding()).toBeNull();
  });
});
