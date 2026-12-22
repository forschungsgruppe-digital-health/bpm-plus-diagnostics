/**
 * De-duplication of findings (ADR-0002, section 5).
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { compareSeverity } from './severity.js';

/**
 * @typedef {import('./contract.js').Finding} Finding
 */

/**
 * @typedef {Object} DedupeOptions
 * @property {(finding: Finding) => string} [keyOf]   the identity of a finding.
 *   The default is `finding.key`.
 */

/**
 * Decide which of two findings with the same key is shown.
 *
 * The rules apply in this order.
 *
 * 1. The more severe finding wins.
 * 2. The finding with the more recent `checkedAt` wins. A finding without
 *    `checkedAt` loses against one that has it.
 * 3. The finding whose `source` sorts first wins. This keeps the result
 *    independent of the order in which sources report.
 * 4. The first one wins.
 *
 * @template {Finding} T
 *
 * @param {T} a
 * @param {T} b
 *
 * @return {T}
 */
export function preferFinding(a, b) {
  const bySeverity = compareSeverity(a.severity, b.severity);

  if (bySeverity !== 0) {
    return bySeverity < 0 ? a : b;
  }

  const checkedA = timeOf(a);
  const checkedB = timeOf(b);

  if (checkedA !== checkedB) {
    return checkedA > checkedB ? a : b;
  }

  // Code unit order. It does not depend on the locale of the runtime.
  return b.source < a.source ? b : a;
}

/**
 * Remove duplicates from a list of findings.
 *
 * Findings with the same key describe the same cause. One of them is kept. See
 * {@link preferFinding} for the rules. The result keeps the order in which the
 * keys first occur. The input is not changed.
 *
 * @template {Finding} T
 *
 * @param {Iterable<T>} findings
 * @param {DedupeOptions} [options]
 *
 * @return {T[]}
 */
export function dedupeFindings(findings, options = {}) {
  const keyOf = options.keyOf || defaultKeyOf;

  /** @type {Map<string, T>} */
  const byKey = new Map();

  for (const finding of findings) {
    const key = keyOf(finding);
    const known = byKey.get(key);

    // A Map keeps the position of the first insertion of a key.
    byKey.set(key, known === undefined ? finding : preferFinding(known, finding));
  }

  return [ ...byKey.values() ];
}

function defaultKeyOf(finding) {
  return finding.key;
}

function timeOf(finding) {
  return Number.isFinite(finding.checkedAt) ? finding.checkedAt : -Infinity;
}
