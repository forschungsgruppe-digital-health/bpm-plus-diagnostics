/**
 * The user-facing texts of the import source.
 *
 * Every text passes through the diagram-js `translate` service. English is
 * the default. The English text is the key of a translation.
 *
 * This file imports nothing.
 */

/**
 * Every template of the import source. A translation needs these keys.
 *
 * `FINISHED_ONE` and `FINISHED_MANY` are the two forms of one count. Both get
 * the replacement `count`.
 */
export const IMPORT_TEXTS = Object.freeze({
  FAILED: 'Import failed',
  FAILED_WITH_MESSAGE: 'Import failed: {message}',
  UNKNOWN_WARNING: 'Unknown import warning',
  FINISHED_CLEAN: 'Import finished without warnings',
  FINISHED_ONE: 'Import finished with {count} warning',
  FINISHED_MANY: 'Import finished with {count} warnings',
  ELEMENT_DETAIL: 'element: {id}'
});
