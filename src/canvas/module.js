/**
 * The diagram-js module of the `./canvas` export. It bundles every canvas
 * display of the library: the markers and the counter.
 */
import CounterModule from './counter-module.js';
import MarkersModule from './markers-module.js';

export default {
  __depends__: [ MarkersModule, CounterModule ]
};
