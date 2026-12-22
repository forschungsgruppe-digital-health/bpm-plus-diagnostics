/**
 * Source for bpmnlint results.
 *
 * The default export is a diagram-js module. It reports the results of
 * bpmn-js-bpmnlint or of a linter of the host as findings of the source
 * `bpmnlint`.
 *
 * This module must stay importable without any optional peer installed.
 * bpmnlint is loaded on demand only, see `linter.js`.
 */
export { default } from './module.js';

export {
  default as BpmnlintSource,
  BPMNLINT_CONFIG_KEY,
  BPMNLINT_SOURCE_MODES
} from './BpmnlintSource.js';

export { DEFAULT_DEBOUNCE } from '../lint/runner.js';

export {
  LINT_FAILED_KEY,
  findingFromReport,
  findingsFromReports,
  lintFailedFinding,
  lintKey,
  reportsFromLintResults,
  reportsFromLintingIssues
} from './findings.js';

export { createLinter } from './linter.js';

export { BPMNLINT_TEXTS } from './texts.js';
