// A host without a lint plugin. The source runs the linter itself.
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region standalone
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { Linter } from 'bpmnlint';

import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

export function createStandaloneLintModeler(container, { config, resolver }) {
  return new BpmnModeler({
    container,
    additionalModules: [ BpmnlintSourceModule, CanvasModule ],
    bpmPlusDiagnostics: {
      bpmnlint: { Linter, config, resolver }
    }
  });
}
// #endregion
