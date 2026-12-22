#!/usr/bin/env node
//
// Print the CSS paths of the severity icons in the properties panel.
//
// `src/properties-panel/properties-panel.css` draws the icons with
// `clip-path: path()`. The geometry belongs to `src/shared/severity-icon.js`.
// This tool derives the paths from it. `test/panel-icons.test.mjs` compares
// them with the stylesheet.
//
// Usage: node tools/panel-icons.mjs
// Copy the printed declarations into the stylesheet after a change of an icon.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ICON_SIZE, SEVERITY_ICONS } from '../src/shared/severity-icon.js';

/** The width and the height of an icon in the panel, in CSS pixels. */
export const PANEL_ICON_SIZE = 16;

// The numbers of an arc that are no length: the rotation and the two flags.
const ARC_ARGUMENTS = 7;
const ARC_UNSCALED = [ 2, 3, 4 ];

/**
 * The icon of a severity as one path. The glyph is a hole in the shape, so the
 * path needs the fill rule `evenodd`.
 *
 * @param {string} severity
 * @param {number} [size]   the width and the height of the icon
 *
 * @return {string}
 */
export function severityPath(severity, size = PANEL_ICON_SIZE) {
  const { shape, glyph } = SEVERITY_ICONS[severity];

  return [ shape, ...glyph ].map((part) => scalePath(pathOf(part), size / ICON_SIZE)).join('');
}

/**
 * The declaration that the stylesheet needs for a severity.
 *
 * @param {string} severity
 *
 * @return {string}
 */
export function clipPathOf(severity) {
  return `clip-path: path(evenodd, "${severityPath(severity)}");`;
}

/**
 * The outline of an SVG element as path data.
 *
 * @param {[ string, Record<string, any> ]} definition   the tag name and the attributes
 *
 * @return {string}
 */
export function pathOf([ name, attributes ]) {
  if (name === 'path') {
    return attributes.d;
  }

  if (name === 'circle') {
    const { cx, cy, r } = attributes;

    return `M${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}z`;
  }

  if (name === 'rect') {
    const { x, y, width, height, rx = 0 } = attributes;
    const right = x + width;
    const bottom = y + height;
    const corner = (toX, toY) => (rx ? `A${rx} ${rx} 0 0 1 ${toX} ${toY}` : '');

    return `M${x + rx} ${y}H${right - rx}${corner(right, y + rx)}V${bottom - rx}${corner(right - rx, bottom)}` +
      `H${x + rx}${corner(x, bottom - rx)}V${y + rx}${corner(x + rx, y)}z`;
  }

  throw new Error(`no outline for <${name}>`);
}

/**
 * Scale path data. The result has two decimals.
 *
 * @param {string} data
 * @param {number} factor
 *
 * @return {string}
 */
export function scalePath(data, factor) {
  return data.replace(/([a-z])([^a-z]*)/gi, (_, command, numbers) => {
    const isArc = command.toLowerCase() === 'a';

    return command + (numbers.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map((number, index) => (
      isArc && ARC_UNSCALED.includes(index % ARC_ARGUMENTS)
        ? number
        : Number((Number(number) * factor).toFixed(2))
    )).join(' ');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  for (const severity of Object.keys(SEVERITY_ICONS)) {
    console.log(`${severity}\n  ${clipPathOf(severity)}\n`);
  }
}
