// A synthetic producer. It stands for an extension such as
// bpmn-extension-medical-terminology. It sends no request. Every result is
// made up from the codes in the diagram.
//
// The functions are pure. The editors call them and pass the result to
// `set(source, findings)`. See docs/producer-api.md of the library.
import {
  DEMO_HOST,
  ENTRIES,
  INACTIVE_CODE,
  OUTDATED_VERSION_CODE,
  SUCCESSOR_CODE
} from './data.js';

/** The source of the findings about single codes. */
export const CHECK_SOURCE = 'terminology-check';

/** The source of the finding about the synthetic server. */
export const REQUEST_SOURCE = 'terminology-request';

/** The key of the finding about the unreachable server. */
export const UNREACHABLE_KEY = `network:${DEMO_HOST}`;

/**
 * The time of the synthetic check: 10:42 on the current day. A fixed time
 * keeps the screenshots stable.
 *
 * @return {number}
 */
export function syntheticCheckTime() {
  return new Date().setHours(10, 42, 0, 0);
}

/**
 * Check the codes of the diagram.
 *
 * @param {Array<{ id: string, coding?: string }>} items   the annotated elements
 * @param {Object} options
 * @param {(elementId: string, code: string) => void} options.useCode   writes a code into the diagram
 * @param {number} [options.checkedAt]
 *
 * @return {Object[]} findings of the source `terminology-check`
 */
export function checkCodings(items, { useCode, checkedAt = syntheticCheckTime() }) {
  const findings = [];

  for (const { id, coding } of items) {
    if (coding === INACTIVE_CODE) {

      // Sketch number 6: a warning at an entry with one action and a check time.
      findings.push({
        key: `inactive:${id}:${coding}`,
        severity: 'warning',
        scope: { type: 'entry', elementId: id, entryId: ENTRIES.CODING },
        message: `Code ${coding} is inactive on ${DEMO_HOST} (synthetic).`,
        checkedAt,
        action: {
          label: `Use successor ${SUCCESSOR_CODE}`,
          onClick: () => useCode(id, SUCCESSOR_CODE)
        }
      });
    }

    if (coding === OUTDATED_VERSION_CODE) {

      // A finding at the element. It names no entry. It shows in the canvas
      // and in the findings list only.
      findings.push({
        key: `version:${id}:${coding}`,
        severity: 'info',
        scope: { type: 'element', elementId: id },
        message: 'Code system version 2025 is not available. Version 2024 is used (synthetic).',
        checkedAt
      });
    }
  }

  return findings;
}

/**
 * The finding about the synthetic server.
 *
 * @param {Object} options
 * @param {boolean} options.reachable
 * @param {() => void} options.retry   the single action of the finding
 *
 * @return {Object[]} findings of the source `terminology-request`
 */
export function checkServer({ reachable, retry }) {
  if (reachable) {
    return [];
  }

  // Sketch numbers 1 and 7: one finding with the scope `application`. The
  // banner shows it. The panel adapter mirrors it as a hint.
  return [ {
    key: UNREACHABLE_KEY,
    severity: 'warning',
    scope: { type: 'application' },
    message: `Terminology server ${DEMO_HOST} is unreachable (synthetic). Search is limited to bundled code systems.`,
    detail: `network error, host ${DEMO_HOST}`,
    action: { label: 'Retry', onClick: retry }
  } ];
}

/**
 * The mirror rule of the panel adapter for the finding about the server. The
 * banner says what happened. The hint says what it means for the search.
 */
export const MIRROR_RULE = Object.freeze({
  source: REQUEST_SOURCE,
  key: /^network:/,
  entryIds: [ ENTRIES.SEARCH ],
  message: 'Server unreachable. Bundled code systems only (synthetic).'
});
