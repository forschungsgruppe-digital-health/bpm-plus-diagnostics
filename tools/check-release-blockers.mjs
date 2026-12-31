#!/usr/bin/env node
//
// List what still blocks a release.
//
// The check reads the licence, the form of the version, the changelog entry
// before a release candidate and the files that hold the version. A version of this package is `X.Y.Z` or the release candidate
// `X.Y.Z-rc.N`. See docs/releasing.md.
// The check only reads files. It never tags, never publishes and never talks
// to a registry.
//
// The check runs in two places (decision "Release check" in docs/open-questions.md):
//
//   npm run release:check   The manual script. It always checks.
//   npm run release:gate    A step of `npm run verify`, so the gate of the
//                           release workflow runs it before the tag. It checks
//                           only when the switch in tools/release-gate.json is
//                           on. The switch is on since LICENSE names the
//                           copyright holder.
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

// The pattern for a SemVer 2.0.0 version that https://semver.org/ suggests. The
// groups are the three numbers, the prerelease and the build metadata.
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

// The one form of a prerelease here. The number counts up from 1.
const CANDIDATE = /^rc\.[1-9]\d*$/;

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
 * Blockers in the form of the version. A version of this package is a valid
 * SemVer version, either `X.Y.Z` or the release candidate `X.Y.Z-rc.N`.
 *
 * @param {string} version
 *
 * @return {string[]}
 */
export function checkVersionFormat(version) {
  const match = SEMVER.exec(version);

  if (!match) {
    return [ `The version ${version} is not valid SemVer. Use X.Y.Z or X.Y.Z-rc.N.` ];
  }

  const [ , , , , prerelease, build ] = match;

  if (prerelease !== undefined && !CANDIDATE.test(prerelease)) {
    return [ `The version ${version} has the prerelease ${prerelease}. Use rc.N, with N from 1.` ];
  }

  // npm drops the build metadata. The registries would hold another version
  // than the tag and the changelog name.
  if (build !== undefined) {
    return [ `The version ${version} has the build metadata ${build}. npm drops it. Use X.Y.Z or X.Y.Z-rc.N.` ];
  }

  return [];
}

// A version heading of CHANGELOG.md as Release Please writes it:
// `## [0.1.0-rc.2](…) (2026-12-22)` or `## 0.1.0 (2026-12-22)`.
const CHANGELOG_HEADING = /^## \[?v?(\d+\.\d+\.\d+[^\]\s(]*)/gm;

/**
 * Blockers in the number of a release candidate. `X.Y.Z-rc.N` with N above 1
 * follows `X.Y.Z-rc.(N-1)` in the changelog. Without the footer `Release-As`
 * Release Please keeps the suffix and counts the other numbers, for example
 * `0.1.1-rc.2` after `0.1.0-rc.2`. That version has a valid form, so only the
 * changelog shows the mistake. See docs/releasing.md#release-candidates.
 *
 * @param {string} version
 * @param {string | null} changelog content of CHANGELOG.md, or null if there is none
 *
 * @return {string[]}
 */
export function checkCandidateOrder(version, changelog) {
  const candidate = /^(\d+\.\d+\.\d+)-rc\.(\d+)$/.exec(version ?? '');

  if (!candidate || Number(candidate[2]) < 2 || changelog === null) {
    return [];
  }

  // The entry of the version itself is there on the release pull request and
  // after the release.
  const [ before ] = [ ...changelog.matchAll(CHANGELOG_HEADING) ]
    .map((heading) => heading[1])
    .filter((entry) => entry !== version);

  const expected = `${candidate[1]}-rc.${Number(candidate[2]) - 1}`;

  if (before !== undefined && before !== expected) {
    return [
      `The version ${version} follows ${before} in CHANGELOG.md, not ${expected}. ` +
      'Release Please counted it without the footer Release-As. Do not merge this release. ' +
      'See docs/releasing.md#release-candidates.'
    ];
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
    console.log(`Release check skipped. BPD_RELEASE_CHECK=0 or the switch "verify" in ${GATE_FILE} turns it off.`);
    console.log('`npm run release:check` always checks.');
    return;
  }

  const pkg = readJson('package.json');

  const blockers = [
    ...checkLicense(read('LICENSE')),
    ...checkVersionFormat(pkg.version),
    ...checkCandidateOrder(pkg.version, existsSync(resolve(ROOT, 'CHANGELOG.md')) ? read('CHANGELOG.md') : null),
    ...checkVersion(pkg, readJson('.release-please-manifest.json')),
    ...checkLockVersion(pkg, existsSync(resolve(ROOT, 'package-lock.json')) ? readJson('package-lock.json') : null)
  ];

  if (blockers.length) {
    console.error('Release blockers, see docs/releasing.md:');
    blockers.forEach((blocker) => console.error(`  - ${blocker}`));
    process.exit(1);
  }

  console.log('No release blocker found. docs/releasing.md has the steps of a release.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}
