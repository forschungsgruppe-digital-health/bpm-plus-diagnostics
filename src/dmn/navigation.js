/**
 * The way from a finding to the view of dmn-js that shows it.
 *
 * The functions read the index of the DMN model and the views of the manager.
 * They open nothing. `DmnDiagnostics#navigate` does that.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { DRD_VIEW_TYPE } from '../dmnlint/names.js';

/**
 * @typedef {import('../dmnlint/model.js').DmnElementIndex} DmnElementIndex
 *
 * @typedef {{ element: Object, id: string, name?: string, type: string }} DmnView
 *
 * @typedef {Object} DmnNavigationTarget
 * @property {DmnView} view   the view to open
 * @property {string | null} elementId   the element to select in the DRD.
 *   `null` in the other views and for the DRD as a whole.
 */

/**
 * Find the view that shows a finding.
 *
 * The element is `finding.report.id`, if a lint rule reported one. Otherwise
 * it is the element of the scope.
 *
 * - Scope `diagram`: the DRD.
 * - An element that the DRD draws: the DRD. The element gets selected.
 * - A part of a decision: the view of that decision. This is a decision table
 *   or an expression.
 * - A part of a DRG element without a view of its own: the DRD. The DRG
 *   element gets selected.
 * - Scope `application` and unknown elements: no view.
 *
 * @param {import('../core/contract.js').Finding} finding
 * @param {DmnElementIndex} index
 * @param {DmnView[]} views   `dmnModeler.getViews()`
 *
 * @return {DmnNavigationTarget | null}
 */
export function findNavigationTarget(finding, index, views) {
  const scope = finding && finding.scope;

  const list = Array.isArray(views) ? views : [];

  const drd = list.find((view) => view && view.type === DRD_VIEW_TYPE) || null;

  if (!scope || scope.type === 'application') {
    return null;
  }

  if (scope.type === 'diagram') {
    return drd ? { view: drd, elementId: null } : null;
  }

  const reported = finding.report && typeof finding.report === 'object' ? finding.report.id : null;

  const entry = (typeof reported === 'string' && index.get(reported)) || index.get(scope.elementId);

  if (!entry) {
    return null;
  }

  const { element, shown, drgElement } = entry;

  if (shown === element) {
    return drd ? { view: drd, elementId: element.id } : null;
  }

  // The definitions themselves and everything outside a DRG element.
  if (!drgElement) {
    return drd ? { view: drd, elementId: null } : null;
  }

  const own = list.find((view) => view && view.type !== DRD_VIEW_TYPE && view.element === drgElement)
    || list.find((view) => view && view.type !== DRD_VIEW_TYPE && view.id === drgElement.id);

  if (own) {
    return { view: own, elementId: null };
  }

  return drd ? { view: drd, elementId: drgElement.id } : null;
}

/**
 * Tell whether two views of dmn-js show the same element in the same editor.
 *
 * @param {DmnView | null | undefined} a
 * @param {DmnView | null | undefined} b
 *
 * @return {boolean}
 */
export function sameView(a, b) {
  return Boolean(a) && Boolean(b) && a.type === b.type && (a.element === b.element || a.id === b.id);
}
