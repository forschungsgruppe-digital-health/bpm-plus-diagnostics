// Type test of the finding contract (issue #5).
//
// TypeScript compiles a small consumer, `test/types/consumer.ts`. The consumer
// imports `.` and `./types` through the package name. This test is part of
// `npm run test:node`, so it is part of `npm run verify`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { ROOT, pkg } from './helpers.mjs';

const require = createRequire(import.meta.url);

const typescriptManifest = require.resolve('typescript/package.json');
const TSC = resolve(dirname(typescriptManifest), require(typescriptManifest).bin.tsc);

const PROJECT = resolve(ROOT, 'test/types');

function compile(project) {
  const result = spawnSync(process.execPath, [ TSC, '--noEmit', '--pretty', 'false', '-p', project ], {
    cwd: ROOT,
    encoding: 'utf8'
  });

  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('type declarations', () => {

  it('typescript is a devDependency only', () => {
    assert.ok(pkg.devDependencies.typescript);
    assert.equal(pkg.dependencies, undefined);
    assert.equal(pkg.peerDependencies.typescript, undefined);
  });

  it('has a script for the type test', () => {
    assert.equal(pkg.scripts['test:types'], 'tsc --noEmit -p test/types');
  });

  it('the consumer imports "." and "./types" through the package name', () => {
    const consumer = readFileSync(join(PROJECT, 'consumer.ts'), 'utf8');

    assert.ok(consumer.includes(`from '${pkg.name}/types'`));
    assert.ok(consumer.includes(`from '${pkg.name}'`));
  });

  it('the consumer compiles', () => {
    const { status, output } = compile(PROJECT);

    assert.equal(status, 0, output);
  });

  describe('negative control', () => {

    // A consumer with a wrong severity, inside the type test project folder so
    // that the package name resolves the same way.
    let folder;

    before(() => {
      folder = mkdtempSync(join(PROJECT, '.negative-'));

      writeFileSync(join(folder, 'tsconfig.json'), JSON.stringify({
        extends: '../tsconfig.json',
        files: [ 'broken.ts' ]
      }));

      writeFileSync(join(folder, 'broken.ts'), [
        `import type { Severity } from '${pkg.name}/types';`,
        '',
        'export const severity: Severity = \'warn\';',
        ''
      ].join('\n'));
    });

    after(() => {
      rmSync(folder, { recursive: true, force: true });
    });

    it('a consumer that breaks the contract does not compile', () => {
      assert.ok(existsSync(join(folder, 'broken.ts')));

      const { status, output } = compile(folder);

      assert.notEqual(status, 0);
      assert.match(output, /broken\.ts\(3,14\): error TS2322/);
      assert.doesNotMatch(output, /TS2307/, 'the package name must resolve');
    });
  });
});
