// Package level checks of the `./host` export (issue #14).
//
// They cover the import rules (K4, K7, K9), the stylesheet conventions
// (K1, K8), reduced motion and the type declarations.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, STYLESHEETS, pkg } from './helpers.mjs';

const require = createRequire(import.meta.url);

const STYLESHEET = 'src/host/host.css';

// The values of @bpmn-io/theme 0.3.0 (`assets/theme.css`), for the tokens
// that the stylesheet reads.
const THEME = {
  '--bio-danger': 'hsl(360, 100%, 45%)',
  '--bio-danger-marker': 'var(--bio-danger)',
  '--bio-danger-surface-subtle': 'hsl(360, 100%, 97%)',
  '--bio-warning': 'hsl(35, 84%, 62%)',
  '--bio-warning-marker': 'hsl(28, 100%, 45%)',
  '--bio-warning-surface': 'hsl(38, 100%, 96%)',
  '--bio-info': 'hsl(205, 100%, 40%)',
  '--bio-info-marker': 'var(--bio-info)',
  '--bio-info-surface': 'hsl(205, 100%, 95%)',
  '--bio-surface': 'hsl(0, 0%, 100%)',
  '--bio-surface-overlay': 'hsl(0, 0%, 100%)',
  '--bio-surface-subtle': 'hsl(225, 10%, 97%)',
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
 * Split a stylesheet into its top level blocks.
 *
 * @return {Array<{ prelude: string, body: string }>}
 */
function blocksOf(text) {
  const blocks = [];

  let position = 0;

  while (position < text.length) {
    const open = text.indexOf('{', position);

    if (open === -1) {
      break;
    }

    let depth = 1;
    let end = open + 1;

    while (depth > 0) {
      depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
      end++;
    }

    blocks.push({ prelude: text.slice(position, open).trim(), body: text.slice(open + 1, end - 1) });

    position = end;
  }

  return blocks;
}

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

// The style rules, each with the at-rule around it.
const rules = [];
const keyframes = [];

for (const block of blocksOf(css)) {
  if (block.prelude.startsWith('@keyframes')) {
    keyframes.push(block.prelude.replace('@keyframes', '').trim());
  } else if (block.prelude.startsWith('@')) {
    for (const inner of blocksOf(block.body)) {
      rules.push({ ...inner, media: block.prelude });
    }
  } else {
    rules.push({ ...block, media: null });
  }
}

// The code of a source file, without its comments.
function codeOf(file) {
  return readFileSync(resolve(ROOT, 'src/host', file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

const SOURCES = readdirSync(resolve(ROOT, 'src/host')).filter((name) => name.endsWith('.js'));

describe('"./host" registers nothing on import', () => {

  it('exports factories and texts only, and no diagram-js module', async () => {
    const namespace = await import(`${pkg.name}/host`);

    assert.deepEqual(Object.keys(namespace).sort(), [ 'HOST_TEXTS', 'createBanner', 'createImportToast' ]);
    assert.equal(namespace.default, undefined);
    assert.equal(typeof namespace.createBanner, 'function');
    assert.equal(typeof namespace.createImportToast, 'function');
  });

  it('imports without a document and leaves the globals alone', () => {
    const script = `
      const before = Object.getOwnPropertyNames(globalThis).sort().join();
      await import(${JSON.stringify(`${pkg.name}/host`)});
      const after = Object.getOwnPropertyNames(globalThis).sort().join();
      console.log(JSON.stringify({ same: before === after, document: typeof document }));
    `;

    const output = execFileSync(process.execPath, [ '--input-type=module', '--eval', script ], {
      cwd: ROOT,
      encoding: 'utf8'
    });

    assert.deepEqual(JSON.parse(output), { same: true, document: 'undefined' });
  });

  it('has no code that runs at module level against the DOM or an editor', () => {
    for (const file of SOURCES) {
      const code = codeOf(file);

      assert.doesNotMatch(code, /__init__|__depends__|\$inject/, `${file} declares a diagram-js module`);
      assert.doesNotMatch(code, /\b(window|globalThis|customElements)\b/, `${file} touches a global`);
      assert.doesNotMatch(code, /\.prototype\b/, `${file} touches a prototype`);
      assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML/, `${file} parses markup`);
    }
  });

  it('imports no package and no stylesheet', () => {
    for (const file of SOURCES) {
      const code = codeOf(file);

      for (const [ , specifier ] of code.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
        assert.match(specifier, /^\.\.?\//, `${file} imports ${specifier}`);
        assert.doesNotMatch(specifier, /\.css$/, `${file} imports a stylesheet`);
      }

      assert.doesNotMatch(code, /import\s*\(/, `${file} has a dynamic import`);
    }
  });
});

describe('host stylesheet', () => {

  it('is exported and published', () => {
    assert.ok(STYLESHEETS.includes('./host/host.css'));
    assert.equal(pkg.exports['./host/host.css'], `./${STYLESHEET}`);
    assert.ok(existsSync(resolve(ROOT, STYLESHEET)));
    assert.ok(pkg.files.some((entry) => STYLESHEET.startsWith(`${entry}/`)));
    assert.ok(pkg.sideEffects.includes('*.css'));
  });

  it('resolves through the package name', () => {
    assert.equal(require.resolve(`${pkg.name}/host/host.css`), resolve(ROOT, STYLESHEET));
  });

  it('has rules', () => {
    assert.ok(rules.length > 20);
  });

  it('has no global selector (K8)', () => {
    for (const { prelude } of rules) {
      for (const selector of prelude.split(',').map((part) => part.trim())) {
        assert.match(selector, /^\.bpd-[a-z]/, `"${selector}" does not start with a bpd- class`);
      }
    }
  });

  it('prefixes every class and every keyframe with bpd- (K1)', () => {
    for (const { prelude } of rules) {
      for (const [ , name ] of prelude.matchAll(/\.([a-zA-Z_][\w-]*)/g)) {
        assert.match(name, /^bpd-/, `class "${name}"`);
      }
    }

    assert.deepEqual(keyframes, [ 'bpd-toast-in' ]);
  });

  it('only uses classes that the renderers set', () => {
    const code = SOURCES.map(codeOf).join('\n');

    for (const { prelude } of rules) {
      for (const [ , name ] of prelude.matchAll(/\.(bpd-[\w-]+)/g)) {
        const base = name.replace(/--(error|warning|info|banner|toast)$/, '--');

        assert.ok(code.includes(name) || code.includes(base), `class "${name}" is never set`);
      }
    }
  });

  it('reads --bio-* tokens only, each with the value of @bpmn-io/theme 0.3.0 as fallback (K8)', () => {
    const vars = findVars(css);

    assert.ok(vars.length > 20);

    for (const { token, fallback } of vars) {
      assert.match(token, /^--bio-/, `"${token}" is no --bio-* token`);
      assert.ok(token in THEME, `"${token}" is not a known token of @bpmn-io/theme 0.3.0`);
      assert.ok(fallback, `"${token}" has no fallback`);

      // A token that the theme defines through another token falls back the same way.
      const expected = THEME[token].startsWith('var(')
        ? THEME[token].slice(0, -1)
        : THEME[token];

      assert.ok(fallback.startsWith(expected), `"${token}" falls back to "${fallback}", expected "${THEME[token]}"`);
    }
  });

  it('defines no custom property', () => {
    assert.doesNotMatch(withoutVars(css), /--[\w-]+\s*:/);
  });

  it('takes every colour from a token', () => {
    const plain = withoutVars(css);

    assert.doesNotMatch(plain, /#[0-9a-fA-F]{3,8}\b/);
    assert.doesNotMatch(plain, /\b(rgb|rgba|hsl|hsla|oklch|lab|color-mix)\(/);

    for (const { body } of rules) {
      for (const declaration of withoutVars(body).split(';')) {
        const [ property, value ] = declaration.split(':').map((part) => part && part.trim());

        if (!value || !/^(color|background|background-color|fill|stroke|outline|box-shadow|border(-\w+)*-color)$/.test(property)) {
          continue;
        }

        assert.match(
          value,
          /VAR|^(none|inherit|currentColor|transparent)$/,
          `"${property}: ${value}" is a colour without a token`
        );
      }
    }
  });

  it('only moves inside prefers-reduced-motion: no-preference', () => {
    const moving = rules.filter(({ body }) => /\b(animation|transition)(-[a-z-]+)?\s*:/.test(body));

    assert.ok(moving.length > 0, 'the stylesheet has no motion at all');

    for (const { prelude, media } of moving) {
      assert.equal(media, '@media (prefers-reduced-motion: no-preference)', `"${prelude}" moves outside the media query`);
    }
  });
});

describe('type declarations of "./host"', () => {

  const typescriptManifest = require.resolve('typescript/package.json');
  const TSC = resolve(dirname(typescriptManifest), require(typescriptManifest).bin.tsc);

  const PROJECT = resolve(ROOT, 'test/types/host');

  it('the consumer imports "./host" through the package name', () => {
    const consumer = readFileSync(join(PROJECT, 'host.ts'), 'utf8');

    assert.ok(consumer.includes(`from '${pkg.name}/host'`));
  });

  it('the consumer compiles', () => {
    const result = spawnSync(process.execPath, [ TSC, '--noEmit', '--pretty', 'false', '-p', PROJECT ], {
      cwd: ROOT,
      encoding: 'utf8'
    });

    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  });

  it('declares every runtime export', async () => {
    const namespace = await import(`${pkg.name}/host`);
    const declarations = readFileSync(resolve(ROOT, 'types/host.d.ts'), 'utf8');

    for (const name of Object.keys(namespace)) {
      assert.match(declarations, new RegExp(`export (declare )?(const|function|class) ${name}\\b`), name);
    }
  });

  it('declares every text of the renderers', async () => {
    const { HOST_TEXTS } = await import(`${pkg.name}/host`);
    const declarations = readFileSync(resolve(ROOT, 'types/host.d.ts'), 'utf8');

    for (const [ name, text ] of Object.entries(HOST_TEXTS)) {
      assert.ok(declarations.includes(`${name}: '${text}';`), name);
    }
  });
});
