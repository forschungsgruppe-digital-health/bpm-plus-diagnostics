#!/usr/bin/env node
//
// Measure the contrast of the colour pairs that the stylesheets combine.
//
// The colours are the values of the installed `@bpmn-io/theme`. They are the
// fallbacks of the stylesheets, so they are what a host without a theme gets.
// A host theme that overrides tokens has to measure its own values.
//
// Usage: node tools/contrast.mjs [--markdown]
// The exit code is the decision. 1 means that a pair misses its WCAG 2.2 AA
// threshold.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { loadTheme } from './check-styles.mjs';

// WCAG 2.2 AA: 1.4.3 for text, 1.4.11 for graphics and control boundaries.
export const TEXT_RATIO = 4.5;
export const GRAPHIC_RATIO = 3;

const SEVERITY_TOKENS = Object.freeze({
  error: {
    marker: '--bio-danger-marker', surface: '--bio-danger-surface-subtle', line: '--bio-danger', box: '--bio-danger'
  },
  warning: {
    marker: '--bio-warning-marker', surface: '--bio-warning-surface', line: '--bio-warning', box: '--bio-warning-marker'
  },
  info: {
    marker: '--bio-info-marker', surface: '--bio-info-surface', line: '--bio-info', box: '--bio-info'
  }
});

// Surfaces below a severity icon, besides the surface of its own severity.
const ICON_SURFACES = Object.freeze([
  [ '--bio-surface', 'graphic', 'marker outline on the canvas, list row, list icon outline, toast, counter without colour' ],
  [ '--bio-surface-subtle', 'graphic', 'hovered list row' ],
  [ '--bio-surface-medium', 'outlined', 'hovered severity filter' ],
  [ '--bio-surface-strong', 'outlined', 'pressed severity filter' ],
  [ '--bio-primary-surface', 'outlined', 'list row of the selected element' ]
]);

/**
 * @typedef {Object} Pair
 * @property {string} group   `severity` or `neutral`
 * @property {string} foreground   a theme token
 * @property {string} background   a theme token
 * @property {'text' | 'graphic' | 'outlined' | 'decorative'} kind
 *   `outlined`: the icon has an outline in `--bio-surface`. The outline is the
 *   adjacent colour, so the pair itself has no threshold.
 * @property {string} use   where the stylesheets combine the two
 */

/**
 * Every pair that the stylesheets combine.
 *
 * @type {ReadonlyArray<Readonly<Pair>>}
 */
