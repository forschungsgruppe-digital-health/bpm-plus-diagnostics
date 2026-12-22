/**
 * The one policy for the `translate` function of a host.
 *
 * Every building block passes what it gets from the injector or from an option
 * through `safeTranslate`. So the same function works the same way everywhere.
 *
 * Pure functions. This file imports nothing. It holds no text, so its name does
 * not end in `texts.js` or `translate.js` alone. Those names mark a catalogue
 * for the i18n check.
 */

/**
 * The `translate` function that a host passes in. Every replacement is a
 * string.
 *
 * @typedef {(template: string, replacements?: Record<string, string>) => string} Translate
 */

/**
 * Replace `{name}` placeholders. It behaves like the `translate` service of
 * diagram-js without a translation.
 *
 * @param {string} template
 * @param {Record<string, unknown> | null} [replacements]
 *
 * @return {string}
 */
export function fallbackTranslate(template, replacements) {
  const values = replacements || {};

  return String(template).replace(/{([^}]+)}/g, (match, name) => {
    return Object.hasOwn(values, name) ? String(values[name]) : match;
  });
}

/**
 * Return a translate function that never throws and always returns a text.
 *
 * - A function that throws yields the English text.
 * - A result that is no string or only blanks yields the English text. So no
 *   finding loses its message and no control loses its name.
 * - Every replacement is passed as a string. The `translate` service of
 *   diagram-js skips a replacement that is falsy. The number `0` would stay as
 *   `{count}`.
 *
 * @param {unknown} [translate]   the `translate` of the host, if there is one
 *
 * @return {(template: string, replacements?: Record<string, unknown> | null) => string}
 */
export function safeTranslate(translate) {
  if (typeof translate !== 'function') {
    return fallbackTranslate;
  }

  return (template, replacements) => {
    try {
      const text = replacements
        ? translate(template, stringify(replacements))
        : translate(template);

      if (typeof text === 'string' && text.trim()) {
        return text;
      }
    } catch {

      // The English text stands in.
    }

    return fallbackTranslate(template, replacements);
  };
}

function stringify(replacements) {
  return Object.fromEntries(
    Object.entries(replacements).map(([ name, value ]) => [ name, String(value) ])
  );
}
