/**
 * The diagram-js module of the findings list.
 *
 * Add it to `additionalModules` of bpmn-js or of a dmn-js view. It brings the
 * core module along. It works without a properties panel and without the
 * panel adapter.
 */
import CoreModule from '../core/module.js';
import { SERVICES } from '../core/names.js';

import BpmPlusDiagnosticsFindingsList from './BpmPlusDiagnosticsFindingsList.js';

export default {
  __depends__: [ CoreModule ],
  __init__: [ SERVICES.FINDINGS_LIST ],
  [SERVICES.FINDINGS_LIST]: [ 'type', BpmPlusDiagnosticsFindingsList ]
};