export const PAIRS = Object.freeze([
  ...Object.entries(SEVERITY_TOKENS).flatMap(([ severity, tokens ]) => [
    pair('severity', '--bio-text-on-primary', tokens.marker, 'graphic', `glyph on the ${severity} icon`),
    ...ICON_SURFACES.map(([ surface, kind, use ]) => (
      pair('severity', tokens.marker, surface, kind, `${severity} icon: ${use}`)
    )),
    pair('severity', tokens.marker, tokens.surface, 'graphic', `${severity} icon and border: banner, counter`),
    pair('severity', '--bio-text', tokens.surface, 'text', `${severity} banner and counter: text`),
    pair('severity', '--bio-text-subtle', tokens.surface, 'text', `${severity} banner: detail and close button`),
    pair('severity', tokens.line, tokens.surface, 'decorative', `${severity} banner: bottom line`),
    ...panelBox(severity, tokens)
  ]),
  pair('neutral', '--bio-text', '--bio-surface', 'text', 'text of the list, the counter and the notices'),
  pair('neutral', '--bio-text', '--bio-surface-overlay', 'text', 'text of the marker list and the toast'),
  pair('neutral', '--bio-text', '--bio-surface-subtle', 'text', 'list header, hovered row, hovered action button'),
  pair('neutral', '--bio-text', '--bio-surface-medium', 'text', 'hovered severity filter'),
  pair('neutral', '--bio-text', '--bio-surface-strong', 'text', 'pressed severity filter'),
  pair('neutral', '--bio-text', '--bio-primary-surface', 'text', 'list row of the selected element'),
  pair('neutral', '--bio-text-subtle', '--bio-surface', 'text', 'source, detail and check time'),
  pair('neutral', '--bio-text-subtle', '--bio-surface-overlay', 'text', 'detail in the marker list and the toast'),
  pair('neutral', '--bio-text-subtle', '--bio-surface-subtle', 'text', 'status of the list, hovered row'),
  pair('neutral', '--bio-text-subtle', '--bio-primary-surface', 'text', 'source and detail in the selected row'),
  pair('neutral', '--bio-text-subtle', '--bio-surface', 'graphic', 'border of the counter and of the action button'),
  pair('neutral', '--bio-text', '--bio-surface-strong', 'graphic', 'border of the pressed severity filter'),
  pair('neutral', '--bio-primary', '--bio-primary-surface', 'graphic', 'bar of the selected row'),
  pair('neutral', '--bio-focus', '--bio-surface', 'graphic', 'focus outline'),
  pair('neutral', '--bio-focus', '--bio-surface-subtle', 'graphic', 'focus outline in the list header'),
  pair('neutral', '--bio-text-on-primary', '--bio-primary', 'text', 'hovered action in the properties panel'),
  pair('neutral', '--bio-border', '--bio-surface', 'decorative', 'border of the idle filter, the toast and the marker list'),
  pair('neutral', '--bio-border-input', '--bio-surface', 'decorative', 'border of the source filter'),
  pair('neutral', '--bio-border-subtle', '--bio-surface', 'decorative', 'row lines of the list')
]);

// The box of a message in the properties panel. The panel around the box has the
// colour `--bio-surface`. The glyph of the icon is a hole, so it shows the
// background of the box. The panel draws the border and the focus outline of the
// action.
function panelBox(severity, tokens) {
  const use = (part) => `${severity} box in the properties panel: ${part}`;

  return [
    pair('severity', tokens.box, '--bio-surface', 'graphic', use('border next to the panel')),
    pair('severity', tokens.box, tokens.surface, 'graphic', use('border next to the background')),
    pair('severity', tokens.marker, '--bio-surface', 'graphic', use('icon next to the panel')),
    pair('severity', tokens.marker, tokens.surface, 'graphic', use('icon and its glyph')),
    pair('severity', '--bio-text', tokens.surface, 'text', use('text')),
    pair('severity', '--bio-primary-hover', tokens.surface, 'text', use('text of the action')),
    pair('severity', '--bio-primary', tokens.surface, 'graphic', use('border of the action')),
    pair('severity', '--bio-focus', tokens.surface, 'graphic', use('focus outline of the action'))
  ];
}

function pair(group, foreground, background, kind, use) {
  return Object.freeze({ group, foreground, background, kind, use });
}

/**
 * Parse `hsl(h, s%, l%)` or `hsla(h, s%, l%, a)` to sRGB.
 *
 * @param {string} value
 *
 * @return {[ number, number, number ]} channels from 0 to 1
 */
export function parseHsl(value) {
  const match = /^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*[\d.]+%?\s*)?\)$/.exec(value.trim());

  if (!match) {
    throw new Error(`cannot parse the colour "${value}"`);
  }

  const hue = (Number(match[1]) % 360) / 360;
  const saturation = Number(match[2]) / 100;
  const lightness = Number(match[3]) / 100;

  if (saturation === 0) {
    return [ lightness, lightness, lightness ];
  }

  const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;

  const channel = (t) => {
    t = (t + 1) % 1;

    if (t < 1 / 6) {
      return p + (q - p) * 6 * t;
    }

    if (t < 1 / 2) {
      return q;
    }

    if (t < 2 / 3) {
      return p + (q - p) * (2 / 3 - t) * 6;
    }

    return p;
  };

  // A browser stores a colour with 8 bits per channel.
  return [ hue + 1 / 3, hue, hue - 1 / 3 ].map((t) => Math.round(channel(t) * 255) / 255);
}

