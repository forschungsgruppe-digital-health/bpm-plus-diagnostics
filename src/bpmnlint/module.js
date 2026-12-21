/**
 * The diagram-js module of the bpmnlint source.
 *
 * Add it to `additionalModules` of bpmn-js. It brings the core module along
 * and registers the service `bpmPlusDiagnosticsBpmnlintSource`.
 */
import CoreModule from '../core/module.js';
import { SERVICES } from '../core/names.js';

import BpmnlintSource from './BpmnlintSource.js';

export default {
  __depends__: [ CoreModule ],
  __init__: [ SERVICES.BPMNLINT_SOURCE ],
  [SERVICES.BPMNLINT_SOURCE]: [ 'type', BpmnlintSource ]
};
