/**
 * The texts that name and count severities.
 *
 * `./canvas` and `./findings-list` export them. The host renderers name a
 * severity with other texts, so they keep their own.
 *
 * Internal. `src/shared` belongs to the displays. No subpath export names it.
 * A host may pass its own `translate`, so every function wraps it. Pure
 * functions. This file imports no bpmn.io package.
 */
import { safeTranslate } from '../core/safe-translate.js';
import { SEVERITIES } from '../core/severity.js';

/**
 * @typedef {import('../core/severity.js').Severity} Severity
 * @typedef {import('../core/severity.js').SeverityCounts} SeverityCounts
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 */

/**
 * The templates that count findings per severity. Index 0 is the singular form.
 *
 * @type {Readonly<Record<Severity, ReadonlyArray<string>>>}
 */
export const COUNT_TEMPLATES = Object.freeze({
  error: Object.freeze([ '{count} error', '{count} errors' ]),
  warning: Object.freeze([ '{count} warning', '{count} warnings' ]),
  info: Object.freeze([ '{count} info', '{count} infos' ])
});

/**
 * The names of the severities.
 *
 * @type {Readonly<Record<Severity, string>>}
 */
export const SEVERITY_NAMES = Object.freeze({
  error: 'Error',
  warning: 'Warning',
  info: 'Info'
});

/**
 * The name of a severity, such as "Warning".
 *
 * @param {Severity} severity
 * @param {Translate} [translate]
 *
 * @return {string}
 */
export function severityName(severity, translate) {
  return safeTranslate(translate)(SEVERITY_NAMES[severity]);
}

/**
 * Describe counts per severity, such as "1 error, 2 warnings, 2 infos".
 * Severities with a count of zero are left out. The most severe comes first.
 *
 * The counter and the header of a collapsed findings list show this text.
 *
 * @param {Partial<SeverityCounts>} counts
 * @param {Translate} [translate]
 *
 * @return {string} the empty string if every count is zero
 */
export function describeSeverityCounts(counts, translate) {
  const translateText = safeTranslate(translate);

  return SEVERITIES
    .filter((severity) => counts[severity] > 0)
    .map((severity) => {
      const count = counts[severity];

      return translateText(COUNT_TEMPLATES[severity][count === 1 ? 0 : 1], { count: String(count) });
    })
    .join(', ');
}
