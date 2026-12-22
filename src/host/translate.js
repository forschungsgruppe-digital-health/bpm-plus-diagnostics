/**
 * The texts of the host renderers.
 *
 * Every text goes through the diagram-js `translate` service that the host
 * passes in. The English text is the key. The policy for that function is in
 * `src/core/safe-translate.js`. This file imports nothing.
 */

/**
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 */

/**
 * The texts that the renderers add themselves. A host translation covers
 * these keys.
 */
export const HOST_TEXTS = Object.freeze({
  CLOSE: 'Close',
  SHOW_DETAILS: 'Show details',
  MORE: 'and {count} more',
  ERROR_PREFIX: 'Error:',
  WARNING_PREFIX: 'Warning:',
  INFO_PREFIX: 'Information:'
});

/**
 * The text that names a severity in front of a message.
 *
 * @param {'error' | 'warning' | 'info'} severity
 * @param {Translate} translate
 *
 * @return {string}
 */
export function severityPrefix(severity, translate) {
  if (severity === 'error') {
    return translate(HOST_TEXTS.ERROR_PREFIX);
  }

  if (severity === 'warning') {
    return translate(HOST_TEXTS.WARNING_PREFIX);
  }

  return translate(HOST_TEXTS.INFO_PREFIX);
}
