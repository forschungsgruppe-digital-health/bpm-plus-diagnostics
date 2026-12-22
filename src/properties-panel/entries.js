/**
 * Entry resolution of the panel adapter (ADR-0003).
 *
 * It answers one question. At which entries of the properties panel does a
 * finding appear?
 *
 * Pure functions. This file imports no bpmn.io package.
 */

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 *
 * @typedef {string | ((finding: Finding, element: Object | undefined) => string | null | undefined)} FallbackEntryId
 *
 * @typedef {Object} EntryResolutionContext
 * @property {Object} [element]   the diagram element that the panel shows
 * @property {(element: Object, path: Array<string | number>) => string | null | undefined} [getEntryId]
 *   `propertiesPanel.getEntryId` of bpmn-js-properties-panel 5.63.0 and later
 * @property {FallbackEntryId} [fallbackEntryId]   the configured fallback entry
 */

/**
 * Resolve the entries of a finding. The first step that yields an entry wins.
 *
 * 1. `finding.scope.entryId` of a finding with the scope `entry`.
 * 2. `finding.report.propertiesPanel.entryIds`. A lint rule sets it.
 * 3. `getEntryId(element, finding.report.path)`, if the panel offers it.
 * 4. The fallback entry.
 * 5. No entry. The finding shows in the canvas and in the list only.
 *
 * Only step 2 can yield several entries. Findings with the scope `diagram` or
 * `application` have no entry.
 *
 * @param {Finding} finding
 * @param {EntryResolutionContext} [context]
 *
 * @return {string[]} the entry ids, without duplicates
 */
export function resolveEntryIds(finding, context) {
  const { element, getEntryId, fallbackEntryId } = context || {};

  const scope = finding && finding.scope;

  if (!scope) {
    return [];
  }

  // (1) the producer names the entry
  if (scope.type === 'entry') {
    return isEntryId(scope.entryId) ? [ scope.entryId ] : [];
  }

  if (scope.type !== 'element') {
    return [];
  }

  const report = isObject(finding.report) ? finding.report : null;

  // (2) the lint report names the entries
  const reported = report && isObject(report.propertiesPanel) ? report.propertiesPanel.entryIds : null;

  if (Array.isArray(reported)) {
    const entryIds = [ ...new Set(reported.filter(isEntryId)) ];

    if (entryIds.length) {
      return entryIds;
    }
  }

  // (3) the properties providers map the path of the report
  if (typeof getEntryId === 'function' && element && report && Array.isArray(report.path)) {
    const entryId = getEntryId(element, report.path);

    if (isEntryId(entryId)) {
      return [ entryId ];
    }
  }

  // (4) the configured fallback
  const fallback = typeof fallbackEntryId === 'function'
    ? fallbackEntryId(finding, element)
    : fallbackEntryId;

  if (isEntryId(fallback)) {
    return [ fallback ];
  }

  // (5) canvas and list only
  return [];
}

function isEntryId(value) {
  return typeof value === 'string' && value !== '';
}

function isObject(value) {
  return typeof value === 'object' && value !== null;
}
