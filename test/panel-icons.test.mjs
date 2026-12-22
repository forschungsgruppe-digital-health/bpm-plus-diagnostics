// Package level checks of the stylesheet for the properties panel (issues #73
// and #85).
//
// The icons exist twice: as SVG elements for the displays of the library and as
// CSS paths for the messages of the panel. These tests compare the two. The
// browser tests in test/browser/panel-icons.test.js and in
// test/browser/panel-box.test.js cover the real panels.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ICON_SIZE, SEVERITY_ICONS } from '../src/shared/severity-icon.js';
import { PANEL_ICON_SIZE, clipPathOf, pathOf, scalePath, severityPath } from '../tools/panel-icons.mjs';

import { ROOT, STYLESHEETS, pkg } from './helpers.mjs';

const require = createRequire(import.meta.url);

const EXPORT = './properties-panel/properties-panel.css';
const STYLESHEET = 'src/properties-panel/properties-panel.css';

const css = readFileSync(resolve(ROOT, STYLESHEET), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of a rule, by its exact selector list. */
function declarationsOf(selectors) {
  const rule = [ ...css.matchAll(/([^{}]+)\{([^{}]*)\}/g) ].find(([ , list ]) => (
    list.split(',').map((selector) => selector.trim()).join() === selectors.join()
  ));

  assert.ok(rule, `no rule for ${selectors.join()}`);

  // A path holds no semicolon.
  return Object.fromEntries(rule[2].split(';').map((line) => line.trim()).filter(Boolean).map((line) => {
    const colon = line.indexOf(':');

    return [ line.slice(0, colon), line.slice(colon + 1).trim() ];
  }));
}

const SEVERITIES = Object.keys(SEVERITY_ICONS);

const messageOf = (severity) => `.bio-properties-panel-entry .bio-properties-panel-${severity}:not(:empty)`;

describe('properties panel stylesheet', () => {

  it('is exported under its own subpath and published', () => {
    assert.ok(STYLESHEETS.includes(EXPORT));
    assert.equal(pkg.exports[EXPORT], `./${STYLESHEET}`);
    assert.equal(require.resolve(`${pkg.name}/${EXPORT.slice(2)}`), resolve(ROOT, STYLESHEET));
    assert.ok(pkg.files.some((entry) => STYLESHEET.startsWith(`${entry}/`)));
    assert.ok(pkg.sideEffects.includes('*.css'));
  });

  it('is not imported by the JavaScript of the library', () => {
    for (const file of readdirSync(resolve(ROOT, 'src/properties-panel')).filter((name) => name.endsWith('.js'))) {
      const code = readFileSync(resolve(ROOT, 'src/properties-panel', file), 'utf8');

      assert.doesNotMatch(code.replace(/\/\*[\s\S]*?\*\//g, ''), /\.css['"]/, file);
    }
  });

  it('knows the three severities', () => {
    assert.deepEqual(SEVERITIES, [ 'error', 'warning', 'info' ]);
  });

  for (const severity of SEVERITIES) {

    // A change of the geometry or of the stylesheet alone fails here. Run
    // `node tools/panel-icons.mjs` and copy the declaration.
    it(`draws the geometry of severity-icon.js: ${severity}`, () => {
      const { 'clip-path': clipPath } = declarationsOf([ `${messageOf(severity)}::before` ]);

      assert.equal(`clip-path: ${clipPath};`, clipPathOf(severity));
    });
  }

  it('draws the icons at the size of the paths', () => {
    const { width, height } = declarationsOf(SEVERITIES.map((severity) => `${messageOf(severity)}::before`));

    assert.equal(width, `${PANEL_ICON_SIZE}px`);
    assert.equal(height, `${PANEL_ICON_SIZE}px`);
  });

  // Font, order and position of a message stay with the panel. The browser tests
  // check the values.
  it('sets the box and the text colour of a message and nothing else', () => {
    assert.deepEqual(Object.keys(declarationsOf(SEVERITIES.map(messageOf))).sort(), [
      'border',
      'border-inline-start-width',
      'border-radius',
      'box-sizing',
      'color',
      'margin-block',
      'overflow-wrap',
      'padding-block',
      'padding-inline'
    ]);

    for (const severity of SEVERITIES) {
      assert.deepEqual(Object.keys(declarationsOf([ messageOf(severity) ])).sort(), [ 'background-color', 'border-color' ]);
    }
  });

  it('names no left and no right side, besides the fallback of the float', () => {
    assert.equal(css.match(/float: left;\s+float: inline-start;/g).length, 1);
    assert.doesNotMatch(css.replace('float: left;', ''), /\b(left|right)\b/);
  });

  it('hides the icon that the panel draws, for every severity', () => {
    assert.deepEqual(
      declarationsOf(SEVERITIES.map((severity) => (
        `.bio-properties-panel-entry .bio-properties-panel-${severity} .bio-properties-panel-diagnostic-icon`
      ))),
      { display: 'none' }
    );
  });

  // A policy without `img-src data:` blocks an image from a data URI. A path
  // is no image.
  it('loads nothing: no url, no image, no mask and no font', () => {
    assert.doesNotMatch(css, /url\(|image|mask|@import|@font-face|data:/i);
  });

  it('has no motion and no text', () => {
    assert.doesNotMatch(css, /\b(animation|transition)\b|@keyframes/);
    assert.deepEqual([ ...css.matchAll(/content:\s*([^;]+);/g) ].map(([ , value ]) => value), [ '""' ]);
  });

  it('keeps the icons visible in forced colours', () => {
    assert.match(css, /@media \(forced-colors: active\) \{[^@]*background-color: CanvasText;/);
  });
});

describe('tools/panel-icons.mjs', () => {

  it('turns the elements of the icons into outlines', () => {
    assert.equal(pathOf([ 'path', { d: 'M1 2z' } ]), 'M1 2z');
    assert.equal(pathOf([ 'circle', { cx: 12, cy: 12, r: 10 } ]), 'M2 12A10 10 0 1 1 22 12A10 10 0 1 1 2 12z');
    assert.equal(pathOf([ 'rect', { x: 1, y: 2, width: 3, height: 4 } ]), 'M1 2H4V6H1V2z');
    assert.equal(
      pathOf([ 'rect', { x: 1, y: 2, width: 3, height: 4, rx: 1 } ]),
      'M2 2H3A1 1 0 0 1 4 3V5A1 1 0 0 1 3 6H2A1 1 0 0 1 1 5V3A1 1 0 0 1 2 2z'
    );
    assert.throws(() => pathOf([ 'ellipse', {} ]), /no outline for <ellipse>/);
  });

  it('scales the lengths of a path, not the flags of an arc', () => {
    assert.equal(scalePath('M12 2.5 22.5 21h-21z', 2), 'M24 5 45 42h-42z');
    assert.equal(scalePath('A10 10 45 1 0 22 12', 0.5), 'A5 5 45 1 0 11 6');
    assert.equal(scalePath('M1-.5', 2), 'M2 -1');
  });

  it('joins shape and glyph in one path, so that the glyph is a hole', () => {
    for (const severity of SEVERITIES) {
      const { shape, glyph } = SEVERITY_ICONS[severity];

      assert.equal(severityPath(severity, ICON_SIZE).match(/M/g).length, [ shape, ...glyph ].length, severity);
      assert.match(clipPathOf(severity), /^clip-path: path\(evenodd, "M/);
    }
  });

  it('prints the declarations', () => {
    const result = spawnSync(process.execPath, [ resolve(ROOT, 'tools/panel-icons.mjs') ], { encoding: 'utf8' });

    assert.equal(result.status, 0, result.stderr);

    for (const severity of SEVERITIES) {
      assert.ok(result.stdout.includes(clipPathOf(severity)), severity);
    }
  });
});
