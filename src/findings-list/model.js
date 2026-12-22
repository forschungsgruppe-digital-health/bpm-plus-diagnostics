/**
 * The data behind the findings list: filters, order and labels.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { SEVERITIES, compareSeverity, isSeverity } from '../core/severity.js';

import { TEXTS, safeTranslate } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/severity.js').Severity} Severity
 * @typedef {import('../core/severity.js').SeverityCounts} SeverityCounts
 *
 * @typedef {Object} FindingsFilter
 * @property {Severity[]} severities   the severities to show. An empty list shows all.
 * @property {string | null} source   the source to show. `null` shows all.
 */

/**
 * Return a complete filter. Unknown severities are dropped. The severities
 * come in the order of the contract and without duplicates.
 *
 * @param {Partial<FindingsFilter> | null} [filter]
 * @param {FindingsFilter} [base]   the values of the fields that `filter` leaves out
 *
 * @return {FindingsFilter}
 */
export function normalizeFilter(filter, base) {
  const given = filter || {};
  const fallback = base || { severities: [], source: null };

  const wanted = given.severities === undefined ? fallback.severities : given.severities;

  const severities = SEVERITIES.filter(
    (severity) => Array.isArray(wanted) && wanted.includes(severity)
  );

  const source = given.source === undefined ? fallback.source : given.source;

  return {

    // All three severities are the same as no severity filter.
    severities: severities.length === SEVERITIES.length ? [] : severities,
    source: typeof source === 'string' && source !== '' ? source : null
  };
}

/**
 * Tell whether a finding passes the filter. The two filters combine with AND.
 *
 * @param {Finding} finding
 * @param {FindingsFilter} filter
 *
 * @return {boolean}
 */
export function matchesFilter(finding, filter) {
  return matchesSource(finding, filter)
    && (!filter.severities.length || filter.severities.includes(finding.severity));
}

function matchesSource(finding, filter) {
  return filter.source === null || finding.source === filter.source;
}

/**
 * Order findings for the list.
 *
 * 1. The most severe comes first.
 * 2. Inside a severity, findings with the scope `application` come before all
 *    others. By default no other display shows them with their action.
 * 3. Otherwise findings keep their order.
 *
 * A finding without a scope counts as one of the others.
 *
 * @param {Iterable<Finding>} findings
 *
 * @return {Finding[]} a new array
 */
export function sortFindings(findings) {
  return [ ...findings ]
    .map((finding, index) => ({ finding, index }))
    .sort((a, b) => compareSeverity(a.finding.severity, b.finding.severity)
      || scopeRank(a.finding) - scopeRank(b.finding)
      || a.index - b.index)
    .map(({ finding }) => finding);
}

// A lower rank comes first.
function scopeRank(finding) {
  return finding.scope && finding.scope.type === 'application' ? 0 : 1;
}

/**
 * Apply a filter and compute what the filter controls show.
 *
 * @param {Iterable<Finding>} findings
 * @param {FindingsFilter} filter
 *
 * @return {{
 *   total: number,
 *   visible: Finding[],
 *   sources: string[],
 *   counts: SeverityCounts
 * }} `visible` is sorted. `sources` lists every source and the selected one.
 *   `counts` counts the findings of the selected source per severity.
 */
export function applyFilter(findings, filter) {
  const all = [ ...findings ].filter((finding) => finding && isSeverity(finding.severity));

  const sources = new Set(all.map((finding) => finding.source).filter(isText));

  // The selected source stays in the list when its findings go away. The
  // filter never changes behind the back of the user.
  if (filter.source !== null) {
    sources.add(filter.source);
  }

  const counts = { error: 0, warning: 0, info: 0 };

  for (const finding of all) {
    if (matchesSource(finding, filter)) {
      counts[finding.severity]++;
    }
  }

  return {
    total: all.length,
    visible: sortFindings(all.filter((finding) => matchesFilter(finding, filter))),
    sources: [ ...sources ].sort(),
    counts
  };
}

/**
 * The text of the element column.
 *
 * - Scope `entry` and `element`: the label of the element. Without a label
 *   it is the id of the element.
 * - Scope `diagram`: "Diagram".
 * - Scope `application`: "Application".
 *
 * @param {Finding} finding
 * @param {Object} [options]
 * @param {(elementId: string, finding: Finding) => string | null | undefined} [options.describeElement]
 * @param {import('./texts.js').Translate} [options.translate]
 *
 * @return {string}
 */
export function describeScope(finding, options) {
  const { describeElement } = options || {};

  const translate = safeTranslate(options && options.translate);

  const scope = (finding && finding.scope) || {};

  if (scope.type === 'application') {
    return translate(TEXTS.SCOPE_APPLICATION);
  }

  if (!isText(scope.elementId)) {
    return translate(TEXTS.SCOPE_DIAGRAM);
  }

  const label = typeof describeElement === 'function'
    ? describeElement(scope.elementId, finding)
    : null;

  return isText(label) ? label.trim() : scope.elementId;
}

function isText(value) {
  return typeof value === 'string' && value.trim() !== '';
}
