/**
 * The user-facing texts of the bpmnlint source.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. The English text is the key of a translation.
 *
 * This file imports nothing.
 */

/**
 * Every template of the bpmnlint source. A translation needs these keys.
 */
export const BPMNLINT_TEXTS = Object.freeze({
  RULE_FAILED: 'The lint rule "{rule}" failed.',
  RULE_PROBLEM: 'The lint rule "{rule}" reported a problem.',
  LINT_FAILED: 'The diagram could not be linted.'
});
