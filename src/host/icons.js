/**
 * The icons of the host renderers.
 *
 * Each severity icon is a filled shape with a light glyph. Shape and glyph
 * tell the severities apart, so colour is never the only signal (WCAG 1.4.1).
 *
 * | Severity | Shape    | Glyph |
 * |----------|----------|-------|
 * | error    | circle   | `!`   |
 * | warning  | triangle | `!`   |
 * | info     | circle   | `i`   |
 *
 * The icons are built with DOM calls. No markup string is parsed.
 * This file imports nothing.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const CIRCLE = [ 'circle', { cx: 12, cy: 12, r: 10 } ];

const ICONS = Object.freeze({
  error: {
    shape: CIRCLE,
    glyph: [
      [ 'rect', { x: 10.75, y: 6, width: 2.5, height: 7.5, rx: 1 } ],
      [ 'circle', { cx: 12, cy: 16.75, r: 1.5 } ]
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

function svgRoot(document, className) {
  const svg = svgElement(document, [ 'svg', { viewBox: '0 0 24 24', focusable: 'false' } ], className);

  // The icon is decoration. The text next to it carries the meaning.
  svg.setAttribute('aria-hidden', 'true');

  return svg;
}

/**
 * Create the icon of a severity.
 *
 * @param {Document} document
 * @param {'error' | 'warning' | 'info'} severity
 *
 * @return {SVGSVGElement}
 */
export function createSeverityIcon(document, severity) {
  const icon = ICONS[severity] || ICONS.info;

  const svg = svgRoot(document, `bpd-notice__icon bpd-notice__icon--${severity}`);

  svg.appendChild(svgElement(document, icon.shape, 'bpd-notice__icon-shape'));

  for (const part of icon.glyph) {
    svg.appendChild(svgElement(document, part, 'bpd-notice__icon-glyph'));
  }

  return svg;
}

/**
 * Create the cross of the close button.
 *
 * @param {Document} document
 *
 * @return {SVGSVGElement}
 */
export function createCloseIcon(document) {
  const svg = svgRoot(document, 'bpd-notice__close-icon');

  svg.appendChild(svgElement(document, [ 'path', { d: 'M6 6 18 18M18 6 6 18' } ]));

  return svg;
}
