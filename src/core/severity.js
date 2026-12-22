/**
 * Severity helpers of the finding contract (ADR-0002, section 4).
 *
 * Pure functions. This file imports nothing.
 */

/**
 * @typedef {'error' | 'warning' | 'info'} Severity
 *
 * @typedef {'error' | 'warn' | 'info' | 'rule-error'} LintCategory
 *
 * @typedef {{ error: number, warning: number, info: number }} SeverityCounts
 */

/**
 * All severities, most severe first.
 *
 * @type {ReadonlyArray<Severity>}
 */
export const SEVERITIES = Object.freeze([ 'error', 'warning', 'info' ]);

// A lower rank is more severe. The map has no prototype, so a key such as
// `constructor` is not taken for a severity.
const RANK = Object.freeze(Object.assign(Object.create(null), {
  error: 0,
  warning: 1,
  info: 2
}));

// Report categories of bpmnlint and dmnlint (`@bpmn-io/lint-core`).
const LINT_CATEGORIES = Object.freeze(Object.assign(Object.create(null), {
  'error': 'error',
  'rule-error': 'error',
  'warn': 'warning',
  'info': 'info'
}));

/**
 * Tell whether a value is a severity of the contract.
 *
 * @param {unknown} value
 *
 * @return {value is Severity}
 */
export function isSeverity(value) {
  return typeof value === 'string' && value in RANK;
}

function rankOf(severity) {
  if (!isSeverity(severity)) {
    throw new TypeError(
      `Unknown severity ${describe(severity)}. Expected one of: ${SEVERITIES.join(', ')}.`
    );
  }

  return RANK[severity];
}

/**
 * Compare two severities for sorting. The more severe one sorts first.
 *
 * @param {Severity} a
 * @param {Severity} b
 *
 * @return {number} negative if `a` is more severe, positive if `b` is, else 0
 *
 * @throws {TypeError} if a value is not a severity
 */
export function compareSeverity(a, b) {
  return rankOf(a) - rankOf(b);
}

/**
 * Return the most severe of the given severities.
 *
 * @param {Iterable<Severity>} severities
 *
 * @return {Severity | null} `null` if there is none
 *
 * @throws {TypeError} if a value is not a severity
 */
export function maxSeverity(severities) {
  let max = null;

  for (const severity of severities) {
    // The rank is read first, so a single unknown value is rejected too.
    if (rankOf(severity) < (max === null ? Infinity : RANK[max])) {
      max = severity;
    }
  }

  return max;
}

/**
 * Map a report category of bpmnlint or dmnlint to a severity.
 *
 * `error` and `rule-error` become `error`. `warn` becomes `warning`.
 * `info` stays `info`.
 *
 * @param {unknown} category
 *
 * @return {Severity | null} `null` for a category that the contract does not know
 */
export function severityFromLintCategory(category) {
  if (typeof category === 'string' && category in LINT_CATEGORIES) {
    return LINT_CATEGORIES[category];
  }

  return null;
}

/**
 * Count findings per severity.
 *
 * @param {Iterable<{ severity: Severity }>} findings
 *
 * @return {SeverityCounts}
 *
 * @throws {TypeError} if a finding has an unknown severity
 */
export function countBySeverity(findings) {
  const counts = { error: 0, warning: 0, info: 0 };

  for (const finding of findings) {
    rankOf(finding.severity);

    counts[finding.severity]++;
  }

  return counts;
}

function describe(value) {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}
