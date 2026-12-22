// Guards for the contrast of the colour pairs (issue #16, WCAG 2.2 AA).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { checkStylesheet, findStylesheets } from '../tools/check-styles.mjs';

import {
  GRAPHIC_RATIO,
  PAIRS,
  TEXT_RATIO,
  contrastRatio,
  formatRatio,
  markdownRows,
  measure,
  parseHsl
} from '../tools/contrast.mjs';

import { ROOT, pkg } from './helpers.mjs';

const results = measure();

const guide = readFileSync(resolve(ROOT, 'docs/theming.md'), 'utf8');

describe('contrast', () => {

  it('computes the ratio of WCAG 2.2', () => {
    assert.equal(formatRatio(contrastRatio([ 0, 0, 0 ], [ 1, 1, 1 ])), '21.00:1');
    assert.equal(formatRatio(contrastRatio([ 1, 1, 1 ], [ 1, 1, 1 ])), '1.00:1');

    // #767676 on white is the well-known 4.54:1.
    assert.equal(formatRatio(contrastRatio([ 118 / 255, 118 / 255, 118 / 255 ], [ 1, 1, 1 ])), '4.54:1');
  });

  it('parses the colour notation of the theme', () => {
    assert.deepEqual(parseHsl('hsl(0, 0%, 100%)'), [ 1, 1, 1 ]);
    assert.deepEqual(parseHsl('hsl(360, 100%, 45%)').map((value) => Math.round(value * 255)), [ 230, 0, 0 ]);
    assert.deepEqual(parseHsl('hsla(0, 0%, 0%, 30%)'), [ 0, 0, 0 ]);
    assert.throws(() => parseHsl('red'), /cannot parse/);
  });

  it('rounds a ratio down', () => {
    assert.equal(formatRatio(4.499), '4.49:1');
    assert.equal(formatRatio(2.999), '2.99:1');
  });

  it('uses the thresholds of WCAG 2.2 AA', () => {
    assert.equal(TEXT_RATIO, 4.5);
    assert.equal(GRAPHIC_RATIO, 3);
  });

  it('measures every severity in every role', () => {
    for (const severity of [ 'error', 'warning', 'info' ]) {
      const uses = results.filter((result) => result.use.startsWith(severity) || result.use.endsWith(`${severity} icon`));

      assert.ok(uses.some((result) => result.use.startsWith('glyph')), `${severity}: glyph`);
      assert.ok(uses.some((result) => /icon and border/.test(result.use)), `${severity}: icon on its surface`);
      assert.ok(uses.some((result) => /: text$/.test(result.use)), `${severity}: text`);
      assert.ok(uses.some((result) => /properties panel/.test(result.use)), `${severity}: properties panel`);
      assert.ok(uses.length >= 10, severity);
    }
  });

  it('only measures tokens that the stylesheets read', () => {
    const read = new Set(
      findStylesheets().flatMap((file) => checkStylesheet(readFileSync(file, 'utf8')).uses.map((use) => use.token))
    );

    for (const { foreground, background } of PAIRS) {
      assert.ok(read.has(foreground), foreground);
      assert.ok(read.has(background), background);
    }
  });

  it('measures every colour token that the stylesheets read', () => {

    // These tokens carry no colour pair: a size, and a shadow that no state relies on.
    const unmeasured = [ '--bio-radius-sm', '--bio-radius-lg', '--bio-shadow' ];

    const read = new Set(
      findStylesheets().flatMap((file) => checkStylesheet(readFileSync(file, 'utf8')).uses.map((use) => use.token))
    );

    const measured = new Set(PAIRS.flatMap(({ foreground, background }) => [ foreground, background ]));

    assert.deepEqual([ ...read ].filter((token) => !measured.has(token)).sort(), unmeasured.sort());
  });

  for (const result of results) {
    const threshold = result.required === null ? `no threshold, ${result.kind}` : `at least ${result.required}:1`;

    it(`${result.foreground} on ${result.background}: ${formatRatio(result.ratio)} (${threshold})`, () => {
      assert.ok(result.ratio >= 1);

      if (result.required !== null) {
        assert.ok(result.ratio >= result.required, `${result.use}: ${formatRatio(result.ratio)}`);
      }
    });
  }

  it('gives every outlined icon an outline that meets 3:1', () => {
    const css = readFileSync(resolve(ROOT, 'src/findings-list/findings-list.css'), 'utf8');

    assert.match(css, /\.bpd-list__icon-shape \{\s*stroke: var\(--bio-surface, hsl\(0, 0%, 100%\)\);\s*stroke-width: 3px;/);

    const outlined = results.filter((result) => result.kind === 'outlined');

    assert.equal(outlined.length, 9);

    for (const { foreground } of outlined) {
      const outline = results.find((result) => (
        result.foreground === foreground && result.background === '--bio-surface' && result.kind === 'graphic'
      ));

      assert.ok(outline && outline.pass, foreground);
    }
  });

  // The glyph of a panel icon is a hole in the shape. So the background of the
  // panel is the colour of the glyph and the colour around the icon.
  it('measures an icon of the properties panel against the background of the panel', () => {
    const css = readFileSync(resolve(ROOT, 'src/properties-panel/properties-panel.css'), 'utf8');

    const panel = results.filter((result) => /properties panel/.test(result.use));

    assert.deepEqual(
      panel.map(({ foreground, background, kind }) => [ foreground, background, kind ]),
      [
        [ '--bio-danger-marker', '--bio-surface', 'graphic' ],
        [ '--bio-warning-marker', '--bio-surface', 'graphic' ],
        [ '--bio-info-marker', '--bio-surface', 'graphic' ]
      ]
    );

    for (const { foreground, use, pass } of panel) {
      assert.ok(css.includes(`background-color: var(${foreground}, `), foreground);
      assert.ok(pass, use);
    }

    assert.doesNotMatch(css, /--bio-text-on-primary/);
  });

  describe('docs/theming.md', () => {

    for (const group of [ 'severity', 'neutral' ]) {

      it(`records the measured numbers of the ${group} pairs`, () => {
        const rows = markdownRows(results, group);

        assert.ok(rows.length >= 15);

        for (const row of rows) {
          assert.ok(guide.includes(row), `docs/theming.md lacks or differs from:\n${row}`);
        }
      });
    }

    it('has no row that the tool does not produce', () => {
      const rows = [ ...markdownRows(results, 'severity'), ...markdownRows(results, 'neutral') ];
      const documented = guide.split('\n').filter((line) => /^\| .* \| \d+\.\d\d:1 \|/.test(line));

      assert.equal(documented.length, rows.length);
    });

    it('has no failing pair', () => {
      assert.doesNotMatch(guide, /\| FAIL \|/);
    });
  });

  describe('command line', () => {

    it('exits with 0 and is a step of npm run verify', () => {
      const result = spawnSync(process.execPath, [ resolve(ROOT, 'tools/contrast.mjs') ], { cwd: ROOT, encoding: 'utf8' });

      assert.equal(result.status, 0, result.stderr);
      assert.equal(pkg.scripts.contrast, 'node tools/contrast.mjs');
      assert.match(pkg.scripts.verify, /npm run contrast/);
    });
  });
});
