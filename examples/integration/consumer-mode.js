// A host that owns the panel map itself (mode `consumer`).
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region consumer
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import { CHANGED_EVENT } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import PanelAdapterModule, { toErrorsMap }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

export function createConsumerModeler({ canvas, panel, getOwnDiagnostics }) {
  const modeler = new BpmnModeler({
    container: canvas,
    propertiesPanel: { parent: panel },
    additionalModules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, PanelAdapterModule ],
    bpmPlusDiagnostics: {
      propertiesPanel: { mode: 'consumer' }
    }
  });

  const eventBus = modeler.get('eventBus');
  const adapter = modeler.get('bpmPlusDiagnosticsPanelAdapter');

  // The owner sends the one map of the panel. It merges the findings into it.
  function sendPanelMap() {
    const diagnostics = { ...adapter.getDiagnostics(), ...getOwnDiagnostics() };

    // A panel without `setDiagnostics` takes the first event only.
    eventBus.fire('propertiesPanel.setErrors', { errors: toErrorsMap(diagnostics) });
    eventBus.fire('propertiesPanel.setDiagnostics', { diagnostics });
  }

  // The panel subscribes when it renders. It misses every earlier event.
  eventBus.on([
    'selection.changed',
    'propertiesPanel.attach',
    'propertiesPanel.rendered',
    CHANGED_EVENT
  ], () => {
    sendPanelMap();
  });

  return { modeler, sendPanelMap };
}
// #endregion
