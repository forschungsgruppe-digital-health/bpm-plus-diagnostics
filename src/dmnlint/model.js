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
