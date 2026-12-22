// Type test of the import source (issue #9).
//
// TypeScript compiles `test/types/import/import.ts`. The file imports
// `./import` through the package name. This test is part of `npm run test:node`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg } from './helpers.mjs';

const require = createRequire(import.meta.url);

const typescriptManifest = require.resolve('typescript/package.json');
const TSC = resolve(dirname(typescriptManifest), require(typescriptManifest).bin.tsc);

const PROJECT = resolve(ROOT, 'test/types/import');

describe('type declarations of "./import"', () => {

  it('the consumer imports "./import" through the package name', () => {
    const consumer = readFileSync(join(PROJECT, 'import.ts'), 'utf8');

    assert.ok(consumer.includes(`from '${pkg.name}/import'`));
  });

  it('the consumer compiles', () => {
    const result = spawnSync(process.execPath, [ TSC, '--noEmit', '--pretty', 'false', '-p', PROJECT ], {
      cwd: ROOT,
      encoding: 'utf8'
    });

    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  });

  it('declares every runtime export', async () => {
    const namespace = await import(`${pkg.name}/import`);
    const declarations = readFileSync(resolve(ROOT, 'types/import.d.ts'), 'utf8');

    for (const name of Object.keys(namespace)) {
      if (name === 'default') {
        assert.match(declarations, /export default /);
      } else {
        assert.match(declarations, new RegExp(`export (declare )?(const|function|class) ${name}\\b`), name);
      }
    }
  });
});
