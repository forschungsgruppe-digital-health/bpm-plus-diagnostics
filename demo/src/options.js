// The two option controls of the host shell.
//
// - "Precedence" sets the option `precedence` of the panel adapter. It decides
//   what a panel entry shows that an own finding and a foreign message claim.
// - "Host rendering" sets the option `render` of the banner and of the import
//   toast. It switches between the default notice and a hook of the host.
//
// Both options are read when an editor starts. A change of a control starts a
// fresh editor, like a change of the scenario.
import { DEFAULT_PANEL_PRECEDENCE, PANEL_PRECEDENCES } from '../../src/properties-panel/index.js';

import { ENTRIES } from './data.js';

/**
 * A precedence rule of the host. It runs only for an entry that both sides
 * claim. `foreign` holds the messages of other senders. `own` holds the
 * findings of the library. Both lists start with the most severe one.
 *
 * @param {Object} context
 * @param {string} context.entryId
 * @param {ReadonlyArray<Object>} context.foreign
 * @param {ReadonlyArray<Object>} context.own
 *
 * @return {string | Object | undefined}
 */
export function hostRule({ entryId, foreign, own }) {

  // The coding shows both messages as one.
  if (entryId === ENTRIES.CODING) {
    return PANEL_PRECEDENCES.MERGE;
  }

  // An error of the library must not hide behind a weaker foreign message.
  if (own[0].severity === 'error' && foreign[0].severity !== 'error') {
    return own[0];
  }

  // No answer means the default.
}

/**
 * @typedef {Object} PrecedenceOption
 * @property {string} id   the value of the URL parameter `precedence`
 * @property {string} label
 * @property {string | Function} value   the value of the option `precedence`
 * @property {string} hint   what the two shared entries show
 */

/** @type {ReadonlyArray<PrecedenceOption>} */
export const PRECEDENCES = Object.freeze([
  {
    id: PANEL_PRECEDENCES.FOREIGN_FIRST,
    label: 'foreign-first (default)',
    value: PANEL_PRECEDENCES.FOREIGN_FIRST,
    hint: 'foreign-first: both entries show the message of the foreign plugin.'
  },
  {
    id: PANEL_PRECEDENCES.OWN_FIRST,
    label: 'own-first',
    value: PANEL_PRECEDENCES.OWN_FIRST,
    hint: 'own-first: both entries show the own finding.'
  },
  {
    id: PANEL_PRECEDENCES.MOST_SEVERE,
    label: 'most-severe',
    value: PANEL_PRECEDENCES.MOST_SEVERE,
    hint: 'most-severe: each entry shows its error. That is the own one at "Annotation ID" and the foreign one at "Coding".'
  },
  {
    id: PANEL_PRECEDENCES.MERGE,
    label: 'merge',
    value: PANEL_PRECEDENCES.MERGE,
    hint: 'merge: both entries show both messages as one, the foreign one first.'
  },
  {
    id: 'host-rule',
    label: 'a function of the host',
    value: hostRule,
    hint: 'A function of the host: "Coding" merges both messages. "Annotation ID" shows the own error, because the foreign message is weaker.'
  }
]);

/** The precedence that the demo starts with. It is the default of the library. */
export const DEFAULT_PRECEDENCE = DEFAULT_PANEL_PRECEDENCE;

/**
 * @param {string | null | undefined} id
 *
 * @return {PrecedenceOption} the option with the ID, or the default
 */
export function findPrecedence(id) {
  return PRECEDENCES.find((option) => option.id === id)
    || PRECEDENCES.find((option) => option.id === DEFAULT_PRECEDENCE);
}

/**
 * @typedef {Object} RenderingOption
 * @property {string} id   the value of the URL parameter `render`
 * @property {string} label
 * @property {boolean} hook   whether the renderers get the hooks of the host
 * @property {string} hint   what the banner and the toast show
 */

/** @type {ReadonlyArray<RenderingOption>} */
export const RENDERINGS = Object.freeze([
  {
    id: 'default',
    label: 'Default notice',
    hook: false,
    hint: 'Default notice: the library renders the banner and the toast.'
  },
  {
    id: 'custom',
    label: 'Render hook of the host',
    hook: true,
    hint: 'Render hook: the host replaces the banner with its own status line and adds a note to the default toast.'
  }
]);

/** The rendering that the demo starts with. */
export const DEFAULT_RENDERING = 'default';

/**
 * @param {string | null | undefined} id
 *
 * @return {RenderingOption} the option with the ID, or the default
 */
export function findRendering(id) {
  return RENDERINGS.find((option) => option.id === id)
    || RENDERINGS.find((option) => option.id === DEFAULT_RENDERING);
}
