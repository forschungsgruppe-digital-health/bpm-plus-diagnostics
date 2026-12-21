/**
 * The core diagram-js module.
 *
 * Add it to `additionalModules` of bpmn-js or of a dmn-js view. It registers
 * the service `bpmPlusDiagnostics` and nothing else.
 */
import BpmPlusDiagnostics from './BpmPlusDiagnostics.js';
import { SERVICE_NAME } from './names.js';

export default {
  __init__: [ SERVICE_NAME ],
  [SERVICE_NAME]: [ 'type', BpmPlusDiagnostics ]
};
