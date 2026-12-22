/**
 * The names of the dmnlint source and the view types of dmn-js.
 *
 * They follow ADR-0004. The source name comes from `src/core/names.js`.
 * This file imports no bpmn.io package.
 */
import { SOURCES } from '../core/names.js';
import { lintFailedKey } from '../lint/reports.js';

/**
 * The source name of the findings.
 */
export const DMNLINT_SOURCE = SOURCES.DMNLINT;

/**
 * The key of the finding that says that the linter itself failed.
 */
export const DMNLINT_FAILED_KEY = lintFailedKey(DMNLINT_SOURCE);

/**
 * The name of the optional peer. It is never a literal inside `import()`.
 */
export const DMNLINT_PEER = 'dmnlint';

/**
 * The view types of dmn-js. Each one has an editor and an injector of its own.
 *
 * They live here and not in `src/dmn`. A host that binds this source without
 * the coordinator gives the shared store to each view by hand. `src/dmn` may
 * import this folder, but not the other way round.
 */
export const DMN_VIEW_TYPES = Object.freeze([ 'drd', 'decisionTable', 'literalExpression', 'boxedExpression' ]);

/**
 * The view type that shows the decision requirements diagram.
 */
export const DRD_VIEW_TYPE = 'drd';
