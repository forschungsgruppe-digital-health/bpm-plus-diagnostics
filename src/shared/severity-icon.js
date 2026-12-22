/**
 * The severity icons of every display.
 *
 * Each icon is a filled shape with a light glyph. Shape and glyph tell the
 * severities apart, so colour is never the only signal (WCAG 1.4.1).
 *
 * | Severity | Shape    | Glyph |
 * |----------|----------|-------|
 * | error    | circle   | cross |
 * | warning  | triangle | `!`   |
 * | info     | circle   | `i`   |
 *
 * The icons are built with DOM calls. No markup string is parsed.
 *
 * `src/properties-panel/properties-panel.css` draws the same icons as CSS
 * paths. `tools/panel-icons.mjs` derives these paths from `SEVERITY_ICONS`.
 * A test compares both, so change them together.
 *
 * Internal. `src/shared` belongs to the displays. No subpath export names it.
 * This file imports nothing.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const CIRCLE = [ 'circle', { cx: 12, cy: 12, r: 10 } ];

// One outline with rounded ends. The arms are wide enough for the smallest
// icon, the one of 14 pixels in the findings list.
const CROSS = 'M12 10 15 7A1.42 1.42 0 0 1 17 9L14 12 17 15A1.42 1.42 0 0 1 15 17' +
  'L12 14 9 17A1.42 1.42 0 0 1 7 15L10 12 7 9A1.42 1.42 0 0 1 9 7z';

/** The side of the square that the icons are drawn in. */
export const ICON_SIZE = 24;

/**
 * The geometry of the icons. Every glyph is a filled shape and needs no stroke.
 *
 * @type {Readonly<Record<string, { shape: Array, glyph: Array[] }>>}
 */
export const SEVERITY_ICONS = Object.freeze({
  error: {
    shape: CIRCLE,
    glyph: [
      [ 'path', { d: CROSS } ]
    ]
  },
  warning: {
    shape: [ 'path', { d: 'M12 2.5 22.5 21h-21z' } ],
    glyph: [
      [ 'rect', { x: 10.9, y: 9, width: 2.2, height: 6, rx: 1 } ],
      [ 'circle', { cx: 12, cy: 17.6, r: 1.3 } ]
    ]
  },
  info: {
    shape: CIRCLE,
    glyph: [
      [ 'circle', { cx: 12, cy: 7.25, r: 1.5 } ],
      [ 'rect', { x: 10.75, y: 10, width: 2.5, height: 8, rx: 1 } ]
    ]
  }
});

/**
 * Create one SVG element.
 *
 * @param {Document} document
 * @param {[ string, Record<string, string | number> ]} definition   the tag name and the attributes
 * @param {string} [className]
 *
 * @return {SVGElement}
 */
export function svgElement(document, [ name, attributes ], className) {
  const node = document.createElementNS(SVG_NS, name);

  for (const [ key, value ] of Object.entries(attributes)) {
    node.setAttribute(key, String(value));
  }

  if (className) {
    node.setAttribute('class', className);
  }

  return node;
}

/**
 * Create the root of a decorative icon. Its meaning is always given as text
 * next to it.
 *
 * @param {Document} document
 * @param {string} className
 *
 * @return {SVGSVGElement}
 */
export function svgIcon(document, className) {
  const svg = svgElement(document, [ 'svg', { viewBox: `0 0 ${ICON_SIZE} ${ICON_SIZE}`, focusable: 'false' } ], className);

  svg.setAttribute('aria-hidden', 'true');

  return svg;
}

/**
 * Create the icon of a severity. An unknown severity gets the icon of `info`.
 *
 * The class names belong to the stylesheet of the display.
 *
 * @param {Document} document
 * @param {import('../core/severity.js').Severity} severity
 * @param {{ className: string, shapeClass: string, glyphClass: string }} classes
 *
 * @return {SVGSVGElement}
 */
export function createSeverityIcon(document, severity, { className, shapeClass, glyphClass }) {
  const icon = SEVERITY_ICONS[severity] || SEVERITY_ICONS.info;

  const svg = svgIcon(document, className);

  svg.append(svgElement(document, icon.shape, shapeClass));

  for (const part of icon.glyph) {
    svg.append(svgElement(document, part, glyphClass));
  }

  return svg;
}
