// Package level checks of the `./canvas` export (issues #11 and #12).
//
// They cover the stylesheet conventions (K1, K8), the import rules (K4, K9)
// and the type declarations.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, STYLESHEETS, pkg } from './helpers.mjs';

const require = createRequire(import.meta.url);

const STYLESHEET = 'src/canvas/canvas.css';

// The values of @bpmn-io/theme 0.3.0 (`assets/theme.css`), for the tokens
// that the stylesheet reads.
const THEME = {
  '--bio-danger': 'hsl(360, 100%, 45%)',
  '--bio-danger-marker': 'var(--bio-danger)',
  '--bio-danger-surface-subtle': 'hsl(360, 100%, 97%)',
  '--bio-warning-surface': 'hsl(38, 100%, 96%)',
  '--bio-info-surface': 'hsl(205, 100%, 95%)',
  '--bio-warning-marker': 'hsl(28, 100%, 45%)',
  '--bio-info': 'hsl(205, 100%, 40%)',
  '--bio-info-marker': 'var(--bio-info)',
  '--bio-surface': 'hsl(0, 0%, 100%)',
  '--bio-surface-overlay': 'hsl(0, 0%, 100%)',
  '--bio-text': 'hsl(225, 10%, 15%)',
  '--bio-text-subtle': 'hsl(225, 10%, 35%)',
  '--bio-text-on-primary': 'hsl(0, 0%, 100%)',
  '--bio-border': 'hsl(225, 10%, 75%)',
  '--bio-focus': 'hsl(205, 100%, 40%)',
  '--bio-shadow': 'hsla(0, 0%, 0%, 30%)',
  '--bio-radius-lg': '4px'
};