/**
 * The relative luminance of WCAG 2.2.
 *
 * @param {[ number, number, number ]} rgb
 *
 * @return {number}
 */
export function luminance(rgb) {
  const [ r, g, b ] = rgb.map((value) => (
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  ));

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * The contrast ratio of WCAG 2.2.
 *
 * @param {[ number, number, number ]} a
 * @param {[ number, number, number ]} b
 *
 * @return {number}
 */
export function contrastRatio(a, b) {
  const [ lighter, darker ] = [ luminance(a), luminance(b) ].sort((x, y) => y - x);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Resolve a token to its colour value. An alias such as `var(--bio-danger)`
 * is followed.
 *
 * @param {Map<string, string>} tokens
 * @param {string} token
 *
 * @return {string}
 */
export function resolveToken(tokens, token) {
  const seen = new Set();

  let value = tokens.get(token);

  while (value !== undefined) {
    const alias = /^var\((--[\w-]+)\)$/.exec(value);

    if (!alias) {
      return value;
    }

    if (seen.has(alias[1])) {
      break;
    }

    seen.add(alias[1]);
    value = tokens.get(alias[1]);
  }

  throw new Error(`cannot resolve the token "${token}"`);
}

/**
 * Measure every pair.
 *
 * @param {Map<string, string>} [tokens]   the theme tokens
 *
 * @return {Array<Pair & { ratio: number, required: number | null, pass: boolean }>}
 */
export function measure(tokens = loadTheme().tokens) {
  return PAIRS.map((entry) => {
    const ratio = contrastRatio(
      parseHsl(resolveToken(tokens, entry.foreground)),
      parseHsl(resolveToken(tokens, entry.background))
    );

    const required = entry.kind === 'text' ? TEXT_RATIO : entry.kind === 'graphic' ? GRAPHIC_RATIO : null;

    return { ...entry, ratio, required, pass: required === null || ratio >= required };
  });
}

/**
 * Format a ratio like the documentation does. It rounds down, so a number
 * never looks better than it is.
 *
 * @param {number} ratio
 *
 * @return {string}
 */
export function formatRatio(ratio) {
  return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
}

/**
 * The table rows of `docs/theming.md`.
 *
 * @param {ReturnType<typeof measure>} results
 * @param {string} group
 *
 * @return {string[]}
 */
export function markdownRows(results, group) {
  return results.filter((result) => result.group === group).map((result) => {
    const required = result.required === null ? `none (${result.kind})` : `${result.required}:1`;

    return `| ${result.use} | \`${result.foreground}\` | \`${result.background}\` | ${formatRatio(result.ratio)} | ${required} | ${result.pass ? (result.required === null ? 'n/a' : 'pass') : 'FAIL'} |`;
  });
}

function main(argv) {
  const theme = loadTheme();
  const results = measure(theme.tokens);

  if (argv.includes('--markdown')) {
    for (const group of [ 'severity', 'neutral' ]) {
      console.log(`\n${group}\n`);
      console.log('| Use | Foreground | Background | Ratio | Required | Result |');
      console.log('|---|---|---|---|---|---|');
      markdownRows(results, group).forEach((row) => console.log(row));
    }
  } else {
    for (const result of results) {
      const required = result.required === null ? result.kind : `>= ${result.required}`;

      console.log(
        `${result.pass ? 'ok  ' : 'FAIL'} ${formatRatio(result.ratio).padStart(8)}  ${required.padEnd(10)}  ` +
        `${result.foreground} on ${result.background}  (${result.use})`
      );
    }
  }

  const failed = results.filter((result) => !result.pass);

  if (failed.length) {
    console.error(`\n${failed.length} pair(s) miss WCAG 2.2 AA with @bpmn-io/theme ${theme.version}`);

    return 1;
  }

  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv);
}
