/**
 * DMN entry. The dmnlint source and the coordinator for dmn-js.
 *
 * dmn-js is a manager with one editor per view. This export has no default
 * module, because nothing here lives inside one view.
 *
 * - `withDmnDiagnostics` prepares the options of dmn-js. All views share one
 *   findings store then.
 * - `createDmnDiagnostics` binds the import source and the dmnlint source to
 *   the manager and navigates from a finding to its view.
 * - `bindDmnlint` binds the dmnlint source alone. It adopts the results of
 *   the editor plugin dmn-js-dmnlint or runs a linter of the host.
 *
 * This module must stay importable without any optional peer installed.
 * dmnlint is loaded on demand only, see `linter.js`.
 */
export {
  DmnDiagnostics,
  createDmnDiagnostics,
  withDmnDiagnostics
} from './DmnDiagnostics.js';

export { DMNLINT_SOURCE_MODES, bindDmnlint } from './DmnlintSource.js';

export { DEFAULT_DEBOUNCE } from '../lint/runner.js';

export { reportsFromDmnLintingIssues } from './adopt.js';

export { createLinter } from './linter.js';

export {
  findNavigationTarget,
  indexDmnElements,
  isDrdElement,
  sameView,
  shownElementId
} from './model.js';

export {
  DMNLINT_FAILED_KEY,
  DMNLINT_SOURCE,
  DMN_VIEW_TYPES,
  DRD_VIEW_TYPE
} from './names.js';
