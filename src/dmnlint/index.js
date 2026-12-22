/**
 * dmnlint entry. The dmnlint source for dmn-js.
 *
 * dmn-js is a manager with one editor per view. dmnlint checks the whole
 * model. This export has no default module, because the source binds to the
 * manager and not to one view.
 *
 * `bindDmnlint` binds the source. It adopts the results of the editor plugin
 * dmn-js-dmnlint or runs a linter of the host.
 *
 * This is a source. It loads no display and no other source. The coordinator
 * that connects it with the import source and the findings list is `./dmn`.
 *
 * This module must stay importable without any optional peer installed.
 * dmnlint is loaded on demand only, see `linter.js`.
 */
export { DMNLINT_SOURCE_MODES, bindDmnlint } from './DmnlintSource.js';

export { DEFAULT_DEBOUNCE } from '../lint/runner.js';

export { reportsFromDmnLintingIssues } from './adopt.js';

export { createLinter } from './linter.js';

export { indexDmnElements, isDrdElement, shownElementId } from './model.js';

export {
  DMNLINT_FAILED_KEY,
  DMNLINT_SOURCE,
  DMN_VIEW_TYPES,
  DRD_VIEW_TYPE
} from './names.js';
