// The BPMN tab: bpmn-js with every module of the library.
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import { Linter } from 'bpmnlint';

import BpmnlintSourceModule from '../../src/bpmnlint/index.js';
import CanvasModule from '../../src/canvas/index.js';
import { readDisplays } from '../../src/core/index.js';
import FindingsListModule from '../../src/findings-list/index.js';
import { createBanner } from '../../src/host/index.js';
import ImportModule from '../../src/import/index.js';
import PanelAdapterModule from '../../src/properties-panel/index.js';

import { CODING, bpmnDemoModdle } from './data.js';
import { besidePalette } from './fit.js';
import { createForeignSenderModule } from './foreign-sender.js';
import { bannerHook, toastHook } from './host-rendering.js';
import { createImportToastWithList } from './import-toast.js';
import { bpmnLint } from './lint.js';
import { createProviderModule } from './provider.js';
import { CHECK_SOURCE, MIRROR_RULE, REQUEST_SOURCE, checkCodings, checkServer } from './terminology.js';

/**
 * Mount the BPMN editor into the slots of the host shell.
 *
 * @param {Object} slots
 * @param {HTMLElement} slots.banner
 * @param {HTMLElement} slots.canvas
 * @param {HTMLElement} slots.list
 * @param {HTMLElement} slots.panel
 * @param {Object} [options]
 * @param {string | Function} [options.precedence]   the option `precedence` of the panel adapter
 * @param {boolean} [options.renderHook]   whether the banner and the toast get the hooks of the host
 * @param {boolean} [options.foreignSender]   whether the synthetic foreign plugin writes to the panel
 * @param {Object} [options.config]   the display switches and the start state of the list
 * @param {(state: { collapsed: boolean }) => void} [options.onToggle]   the user collapsed or expanded the list
 *
 * @return {Object} the editor handle that the scenarios drive
 */
export function mountBpmnEditor({ banner: bannerSlot, canvas: canvasSlot, list: listSlot, panel: panelSlot }, options = {}) {
  const { precedence, renderHook = false, foreignSender = false, config, onToggle } = options;

  const displays = readDisplays(config);

  const modeler = new BpmnModeler({
    container: canvasSlot,
    propertiesPanel: { parent: panelSlot },
    moddleExtensions: { demo: bpmnDemoModdle },
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      createProviderModule('bpmn:Task'),

      // A foreign plugin that writes to the panel on its own.
      ...(foreignSender ? [ createForeignSenderModule('bpmn:Task') ] : []),

      // The library. Every module brings the core module along.
      CanvasModule,
      FindingsListModule,
      ImportModule,
      BpmnlintSourceModule,
      PanelAdapterModule
    ],
    bpmPlusDiagnostics: {

      // The switches of the displays and the start state of the list.
      ...config,

      // No bpmn-js-bpmnlint in this demo. The source runs the linter itself.
      bpmnlint: { mode: 'standalone', Linter, ...bpmnLint },

      // Sketch number 7: the finding about the server shows at the search entry.
      // The precedence decides what an entry shows that a foreign message and
      // an own finding claim. Without a value the adapter uses its default.
      propertiesPanel: { mirror: [ MIRROR_RULE ], precedence }
    }
  });

  const get = (name) => modeler.get(name);

  const diagnostics = get('bpmPlusDiagnostics');
  const eventBus = get('eventBus');
  const translate = get('translate');

  // Sketch number 8.
  const list = displays.findingsList
    ? get('bpmPlusDiagnosticsFindingsList').mount(listSlot, { onToggle })
    : null;

  // Sketch number 1. The host owns the banner slot.
  const banner = displays.banner
    ? createBanner({
      container: bannerSlot,
      diagnostics,
      translate,
      render: renderHook ? bannerHook : undefined
    })
    : null;

  // Sketch number 9. The single action of the toast leads to the findings list.
  const toast = displays.toast
    ? createImportToastWithList({
      container: canvasSlot,
      eventBus,
      translate,
      render: renderHook ? toastHook : undefined,
      list,
      label: translate('Show in findings list')
    })
    : null;

  // The synthetic producer. It writes two sources and nothing else.
  let reachable = true;

  function updateServer() {
    diagnostics.set(REQUEST_SOURCE, checkServer({
      reachable,
      retry() {
        reachable = true;
        updateServer();
      }
    }));
  }

  function updateCodings() {
    const items = get('elementRegistry')
      .filter((element) => element.businessObject && element.businessObject.$instanceOf('bpmn:Task'))
      .map((element) => ({ id: element.id, coding: element.businessObject.get(CODING) }));

    diagnostics.set(CHECK_SOURCE, checkCodings(items, {
      useCode(elementId, code) {
        get('modeling').updateProperties(get('elementRegistry').get(elementId), { [CODING]: code });
      }
    }));
  }

  eventBus.on([ 'import.done', 'elements.changed' ], updateCodings);

  return {
    notation: 'bpmn',
    modeler,
    diagnostics,
    list,
    banner,
    toast,

    async importXML(xml) {
      await modeler.importXML(xml);

      const canvas = get('canvas');

      // The palette takes its final number of columns now, before it is measured.
      canvas.resized();
      canvas.zoom('fit-viewport', 'auto');

      const container = canvas.getContainer();
      const palette = container.querySelector('.djs-palette');

      const view = besidePalette(
        canvas.viewbox(),
        palette.getBoundingClientRect().right - container.getBoundingClientRect().left
      );

      if (view) {
        canvas.viewbox(view);
      }
    },

    resized: () => get('canvas').resized(),

    setServerReachable(value) {
      reachable = value;
      updateServer();
    },

    lint: () => get('bpmPlusDiagnosticsBpmnlintSource').lint(),

    select(elementId) {
      get('selection').select(get('elementRegistry').get(elementId));
    },

    showEntry(entryId) {
      eventBus.fire('propertiesPanel.showEntry', { id: entryId });
    },

    getMarker: (elementId) => get('bpmPlusDiagnosticsMarkers').getMarker(elementId),

    getCounter: () => get('bpmPlusDiagnosticsCounter').getElement(),

    destroy() {
      banner?.destroy();
      toast?.destroy();
      modeler.destroy();
    }
  };
}
