/**
 * The channel of the panel adapter. It sends the maps to the panel and knows
 * what the panel holds.
 *
 * This file imports no bpmn.io package.
 */
import { PANEL_EVENT_MARKER } from '../core/names.js';

import {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT,
  sameDiagnosticsMap,
  sameErrorsMap
} from './diagnostics.js';

/**
 * @typedef {import('./diagnostics.js').DiagnosticsMap} DiagnosticsMap
 * @typedef {import('./diagnostics.js').ErrorsMap} ErrorsMap
 *
 * @typedef {'auto' | 'diagnostics' | 'errors'} PanelChannel
 *
 * @typedef {Object} SentMaps
 * @property {string | null} elementId   the element that the maps were computed for
 * @property {DiagnosticsMap} diagnostics
 * @property {ErrorsMap} errors
 *
 * @typedef {Object} ChannelToPanel
 * @property {PanelChannel} name
 * @property {(elementId: string | null, maps: { diagnostics: DiagnosticsMap, errors: ErrorsMap }, force?: boolean) =>
 *   void} send   sends the maps. Without `force` it sends nothing if the panel holds them already.
 * @property {(elementId: string | null) => boolean} shows   tells whether the panel holds maps of the element
 * @property {() => void} reset   forgets what the panel holds. The next call of `send` sends.
 */

/**
 * The channels to the panel.
 *
 * - `auto` sends `setErrors` first and `setDiagnostics` second. A panel with
 *   `setDiagnostics` ends with the full map. A panel without it ignores the
 *   second event and shows the errors. No detection is needed.
 * - `diagnostics` sends `setDiagnostics` only.
 * - `errors` sends `setErrors` only.
 */
export const PANEL_CHANNELS = Object.freeze({
  AUTO: 'auto',
  DIAGNOSTICS: 'diagnostics',
  ERRORS: 'errors'
});

/**
 * Create the channel to one panel.
 *
 * @param {{ fire: Function }} eventBus
 * @param {PanelChannel} name
 *
 * @return {ChannelToPanel}
 */
export function createChannel(eventBus, name) {

  /**
   * What the panel holds: the maps that were sent last.
   *
   * @type {SentMaps | null}
   */
  let sent = null;

  return {
    name,

    send(elementId, { diagnostics, errors }, force = false) {
      if (!force && sent
          && sameDiagnosticsMap(sent.diagnostics, diagnostics)
          && sameErrorsMap(sent.errors, errors)) {

        // The panel holds these maps already. Only the bookkeeping moves on.
        // The object stays the same, a running send relies on that.
        Object.assign(sent, { diagnostics, errors, elementId });

        return;
      }

      const state = sent = { diagnostics, errors, elementId };

      // Every own event carries the marker. The adapter ignores marked events,
      // so its own events never come back as foreign ones.
      if (name !== PANEL_CHANNELS.DIAGNOSTICS) {
        eventBus.fire(SET_ERRORS_EVENT, {
          errors: { ...errors },
          [PANEL_EVENT_MARKER]: true
        });
      }

      // A listener of the first event may have caused a newer map.
      if (sent !== state) {
        return;
      }

      if (name !== PANEL_CHANNELS.ERRORS) {
        eventBus.fire(SET_DIAGNOSTICS_EVENT, {
          diagnostics: { ...diagnostics },
          [PANEL_EVENT_MARKER]: true
        });
      }
    },

    shows: (elementId) => sent !== null && sent.elementId === elementId,

    reset() {
      sent = null;
    }
  };
}