const css = readFileSync(resolve(ROOT, STYLESHEET), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * Find every `var(...)` of a text, nested ones included.
 *
 * @return {Array<{ token: string, fallback: string | null, start: number, end: number }>}
 */
function findVars(text) {
  const found = [];

  for (let start = text.indexOf('var('); start !== -1; start = text.indexOf('var(', start + 1)) {
    let depth = 0;
    let end = start + 3;

    do {
      depth += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0;
      end++;
    } while (depth > 0);

    const inner = text.slice(start + 4, end - 1);
    const comma = inner.indexOf(',');

    found.push({
      token: (comma === -1 ? inner : inner.slice(0, comma)).trim(),
      fallback: comma === -1 ? null : inner.slice(comma + 1).trim(),
      start,
      end
    });
  }

  return found;
}

function withoutVars(text) {
  let result = '';
  let position = 0;

  for (const { start, end } of findVars(text)) {
    if (start < position) {
      continue;
    }

    result += text.slice(position, start) + 'VAR';
    position = end;
  }

  return result + text.slice(position);
}

// The code of a source file, without its comments.
function codeOf(file) {
  return readFileSync(resolve(ROOT, 'src/canvas', file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

const rules = [ ...css.matchAll(/([^{}]+)\{([^{}]*)\}/g) ].map(([ , selector, body ]) => ({
  selectors: selector.split(',').map((part) => part.trim()),
  body
}));

describe('canvas stylesheet', () => {

  it('is exported and published', () => {
    assert.ok(STYLESHEETS.includes('./canvas/canvas.css'));
    assert.equal(pkg.exports['./canvas/canvas.css'], `./${STYLESHEET}`);
    assert.ok(existsSync(resolve(ROOT, STYLESHEET)));
    assert.ok(pkg.files.some((entry) => STYLESHEET.startsWith(`${entry}/`)));
    assert.ok(pkg.sideEffects.includes('*.css'));
  });

  it('resolves through the package name', () => {
    assert.equal(
      require.resolve(`${pkg.name}/canvas/canvas.css`),
      resolve(ROOT, STYLESHEET)
    );
  });

  it('is not imported by the JavaScript of the library', () => {
    for (const file of readdirSync(resolve(ROOT, 'src/canvas')).filter((name) => name.endsWith('.js'))) {
      assert.doesNotMatch(codeOf(file), /\.css['"]/, file);
    }
  });

  it('has rules', () => {
    assert.ok(rules.length > 15);
  });

  it('uses the prefix bpd- for every class', () => {
    const classes = new Set([ ...css.replace(/\{[^{}]*\}/g, '{}').matchAll(/\.([A-Za-z_][\w-]*)/g) ].map((match) => match[1]));

    // Classes of the canvas that an open list needs for the stacking order. They are
    // only used together with a class of this library.
    for (const name of [
      'djs-overlay',
      'djs-overlay-container',
      'djs-container',
      'djs-context-pad',
      'djs-direct-editing-parent'
    ]) {
      assert.ok(classes.delete(name), name);
    }

    assert.ok(classes.size > 10);
    assert.deepEqual([ ...classes ].filter((name) => !name.startsWith('bpd-')), []);
  });

  it('has no global selector', () => {
    for (const { selectors } of rules) {
      for (const selector of selectors) {
        assert.match(selector, /\.bpd-/, `"${selector}" is not scoped to the library`);
      }
    }

    assert.doesNotMatch(css, /@import|@font-face|:root|(^|[\s,}])(html|body)\b/);
  });

  it('reads colours through --bio-* tokens only', () => {
    const plain = withoutVars(css);

    assert.doesNotMatch(plain, /#[0-9a-f]{3,8}\b/i);
    assert.doesNotMatch(plain, /\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\(/i);

    for (const { body } of rules) {
      for (const [ , property, value ] of withoutVars(body).matchAll(/([\w-]+)\s*:\s*([^;]+);/g)) {
        if (/^(color|background|background-color|fill|stroke|border-color|outline-color)$/.test(property)) {
          assert.match(value.trim(), /^(VAR|none|inherit|transparent|currentcolor)$/i, `${property}: ${value}`);
        }
      }
    }
  });

  it('gives every token the value of @bpmn-io/theme 0.3.0 as its fallback', () => {
    const vars = findVars(css);

    assert.ok(vars.length >= 10);

    for (const { token, fallback } of vars) {
      assert.match(token, /^--bio-/, `${token} is not a theme token`);
      assert.ok(token in THEME, `${token} is not in the checked token list`);
      assert.notEqual(fallback, null, `${token} has no fallback`);

      const themeValue = THEME[token];
      const alias = /^var\((--bio-[\w-]+)\)$/.exec(themeValue);

      // The theme defines some tokens through another token. The fallback
      // follows the same chain and ends in the plain value.
      const expected = alias ? `var(${alias[1]}, ${THEME[alias[1]]})` : themeValue;

      assert.equal(fallback.replace(/\s+/g, ' '), expected, `fallback of ${token}`);
    }
  });

  it('reads every marker token of the three severities', () => {
    const tokens = new Set(findVars(css).map(({ token }) => token));

    for (const token of [ '--bio-danger-marker', '--bio-warning-marker', '--bio-info-marker', '--bio-text-on-primary' ]) {
      assert.ok(tokens.has(token), `${token} is not used`);
    }
  });

  it('has no motion', () => {
    assert.doesNotMatch(css, /\b(animation|transition)\b|@keyframes/);
  });

  it('shows the keyboard focus', () => {
    assert.match(css, /\.bpd-marker__button:focus-visible\s*\{[^}]*outline:/);
    assert.match(css, /\.bpd-counter__button:focus-visible\s*\{[^}]*outline:/);
    assert.doesNotMatch(css, /outline:\s*(none|0)\b/);
  });
});

describe('canvas source', () => {

  const files = readdirSync(resolve(ROOT, 'src/canvas')).filter((name) => name.endsWith('.js'));

  it('imports no package, so it loads without any optional peer', () => {
    assert.ok(files.length >= 6);

    for (const file of files) {
      const source = codeOf(file);

      for (const [ , specifier ] of source.matchAll(/\bfrom\s+'([^']+)'/g)) {
        assert.match(specifier, /^\.\.?\//, `${file} imports ${specifier}`);
      }

      assert.doesNotMatch(source, /\bimport\s*\(/, `${file} has a dynamic import`);
    }
  });

  it('never uses the overlay type of the lint plugins', () => {
    for (const file of files) {
      const source = codeOf(file);

      assert.doesNotMatch(source, /overlays\.(add|remove)\([^)]*'linting'/, file);
      assert.doesNotMatch(source, /type:\s*'linting'/, file);
    }
  });

  it('builds its DOM without markup strings', () => {
    for (const file of files) {
      const source = codeOf(file);

      assert.doesNotMatch(source, /innerHTML|outerHTML|insertAdjacentHTML|domify/, file);
    }
  });
});

describe('editor action of the markers (K1)', () => {

  // Every package of the collision scan that is installed and registers
  // editor actions. The others are covered by `docs/upstream-verification.md`.
  const PACKAGES = [
    'diagram-js',
    'bpmn-js',
    'dmn-js-drd',
    'dmn-js-decision-table',
    'dmn-js-literal-expression',
    'dmn-js-boxed-expression',
    'dmn-js-shared',
    'table-js',
    'bpmn-js-bpmnlint',
    'bpmn-js-properties-panel',
    'dmn-js-properties-panel',
    '@bpmn-io/properties-panel'
  ];

  const ACTION = 'toggleBpmPlusDiagnosticsMarkers';

  function sourcesOf(directory) {
    return readdirSync(directory, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile() && /\.(js|mjs|cjs)$/.test(entry.name))
      .map((entry) => resolve(entry.parentPath, entry.name))
      .filter((file) => !file.slice(directory.length).includes('node_modules'));
  }

  it('takes its name from the names of the library', async () => {
    const { TOGGLE_MARKERS_ACTION } = await import('../src/core/names.js');

    assert.equal(TOGGLE_MARKERS_ACTION, ACTION);

    assert.match(codeOf('BpmPlusDiagnosticsMarkers.js'), /editorActions\.register\(TOGGLE_MARKERS_ACTION,/);

    for (const file of readdirSync(resolve(ROOT, 'src/canvas')).filter((name) => name.endsWith('.js'))) {
      assert.ok(!codeOf(file).includes(`'${ACTION}'`), `${file} spells the action name out`);
    }
  });

  it('is used by no installed bpmn.io package', () => {
    let scanned = 0;

    for (const name of PACKAGES) {
      const directory = resolve(ROOT, 'node_modules', name);

      if (!existsSync(directory)) {
        continue;
      }

      for (const file of sourcesOf(directory)) {
        scanned++;

        assert.ok(!readFileSync(file, 'utf8').includes(ACTION), `${file} uses ${ACTION}`);
      }
    }

    // diagram-js is a mandatory peer. It is always installed.
    assert.ok(scanned > 100, `only ${scanned} files scanned`);
  });

  it('registers the action only where the editor has the service', () => {
    const source = codeOf('BpmPlusDiagnosticsMarkers.js');

    assert.match(source, /injector\.get\('editorActions', false\)/);
    assert.doesNotMatch(source, /\$inject = \[[^\]]*'editorActions'/);
  });
});

describe('canvas type declarations', () => {

  const typescriptManifest = require.resolve('typescript/package.json');
  const TSC = resolve(dirname(typescriptManifest), require(typescriptManifest).bin.tsc);

  it('the canvas consumer compiles', () => {

    // The project adds the DOM library. The declarations name DOM types.
    const result = spawnSync(process.execPath, [ TSC, '--noEmit', '--pretty', 'false', '-p', 'test/types/canvas' ], {
      cwd: ROOT,
      encoding: 'utf8'
    });

    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  });

  it('the canvas consumer imports the subpath through the package name', () => {
    const consumer = readFileSync(resolve(ROOT, 'test/types/canvas/canvas.ts'), 'utf8');

    assert.ok(consumer.includes(`from '${pkg.name}/canvas'`));
    assert.match(consumer, /@ts-expect-error/);
  });
});
