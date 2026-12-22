#!/usr/bin/env node
//
// List what still blocks a release (`npm run release:check`).
//
// This is not a step of `npm run verify`. The blockers are decisions of the
// maintainers, see docs/release-checklist.md. The check only reads files. It
// never tags, never publishes and never talks to a registry.
//
// Usage: node tools/check-release-blockers.mjs
// The exit code is the decision. 0 means no known blocker is left.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Placeholders of the licence template, for example `<year>` or `<your name>`.
// An address in angle brackets, for example `<team@example.org>`, is none.
export const LICENSE_PLACEHOLDER = /<[^<>\n@/]+>/g;

/**
 * Blockers inside the licence text.
 *
 * @param {string} license
 *
 * @return {string[]}
 */
export function checkLicense(license) {
  const placeholders = [ ...new Set(license.match(LICENSE_PLACEHOLDER) || []) ];

  if (placeholders.length) {
    return [ `LICENSE holds the placeholder ${placeholders.join(' ')}. Name the copyright holder.` ];
  }

  if (!/^Copyright \(c\) \d{4}/m.test(license)) {
    return [ 'LICENSE has no line "Copyright (c) <year> <holder>".' ];
  }

  return [];
}

/**
 * Blockers in the version files. Release Please owns both. They must agree.
 *
 * @param {Record<string, any>} pkg
 * @param {Record<string, string>} manifest
 *
 * @return {string[]}
 */
export function checkVersion(pkg, manifest) {
  if (manifest['.'] !== pkg.version) {
    return [
      `package.json has the version ${pkg.version}, .release-please-manifest.json has ${manifest['.']}.`
    ];
  }

  return [];
}

function main() {
  const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

  const blockers = [
    ...checkLicense(read('LICENSE')),
    ...checkVersion(JSON.parse(read('package.json')), JSON.parse(read('.release-please-manifest.json')))
  ];

  if (blockers.length) {
    console.error('Release blockers, see docs/release-checklist.md:');
    blockers.forEach((blocker) => console.error(`  - ${blocker}`));
    process.exit(1);
  }

  console.log('No release blocker found. Go through docs/release-checklist.md for the manual steps.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
