/**
 * The user-facing texts of the canvas markers and of the counter.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. A translation maps the English template to another language.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { SEVERITIES, countBySeverity } from '../core/severity.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/severity.js').Severity} Severity
 * @typedef {import('../core/severity.js').SeverityCounts} SeverityCounts
 *
 * @typedef {(template: string, replacements?: Record<string, unknown>) => string} Translate
 */

/**
 * The templates that count findings. Index 0 is the singular form.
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
 * The texts of the counter.
 *
 * `empty` stands in for the counts while there is no finding. `toggle` is the
 * description of the button.
 *
 * @type {Readonly<{ empty: string, toggle: string }>}
 */
export const COUNTER_TEXTS = Object.freeze({
  empty: 'No findings',
  toggle: 'Show or hide the markers'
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
 * @param {unknown} [translate]   the `translate` service, if the editor has one
 *
 * @return {Translate}
 */
export function safeTranslate(translate) {
  if (typeof translate !== 'function') {
    return fallbackTranslate;
  }

  return (template, replacements) => {
    try {
      const text = translate(template, replacements);

      return typeof text === 'string' ? text : fallbackTranslate(template, replacements);
    } catch {
      return fallbackTranslate(template, replacements);
    }
  };
}

/**
 * Describe counts per severity, such as "1 error, 2 warnings, 2 infos".
 * Severities with a count of zero are left out. The most severe comes first.
 *
 * @param {Partial<SeverityCounts>} counts
 * @param {Translate} [translate]
 *
 * @return {string} the empty string if every count is zero
 */
export function describeSeverityCounts(counts, translate = fallbackTranslate) {
  return SEVERITIES
    .filter((severity) => counts[severity] > 0)
    .map((severity) => {
      const count = counts[severity];

      return translate(COUNT_TEMPLATES[severity][count === 1 ? 0 : 1], { count });
    })
    .join(', ');
}

/**
 * Describe a list of findings by its counts, such as "2 errors, 1 warning".
 * Severities without a finding are left out. The most severe comes first.
 *
 * @param {Iterable<{ severity: Severity }>} findings
 * @param {Translate} [translate]
 *
 * @return {string}
 */
export function describeCounts(findings, translate = fallbackTranslate) {
  return describeSeverityCounts(countBySeverity(findings), translate);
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
