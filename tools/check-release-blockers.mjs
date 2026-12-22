#!/usr/bin/env node
//
// List what still blocks a release.
//
// The blockers are decisions of the maintainers, see docs/release-checklist.md.
// The check only reads files. It never tags, never publishes and never talks
// to a registry.
//
// The check runs in three places (question 21-4 in docs/open-questions.md):
//
//   npm run release:check   The manual script. It always checks.
//   the publish jobs        The jobs `publish-github-packages` and `stage-npmjs`
//                           of the release workflow run the manual script
//                           before they publish.
//   npm run release:gate    A step of `npm run verify`. It checks only when the
//                           switch in tools/release-gate.json is on. The switch
//                           goes on with the commit that names the copyright
//                           holder in LICENSE.
//
// Usage:
//   node tools/check-release-blockers.mjs          check
//   node tools/check-release-blockers.mjs --gate   check if the switch is on
//
// BPD_RELEASE_CHECK=1 or =0 overrides the switch for one run of the gate.
// The exit code is the decision. 0 means no known blocker is left, or the
// gate is off.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The committed switch of the gate, relative to the repository root.
export const GATE_FILE = 'tools/release-gate.json';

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

/**
 * Blockers in the lock file. Release Please updates its version together with
 * package.json. A lock file with another version was edited by hand.
 *
 * @param {Record<string, any>} pkg
 * @param {Record<string, any> | null} lock content of package-lock.json, or null if there is none
 *
 * @return {string[]}
 */
export function checkLockVersion(pkg, lock) {
  if (!lock) {
    return [ 'package-lock.json is missing. The workflows install with `npm ci`.' ];
  }

  const versions = [ lock.version, lock.packages?.['']?.version ];

  if (versions.some((version) => version !== pkg.version)) {
    return [
      `package.json has the version ${pkg.version}, package-lock.json has ${[ ...new Set(versions) ].join(' and ')}.`
    ];
  }

  return [];
}

/**
 * Whether the step of `npm run verify` checks. The environment wins over the
 * committed switch.
 *
 * @param {{ verify?: unknown }} gate content of tools/release-gate.json
 * @param {Record<string, string | undefined>} [env]
 *
 * @return {boolean}
 */
export function gateEnabled(gate, env = process.env) {
  if (env.BPD_RELEASE_CHECK === '1') {
    return true;
  }

  if (env.BPD_RELEASE_CHECK === '0') {
    return false;
  }

  return gate.verify === true;
}

function main(argv) {
  const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');
  const readJson = (file) => JSON.parse(read(file));

  if (argv.includes('--gate') && !gateEnabled(readJson(GATE_FILE))) {
    console.log(`Release check skipped. The switch "verify" in ${GATE_FILE} is off.`);
    console.log('It goes on once LICENSE names the copyright holder. `npm run release:check` always checks.');
    return;
  }

  const pkg = readJson('package.json');

  const blockers = [
    ...checkLicense(read('LICENSE')),
    ...checkVersion(pkg, readJson('.release-please-manifest.json')),
    ...checkLockVersion(pkg, existsSync(resolve(ROOT, 'package-lock.json')) ? readJson('package-lock.json') : null)
  ];

  if (blockers.length) {
    console.error('Release blockers, see docs/release-checklist.md:');
    blockers.forEach((blocker) => console.error(`  - ${blocker}`));
    process.exit(1);
  }

  console.log('No release blocker found. Go through docs/release-checklist.md for the manual steps.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}
