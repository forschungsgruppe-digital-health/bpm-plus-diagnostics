// bpmnlint is an optional peer of the `./bpmnlint` export (issue #8, K4).
//
// The export must load without bpmnlint. It may fail only when the standalone
// linter needs bpmnlint. Each check runs in its own Node process inside a
// throwaway consumer that holds this package and no optional peer.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { ROOT, pkg, specifier } from './helpers.mjs';

const BPMNLINT = specifier('./bpmnlint');

// `src/lint` holds the loader of the optional peer.
const SOURCE_FILES = [ 'src/bpmnlint', 'src/lint' ].flatMap((folder) => (
  readdirSync(resolve(ROOT, folder)).map((file) => join(ROOT, folder, file))
));

function run(cwd, code) {
  return execFileSync(process.execPath, [ '--input-type=module', '--eval', code ], {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe'
  }).trim();
}

describe('"./bpmnlint" sources', () => {

  it('never import bpmnlint or bpmn-js-bpmnlint statically', () => {
    for (const file of SOURCE_FILES) {
      const code = readFileSync(file, 'utf8');

      // Relative imports are fine. So are the type imports in JSDoc comments.
      assert.ok(!/from\s+['"][^.'"]/.test(code), `${file} imports a package statically`);
      assert.ok(!/import\s*\(\s*['"][^.'"]/.test(code), `${file} imports a package by a literal name on demand`);
      assert.ok(!/\brequire\s*\(/.test(code), `${file} uses require()`);
    }
  });
});

describe('"./bpmnlint" in a consumer without bpmnlint', () => {

  let consumer;

  before(() => {
    consumer = mkdtempSync(join(tmpdir(), 'bpd-bpmnlint-'));

    const target = join(consumer, 'node_modules', ...pkg.name.split('/'));

    mkdirSync(target, { recursive: true });

    for (const entry of [ 'package.json', ...pkg.files ]) {
      cpSync(resolve(ROOT, entry), join(target, entry), { recursive: true });
    }
  });

  after(() => {
    rmSync(consumer, { recursive: true, force: true });
  });

  it('bpmnlint is an optional peer and no dependency', () => {
    assert.ok(pkg.peerDependencies.bpmnlint);
    assert.equal(pkg.peerDependenciesMeta.bpmnlint.optional, true);
    assert.equal(pkg.dependencies, undefined);
  });

  it('the consumer has no bpmnlint', () => {
    assert.ok(!existsSync(join(consumer, 'node_modules', 'bpmnlint')));

    assert.throws(() => run(consumer, 'await import("bpmnlint");'), /ERR_MODULE_NOT_FOUND/);
  });

  it('the export loads and exposes the module', () => {
    const output = run(consumer, `
      const namespace = await import(${JSON.stringify(BPMNLINT)});

      console.log(JSON.stringify(namespace.default.__init__));
    `);

    assert.equal(output, '["bpmPlusDiagnosticsBpmnlintSource"]');
  });

  it('the conversion works without bpmnlint', () => {
    const output = run(consumer, `
      const { findingsFromReports, reportsFromLintingIssues } = await import(${JSON.stringify(BPMNLINT)});

      const findings = findingsFromReports(reportsFromLintingIssues({
        Task_1: [ { id: 'Task_1', rule: 'sample-rule', message: 'Synthetic message', category: 'warn' } ]
      }));

      console.log(findings[0].key + ' ' + findings[0].severity);
    `);

    assert.equal(output, 'sample-rule:Task_1:Synthetic message warning');
  });

  it('a linter of the host works without bpmnlint', () => {
    const output = run(consumer, `
      const { createLinter } = await import(${JSON.stringify(BPMNLINT)});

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

  it('only the standalone linter that needs bpmnlint fails', () => {
    const output = run(consumer, `
      const { createLinter } = await import(${JSON.stringify(BPMNLINT)});

      try {
        await createLinter({ config: { rules: {} }, resolver: {} });

        console.log('no error');
      } catch (error) {
        console.log(error.message + ' | ' + error.cause.code);
      }
    `);

    assert.match(output, /could not load the optional peer "bpmnlint"/);
    assert.match(output, /\| ERR_MODULE_NOT_FOUND$/);
  });
});

describe('"./bpmnlint" in this repository', () => {

  it('loads the installed bpmnlint on demand', () => {
    const output = run(ROOT, `
      const { createLinter } = await import(${JSON.stringify(BPMNLINT)});

      const linter = await createLinter({ config: { rules: {} }, resolver: { resolveRule() {}, resolveConfig() {} } });

      console.log(linter.constructor.name + ' ' + typeof linter.lint);
    `);

    assert.equal(output, 'Linter function');
  });
});
