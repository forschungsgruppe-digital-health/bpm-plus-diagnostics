/**
 * The diagram-js module of the import source.
 *
 * Add it to `additionalModules` of bpmn-js. It brings the core module along.
 */
import CoreModule from '../core/module.js';

import ImportSource from './ImportSource.js';
import { IMPORT_SOURCE_SERVICE } from './names.js';

export default {
  __depends__: [ CoreModule ],
  __init__: [ IMPORT_SOURCE_SERVICE ],
  [IMPORT_SOURCE_SERVICE]: [ 'type', ImportSource ]
};
