/**
 * The diagram-js module of the canvas markers.
 *
 * Add it to `additionalModules` of bpmn-js or of the DRD view of dmn-js. It
 * brings the core module along and registers the service
 * `bpmPlusDiagnosticsMarkers`.
 */
import CoreModule from '../core/module.js';
import { SERVICES } from '../core/names.js';
import BpmPlusDiagnosticsMarkers from './BpmPlusDiagnosticsMarkers.js';

export default {
  __depends__: [ CoreModule ],
  __init__: [ SERVICES.MARKERS ],
  [SERVICES.MARKERS]: [ 'type', BpmPlusDiagnosticsMarkers ]
};
