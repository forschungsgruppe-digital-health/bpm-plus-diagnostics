/**
 * The icons of the host renderers.
 *
 * The geometry of the severity icons is shared with the other displays. The
 * class names belong to the stylesheet of this module.
 */
import { createSeverityIcon as createIcon, svgElement, svgIcon } from '../shared/severity-icon.js';

/**
 * Create the icon of a severity. The icon is decorative. Its meaning is always
 * given as text next to it.
 *
 * @param {Document} document
 * @param {'error' | 'warning' | 'info'} severity
 *
 * @return {SVGSVGElement}
 */
export function createSeverityIcon(document, severity) {
  return createIcon(document, severity, {
    className: `bpd-notice__icon bpd-notice__icon--${severity}`,
    shapeClass: 'bpd-notice__icon-shape',
    glyphClass: 'bpd-notice__icon-glyph'
  });
}

/**
 * Create the cross of the close button.
 *
 * @param {Document} document
 *
 * @return {SVGSVGElement}
 */
export function createCloseIcon(document) {
  const svg = svgIcon(document, 'bpd-notice__close-icon');

  svg.append(svgElement(document, [ 'path', { d: 'M6 6 18 18M18 6 6 18' } ]));

  return svg;
}
