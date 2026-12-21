/**
 * The texts of the host renderers and their translation.
 *
 * Every text goes through the diagram-js `translate` service that the host
 * passes in. The English text is the key. This file imports nothing.
 */

/**
 * @typedef {(template: string, replacements?: Record<string, string>) => string} Translate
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
 * The fallback for the `translate` service. It only fills in the placeholders.
 *
 * @type {Translate}
 */
export function defaultTranslate(template, replacements = {}) {
  return template.replace(/{([^}]+)}/g, (match, key) => (
    Object.hasOwn(replacements, key) ? String(replacements[key]) : match
  ));
}

/**
 * Wrap a `translate` function. A translation that returns no text falls back
 * to English, so no control ever loses its name.
 *
 * @param {Translate} [translate]
 *
 * @return {Translate}
 */
export function safeTranslate(translate) {
  if (typeof translate !== 'function') {
    return defaultTranslate;
  }

  return (template, replacements) => {
    const text = translate(template, replacements);

    return typeof text === 'string' && text.trim() ? text : defaultTranslate(template, replacements);
  };
}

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
