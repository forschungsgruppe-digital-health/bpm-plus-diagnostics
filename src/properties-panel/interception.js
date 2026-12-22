/**
 * The interception of the panel adapter (ADR-0003). It takes foreign panel
 * maps over as findings of the source `external`.
 *
 * One message that a sender reports for several entries is one finding. See
 * `duplicates.js`.
 *
 * It keeps one snapshot per foreign event name. A snapshot belongs to the
 * element that the panel showed when the map arrived. Several panels can share
 * one findings store. Each interception then touches the snapshots of its own
 * panel only (ADR-0007).
 *
 * The adapter listens to the panel events and stops the foreign ones. This
 * file knows no event bus and no editor. It imports no bpmn.io package.
 */
import { SOURCES } from '../core/names.js';

import { isInterceptedFinding, readPanelPayload } from './diagnostics.js';
import { mergeDuplicates } from './duplicates.js';
import { PANEL_TEXTS } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 * @typedef {import('./diagnostics.js').Diagnostic} Diagnostic
 *
 * @typedef {(entryId: string, diagnostic: Diagnostic) => Diagnostic[] | null} EchoResolver
 *   what remains of a foreign entry. `null` if it is no echo.
 *
 * @typedef {Object} Interception
 * @property {(eventName: string, payload: unknown, elementId: string | null, resolveEcho?: EchoResolver) =>
 *   Finding[]} read   reads a foreign map, one finding per entry. It stores nothing.
 * @property {(eventName: string, payload: unknown, elementId: string, resolveEcho?: EchoResolver) => void} take
 *   reads a foreign map and replaces the snapshot of the event
 * @property {(finding: Finding) => boolean} owns   tells whether a finding is a snapshot of this panel
 * @property {(elementId: string | null) => void} keepOnly   drops the snapshots of every other element
 * @property {() => void} withdraw   drops every snapshot of this panel
 * @property {() => boolean} isStoring   tells whether the interception itself changes the findings right now
 */

let owners = 0;

// The name of one adapter inside a shared store. Two copies of this library
// may write to the same store, so a counter alone is not enough.
function createOwnerId() {
  return `panel-${++owners}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Create the interception of one panel.
 *
 * @param {{ getBySource: Function, set: Function }} diagnostics   the core service
 * @param {Object} options
 * @param {boolean} options.shared   whether other diagrams write to the same store
 * @param {Translate} options.translate   yields the text of a diagnostic without a message
 *
 * @return {Interception}
 */
export function createInterception(diagnostics, { shared, translate }) {

  /**
   * Tells the foreign snapshots of this panel apart from those of another
   * one. Diagrams that share a store also share the source `external`.
   * dmn-js runs one diagram per view. Empty without a shared store.
   *
   * @type {string}
   */
  const ownerId = shared ? createOwnerId() : '';

  // The owner is part of the key. Two views can show an element with the same
  // id, and a key occurs once per source.
  const keyPrefix = `${SOURCES.EXTERNAL}:${ownerId ? `${ownerId}:` : ''}`;

  let storing = false;

  const store = (findings) => {

    // The change event of this call must not start a second send.
    storing = true;

    try {
      diagnostics.set(SOURCES.EXTERNAL, findings);
    } finally {
      storing = false;
    }
  };

  // A snapshot without an owner comes from a diagram with a store of its own.
  const owns = (finding) => isInterceptedFinding(finding) && (finding.panelOwner || '') === ownerId;

  // Everything that another panel or another producer holds in the source stays.
  const keepOwn = (isKept) => {
    const external = diagnostics.getBySource(SOURCES.EXTERNAL);

    const kept = external.filter((finding) => !owns(finding) || isKept(finding));

    if (kept.length !== external.length) {
      store(kept);
    }
  };

  // A finding needs a message. A diagnostic may come without one.
  const describe = (diagnostic) => {
    return diagnostic.message
      || (diagnostic.action && typeof diagnostic.action.label === 'string' && diagnostic.action.label)
      || translate(PANEL_TEXTS.NO_MESSAGE);
  };

  const read = (eventName, payload, elementId, resolveEcho = () => null) => {
    const counts = new Map();
    const findings = [];

    for (const { entryId, diagnostic: received } of readPanelPayload(eventName, payload)) {
      for (const diagnostic of resolveEcho(entryId, received) || [ received ]) {
        const count = counts.get(entryId) || 0;

        counts.set(entryId, count + 1);

        findings.push({
          key: `${keyPrefix}${eventName}:${elementId || ''}:${entryId}${count ? `:${count}` : ''}`,
          source: SOURCES.EXTERNAL,
          severity: diagnostic.severity,
          scope: { type: 'entry', elementId: elementId || '', entryId },
          message: describe(diagnostic),
          ...(isFindingAction(diagnostic.action) ? { action: diagnostic.action } : {}),

          // Not part of the contract. They let the adapter send the diagnostic
          // back unchanged and tell the two foreign events apart.
          panelEvent: eventName,
          panelOwner: ownerId,
          diagnostic,

          // The place among several diagnostics of one entry.
          ...(count ? { panelIndex: count } : {})
        });
      }
    }

    return findings;
  };

  return {
    read,
    owns,

    take(eventName, payload, elementId, resolveEcho) {
      const messages = read(eventName, payload, elementId, resolveEcho);

      // One snapshot per foreign event name. The other one stays. So does
      // everything that another adapter or another producer holds in the source.
      const isReplaced = (finding) => owns(finding) && finding.panelEvent === eventName;

      const external = diagnostics.getBySource(SOURCES.EXTERNAL);

      store([
        ...external.filter((finding) => !isReplaced(finding)),
        ...mergeDuplicates(messages, external.filter(isReplaced))
      ]);
    },

    keepOnly(elementId) {
      keepOwn((finding) => finding.scope.elementId === elementId);
    },

    withdraw() {
      keepOwn(() => false);
    },

    isStoring: () => storing
  };
}

// The contract accepts an action with a label and a handler only.
function isFindingAction(action) {
  return typeof action === 'object' && action !== null
    && typeof action.label === 'string' && action.label !== ''
    && typeof action.onClick === 'function';
}
