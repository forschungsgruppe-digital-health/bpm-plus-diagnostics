/**
 * The user-facing texts of the canvas markers and of the counter.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. A translation maps the English template to another language.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { fallbackTranslate, safeTranslate } from '../core/safe-translate.js';
import { SEVERITIES, countBySeverity } from '../core/severity.js';
import { COUNT_TEMPLATES, SEVERITY_NAMES, severityName } from '../shared/severity-texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/severity.js').Severity} Severity
 * @typedef {import('../core/severity.js').SeverityCounts} SeverityCounts
 *
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 */

export { COUNT_TEMPLATES, SEVERITY_NAMES, fallbackTranslate, safeTranslate, severityName };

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
 * Describe counts per severity, such as "1 error, 2 warnings, 2 infos".
 * Severities with a count of zero are left out. The most severe comes first.
 *
 * @param {Partial<SeverityCounts>} counts
 * @param {Translate} [translate]
 *
 * @return {string} the empty string if every count is zero
 */
export function describeSeverityCounts(counts, translate) {
  const translateText = safeTranslate(translate);

  return SEVERITIES
    .filter((severity) => counts[severity] > 0)
    .map((severity) => {
      const count = counts[severity];

      return translateText(COUNT_TEMPLATES[severity][count === 1 ? 0 : 1], { count: String(count) });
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
export function describeCounts(findings, translate) {
  return describeSeverityCounts(countBySeverity(findings), translate);
}
