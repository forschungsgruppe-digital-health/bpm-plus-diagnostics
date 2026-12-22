// Package level checks of the `./findings-list` export (issue #13).
//
// They cover the stylesheet conventions (K1, K8), the import rules (K4, K9)
// and the type declarations.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, STYLESHEETS, SUBPATHS, pkg } from './helpers.mjs';

const require = createRequire(import.meta.url);

const EXPORT = './findings-list/findings-list.css';
const STYLESHEET = 'src/findings-list/findings-list.css';

// The values of @bpmn-io/theme 0.3.0 (`assets/theme.css`), for the tokens
// that the stylesheet reads.
const THEME = {
  '--bio-danger': 'hsl(360, 100%, 45%)',
  '--bio-danger-marker': 'var(--bio-danger)',
  '--bio-warning-marker': 'hsl(28, 100%, 45%)',
  '--bio-info': 'hsl(205, 100%, 40%)',
  '--bio-info-marker': 'var(--bio-info)',
  '--bio-primary': 'hsl(205, 100%, 40%)',
  '--bio-primary-surface': 'hsl(205, 100%, 95%)',
  '--bio-surface': 'hsl(0, 0%, 100%)',
  '--bio-surface-subtle': 'hsl(225, 10%, 97%)',
  '--bio-surface-medium': 'hsl(225, 10%, 95%)',
  '--bio-surface-strong': 'hsl(225, 10%, 90%)',
  '--bio-text': 'hsl(225, 10%, 15%)',
  '--bio-text-subtle': 'hsl(225, 10%, 35%)',
  '--bio-text-on-primary': 'hsl(0, 0%, 100%)',
  '--bio-border': 'hsl(225, 10%, 75%)',
  '--bio-border-subtle': 'hsl(225, 10%, 85%)',
  '--bio-border-input': 'hsl(225, 10%, 75%)',
  '--bio-focus': 'hsl(205, 100%, 40%)',
  '--bio-radius-sm': '2px'
};

