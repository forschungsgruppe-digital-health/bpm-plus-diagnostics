#!/usr/bin/env node
//
// Check translations against the catalogue of the library.
//
// Usage: node tools/check-i18n.mjs [path/to/translation.js ...]
// Each module must export the translation as its default export. Without an
// argument the German example is checked. `--keys` prints the catalogue.
// The exit code is the decision. 0 means complete, 1 means problems.
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { KEYS, KEYS_BY_SUBPATH, checkTranslation } from './i18n-catalogue.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The translations that ship with the repository.
export const TRANSLATIONS = Object.freeze([ 'examples/i18n/de.js' ]);

async function main(argv) {
  if (argv.includes('--keys')) {
    for (const [ subpath, keys ] of Object.entries(KEYS_BY_SUBPATH)) {
      console.log(subpath);
      keys.forEach((key) => console.log(`  ${key}`));
    }

    return 0;
  }

  const files = argv.length > 2
    ? argv.slice(2).map((file) => resolve(file))
    : TRANSLATIONS.map((file) => resolve(ROOT, file));

  let failed = false;

  for (const file of files) {
    const name = relative(process.cwd(), file);

    let problems;

    try {
      const module = await import(pathToFileURL(file).href);

      problems = checkTranslation(module.default);
    } catch (error) {
      problems = [ `cannot load the module: ${error.message}` ];
    }

    if (problems.length) {
      failed = true;
      console.error(`${name}: ${problems.length} problem(s)`);
      problems.forEach((problem) => console.error(` - ${problem}`));
    } else {
      console.log(`${name}: covers all ${KEYS.length} keys`);
    }
  }

  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main(process.argv);
}
