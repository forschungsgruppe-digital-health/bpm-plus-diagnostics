/**
 * The severity icons of the findings list.
 *
 * The geometry is shared with the other displays. The class names belong to
 * the stylesheet of this module.
 */
import { createSeverityIcon as createIcon } from '../shared/severity-icon.js';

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
