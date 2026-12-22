/**
 * The precedence between foreign panel messages and own findings (issue #45).
 *
 * The panel renders one message per entry. A foreign sender and this library
 * can both have something to say about the same entry. The option
 * `precedence` decides what the entry shows then.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { compareSeverity } from '../core/severity.js';

import { interpolate } from './checkedAt.js';
import { pickMostSevere, sameDiagnostic } from './diagnostics.js';
import { PANEL_TEXTS } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('./diagnostics.js').Diagnostic} Diagnostic
 *
 * @typedef {'foreign-first' | 'own-first' | 'most-severe' | 'merge'} PanelPrecedenceStrategy
 *
 * @typedef {Object} PanelPrecedenceContext
 * @property {string} entryId   the entry that both sides claim
 * @property {Object | null} element   the element that the panel shows
 * @property {ReadonlyArray<Finding>} foreign   the foreign panel messages of the entry, most severe first
 * @property {ReadonlyArray<Finding>} own   the findings of this library at the entry, most severe first
 *
 * @typedef {(context: PanelPrecedenceContext) =>
 *   PanelPrecedenceStrategy | Finding | ReadonlyArray<Finding> | null | undefined | void} PanelPrecedenceRule
 *
 * @typedef {PanelPrecedenceStrategy | PanelPrecedenceRule} PanelPrecedence
 */

/**
 * The named strategies.
 *
 * - `foreign-first`: the foreign panel message keeps its entry. The own
 *   finding shows in the canvas and in the findings list.
 * - `own-first`: the own finding takes the entry. The foreign message shows in
 *   the canvas and in the findings list.
 * - `most-severe`: the more severe one takes the entry. A tie goes to the
 *   foreign message.
 * - `merge`: the entry shows both as one message, the foreign one first.
 */
export const PANEL_PRECEDENCES = Object.freeze({
  FOREIGN_FIRST: 'foreign-first',
  OWN_FIRST: 'own-first',
  MOST_SEVERE: 'most-severe',
  MERGE: 'merge'
});

/**
 * The default. Foreign results are adopted. Nothing that a foreign sender
 * shows in the panel is covered by a finding of this library.
 */
export const DEFAULT_PANEL_PRECEDENCE = PANEL_PRECEDENCES.FOREIGN_FIRST;

const STRATEGIES = Object.freeze(Object.values(PANEL_PRECEDENCES));

/**
 * Tell whether a value names a strategy.
 *
 * @param {unknown} value
 *
 * @return {value is PanelPrecedenceStrategy}
 */
export function isPrecedenceStrategy(value) {
  return typeof value === 'string' && STRATEGIES.includes(value);
}

/**
 * Check the option `precedence`.
 *
 * @param {unknown} precedence   a strategy name, a function, `null` or `undefined`
 * @param {string} [path]   the name of the option, for the message
 *
 * @return {PanelPrecedence} the default for a missing value
 *
 * @throws {TypeError} for any other value
 */
export function normalizePrecedence(precedence, path = 'precedence') {
  if (precedence === undefined || precedence === null) {
    return DEFAULT_PANEL_PRECEDENCE;
  }

  if (typeof precedence === 'function' || isPrecedenceStrategy(precedence)) {
    return precedence;
  }

  throw new TypeError(`"${path}" must be a function or one of: ${STRATEGIES.join(', ')}.`);
}

/**
 * Decide which findings an entry shows.
 *
 * Without a conflict there is nothing to decide. The most severe finding of
 * the only side wins, and among equals the first one. A rule function is not
 * called then.
 *
 * A rule function returns a strategy name, one of the findings it received or
 * a list of them. A list is shown as one merged message in the given order.
 * Any other result falls back to the default strategy.
 *
 * @param {PanelPrecedence} precedence
 * @param {Object} context
 * @param {string} context.entryId
 * @param {Object | null} [context.element]
 * @param {Iterable<Finding>} context.foreign   in the order of the core service
 * @param {Iterable<Finding>} context.own   in the order of the core service
 *
 * @return {Finding[]} the findings behind the message of the entry, in the
 *   order of display. Empty if there is no candidate.
 */
export function applyPrecedence(precedence, context) {
  const foreign = mostSevereFirst(context.foreign);
  const own = mostSevereFirst(context.own);

  if (!foreign.length || !own.length) {
    return [ ...foreign, ...own ].slice(0, 1);
  }

  let strategy = precedence;

  if (typeof precedence === 'function') {
    const result = precedence(Object.freeze({
      entryId: context.entryId,
      element: context.element || null,
      foreign: Object.freeze([ ...foreign ]),
      own: Object.freeze([ ...own ])
    }));

    if (isPrecedenceStrategy(result)) {
      strategy = result;
    } else {
      const candidates = [ ...foreign, ...own ];

      const picked = [ ...new Set(Array.isArray(result) ? result : [ result ]) ]
        .filter((finding) => candidates.includes(finding));

      if (picked.length) {
        return picked;
      }

      strategy = DEFAULT_PANEL_PRECEDENCE;
    }
  }

  if (strategy === PANEL_PRECEDENCES.OWN_FIRST) {
    return [ own[0] ];
  }

  if (strategy === PANEL_PRECEDENCES.MOST_SEVERE) {
    return [ pickMostSevere([ foreign[0], own[0] ]) ];
  }

  if (strategy === PANEL_PRECEDENCES.MERGE) {
    return [ foreign[0], own[0] ];
  }

  return [ foreign[0] ];
}

/**
 * Merge several diagnostics of one entry into the one that the panel renders.
 *
 * - The severity is the highest one.
 * - The message joins the messages in the given order. The template
 *   `{first} · {second}` runs through `translate`. A message that occurs twice
 *   shows once.
 * - The action is the first one in the given order. A diagnostic has room for
 *   one action only.
 *
 * A single diagnostic is returned unchanged. So is the first one if the others
 * add nothing to it.
 *
 * @param {Diagnostic[]} diagnostics
 * @param {Object} [options]
 * @param {(template: string, replacements?: Record<string, string>) => string} [options.translate]
 *
 * @return {Diagnostic | null} `null` for an empty list
 */
export function joinDiagnostics(diagnostics, options) {
  const parts = diagnostics.filter(Boolean);

  if (parts.length < 2) {
    return parts[0] || null;
  }

  const translate = (options && options.translate) || interpolate;

  const messages = [];

  for (const { message } of parts) {
    if (message && !messages.includes(message)) {
      messages.push(message);
    }
  }

  const merged = {
    severity: pickMostSevere(parts).severity,
    message: messages.slice(1).reduce(
      (first, second) => translate(PANEL_TEXTS.MERGED, { first, second }),
      messages[0] || ''
    )
  };

  const withAction = parts.find((part) => part.action);

  if (withAction) {
    merged.action = withAction.action;
  }

  return sameDiagnostic(merged, parts[0]) ? parts[0] : merged;
}

// A stable sort. Findings of the same severity keep their order.
function mostSevereFirst(findings) {
  return [ ...findings ].sort((a, b) => compareSeverity(a.severity, b.severity));
}
