/**
 * The echo memory of the panel adapter (ADR-0003).
 *
 * Some senders read the complete map from the panel, add their own message
 * and send everything back. The adapter must not take its own messages back
 * as foreign ones. The memory holds what such a sender may have read while the
 * panel shows one element.
 *
 * This file knows no event bus and no editor. It imports no bpmn.io package.
 */
import {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT,
  isInterceptedFinding,
  sameDiagnostic
} from './diagnostics.js';

/**
 * @typedef {import('./diagnostics.js').Diagnostic} Diagnostic
 * @typedef {import('./PanelAdapter.js').PanelMaps} PanelMaps
 *
 * @typedef {Object} EchoMemory
 * @property {(elementId: string | null, maps: PanelMaps) => void} remember
 *   notes the maps that the panel gets for an element. Another element starts
 *   a new memory.
 * @property {(eventName: string, elementId: string | null, entryId: string, diagnostic: Diagnostic) =>
 *   Diagnostic[] | null} resolve   what remains of a foreign entry. `null` if it is no echo.
 * @property {() => void} reset   forgets everything
 */

/**
 * How many diagnostics the memory keeps per entry and event.
 */
export const ECHO_MEMORY = 8;

/**
 * Create the echo memory of one panel.
 *
 * @param {number} [limit]   how many diagnostics it keeps per entry and event
 *
 * @return {EchoMemory}
 */
export function createEchoMemory(limit = ECHO_MEMORY) {

  /**
   * What a sender of each foreign event may have read from the panel while it
   * shows the current element: every message that the adapter sent, unless it
   * was the message of that sender alone. `keep` is the part of the message
   * that came from that sender. See `resolve`.
   *
   * @type {{
   *   elementId: string | null,
   *   byEvent: Record<string, Map<string, Array<{ shown: Diagnostic, keep: Diagnostic[] }>>>
   * }}
   */
  let echoable = { elementId: null, byEvent: {} };

  return {

    /**
     * Remember what the senders of foreign events can read from the panel. The
     * memory covers the time in which the panel shows one element.
     */
    remember(elementId, { diagnostics, errors, parts, errorParts }) {
      if (echoable.elementId !== elementId) {
        echoable = { elementId, byEvent: {} };
      }

      const { byEvent } = echoable;

      for (const eventName of [ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ]) {
        const byEntry = byEvent[eventName] || (byEvent[eventName] = new Map());

        const note = (entryId, shown, findings) => {

          // What the sender of this event gets back if it repeats the message.
          const keep = findings
            .filter((finding) => isInterceptedFinding(finding) && finding.panelEvent === eventName)
            .map((finding) => finding.diagnostic);

          // The message of the sender itself is no echo. The sender repeats it
          // to keep it and omits it to remove it.
          if (findings.length === 1 && keep.length === 1) {
            return;
          }

          const known = (byEntry.get(entryId) || []).filter((other) => !sameDiagnostic(other.shown, shown));

          byEntry.set(entryId, [ ...known, { shown, keep } ].slice(-limit));
        };

        for (const [ entryId, diagnostic ] of Object.entries(diagnostics)) {
          note(entryId, diagnostic, parts[entryId]);
        }

        // A panel without `setDiagnostics` holds the error map instead.
        for (const [ entryId, message ] of Object.entries(errors)) {
          note(entryId, { severity: 'error', message }, errorParts[entryId]);
        }
      }
    },

    /**
     * Tell whether a foreign entry repeats what the adapter sent.
     *
     * A sender may also send an older message back. The hook of
     * bpmn-extension-medical-terminology keeps the message that it displaced at
     * an entry and restores it when its own error goes away. So every message
     * counts that the adapter sent for the entry since the panel shows the
     * element, unless it was the message of the same foreign event alone.
     *
     * With the precedence `merge` a sent message can hold a part of the sender.
     * The sender gets that part back. The rest is the echo.
     */
    resolve(eventName, elementId, entryId, diagnostic) {
      if (echoable.elementId !== elementId) {
        return null;
      }

      const byEntry = echoable.byEvent[eventName];
      const known = (byEntry && byEntry.get(entryId)) || [];

      // `setErrors` carries the message only.
      const echo = eventName === SET_ERRORS_EVENT
        ? known.findLast(({ shown }) => shown.severity === 'error' && (shown.message || '') === diagnostic.message)
        : known.findLast(({ shown }) => sameDiagnostic(shown, diagnostic));

      return echo ? echo.keep : null;
    },

    reset() {
      echoable = { elementId: null, byEvent: {} };
    }
  };
}
