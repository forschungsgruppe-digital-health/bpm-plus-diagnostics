/**
 * The diagram-js module of the `./canvas` export. It bundles every canvas
 * display of the library.
 *
 * The counter of issue #12 joins the list below.
 */
import MarkersModule from './markers-module.js';

export default {
  __depends__: [ MarkersModule ]
};
