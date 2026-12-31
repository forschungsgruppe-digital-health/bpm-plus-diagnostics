// The script of the page index.html. It starts the BPMN host and reports one
// finding.
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/quickstart.test.js runs it.

// #region page
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';

import './style.css';

import { createBpmnHost } from './bpmn-host.js';

const slot = (id) => document.getElementById(id);

const { modeler } = createBpmnHost({
  canvas: slot('canvas'),
  panel: slot('panel'),
  bannerSlot: slot('banner'),
  findings: slot('findings')
});

await modeler.createDiagram();

modeler.get('bpmPlusDiagnostics').set('sample', [ {
  key: 'sample:name',
  severity: 'warning',
  scope: { type: 'element', elementId: 'StartEvent_1' },
  message: 'The start event has no name.'
} ]);
// #endregion
