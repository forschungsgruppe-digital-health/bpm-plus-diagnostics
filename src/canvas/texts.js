/**
 * The user-facing texts of the canvas markers and of the counter.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. A translation maps the English template to another language.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { fallbackTranslate, safeTranslate } from '../core/safe-translate.js';
import { countBySeverity } from '../core/severity.js';
import {
  COUNT_TEMPLATES,
  SEVERITY_NAMES,
  describeSeverityCounts,
  severityName
} from '../shared/severity-texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/severity.js').Severity} Severity
 *
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 */

export {
  COUNT_TEMPLATES,
  SEVERITY_NAMES,
  describeSeverityCounts,
  fallbackTranslate,
  safeTranslate,
  severityName
};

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
