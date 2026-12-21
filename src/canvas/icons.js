/**
 * The severity icons of the canvas markers.
 *
 * Each icon is a filled shape with a light glyph. Shape and glyph tell the
 * severities apart, so colour is never the only signal (WCAG 1.4.1).
 *
 * | Severity | Shape    | Glyph |
 * |----------|----------|-------|
 * | error    | circle   | `!`   |
 * | warning  | triangle | `!`   |
 * | info     | circle   | `i`   |
 *
 * The icons are built with DOM calls. No markup string is parsed.
 * This file imports no bpmn.io package.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const CIRCLE = [ 'circle', { cx: 12, cy: 12, r: 10 } ];

const EXCLAMATION = [
  [ 'rect', { x: 10.75, y: 6, width: 2.5, height: 7.5, rx: 1 } ],
  [ 'circle', { cx: 12, cy: 16.75, r: 1.5 } ]
];

/**
 * @type {Readonly<Record<string, { shape: Array, glyph: Array[] }>>}
 */
const ICONS = Object.freeze({
  error: {
    shape: CIRCLE,
    glyph: EXCLAMATION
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

function svgElement(document, [ name, attributes ], className) {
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
 * Create the icon of a severity. The icon is decorative. Its meaning is always
 * given as text next to it.
 *
 * @param {Document} document
 * @param {import('../core/severity.js').Severity} severity
 *
 * @return {SVGSVGElement}
 */
export function createSeverityIcon(document, severity) {
  const icon = ICONS[severity];

  const svg = svgElement(
    document,
    [ 'svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' } ],
    `bpd-icon bpd-icon--${severity}`
  );

  svg.append(svgElement(document, icon.shape, 'bpd-icon__shape'));

  for (const part of icon.glyph) {
    svg.append(svgElement(document, part, 'bpd-icon__glyph'));
  }

  return svg;
}
