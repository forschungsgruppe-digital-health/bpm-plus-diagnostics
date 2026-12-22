// The findings layer next to the editor plugin dmn-js-dmnlint (issue #45).
//
// The plugin cannot be a devDependency. See docs/testing.md. The suite runs
// twice:
//
// - against a labelled TEST DOUBLE of the plugin, on both peer sets,
// - against the real plugin, if it is installed. Without it that run is
//   skipped and the report says so.
//
// Both runs use the real dmn-js, the real DRD, the real
// dmn-js-properties-panel and the real dmnlint of the peer set.
import { afterEach, describe, expect, inject, it } from 'vitest';

import { Linter } from 'dmnlint';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import { DrdLinting as RealDrdLinting } from 'bpd-opt-in/dmn-js-dmnlint';

import { SERVICES, createDiagnosticsStore } from '../../src/core/index.js';

import CanvasModule from '../../src/canvas/index.js';
import PanelAdapterModule from '../../src/properties-panel/index.js';

import { createDmnDiagnostics, withDmnDiagnostics } from '../../src/dmn/index.js';
import { DMNLINT_SOURCE } from '../../src/dmnlint/index.js';

import '../../src/canvas/canvas.css';

import { bootstrapDmnModeler, simpleDmn } from '../helpers/index.js';
import { createDrdLintingDouble } from '../helpers/dmn-js-dmnlint-double.js';

import {
  EMPTY_ENTRY_MESSAGE,
  LITERAL_MESSAGE,
  UNCHECKED_MESSAGE,
  dmnlintConfig,
  dmnlintResolver
} from '../fixtures/dmnlint.js';

const realVersion = inject('dmnJsDmnlint');

const KEYS = [
  `bpd-empty-entry:InputEntry_2:${EMPTY_ENTRY_MESSAGE}`,
  `bpd-literal:LiteralExpression_1:${LITERAL_MESSAGE}`,
  `bpd-unchecked:Decision_Literal:${UNCHECKED_MESSAGE}`,
  `bpd-unchecked:Decision_Table:${UNCHECKED_MESSAGE}`
];

const hosts = [];

afterEach(() => {
  while (hosts.length) {
    hosts.pop().remove();
  }
});

