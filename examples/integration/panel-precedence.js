// A host that decides what a shared panel entry shows (option `precedence`).
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region precedence
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

// A rule of the host. It runs only for an entry that both sides claim.
// `foreign` holds the messages of other senders. `own` holds the findings.
function hostPrecedence({ entryId, foreign, own }) {
  // The documentation shows both messages as one.
  if (entryId === 'documentation') {
    return 'merge';
  }

  // An error of this library must not hide behind a foreign hint.
  if (own[0].severity === 'error' && foreign[0].severity !== 'error') {
    return own[0];
  }

  // No answer means the default: the foreign message keeps its entry.
}

export function createPrecedenceModeler({ canvas, panel, precedence = hostPrecedence }) {
  return new BpmnModeler({
    container: canvas,
    propertiesPanel: { parent: panel },
    additionalModules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, PanelAdapterModule ],
    bpmPlusDiagnostics: {

      // A name: 'foreign-first' (default), 'own-first', 'most-severe', 'merge'.
      // Or a function.
      propertiesPanel: { precedence }
    }
  });
}
// #endregion
