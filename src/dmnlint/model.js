/**
 * Lookups in the DMN model.
 *
 * dmn-js runs one editor per view. Only the DRD has an element registry that
 * knows the decisions. No registry knows the rules of a decision table while
 * another view is open. These functions read the moddle tree instead. The
 * tree is the same for every view.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { DRD_VIEW_TYPE } from './names.js';

/**
 * @typedef {Object} DmnElementEntry
 * @property {Object} element   the moddle element
 * @property {Object | null} shown   the element that the DRD draws for it.
 *   This is the element itself or its closest ancestor with a shape. `null`
 *   for the definitions and for everything outside a DRG element.
 * @property {Object | null} drgElement   the closest DRG element. A decision
 *   is one. dmn-js opens views for DRG elements.
 *
 * @typedef {Map<string, DmnElementEntry>} DmnElementIndex
 *
 * @typedef {{ element: Object, id: string, name?: string, type: string }} DmnView
 */

// The DRD draws these elements. A requirement is a child of a decision in the
// model and a connection in the DRD.
const DRD_TYPES = [
  'dmn:DRGElement',
  'dmn:Artifact',
  'dmn:InformationRequirement',
  'dmn:KnowledgeRequirement',
  'dmn:AuthorityRequirement'
];

function isA(element, type) {
  return Boolean(element) && typeof element.$instanceOf === 'function' && element.$instanceOf(type);
}

/**
 * Tell whether the DRD draws a moddle element.
 *
 * @param {Object} element
 *
 * @return {boolean}
 */
export function isDrdElement(element) {
  return DRD_TYPES.some((type) => isA(element, type));
}

/**
 * Index every element of a DMN model by its id.
 *
 * @param {Object | null | undefined} definitions   the root of the moddle tree
 *
 * @return {DmnElementIndex}
 */
export function indexDmnElements(definitions) {

  /** @type {DmnElementIndex} */
  const index = new Map();

  const seen = new Set();

  const visit = (element, shown, drgElement) => {
    if (!element || typeof element !== 'object' || seen.has(element)) {
      return;
    }

    seen.add(element);

    if (isA(element, 'dmn:DRGElement')) {
      drgElement = element;
    }

    if (isDrdElement(element)) {
      shown = element;
    }

    // The first element wins. A valid model has no duplicate ids.
    if (typeof element.id === 'string' && element.id && !index.has(element.id)) {
      index.set(element.id, { element, shown, drgElement });
    }

    const descriptor = element.$descriptor;

    if (!descriptor || descriptor.isGeneric || !Array.isArray(descriptor.properties)) {
      return;
    }

    for (const property of descriptor.properties) {

      // References lead out of the containment tree.
      if (property.isAttr || property.isReference) {
        continue;
      }

      const value = element[property.name];

      for (const child of Array.isArray(value) ? value : [ value ]) {
        visit(child, shown, drgElement);
      }
    }
  };

  visit(definitions, null, null);

  return index;
}

/**
 * The element of the DRD that shows a reported element. This is where the
 * canvas marker goes.
 *
 * - An element with a shape or a connection shows itself.
 * - A part of a decision is shown at the decision. A rule of a decision table
 *   is such a part.
 * - Everything else is shown at the definitions, the root of the DRD.
 *
 * @param {DmnElementIndex} index
 * @param {Object | null | undefined} definitions
 * @param {string | null | undefined} id   the reported element
 *
 * @return {string | null} `null` for a report without an element
 */
export function shownElementId(index, definitions, id) {
  if (typeof id !== 'string' || !id) {
    return null;
  }

  const entry = index.get(id);

  if (entry && entry.shown && typeof entry.shown.id === 'string' && entry.shown.id) {
    return entry.shown.id;
  }

  return (definitions && typeof definitions.id === 'string' && definitions.id) || id;
}

/**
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
