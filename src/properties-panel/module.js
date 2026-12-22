/**
 * The diagram-js module of the panel adapter.
 *
 * Add it to `additionalModules` of bpmn-js or of the DRD view of dmn-js. It
 * brings the core module along. It works without a properties panel. The
 * adapter is inert then.
 */
import CoreModule from '../core/module.js';
import { SERVICES } from '../core/names.js';

import PanelAdapter from './PanelAdapter.js';

export default {
  __depends__: [ CoreModule ],
  __init__: [ SERVICES.PANEL_ADAPTER ],
  [SERVICES.PANEL_ADAPTER]: [ 'type', PanelAdapter ]
};
