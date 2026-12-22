// The type declarations cover every export (issue #21).
//
// Two directions are checked for each subpath.
// 1. Every runtime export has a declaration. TypeScript compiles a generated
//    consumer that imports each name through the package name.
// 2. Every declared value exists at runtime. The names are read from the
//    declaration file.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { ROOT, SUBPATHS, pkg, specifier } from './helpers.mjs';

const require = createRequire(import.meta.url);

const typescriptManifest = require.resolve('typescript/package.json');
const TSC = resolve(dirname(typescriptManifest), require(typescriptManifest).bin.tsc);

const PROJECT = resolve(ROOT, 'test/types');

/**
 * The value names that a declaration file exports. Types and interfaces have
 * no runtime counterpart and are left out.
 */
function declaredValues(file) {
  const text = readFileSync(resolve(ROOT, file), 'utf8');

  const names = [ ...text.matchAll(/^export (?:declare )?(?:abstract )?(?:const|let|var|function|class|enum) (\w+)/gm) ]
    .map((match) => match[1]);

  // `export { a, b as c }`, but not `export type { … }`.
  for (const [ , list ] of text.matchAll(/^export \{([^}]*)\}/gm)) {
    for (const entry of list.split(',').map((part) => part.trim()).filter(Boolean)) {
      if (!entry.startsWith('type ')) {
        names.push(entry.split(/\s+as\s+/).pop());
      }
    }
  }

  if (/^export default /m.test(text)) {
    names.push('default');
  }

  return [ ...new Set(names) ].sort();
}

function fileName(subpath) {
  return subpath === '.' ? 'root' : subpath.slice(2).replace(/\W/g, '-');
}

/** A consumer that names every export of a subpath. */
function consumerSource(subpath, names) {
  const named = names.filter((name) => name !== 'default');
  const lines = [];

  if (names.includes('default')) {
    lines.push(`import defaultExport from '${specifier(subpath)}';`);
  }

  if (named.length) {
    lines.push(`import { ${named.join(', ')} } from '${specifier(subpath)}';`);
  }

  lines.push(`import * as namespace from '${specifier(subpath)}';`, '');
  lines.push(`export const used: unknown[] = [ namespace${[ '', ...named ].join(', ')}${names.includes('default') ? ', defaultExport' : ''} ];`, '');

  return lines.join('\n');
}

function compile(project) {
  const result = spawnSync(process.execPath, [ TSC, '--noEmit', '--pretty', 'false', '-p', project ], {
    cwd: ROOT,
    encoding: 'utf8'
  });

  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('type coverage of the exports', () => {
  const runtime = new Map();

  let folder;

  before(async () => {
    for (const subpath of SUBPATHS) {
      runtime.set(subpath, Object.keys(await import(specifier(subpath))).sort());
    }

    // Inside the type test project folder, so that the package name resolves
    // the same way. The folder name starts with a dot. `npm run test:types`
    // skips it.
    folder = mkdtempSync(join(PROJECT, '.coverage-'));
  });

  after(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('every subpath has a declaration file of its own', () => {
    const files = SUBPATHS.map((subpath) => pkg.exports[subpath].types);

    assert.equal(new Set(files).size, SUBPATHS.length);

    for (const file of files) {
      assert.match(file, /^\.\/types\/[\w-]+\.d\.ts$/);
    }
  });

  for (const subpath of SUBPATHS) {

    it(`"${subpath}": the declared values equal the runtime exports`, () => {
      assert.deepEqual(declaredValues(pkg.exports[subpath].types), runtime.get(subpath));
    });
  }

  it('"./types" is a type-only export', () => {
    assert.deepEqual(runtime.get('./types'), []);
    assert.match(readFileSync(resolve(ROOT, pkg.exports['./types'].types), 'utf8'), /^export (type|interface) /m);
  });

  it('a TypeScript consumer can import every runtime export by its name', () => {
    const files = [];

    for (const subpath of SUBPATHS) {
      const file = `${fileName(subpath)}.ts`;

      writeFileSync(join(folder, file), consumerSource(subpath, runtime.get(subpath)));
      files.push(file);
    }

    writeFileSync(join(folder, 'tsconfig.json'), JSON.stringify({
      extends: '../tsconfig.json',
      compilerOptions: { lib: [ 'es2022', 'dom' ] },
      files
    }));

    const { status, output } = compile(folder);

    assert.equal(status, 0, output);
  });

  it('negative control: an export without a declaration does not compile', () => {
    const control = join(folder, 'control');

    mkdirSync(control);

    writeFileSync(join(control, 'tsconfig.json'), JSON.stringify({
      extends: '../../tsconfig.json',
      compilerOptions: { lib: [ 'es2022', 'dom' ] },
      files: [ 'missing.ts' ]
    }));

    writeFileSync(
      join(control, 'missing.ts'),
      consumerSource('./host', [ ...runtime.get('./host'), 'notDeclaredAnywhere' ])
    );

    const { status, output } = compile(control);

    assert.notEqual(status, 0);
    assert.match(output, /missing\.ts\(1,\d+\): error TS2305: .*notDeclaredAnywhere/);
    assert.doesNotMatch(output, /TS2307/, 'the package name must resolve');
  });
});