// The system colours of the forced colours mode. They are no theme colours.
const SYSTEM_COLORS = /^(Highlight|CanvasText|Canvas)$/;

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
  return readFileSync(resolve(ROOT, 'src/findings-list', file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

// Every style rule. The rules inside of a media query count too.
const rules = [ ...css.matchAll(/([^{}]+)\{([^{}]*)\}/g) ].map(([ , selector, body ]) => ({
  selectors: selector.replace(/^[^{]*@media[^{]*$/, '').split(',').map((part) => part.trim()).filter(Boolean),
  body
})).filter(({ selectors }) => selectors.length);

describe('findings list stylesheet', () => {

  it('is exported and published', () => {
    assert.ok(STYLESHEETS.includes(EXPORT));
    assert.ok(!SUBPATHS.includes(EXPORT));
    assert.equal(pkg.exports[EXPORT], `./${STYLESHEET}`);
    assert.ok(existsSync(resolve(ROOT, STYLESHEET)));
    assert.ok(pkg.files.some((entry) => STYLESHEET.startsWith(`${entry}/`)));
    assert.ok(pkg.sideEffects.includes('*.css'));
  });

  it('resolves through the package name', () => {
    assert.equal(
      require.resolve(`${pkg.name}/findings-list/findings-list.css`),
      resolve(ROOT, STYLESHEET)
    );
  });

  it('is not imported by the JavaScript of the library', () => {
    for (const file of readdirSync(resolve(ROOT, 'src/findings-list')).filter((name) => name.endsWith('.js'))) {
      assert.doesNotMatch(codeOf(file), /\.css['"]/, file);
    }
  });

  it('has rules', () => {
    assert.ok(rules.length > 30);
  });

  it('uses the prefix bpd-list for every class', () => {
    const classes = new Set(
      [ ...css.replace(/\{[^{}]*\}/g, '{}').matchAll(/\.([A-Za-z_][\w-]*)/g) ].map((match) => match[1])
    );

    assert.ok(classes.size > 20);
    assert.deepEqual([ ...classes ].filter((name) => !/^bpd-list(__|--|$)/.test(name)), []);
  });

  it('styles every class that the component sets', () => {
    const styled = new Set([ ...css.matchAll(/\.(bpd-list[\w-]*)/g) ].map((match) => match[1]));

    for (const name of [
      'bpd-list',
      'bpd-list__header',
      'bpd-list__title',
      'bpd-list__status',
      'bpd-list__counts',
      'bpd-list__toggle',
      'bpd-list__toggle-icon',
      'bpd-list--collapsed',
      'bpd-list__filter',
      'bpd-list__source',
      'bpd-list__table',
      'bpd-list__head',
      'bpd-list__cell',
      'bpd-list__finding',
      'bpd-list__severity',
      'bpd-list__message',
      'bpd-list__detail',
      'bpd-list__time',
      'bpd-list__action',
      'bpd-list__empty',
      'bpd-list__icon',
      'bpd-list__icon-shape',
      'bpd-list__icon-glyph'
    ]) {
      assert.ok(styled.has(name), `${name} has no style`);
    }
  });

  it('has no global selector', () => {
    for (const { selectors } of rules) {
      for (const selector of selectors) {
        assert.match(selector, /^(button)?\.bpd-list/, `"${selector}" is not scoped to the library`);
      }
    }

    assert.doesNotMatch(css, /@import|@font-face|:root|(^|[\s,}])(html|body)\b/);
  });

  it('reads colours through --bio-* tokens only', () => {
    const plain = withoutVars(css);

    assert.doesNotMatch(plain, /#[0-9a-f]{3,8}\b/i);
    assert.doesNotMatch(plain, /\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\(/i);

    let checked = 0;

    for (const { body } of rules) {
      for (const [ , property, value ] of withoutVars(body).matchAll(/([\w-]+)\s*:\s*([^;]+);/g)) {
        if (/^(color|background|background-color|fill|stroke|border-color|outline-color)$/.test(property)) {
          checked++;

          assert.ok(
            /^(VAR|none|inherit|transparent|currentcolor)$/i.test(value.trim()) || SYSTEM_COLORS.test(value.trim()),
            `${property}: ${value}`
          );
        }
      }
    }

    assert.ok(checked > 20);
  });

  it('gives every token the value of @bpmn-io/theme 0.3.0 as its fallback', () => {
    const vars = findVars(css);

    assert.ok(vars.length >= 25);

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

  // Every `display` of a stylesheet wins over the attribute. Without the rule a
  // part of a collapsed list can stay on the screen and in the tab order.
  it('hides every part that a collapsed list hides', () => {
    const hiding = rules
      .filter(({ body }) => /^\s*display:\s*none;\s*$/.test(body))
      .flatMap(({ selectors }) => selectors);

    for (const name of [ 'severities', 'source', 'counts', 'body' ]) {
      assert.ok(hiding.includes(`.bpd-list__${name}[hidden]`), name);
    }
  });

  it('has no motion', () => {
    assert.doesNotMatch(css, /\b(animation|transition)\b|@keyframes/);
  });

  it('shows the keyboard focus', () => {
    assert.match(css, /\.bpd-list__finding:focus-visible\s*\{[^}]*outline:/);
    assert.match(css, /\.bpd-list__filter:focus-visible/);
    assert.match(css, /\.bpd-list__toggle:focus-visible/);
    assert.match(css, /\.bpd-list__action:focus-visible/);
    assert.doesNotMatch(css, /outline:\s*(none|0)\b/);
  });

  it('supports the forced colours mode', () => {
    assert.match(css, /@media \(forced-colors: active\)/);
  });
});

describe('findings list source', () => {

  const files = readdirSync(resolve(ROOT, 'src/findings-list')).filter((name) => name.endsWith('.js'));

  it('imports no package, so it loads without any optional peer', () => {
    assert.ok(files.length >= 7);

    for (const file of files) {
      const source = codeOf(file);

      for (const [ , specifier ] of source.matchAll(/\bfrom\s+'([^']+)'/g)) {
        assert.match(specifier, /^\.\.?\//, `${file} imports ${specifier}`);
      }

      assert.doesNotMatch(source, /\bimport\s*\(/, `${file} has a dynamic import`);
    }
  });

  it('builds its DOM without markup strings', () => {
    for (const file of files) {
      assert.doesNotMatch(codeOf(file), /innerHTML|outerHTML|insertAdjacentHTML|domify/, file);
    }
  });

  it('patches no object and registers no global listener', () => {
    for (const file of files) {
      const source = codeOf(file);

      assert.doesNotMatch(source, /\.prototype\.\w+\s*=/, file);
      assert.doesNotMatch(source, /\b(window|document|globalThis)\.addEventListener/, file);
    }
  });

  it('registers the service under its reserved name only', async () => {
    const { default: FindingsListModule } = await import(`${pkg.name}/findings-list`);
    const { default: CoreModule, SERVICES } = await import(pkg.name);

    assert.deepEqual(Object.keys(FindingsListModule).sort(), [ '__depends__', '__init__', SERVICES.FINDINGS_LIST ].sort());
    assert.deepEqual(FindingsListModule.__init__, [ 'bpmPlusDiagnosticsFindingsList' ]);
    assert.deepEqual(FindingsListModule.__depends__, [ CoreModule ]);
  });

  it('createFindingsList needs a document and says so', async () => {
    const { createFindingsList } = await import(`${pkg.name}/findings-list`);

    // Node has no document. The import above still works.
    assert.throws(() => createFindingsList(), /needs a document/);
  });
});

describe('findings list type declarations', () => {

  const typescriptManifest = require.resolve('typescript/package.json');
  const TSC = resolve(dirname(typescriptManifest), require(typescriptManifest).bin.tsc);

  it('the findings list consumer compiles', () => {

    // The project adds the DOM library. The declarations name DOM types.
    const result = spawnSync(
      process.execPath,
      [ TSC, '--noEmit', '--pretty', 'false', '-p', 'test/types/findings-list' ],
      { cwd: ROOT, encoding: 'utf8' }
    );

    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  });

  it('the findings list consumer imports the subpath through the package name', () => {
    const consumer = readFileSync(resolve(ROOT, 'test/types/findings-list/findings-list.ts'), 'utf8');

    assert.ok(consumer.includes(`from '${pkg.name}/findings-list'`));
    assert.match(consumer, /@ts-expect-error/);
  });

  it('declares every runtime export', async () => {
    const namespace = await import(`${pkg.name}/findings-list`);
    const declarations = readFileSync(resolve(ROOT, 'types/findings-list.d.ts'), 'utf8');

    for (const name of Object.keys(namespace).filter((key) => key !== 'default')) {
      assert.match(
        declarations,
        new RegExp(`export (declare )?(const|function|class) ${name}\\b`),
        `${name} is not declared`
      );
    }

    assert.match(declarations, /export default FindingsListModule;/);
  });
});
