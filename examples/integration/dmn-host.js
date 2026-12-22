// A DMN host: one findings store for all views of dmn-js.
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region dmn
import DmnModeler from 'dmn-js/lib/Modeler';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';
import { Linter } from 'dmnlint';

import { createDiagnosticsStore, readDisplays } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import { createDmnDiagnostics, withDmnDiagnostics }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmn';
import { createBanner } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import recommended from './diagnostics.json' with { type: 'json' };
import { createImportToastWithList } from './import-toast.js';

export function createDmnHost({ canvas, panel, bannerSlot, findings, onToggle, dmnlint, config = recommended }) {
  const displays = readDisplays(config);
  const store = createDiagnosticsStore();

  // Step 1: the options of dmn-js. Every view gets the core module and the store.
  const dmnModeler = new DmnModeler(withDmnDiagnostics({
    container: canvas,

    // `common` reaches every view. The markers, the counter and the panel
    // adapter read their switch there.
    common: { bpmPlusDiagnostics: config },
    drd: {
      additionalModules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
      propertiesPanel: { parent: panel },

      // dmn-js-properties-panel has no `getEntryId`. A lint finding shows at the
      // name. A key of a view replaces the same key of `common`.
      bpmPlusDiagnostics: { propertiesPanel: { ...config.propertiesPanel, fallbackEntryId: 'name' } }
    }
  }, {
    store,
    modules: { drd: [ CanvasModule, PanelAdapterModule ] }
  }));

  // It is off in the recommended set. `"banner": true` turns it on. The host
  // renderers read the store, not the event bus of one view.
  const banner = displays.banner ? createBanner({ container: bannerSlot, diagnostics: store }) : null;

  // Step 2: the manager. `import.done` fires here and on no view. The source
  // stays on without a toast.
  const diagnostics = createDmnDiagnostics(dmnModeler, {
    store,
    dmnlint: { Linter, config: dmnlint.config, resolver: dmnlint.resolver },
    findingsList: config.findingsList,
    import: { onSummary: (summary) => toast && toast.show(summary) }
  });

  // The list spans the views. The configuration starts it expanded. The user can
  // collapse it. The page changes the height of the list in `onToggle`.
  const list = displays.findingsList ? diagnostics.mountFindingsList(findings, { onToggle }) : null;

  // It is off in the recommended set. `"toast": true` turns it on. The one action
  // of the toast leads to the list.
  const toast = displays.toast
    ? createImportToastWithList({ container: canvas, list, label: 'Show in findings list' })
    : null;

  return { dmnModeler, store, diagnostics, banner, toast, list };
}
// #endregion
