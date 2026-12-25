/**
 * Conversion of bpmnlint results to findings of the source `bpmnlint`.
 *
 * Pure functions. This file imports no bpmn.io package. The conversion of a
 * report is shared with the dmnlint source, see `src/lint/reports.js`. The
 * functions here bind the source name.
 */
import { SOURCES } from '../core/names.js';
import {
  findingFromReport as convertReport,
  findingsFromReports as convertReports,
  lintFailedFinding as failedFinding,
  lintFailedKey,
  lintKey,
  reportsFromLintResults
} from '../lint/reports.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 * @typedef {import('../lint/reports.js').LintFinding} LintFinding
 * @typedef {import('../lint/reports.js').LintReport} LintReport
 *
 * @typedef {Object} FindingFromReportOptions
 * @property {string | null} [elementId]   the element that shows the finding.
 *   Without it the finding gets the scope `diagram`.
 * @property {Translate} [translate]   the default replaces the placeholders only
 */

export { lintKey, reportsFromLintResults };

const source = SOURCES.BPMNLINT;

/**
 * The key of the finding that says that the linter itself failed.
 */
export const LINT_FAILED_KEY = lintFailedKey(source);

/**
 * The start of the ID that diagram-js gives the root of an empty canvas. A file without
 * a diagram leaves such a canvas. Its elements are then nowhere to be shown, and the
 * user knows no element with this ID.
 */
const IMPLICIT_ROOT = '__implicitroot';

/**
 * Flatten the `issues` of the event `linting.completed` of bpmn-js-bpmnlint.
 *
 * The plugin groups the reports by the element that shows them. For a report
 * on an element without a shape it replaces `id` with a participant or with
 * the root element. It keeps the reported element as `actualElementId`.
 *
 * This function undoes that. It returns every report with the `id` that the
 * rule reported, next to the element that shows it. Reports under the root of an
 * empty canvas are left out.
 *
 * @param {Record<string, Object[]> | null | undefined} issues
 *
 * @return {Array<{ report: LintReport, elementId: string | null }>}
 */
export function reportsFromLintingIssues(issues) {
  const entries = [];

  for (const shownAt of Object.keys(issues || {})) {
    if (isImplicitRoot(shownAt)) {
      continue;
    }

    for (const issue of asList(issues[shownAt])) {
      const { isChildIssue, actualElementId, ...report } = issue;

      if (isChildIssue) {
        report.id = actualElementId;
      }

      if (report.id === undefined) {
        delete report.id;
      }

      entries.push({

        // A report without an element belongs to the diagram, for example a
        // `rule-error`. The plugin files it under the root element.
        elementId: hasText(report.id) ? shownAt : null,
        report
      });
    }
  }

  return entries;
}

/**
 * Convert one lint report to a finding of the source `bpmnlint`.
 *
 * The finding keeps a frozen copy of the report as `report`. The panel adapter
 * reads `report.path` and `report.propertiesPanel.entryIds` from it.
 *
 * @param {LintReport} report
 * @param {FindingFromReportOptions} [options]
 *
 * @return {LintFinding | null} `null` for a report with an unknown category
 */
export function findingFromReport(report, options) {
  return convertReport(report, { ...options, source });
}

/**
 * Convert lint reports to findings. Reports with an unknown category and reports at
 * the root of an empty canvas are left out.
 *
 * @param {Iterable<{ report: LintReport, elementId?: string | null }>} entries
 * @param {{ translate?: Translate }} [options]
 *
 * @return {LintFinding[]}
 */
export function findingsFromReports(entries, options) {
  const shown = [ ...entries ].filter(({ elementId }) => !isImplicitRoot(elementId));

  return convertReports(shown, { ...options, source });
}

/**
 * The finding that says that the linter itself could not run.
 *
 * @param {unknown} error
 * @param {{ translate?: Translate }} [options]
 *
 * @return {Finding}
 */
export function lintFailedFinding(error, options) {
  return failedFinding(error, { ...options, source });
}

function isImplicitRoot(elementId) {
  return typeof elementId === 'string' && elementId.startsWith(IMPLICIT_ROOT);
}

function asList(value) {
  return Array.isArray(value) ? value : [];
}

function hasText(value) {
  return typeof value === 'string' && value !== '';
}
