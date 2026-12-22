// A DMN host: one findings store for all views of dmn-js.
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region dmn
import DmnModeler from 'dmn-js/lib/Modeler';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';
import { Linter } from 'dmnlint';

import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import { createDmnDiagnostics, withDmnDiagnostics }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';
import { createBanner, createImportToast } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

export function createDmnHost({ canvas, panel, bannerSlot, findings, dmnlint }) {
  const store = createDiagnosticsStore();

  // Step 1: the options of dmn-js. Every view gets the core module and the store.
  const dmnModeler = new DmnModeler(withDmnDiagnostics({
    container: canvas,
    drd: {
      additionalModules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
      propertiesPanel: { parent: panel },

      // dmn-js-properties-panel has no `getEntryId`. A lint finding shows at the name.
      bpmPlusDiagnostics: { propertiesPanel: { fallbackEntryId: 'name' } }
    }
  }, {
    store,
    modules: { drd: [ CanvasModule, PanelAdapterModule ] }
  }));

  // The host renderers read the store, not the event bus of one view.
  const banner = createBanner({ container: bannerSlot, diagnostics: store });
  const toast = createImportToast({ container: canvas });

  // Step 2: the manager. `import.done` fires here and on no view.
  const diagnostics = createDmnDiagnostics(dmnModeler, {
    store,
    dmnlint: { Linter, config: dmnlint.config, resolver: dmnlint.resolver },
    import: { onSummary: toast.show }
  });

  const list = diagnostics.mountFindingsList(findings);

  return { dmnModeler, store, diagnostics, banner, toast, list };
}
// #endregion
