/**
 * Creation of the dmnlint linter.
 *
 * dmnlint is an optional peer. This file never imports it statically. It
 * loads it on demand, and only if the host passed neither a linter nor the
 * `Linter` class.
 */
import {
  assertLinterOptions as assertOptions,
  createLinter as create,
  hasLinterOptions
} from '../bpmnlint/linter.js';

import { DMNLINT_PEER } from './names.js';

/**
 * @typedef {import('../bpmnlint/linter.js').LinterLike} LinterLike
 * @typedef {import('../bpmnlint/linter.js').LinterOptions} LinterOptions
 */

export { hasLinterOptions };

/**
 * Check the linter options.
 *
 * @param {LinterOptions | null | undefined} options
 *
 * @throws {TypeError} if the options do not describe a linter
 */
export function assertLinterOptions(options) {
  assertOptions(options, DMNLINT_PEER);
}

/**
 * Create the linter that the options describe.
 *
 * The order is `linter`, then `Linter` with `config` and `resolver`, then the
 * optional peer `dmnlint` with `config` and `resolver`.
 *
 * @param {LinterOptions} options
 *
 * @return {Promise<LinterLike>} rejects if the options are invalid or if
 *   dmnlint is needed and cannot be loaded
 */
export function createLinter(options) {
  return create(options, DMNLINT_PEER);
}
