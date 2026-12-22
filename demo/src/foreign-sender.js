// A synthetic foreign sender. It stands for a plugin that writes its own
// messages into the properties panel, like a lint plugin does.
//
// It knows nothing about the library. It imports nothing from it. It fires the
// panel event `propertiesPanel.setDiagnostics` with its own map, as the
// upstream panel expects it. The panel adapter of the library takes the map
// over. The option `precedence` then decides what a shared entry shows.
//
// The scenario "Precedence" adds this module. No other scenario does.
import { ANNOTATION_ID, CODING, ENTRIES, INACTIVE_CODE } from './data.js';

/** The upstream event of @bpmn-io/properties-panel 3.56.0 and newer. */
const SET_DIAGNOSTICS_EVENT = 'propertiesPanel.setDiagnostics';

/** The foreign warning at the entry "Annotation ID". */
export const FOREIGN_ID_MESSAGE = 'Foreign plugin: an annotation ID is expected before the review (synthetic).';

/** The foreign error at the entry "Coding". */
export const FOREIGN_CODING_MESSAGE = `Foreign plugin: code ${INACTIVE_CODE} is blocked for new diagrams (synthetic).`;

/**
 * What the foreign plugin says about one element. Each message meets an own
 * finding of the demo at the same entry. The severities differ on purpose.
 *
 * | Entry | Foreign message | Own finding |
 * |---|---|---|
 * | Annotation ID | warning | error of the lint rule |
 * | Coding | error | warning of the terminology check |
 *
 * @param {{ get: (name: string) => unknown }} businessObject
 *
 * @return {Record<string, { severity: string, message: string }>} the map of the panel event
 */
export function readForeignDiagnostics(businessObject) {
  const diagnostics = {};

  const coding = businessObject.get(CODING);

  if (coding && !businessObject.get(ANNOTATION_ID)) {
    diagnostics[ENTRIES.ANNOTATION_ID] = { severity: 'warning', message: FOREIGN_ID_MESSAGE };
  }

  if (coding === INACTIVE_CODE) {
    diagnostics[ENTRIES.CODING] = { severity: 'error', message: FOREIGN_CODING_MESSAGE };
  }

  return diagnostics;
}

/**
 * Create the module of the foreign sender for one notation.
 *
 * @param {string} type   the moddle type that carries the demo attributes
 *
 * @return {Object} a diagram-js module
 */
export function createForeignSenderModule(type) {

  class DemoForeignSender {
    constructor(eventBus, selection) {

      // The panel event replaces the whole map. The sender sends the map of
      // the element that the panel shows, and an empty map for every other.
      const send = () => {
        const selected = selection.get();

        const businessObject = selected.length === 1 && selected[0].businessObject;

        const applies = businessObject && businessObject.$instanceOf && businessObject.$instanceOf(type);

        eventBus.fire(SET_DIAGNOSTICS_EVENT, {
          diagnostics: applies ? readForeignDiagnostics(businessObject) : {}
        });
      };

      // A sender follows the selection and the changes of the diagram.
      eventBus.on([ 'selection.changed', 'elements.changed' ], send);
    }
  }

  DemoForeignSender.$inject = [ 'eventBus', 'selection' ];

  return {
    __init__: [ 'demoForeignSender' ],
    demoForeignSender: [ 'type', DemoForeignSender ]
  };
}
