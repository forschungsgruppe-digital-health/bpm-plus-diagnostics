/**
 * The user-facing texts of the findings list.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. A translation maps the English template to another language.
 *
 * Pure functions. This file imports no bpmn.io package.
 */

/**
 * @typedef {import('../core/severity.js').Severity} Severity
 *
 * @typedef {(template: string, replacements?: Record<string, unknown>) => string} Translate
 */

/**
 * Every template of the findings list. A translation needs these keys.
 */
export const TEXTS = Object.freeze({
  TITLE: 'Findings',

  COLUMN_MESSAGE: 'Message',
  COLUMN_ELEMENT: 'Element',
  COLUMN_SOURCE: 'Source',

  SCOPE_DIAGRAM: 'Diagram',
  SCOPE_APPLICATION: 'Application',

  FILTER_SEVERITY: 'Filter by severity',
  FILTER_SOURCE: 'Filter by source',
  ALL_SEVERITIES: 'All',
  ALL_SOURCES: 'All sources',

  // The forms of a count come in pairs. Each one gets the replacement `count`.
  COUNT_NONE: 'No findings',
  COUNT_ONE: '{count} finding',
  COUNT_MANY: '{count} findings',
  COUNT_FILTERED_ONE: '{shown} of {total} finding',
  COUNT_FILTERED_MANY: '{shown} of {total} findings',

  EMPTY: 'There are no findings.',
  EMPTY_FILTERED: 'No finding matches the filters.',

  CHECKED_AT: 'checked at {time}'
});

/**
 * The templates that count findings per severity. Index 0 is the singular form.
 *
 * @type {Readonly<Record<Severity, ReadonlyArray<string>>>}
 */
export const COUNT_TEMPLATES = Object.freeze({
  error: Object.freeze([ '{count} error', '{count} errors' ]),
  warning: Object.freeze([ '{count} warning', '{count} warnings' ]),
  info: Object.freeze([ '{count} info', '{count} infos' ])
});

/**
 * The names of the severities.
 *
 * @type {Readonly<Record<Severity, string>>}
 */
export const SEVERITY_NAMES = Object.freeze({
  error: 'Error',
  warning: 'Warning',
  info: 'Info'
});

/**
 * Replace `{name}` placeholders. It behaves like the `translate` service of
 * diagram-js without a translation.
 *
 * @type {Translate}
 */
export function fallbackTranslate(template, replacements) {
  const values = replacements || {};

  return String(template).replace(/{([^}]+)}/g, (match, name) => {
    return Object.hasOwn(values, name) ? String(values[name]) : match;
  });
}

/**
 * Return a translate function that never throws and always returns a string.
 *
 * The `translate` service of diagram-js skips a replacement that is falsy. The
 * number `0` would stay as `{count}`. So every replacement is passed as a
 * string.
 *
 * @param {unknown} [translate]   the `translate` service, if the editor has one
 *
 * @return {Translate}
 */
export function safeTranslate(translate) {
  if (typeof translate !== 'function') {
    return fallbackTranslate;
  }

  return (template, replacements) => {
    const values = {};

    for (const [ name, value ] of Object.entries(replacements || {})) {
      values[name] = String(value);
    }

    try {
      const text = translate(template, values);

      return typeof text === 'string' ? text : fallbackTranslate(template, values);
    } catch {
      return fallbackTranslate(template, values);
    }
  };
}

/**
 * Count findings of one severity, such as "2 warnings".
 *
 * @param {Severity} severity
 * @param {number} count
 * @param {Translate} [translate]
 *
 * @return {string}
 */
export function describeSeverityCount(severity, count, translate = fallbackTranslate) {
  return translate(COUNT_TEMPLATES[severity][count === 1 ? 0 : 1], { count: String(count) });
}

/**
 * The text of the status region, such as "2 of 5 findings".
 *
 * @param {number} shown   the findings that pass the filters
 * @param {number} total   all findings
 * @param {Translate} [translate]
 *
 * @return {string}
 */
export function describeStatus(shown, total, translate = fallbackTranslate) {
  if (total === 0) {
    return translate(TEXTS.COUNT_NONE);
  }

  if (shown === total) {
    return translate(total === 1 ? TEXTS.COUNT_ONE : TEXTS.COUNT_MANY, { count: String(total) });
  }

  return translate(
    total === 1 ? TEXTS.COUNT_FILTERED_ONE : TEXTS.COUNT_FILTERED_MANY,
    { shown: String(shown), total: String(total), count: String(total) }
  );
}

/**
 * The name of a severity, such as "Warning".
 *
 * @param {Severity} severity
 * @param {Translate} [translate]
 *
 * @return {string}
 */
export function severityName(severity, translate = fallbackTranslate) {
  return translate(SEVERITY_NAMES[severity]);
}
