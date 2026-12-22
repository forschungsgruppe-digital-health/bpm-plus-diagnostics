/**
 * The user-facing texts of the lint sources.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. The English text is the key of a translation.
 *
 * Internal. `./bpmnlint` exports the catalogue as `BPMNLINT_TEXTS`.
 * This file imports nothing.
 */

/**
 * Every template of the lint sources. A translation needs these keys.
 */
export const LINT_TEXTS = Object.freeze({
  RULE_FAILED: 'The lint rule "{rule}" failed.',
  RULE_PROBLEM: 'The lint rule "{rule}" reported a problem.',
  LINT_FAILED: 'The diagram could not be linted.'
});