async function waitFor(check, timeout = 3000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function pause(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * dmn-js with the plugin in the DRD and the findings layer in every view.
 *
 * @param {Object} DrdLinting   the module of the plugin, or its double
 * @param {Object} [options]
 * @param {Object} [options.dmnlint]   the option `dmnlint` of the coordinator
 * @param {boolean} [options.active]   switch the plugin on after the import
 */
async function bootstrap(DrdLinting, { dmnlint, active = true } = {}) {
  const store = createDiagnosticsStore();

  const parent = document.createElement('div');

  parent.style.cssText = 'width: 300px; height: 400px; overflow: auto;';

  document.body.append(parent);

  hosts.push(parent);

  const config = withDmnDiagnostics(
    {
      drd: {
        additionalModules: [ DrdLinting, DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
        propertiesPanel: { parent },

        // The configuration of the plugin. The host of the plugin passes it.
        linting: { config: dmnlintConfig, resolver: dmnlintResolver },

        // A lint finding names no entry. The fallback shows it at the name.
        bpmPlusDiagnostics: { propertiesPanel: { fallbackEntryId: 'name' } }
      }
    },
    { store, modules: { drd: [ CanvasModule, PanelAdapterModule ] } }
  );

  const editor = await bootstrapDmnModeler({ config });

  const diagnostics = createDmnDiagnostics(editor.modeler, { store, dmnlint });

  await editor.modeler.importXML(simpleDmn);

  const plugin = () => editor.modeler.getActiveViewer().get('drdLinting');

  // The plugin starts switched off. A user clicks its button for this.
  if (active) {
    plugin().toggle(true);
  }

  return {
    ...editor,
    store,
    diagnostics,
    plugin,

    markers: () => [ ...editor.container.querySelectorAll('.bpd-marker') ],

    /** The overlays that the plugin draws. */
    pluginOverlays: () => [ ...editor.container.querySelectorAll('.djsl-overlay') ],

    panelMessage(entryId) {
      const node = parent.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-error`);

      return node ? node.textContent : null;
    },

    // The panels of the `lowest` set listen to the selection after their
    // first render only. Select again until the panel shows the element.
    async showInPanel(elementId, label) {
      const header = () => parent.querySelector('.bio-properties-panel-header-label');

      await waitFor(() => {
        if (header() && header().textContent === label) {
          return true;
        }

        const selection = editor.get('selection');

        selection.select(null);
        selection.select(editor.get('elementRegistry').get(elementId));

        return false;
      });
    }
  };
}

function describeLintPlugin(DrdLinting) {

  it('adopts the results of the plugin as findings of the source dmnlint', async () => {
    const { store, diagnostics, plugin } = await bootstrap(DrdLinting);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    expect(diagnostics.dmnlint.getMode()).toBe('adopt');
    expect(plugin().isActive()).toBe(true);

    const findings = store.getBySource(DMNLINT_SOURCE);

    expect(findings.map((finding) => finding.key).sort()).toEqual(KEYS);

    const byKey = Object.fromEntries(findings.map((finding) => [ finding.key, finding ]));

    expect(byKey[KEYS[3]]).toMatchObject({
      source: 'dmnlint',
      severity: 'error',
      scope: { type: 'element', elementId: 'Decision_Table' },
      message: UNCHECKED_MESSAGE,
      report: { rule: 'bpd-unchecked', id: 'Decision_Table', category: 'error' }
    });

    // A part of a decision table is shown at its decision.
    expect(byKey[KEYS[0]]).toMatchObject({
      severity: 'warning',
      scope: { type: 'element', elementId: 'Decision_Table' },
      report: { id: 'InputEntry_2', category: 'warn' }
    });
  });

  it('never lints a second time, also with a linter of the host', async () => {
    let calls = 0;

    const linter = {
      async lint() {
        calls++;

        return {};
      }
    };

    const { store, diagnostics } = await bootstrap(DrdLinting, { dmnlint: { linter, debounce: 10 } });

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);
    await pause(100);

    expect(diagnostics.dmnlint.getMode()).toBe('adopt');
    expect(calls).toBe(0);
  });

  it('draws no second marker next to the overlays of the plugin (K3)', async () => {
    const { store, get, markers, pluginOverlays } = await bootstrap(DrdLinting);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);
    await waitFor(() => pluginOverlays().length === 2);

    expect(get(SERVICES.MARKERS).getSkippedSources()).toEqual([ 'bpmnlint', 'dmnlint' ]);
    expect(markers()).toEqual([]);

    // A finding of another source still gets its marker.
    store.set('synthetic', [
      {
        key: 'synthetic:input',
        severity: 'info',
        scope: { type: 'element', elementId: 'InputData_1' },
        message: 'Synthetic hint at the input data.'
      }
    ]);

    expect(markers()).toHaveLength(1);
    expect(get(SERVICES.MARKERS).getMarker('InputData_1').dataset.severity).toBe('info');
  });

  it('shows an adopted finding in the properties panel', async () => {
    const { store, showInPanel, panelMessage } = await bootstrap(DrdLinting);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    await showInPanel('Decision_Table', 'Synthetic table decision');

    await waitFor(() => panelMessage('name') === UNCHECKED_MESSAGE);
  });

  it('follows the plugin after a change and when it is switched off', async () => {
    const { store, get, plugin, markers, pluginOverlays } = await bootstrap(DrdLinting);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    get('modeling').updateProperties(get('elementRegistry').get('Decision_Table'), { name: 'Checked synthetic decision' });

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 3);

    expect(store.getBySource(DMNLINT_SOURCE).map((finding) => finding.key).sort()).toEqual(KEYS.slice(0, 3));

    // The plugin drops its issues and stops linting. The findings go too.
    plugin().toggle(false);

    expect(pluginOverlays()).toEqual([]);
    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
    expect(markers()).toEqual([]);

    plugin().toggle(true);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 3);
  });

  it('reports nothing while the plugin was never switched on', async () => {
    const { store, diagnostics, plugin } = await bootstrap(DrdLinting, { active: false });

    await pause(150);

    expect(diagnostics.dmnlint.getMode()).toBe('adopt');
    expect(plugin().isActive()).toBe(false);
    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
  });

  it('keeps the findings in another view and takes fresh results when the DRD opens again', async () => {
    const { store, openView, markers, pluginOverlays } = await bootstrap(DrdLinting);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    const before = store.getBySource(DMNLINT_SOURCE);

    const table = await openView('decisionTable');

    expect(table.get('bpmPlusDiagnostics').getBySource(DMNLINT_SOURCE)).toEqual(before);

    await openView('drd');

    await waitFor(() => pluginOverlays().length === 2);

    expect(store.getBySource(DMNLINT_SOURCE).map((finding) => finding.key).sort()).toEqual(KEYS);
    expect(markers()).toEqual([]);
  });

  it('lints with the linter of the host in the mode standalone', async () => {
    const { store, diagnostics, markers, plugin } = await bootstrap(DrdLinting, {
      active: false,
      dmnlint: { mode: 'standalone', Linter, config: dmnlintConfig, resolver: dmnlintResolver, debounce: 10 }
    });

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    expect(diagnostics.dmnlint.getMode()).toBe('standalone');
    expect(plugin().isActive()).toBe(false);

    // The plugin shows nothing. The library draws the markers.
    expect(markers()).toHaveLength(2);
  });
}

describe('next to a TEST DOUBLE of dmn-js-dmnlint', () => {
  describeLintPlugin(createDrdLintingDouble(Linter));
});

describe.skipIf(!realVersion)(`next to the real dmn-js-dmnlint ${realVersion || ''}`.trim(), () => {
  describeLintPlugin(RealDrdLinting);
});

describe.skipIf(realVersion)('next to the real dmn-js-dmnlint', () => {

  // The reason shows in the report of a run without the plugin.
  it.skip('is skipped: dmn-js-dmnlint is not installed. The test double covers the case.', () => {});
});
