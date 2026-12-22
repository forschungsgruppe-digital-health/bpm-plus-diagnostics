/**
 * The diagram-js module of the `./canvas` export. It bundles every canvas
 * display of the library: the markers and the counter. The counter draws nothing
 * until the host sets the switch `displays.counter` to `true`.
 */
import CounterModule from './counter-module.js';
import MarkersModule from './markers-module.js';

export default {
  __depends__: [ MarkersModule, CounterModule ]
};
