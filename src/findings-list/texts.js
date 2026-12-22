/**
 * The user-facing texts of the findings list.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. A translation maps the English template to another language.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { fallbackTranslate, safeTranslate } from '../core/safe-translate.js';
import {
  COUNT_TEMPLATES,
  SEVERITY_NAMES,
  describeSeverityCounts,
  severityName
} from '../shared/severity-texts.js';

/**
 * @typedef {import('../core/severity.js').Severity} Severity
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
 * Count findings of one severity, such as "2 warnings".
 *
 * @param {Severity} severity
 * @param {number} count
 * @param {Translate} [translate]
 *
 * @return {string}
 */
export function describeSeverityCount(severity, count, translate) {
  return safeTranslate(translate)(COUNT_TEMPLATES[severity][count === 1 ? 0 : 1], { count: String(count) });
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
export function describeStatus(shown, total, translate) {
  const translateText = safeTranslate(translate);

  if (total === 0) {
    return translateText(TEXTS.COUNT_NONE);
  }

  if (shown === total) {
    return translateText(total === 1 ? TEXTS.COUNT_ONE : TEXTS.COUNT_MANY, { count: String(total) });
  }

  return translateText(
    total === 1 ? TEXTS.COUNT_FILTERED_ONE : TEXTS.COUNT_FILTERED_MANY,
    { shown: String(shown), total: String(total), count: String(total) }
  );
}
