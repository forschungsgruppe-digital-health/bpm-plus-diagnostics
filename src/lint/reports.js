/**
 * Conversion of lint reports to findings, for both lint sources.
 *
 * The reports of bpmnlint and dmnlint have the same shape, because both
 * linters build on `@bpmn-io/lint-core`.
 *
 * Internal. `src/lint` belongs to the lint sources. No subpath export names
 * it. Each source binds its own name. Pure functions. This file imports no
 * bpmn.io package.
 */
import { safeTranslate } from '../core/safe-translate.js';
import { severityFromLintCategory } from '../core/severity.js';

import { LINT_TEXTS } from './texts.js';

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
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 *
 * @typedef {Object} LintSourceOptions
 * @property {string} source   the source of the finding, `bpmnlint` or `dmnlint`
 * @property {Translate} [translate]   the default replaces the placeholders only
 */

const RULE_ERROR = 'rule-error';

/**
 * The key of the finding that says that the linter itself failed.
 *
 * @template {string} T
 *
 * @param {T} source
 *
 * @return {`${T}:failed`}
 */
export function lintFailedKey(source) {
  return `${source}:failed`;
}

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
 * Convert one lint report to a finding.
 *
 * The finding keeps a frozen copy of the report as `report`. The panel adapter
 * reads `report.path` and `report.propertiesPanel.entryIds` from it.
 *
 * @param {LintReport} report
 * @param {LintSourceOptions & { elementId?: string | null }} options   `elementId`
 *   is the element that shows the finding. Without it the finding gets the
 *   scope `diagram`.
 *
 * @return {LintFinding | null} `null` for a report with an unknown category
 */
export function findingFromReport(report, options) {
  const { elementId = null, source } = options;

  const translate = safeTranslate(options.translate);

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
    message: translate(reported),
    report: Object.freeze({ ...report, rule })
  };

  // The message of a failed rule is the message of a JavaScript error. It is
  // technical detail.
  if (report.category === RULE_ERROR) {
    finding.message = translate(LINT_TEXTS.RULE_FAILED, { rule });

    if (reported) {
      finding.detail = reported;
    }
  }

  if (!finding.message) {
    finding.message = translate(LINT_TEXTS.RULE_PROBLEM, { rule });
  }

  return finding;
}

/**
 * Convert lint reports to findings. Reports with an unknown category are left out.
 *
 * @param {Iterable<{ report: LintReport, elementId?: string | null }>} entries
 * @param {LintSourceOptions} options
 *
 * @return {LintFinding[]}
 */
export function findingsFromReports(entries, { source, translate }) {
  const findings = [];

  for (const { report, elementId } of entries) {
    const finding = findingFromReport(report, { elementId, source, translate });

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
 * @param {LintSourceOptions} options   the key comes from {@link lintFailedKey}
 *
 * @return {Finding}
 */
export function lintFailedFinding(error, options) {
  const { source } = options;

  const translate = safeTranslate(options.translate);

  const detail = error instanceof Error ? error.message : String(error);

  const finding = {
    key: lintFailedKey(source),
    source,
    severity: 'error',
    scope: { type: 'diagram' },
    message: translate(LINT_TEXTS.LINT_FAILED)
  };

  if (detail) {
    finding.detail = detail;
  }

  return finding;
}

function asList(value) {
  return Array.isArray(value) ? value : [];
}

function hasText(value) {
  return typeof value === 'string' && value !== '';
}
