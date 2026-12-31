// A BPMN host with the recommended set of displays.
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region host
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import { readDisplays } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import { createBanner } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host/host.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel/properties-panel.css';

import recommended from './diagnostics.json' with { type: 'json' };
import { createImportToastWithList } from './import-toast.js';

// The standard provider of bpmn-js-properties-panel maps no path to the entry
// "Name". This function gives a lint report about the name its entry. A plain
// `'name'` would show every other lint report of the element there, too.
const nameEntry = ({ report }) => {
  const path = report && report.path;

  return Array.isArray(path) && path.length === 1 && path[0] === 'name' ? 'name' : null;
};

export function createBpmnHost({ canvas, panel, bannerSlot, findings, onToggle, config = recommended }) {
  const displays = readDisplays(config);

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
    ],

    // The markers, the counter and the panel adapter read their switch here.
    bpmPlusDiagnostics: {
      ...config,
      propertiesPanel: { ...config.propertiesPanel, fallbackEntryId: nameEntry }
    }
  });

  const translate = modeler.get('translate');

  // Sketch number 1. It is off in the recommended set. `"banner": true` turns it
  // on. The banner follows the findings with the scope `application`.
  const banner = displays.banner
    ? createBanner({ container: bannerSlot, diagnostics: modeler.get('bpmPlusDiagnostics'), translate })
    : null;

  // Sketch number 8. The configuration starts it expanded. The user can collapse
  // it. The page changes the height of the list in `onToggle`.
  const list = displays.findingsList
    ? modeler.get('bpmPlusDiagnosticsFindingsList').mount(findings, { onToggle })
    : null;

  // Sketch number 9. It is off in the recommended set. `"toast": true` turns it
  // on. The one action of the toast leads to the findings list.
  const toast = displays.toast
    ? createImportToastWithList({
      container: canvas,
      eventBus: modeler.get('eventBus'),
      translate,
      list,
      label: translate('Show in findings list')
    })
    : null;

  return { modeler, banner, list, toast };
}
// #endregion
