/**
 * Creation of the standalone bpmnlint linter.
 *
 * bpmnlint is an optional peer. It is loaded on demand, and only if the host
 * passed neither a linter nor the `Linter` class. The code is shared with the
 * dmnlint source, see `src/lint/linter.js`.
 */
import {
  assertLinterOptions as assertOptions,
  createLinter as create,
  hasLinterOptions,
  namesLinter
} from '../lint/linter.js';

/**
 * @typedef {import('../lint/linter.js').LinterLike} LinterLike
 * @typedef {import('../lint/linter.js').LinterOptions} LinterOptions
 */

/**
 * The name of the optional peer. It is never a literal inside `import()`.
 */
const BPMNLINT_PEER = 'bpmnlint';

export { hasLinterOptions, namesLinter };

/**
 * Check the linter options.
 *
 * @param {LinterOptions | null | undefined} options
 *
 * @throws {TypeError} if the options do not describe a linter
 */
export function assertLinterOptions(options) {
  assertOptions(options, BPMNLINT_PEER);
}

/**
 * Create the linter that the options describe.
 *
 * The order is `linter`, then `Linter` with `config` and `resolver`, then the
 * optional peer `bpmnlint` with `config` and `resolver`.
 *
 * @param {LinterOptions} options
 *
 * @return {Promise<LinterLike>} rejects if the options are invalid or if
 *   bpmnlint is needed and cannot be loaded
 */
export function createLinter(options) {
  return create(options, BPMNLINT_PEER);
}
