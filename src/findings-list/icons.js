/**
 * The icons of the findings list.
 *
 * The geometry of a severity icon is shared with the other displays. The class
 * names belong to the stylesheet of this module.
 */
import { createSeverityIcon as createIcon } from '../shared/severity-icon.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/**
 * Create the icon of a severity. The icon is decorative. Its meaning is always
 * given as text next to it.
 *
 * @param {Document} document
 * @param {import('../core/severity.js').Severity} severity
 *
 * @return {SVGSVGElement}
 */
export function createSeverityIcon(document, severity) {
  return createIcon(document, severity, {
    className: `bpd-list__icon bpd-list__icon--${severity}`,
    shapeClass: 'bpd-list__icon-shape',
    glyphClass: 'bpd-list__icon-glyph'
  });
}

/**
 * Create the arrow of the button that collapses the list. It is decorative.
 * `aria-expanded` of the button carries the state.
 *
 * @param {Document} document
 *
 * @return {SVGSVGElement}
 */
export function createToggleIcon(document) {
  const icon = document.createElementNS(SVG_NAMESPACE, 'svg');
  const path = document.createElementNS(SVG_NAMESPACE, 'path');

  icon.setAttribute('class', 'bpd-list__toggle-icon');
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');

  path.setAttribute('d', 'M4 6l4 4 4-4');

  icon.append(path);

  return icon;
}
