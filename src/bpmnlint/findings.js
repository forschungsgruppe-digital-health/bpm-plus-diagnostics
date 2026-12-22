/**
 * Conversion of lint reports to findings.
 *
 * Pure functions. This file imports no bpmn.io package. dmnlint reports have
 * the same shape, because both linters build on `@bpmn-io/lint-core`.
 */
import { SOURCES } from '../core/names.js';
import { severityFromLintCategory } from '../core/severity.js';

import { BPMNLINT_TEXTS } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/severity.js').LintCategory} LintCategory
 *
 * @typedef {Object} LintReport
 * @property {string} rule   the name of the rule
 * @property {LintCategory} category
 * @property {string} message   as the rule reported it, not translated
 * @property {string} [id]   the element that the rule reported
 * @property {Array<string | number>} [path]   the path from the element to the property
 * @property {{ entryIds?: string[] }} [propertiesPanel]
 * @property {{ documentation?: { url?: string } }} [meta]
 *
 * @typedef {Finding & { report: Readonly<LintReport> }} LintFinding
 *
 * @typedef {(template: string, replacements?: Record<string, string>) => string} Translate
 *
 * @typedef {Object} FindingFromReportOptions
 * @property {string | null} [elementId]   the element that shows the finding.
 *   Without it the finding gets the scope `diagram`.
 * @property {Translate} [translate]   the default replaces the placeholders only
 * @property {string} [source]   the source of the finding. The default is `bpmnlint`.
 *   The dmnlint source passes `dmnlint`.
 */

/**
 * The key of the finding that says that the linter itself failed.
 */
export const LINT_FAILED_KEY = 'bpmnlint:failed';

const RULE_ERROR = 'rule-error';

/**
 * Build the stable key of a lint finding from rule, element and message.
 *
 * @param {string} rule
 * @param {string | null | undefined} elementId   the element that the rule reported
 * @param {string} message   the message of the rule, not translated
 *
 * @return {string}
 */
export function lintKey(rule, elementId, message) {
  return [ rule, elementId || '', message ].join(':');
}

/**
 * Flatten the result of `Linter#lint`.
 *
 * The linter returns the reports per rule. The name of the rule is the key of
 * that map. This function copies every report and adds the name as `rule`.
 *
 * @param {Record<string, Object[]> | null | undefined} results
 *
 * @return {LintReport[]}
 */
export function reportsFromLintResults(results) {
  const reports = [];

  for (const rule of Object.keys(results || {})) {
    for (const report of asList(results[rule])) {
      reports.push({ ...report, rule });
    }
  }

  return reports;
}

/**
 * Flatten the `issues` of the event `linting.completed` of bpmn-js-bpmnlint.
 *
 * The plugin groups the reports by the element that shows them. For a report
 * on an element without a shape it replaces `id` with a participant or with
 * the root element. It keeps the reported element as `actualElementId`.
 *
 * This function undoes that. It returns every report with the `id` that the
 * rule reported, next to the element that shows it.
 *
 * @param {Record<string, Object[]> | null | undefined} issues
 *
 * @return {Array<{ report: LintReport, elementId: string | null }>}
 */
export function reportsFromLintingIssues(issues) {
  const entries = [];

  for (const shownAt of Object.keys(issues || {})) {
    for (const issue of asList(issues[shownAt])) {

      // eslint-disable-next-line no-unused-vars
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
  const { elementId = null, translate = replacePlaceholders, source = SOURCES.BPMNLINT } = options || {};

  const severity = severityFromLintCategory(report.category);

  if (severity === null) {
    return null;
  }

  const rule = String(report.rule);
  const reported = typeof report.message === 'string' ? report.message : String(report.message);

  const finding = {
    key: lintKey(rule, report.id, reported),
    source,
    severity,
    scope: hasText(elementId) ? { type: 'element', elementId } : { type: 'diagram' },
    message: translate(reported) || reported,
    report: Object.freeze({ ...report, rule })
  };

  // The message of a failed rule is the message of a JavaScript error. It is
  // technical detail.
  if (report.category === RULE_ERROR) {
    finding.message = translate(BPMNLINT_TEXTS.RULE_FAILED, { rule });

    if (reported) {
      finding.detail = reported;
    }
  }

  if (!finding.message) {
    finding.message = translate(BPMNLINT_TEXTS.RULE_PROBLEM, { rule });
  }

  return finding;
}

/**
 * Convert lint reports to findings. Reports with an unknown category are left out.
 *
 * @param {Iterable<{ report: LintReport, elementId?: string | null }>} entries
 * @param {{ translate?: Translate, source?: string }} [options]
 *
 * @return {LintFinding[]}
 */
export function findingsFromReports(entries, options) {
  const { translate, source } = options || {};

  const findings = [];

  for (const { report, elementId } of entries) {
    const finding = findingFromReport(report, { elementId, translate, source });

    if (finding) {
      findings.push(finding);
    }
  }

  return findings;
}

/**
 * The finding that says that the linter itself could not run.
 *
 * @param {unknown} error
 * @param {{ translate?: Translate, source?: string }} [options]   the key of
 *   the finding is `<source>:failed`
 *
 * @return {Finding}
 */
export function lintFailedFinding(error, options) {
  const { translate = replacePlaceholders, source = SOURCES.BPMNLINT } = options || {};

  const detail = error instanceof Error ? error.message : String(error);

  const finding = {
    key: `${source}:failed`,
    source,
    severity: 'error',
    scope: { type: 'diagram' },
    message: translate(BPMNLINT_TEXTS.LINT_FAILED)
  };

  if (detail) {
    finding.detail = detail;
  }

  return finding;
}

/**
 * The fallback for a diagram without the `translate` service.
 *
 * @type {Translate}
 */
export function replacePlaceholders(template, replacements) {
  replacements = replacements || {};

  return template.replace(/{([^}]+)}/g, (match, key) => {
    return Object.hasOwn(replacements, key) ? replacements[key] : match;
  });
}

function asList(value) {
  return Array.isArray(value) ? value : [];
}

function hasText(value) {
  return typeof value === 'string' && value !== '';
}
