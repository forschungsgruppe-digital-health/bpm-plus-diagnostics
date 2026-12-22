/**
 * Collapsing a findings list: the options and the message to the host.
 *
 * `collapsible` and `collapsed` have three origins: the call that creates the
 * list, the configuration of the editor and the default. The first one that
 * has a value wins.
 *
 * This file imports nothing.
 */

/**
 * @typedef {Object} CollapseOptions
 * @property {boolean} [collapsible]   the user can collapse the list. Default `false`.
 * @property {boolean} [collapsed]   the state at the start. Default `false`. It
 *   has no effect without `collapsible`.
 */

/**
 * The key of the list options. They live under `config.bpmPlusDiagnostics.findingsList`.
 */
export const FINDINGS_LIST_CONFIG_KEY = 'findingsList';

/**
 * Read the two options. `undefined` and `null` stand for a missing value.
 *
 * @param {CollapseOptions | null} [options]
 * @param {string} [path]   the place of the options, for the message of an error
 *
 * @return {CollapseOptions}
 *
 * @throws {TypeError} if a value is not a boolean
 */
export function readCollapseOptions(options, path) {
  const { collapsible, collapsed } = options || {};

  return {
    collapsible: readBoolean(collapsible, 'collapsible', path),
    collapsed: readBoolean(collapsed, 'collapsed', path)
  };
}

/**
 * Combine the options of a call with the configuration and with the defaults.
 *
 * @param {CollapseOptions | null} [options]   the options of the call
 * @param {CollapseOptions} [configured]   the configuration, from {@link readCollapseOptions}
 *
 * @return {Required<CollapseOptions>}
 *
 * @throws {TypeError} if a value of the call is not a boolean
 */
export function resolveCollapseOptions(options, configured = {}) {
  const own = readCollapseOptions(options);

  return {
    collapsible: own.collapsible ?? configured.collapsible ?? false,
    collapsed: own.collapsed ?? configured.collapsed ?? false
  };
}

/**
 * Tell the host about the new state. Then let the canvas read its size again.
 *
 * The order matters. A host changes its layout in the callback, and only then
 * has the canvas its new size. The canvas follows even if the callback throws.
 *
 * @param {{ collapsed: boolean }} state
 * @param {unknown} onToggle   the callback of the host
 * @param {() => any} getCanvas   called after the host. It returns nothing if
 *   there is no canvas any more.
 */
export function announceToggle(state, onToggle, getCanvas) {
  try {
    if (typeof onToggle === 'function') {
      onToggle(state);
    }
  } finally {
    const canvas = getCanvas();

    // table-js has no canvas.
    if (canvas && typeof canvas.resized === 'function') {
      canvas.resized();
    }
  }
}

function readBoolean(value, name, path) {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  throw new TypeError(`"${path ? `${path}.` : ''}${name}" must be a boolean.`);
}
