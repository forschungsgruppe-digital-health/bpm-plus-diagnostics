/**
 * The diagram-js module of the canvas counter.
 *
 * It brings the markers module and the core module along and registers the
 * service `bpmPlusDiagnosticsCounter`.
 */
import { SERVICES } from '../core/names.js';
import BpmPlusDiagnosticsCounter from './BpmPlusDiagnosticsCounter.js';
import MarkersModule from './markers-module.js';

export default {
  __depends__: [ MarkersModule ],
  __init__: [ SERVICES.COUNTER ],
  [SERVICES.COUNTER]: [ 'type', BpmPlusDiagnosticsCounter ]
};
