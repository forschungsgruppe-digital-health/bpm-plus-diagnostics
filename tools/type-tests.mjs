#!/usr/bin/env node
// Runs every type test project (`npm run test:types`).
//
// A project is a `tsconfig.json` in `test/types` or in one of its direct
// subfolders. `test/types` itself compiles without the DOM library. A display
// module that names DOM types has a project of its own that adds the library.
//
// The exit code is 0 if every project compiles.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = resolve(ROOT, 'test/types');

const require = createRequire(import.meta.url);

/**
 * The type test projects, the base project first.
 *
 * @param {string} [folder]
 *
 * @return {string[]} absolute folders
 */
export function findProjects(folder = TYPES) {
  const nested = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => join(folder, entry.name))
    .filter((path) => existsSync(join(path, 'tsconfig.json')))
    .sort();

  return [ folder, ...nested ];
}

function tscPath() {
  const manifest = require.resolve('typescript/package.json');

  return resolve(dirname(manifest), require(manifest).bin.tsc);
}

function main() {
  const tsc = tscPath();

  let failed = 0;

  for (const project of findProjects()) {
    const name = relative(ROOT, project);
    const result = spawnSync(process.execPath, [ tsc, '--noEmit', '--pretty', 'false', '-p', project ], {
      cwd: ROOT,
      encoding: 'utf8'
    });

    if (result.status === 0) {
      console.log(`ok      ${name}`);
    } else {
      failed++;
      console.error(`failed  ${name}\n${result.stdout}${result.stderr}`);
    }
  }

  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
