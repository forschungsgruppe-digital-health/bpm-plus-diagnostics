// A BPMN host that loads every display of the library.
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region host
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import { createBanner, createImportToast } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host/host.css';

export function createBpmnHost({ canvas, panel, bannerSlot, findings }) {
  const modeler = new BpmnModeler({
    container: canvas,
    propertiesPanel: { parent: panel },
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      CanvasModule,
      FindingsListModule,
      ImportModule,
      PanelAdapterModule
    ]
  });

  const translate = modeler.get('translate');

  // Sketch number 1. The banner follows the findings with the scope `application`.
  const banner = createBanner({
    container: bannerSlot,
    diagnostics: modeler.get('bpmPlusDiagnostics'),
    translate
  });

  // Sketch number 8.
  const list = modeler.get('bpmPlusDiagnosticsFindingsList').mount(findings);

  // Sketch number 9. The one action of the toast leads to the findings list.
  const toast = createImportToast({
    container: canvas,
    eventBus: modeler.get('eventBus'),
    translate,
    action: {
      label: translate('Show in findings list'),
      onClick: (summary) => list.setFilter({ source: summary.source })
    }
  });

  return { modeler, banner, list, toast };
}
// #endregion
