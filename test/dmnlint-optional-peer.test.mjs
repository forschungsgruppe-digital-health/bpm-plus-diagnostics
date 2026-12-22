// dmnlint is an optional peer of the `./dmnlint` export and of the coordinator
// in `./dmn` (issues #17 and #57, K4).
//
// Both exports must load without dmnlint and without dmn-js. They may fail
// only when the source needs dmnlint. Each check runs in its own Node process
// inside a throwaway consumer that holds this package and no optional peer.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { ROOT, pkg, specifier } from './helpers.mjs';

const DMN = specifier('./dmn');
const DMNLINT = specifier('./dmnlint');

// `src/dmn` holds the coordinator. `src/import` holds the second source that it
// binds to dmn-js. `src/lint` holds the loader of the optional peer.
const FOLDERS = [ 'src/dmn', 'src/dmnlint', 'src/import', 'src/lint' ];

const SOURCE_FILES = FOLDERS.flatMap((folder) => (
  readdirSync(resolve(ROOT, folder)).map((file) => join(ROOT, folder, file))
));

function run(cwd, code) {
  return execFileSync(process.execPath, [ '--input-type=module', '--eval', code ], {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe'
  }).trim();
}

describe('"./dmn" and "./dmnlint" sources', () => {

  // A file that moves to another folder must not escape the checks below.
  it('hold every file that talks to the manager of dmn-js', () => {
    const files = readdirSync(resolve(ROOT, 'src'), { recursive: true })
      .filter((file) => String(file).endsWith('.js'))
      .map((file) => join(ROOT, 'src', String(file)))
      .filter((file) => /\bdmnModeler\b/.test(readFileSync(file, 'utf8')));

    assert.ok(files.includes(join(ROOT, 'src/dmn/DmnDiagnostics.js')));
    assert.deepEqual(files.filter((file) => !SOURCE_FILES.includes(file)), []);
  });

  it('never import dmnlint or dmn-js statically', () => {
    for (const file of SOURCE_FILES) {
      const code = readFileSync(file, 'utf8');

      // Relative imports are fine. So are the type imports in JSDoc comments.
      assert.ok(!/from\s+['"][^.'"]/.test(code), `${file} imports a package statically`);
      assert.ok(!/import\s*\(\s*['"][^.'"]/.test(code), `${file} imports a package by a literal name on demand`);
      assert.ok(!/\brequire\s*\(/.test(code), `${file} uses require()`);
    }
  });

  it('never patch dmn-js', () => {
    for (const file of SOURCE_FILES) {
      const code = readFileSync(file, 'utf8');

      // The private fields of the manager stay untouched (K7).
      assert.ok(!/dmnModeler\._/.test(code), `${file} reads a private field of dmn-js`);
      assert.ok(!/\.prototype\b/.test(code), `${file} touches a prototype`);
    }
  });
});

describe('"./dmn" and "./dmnlint" in a consumer without dmnlint', () => {

  let consumer;

  before(() => {
    consumer = mkdtempSync(join(tmpdir(), 'bpd-dmnlint-'));

    const target = join(consumer, 'node_modules', ...pkg.name.split('/'));

    mkdirSync(target, { recursive: true });

    for (const entry of [ 'package.json', ...pkg.files ]) {
      cpSync(resolve(ROOT, entry), join(target, entry), { recursive: true });
    }
  });

  after(() => {
    rmSync(consumer, { recursive: true, force: true });
  });

  it('dmnlint is an optional peer and no dependency', () => {
    assert.ok(pkg.peerDependencies.dmnlint);
    assert.equal(pkg.peerDependenciesMeta.dmnlint.optional, true);
    assert.equal(pkg.dependencies, undefined);
  });

  it('the consumer has no dmnlint', () => {
    assert.ok(!existsSync(join(consumer, 'node_modules', 'dmnlint')));

    assert.throws(() => run(consumer, 'await import("dmnlint");'), /ERR_MODULE_NOT_FOUND/);
  });

  it('the lint source loads', () => {
    const output = run(consumer, `
      const { bindDmnlint } = await import(${JSON.stringify(DMNLINT)});

      console.log(typeof bindDmnlint);
    `);

    assert.equal(output, 'function');
  });

  it('the coordinator loads and prepares the options of dmn-js', () => {
    const output = run(consumer, `
      const { withDmnDiagnostics, DMN_VIEW_TYPES } = await import(${JSON.stringify(DMN)});
      const { createDiagnosticsStore } = await import(${JSON.stringify(specifier('.'))});

      const store = createDiagnosticsStore();
      const config = withDmnDiagnostics({}, { store });

      console.log(DMN_VIEW_TYPES.map((type) => config[type].bpmPlusDiagnostics.store === store).join());
    `);

    assert.equal(output, 'true,true,true,true');
  });

  it('a linter of the host works without dmnlint', () => {
    const output = run(consumer, `
      const { createLinter } = await import(${JSON.stringify(DMNLINT)});

      class Linter {
        constructor(options) {
          this.options = options;
        }

        async lint() {
          return {};
        }
      }

      const ready = await createLinter({ linter: new Linter() });
      const built = await createLinter({ Linter, config: { rules: {} }, resolver: {} });

      console.log([ ready instanceof Linter, built instanceof Linter, Object.keys(built.options).join() ].join(' '));
    `);

    assert.equal(output, 'true true config,resolver');
  });

  it('only the linter that needs dmnlint fails', () => {
    const output = run(consumer, `
      const { createLinter } = await import(${JSON.stringify(DMNLINT)});

      try {
        await createLinter({ config: { rules: {} }, resolver: {} });

        console.log('no error');
      } catch (error) {
        console.log(error.message + ' | ' + error.cause.code);
      }
    `);

    assert.match(output, /could not load the optional peer "dmnlint"/);
    assert.match(output, /\| ERR_MODULE_NOT_FOUND$/);
  });
});

describe('"./dmnlint" in this repository', () => {

  it('loads the installed dmnlint on demand', () => {
    const output = run(ROOT, `
      const { createLinter } = await import(${JSON.stringify(DMNLINT)});

      const linter = await createLinter({ config: { rules: {} }, resolver: { resolveRule() {}, resolveConfig() {} } });

      console.log(linter.constructor.name + ' ' + typeof linter.lint);
    `);

    assert.equal(output, 'Linter function');
  });
});
