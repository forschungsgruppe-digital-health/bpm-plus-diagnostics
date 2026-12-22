/**
 * The user-facing texts of the properties panel adapter.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. The English text is the key of a translation.
 *
 * This file imports nothing.
 */

/**
 * Every template of the panel adapter. A translation needs these keys.
 */
export const PANEL_TEXTS = Object.freeze({
  CHECKED_AT: '{message} (checked at {time})',
  NO_MESSAGE: 'Issue without a message',

  // Two messages that share one entry (the precedence `merge`).
  MERGED: '{first} · {second}'
});
