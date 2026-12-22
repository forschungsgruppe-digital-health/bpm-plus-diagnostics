// A host that already runs bpmn-js-bpmnlint.
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region adopt
import BpmnModeler from 'bpmn-js/lib/Modeler';
import LintModule from 'bpmn-js-bpmnlint';

import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

export function createLintingModeler(container, bpmnlintConfig) {
  return new BpmnModeler({
    container,
    additionalModules: [ LintModule, BpmnlintSourceModule, CanvasModule ],
    linting: { bpmnlint: bpmnlintConfig }
  });
}
// #endregion
