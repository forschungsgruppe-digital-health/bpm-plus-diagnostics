/**
 * The check of an action.
 *
 * A finding, and the import toast, offer at most one action. The displays that
 * draw the button themselves ask the same question: can this value be shown?
 * The contract rejects a malformed action. A host can pass findings that never
 * went through the contract.
 *
 * Internal. `src/shared` belongs to the displays. This file imports nothing.
 */

/**
 * @typedef {Object} Action
 * @property {string} label   translated by the one who offers the action
 * @property {(...args: any[]) => void} onClick
 */

/**
 * Tell whether a value can be shown as an action.
 *
 * @param {unknown} action
 *
 * @return {action is Action}
 */
export function isAction(action) {
  return Boolean(action) &&
    typeof action.label === 'string' &&
    action.label.trim() !== '' &&
    typeof action.onClick === 'function';
}
