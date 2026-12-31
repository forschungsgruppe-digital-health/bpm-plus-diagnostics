// The DMN tab: dmn-js with every module of the library.
//
// dmn-js is a manager with one editor per view. The findings live in a shared
// store. The coordinator of `./dmn` binds the sources and the findings
// list to the manager. See docs/dmn.md.
import DmnModeler from 'dmn-js/lib/Modeler';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';
import { Linter } from 'dmnlint';

import CanvasModule from '../../src/canvas/index.js';
import { createDiagnosticsStore, readDisplays } from '../../src/core/index.js';
import { createDmnDiagnostics, withDmnDiagnostics } from '../../src/dmn/index.js';
import { createBanner } from '../../src/host/index.js';
import PanelAdapterModule from '../../src/properties-panel/index.js';

import { CODING, dmnDemoModdle } from './data.js';
import { createForeignSenderModule } from './foreign-sender.js';
import { bannerHook, toastHook } from './host-rendering.js';
import { createImportToastWithList } from './import-toast.js';
import { dmnLint } from './lint.js';
import { createProviderModule } from './provider.js';
import { CHECK_SOURCE, MIRROR_RULE, REQUEST_SOURCE, checkCodings, checkServer } from './terminology.js';

/**
 * Mount the DMN editor into the slots of the host shell.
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
export function mountDmnEditor({ banner: bannerSlot, canvas: canvasSlot, list: listSlot, panel: panelSlot }, options = {}) {
  const { precedence, renderHook = false, foreignSender = false, config, onToggle } = options;

  const displays = readDisplays(config);

  const store = createDiagnosticsStore();

  // Step 1: the options of dmn-js. Every view gets the core module and the store.
  const modeler = new DmnModeler(withDmnDiagnostics({
    container: canvasSlot,
    moddleExtensions: { demo: dmnDemoModdle },

    // The switches of the displays. `common` reaches every view.
    common: { bpmPlusDiagnostics: config },
    drd: {
      additionalModules: [
        DmnPropertiesPanelModule,
        DmnPropertiesProviderModule,
        createProviderModule('dmn:Decision'),

        // A foreign plugin that writes to the panel on its own.
        ...(foreignSender ? [ createForeignSenderModule('dmn:Decision') ] : [])
      ],
      propertiesPanel: { parent: panelSlot },

      // Sketch number 7: the finding about the server shows at the search entry.
      // The precedence decides what an entry shows that a foreign message and
      // an own finding claim. Without a value the adapter uses its default.
      bpmPlusDiagnostics: { propertiesPanel: { mirror: [ MIRROR_RULE ], precedence } }
    }
  }, {
    store,
    modules: { drd: [ CanvasModule, PanelAdapterModule ] }
  }));

  // Sketch number 1. The banner follows the shared store.
  const banner = displays.banner
    ? createBanner({
      container: bannerSlot,
      diagnostics: store,
      render: renderHook ? bannerHook : undefined
    })
    : null;

  // Step 2: the manager. It binds the import source and the dmnlint source.
  // dmn-js fires no summary on an event bus that outlives a view. The
  // coordinator hands the summary over.
  const coordinator = createDmnDiagnostics(modeler, {
    store,
    dmnlint: { Linter, ...dmnLint },
    findingsList: config?.findingsList,
    import: { onSummary: (summary) => toast && toast.show(summary) }
  });

  // Sketch number 8. This list spans the views.
  const list = displays.findingsList ? coordinator.mountFindingsList(listSlot, { onToggle }) : null;

  // Sketch number 9. The single action of the toast leads to the findings list.
  const toast = displays.toast
    ? createImportToastWithList({
      container: canvasSlot,
      render: renderHook ? toastHook : undefined,
      list,
      label: 'Show in findings list'
    })
    : null;

  const drd = () => {
    const view = modeler.getActiveView();

    return view && view.type === 'drd' ? modeler.getActiveViewer() : null;
  };

  // The synthetic producer. It writes two sources and nothing else.
  let reachable = true;

  function updateServer() {
    store.set(REQUEST_SOURCE, checkServer({
      reachable,
      retry() {
        reachable = true;
        updateServer();
      }
    }));
  }

  function decisions() {
    const definitions = modeler.getDefinitions();

    return ((definitions && definitions.get('drgElement')) || [])
      .filter((element) => element.$instanceOf('dmn:Decision'));
  }

  function updateCodings() {
    const items = decisions().map((decision) => ({ id: decision.id, coding: decision.get(CODING) }));

    store.set(CHECK_SOURCE, checkCodings(items, {
      useCode(elementId, code) {
        const viewer = drd();

        // The action shows in the properties panel. Only the DRD has one.
        if (viewer) {
          viewer.get('modeling').updateProperties(viewer.get('elementRegistry').get(elementId), { [CODING]: code });
        }
      }
    }));
  }

  // Every view has its own event bus. Follow the changes of each view once.
  const watched = new WeakSet();

  function watchActiveViewer() {
    const viewer = modeler.getActiveViewer();

    if (viewer && !watched.has(viewer)) {
      watched.add(viewer);
      viewer.on('commandStack.changed', updateCodings);
    }

    panelSlot.classList.toggle('demo-panel--empty', !drd());
  }

  modeler.on('import.done', updateCodings);
  modeler.on('views.changed', watchActiveViewer);

  return {
    notation: 'dmn',
    modeler,
    diagnostics: store,
    coordinator,
    list,
    banner,
    toast,

    importXML: (xml) => modeler.importXML(xml),

    // Only the DRD has a canvas.
    resized: () => drd()?.get('canvas').resized(),

    setServerReachable(value) {
      reachable = value;
      updateServer();
    },

    lint: () => coordinator.dmnlint.lint(),

    select(elementId) {
      const viewer = drd();

      viewer.get('selection').select(viewer.get('elementRegistry').get(elementId));
    },

    showEntry(entryId) {
      drd().get('eventBus').fire('propertiesPanel.showEntry', { id: entryId });
    },

    getMarker: (elementId) => drd().get('bpmPlusDiagnosticsMarkers').getMarker(elementId),

    getCounter: () => drd().get('bpmPlusDiagnosticsCounter').getElement(),

    destroy() {
      coordinator.destroy();
      banner?.destroy();
      toast?.destroy();
      modeler.destroy();
    }
  };
}
