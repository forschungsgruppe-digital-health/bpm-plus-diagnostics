#!/usr/bin/env node
//
// Print the dist-tag for the version in package.json.
//
// A stable version gets `latest`. A release candidate gets `rc`, the identifier
// of its prerelease part. The job `pack` of the release workflow runs this script
// and hands the tag to both publish jobs. They pass it to npm. npm refuses to
// publish a prerelease version without a tag.
//
// A version that the release check refuses gets no tag. The script then prints
// the reason and fails, and the job stops before it packs.
//
// Usage:
//   node tools/dist-tag.mjs
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { checkVersionFormat } from './check-release-blockers.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The dist-tag of a version.
 *
 * @param {string} version
 *
 * @return {string}
 * @throws {Error} if the release check refuses the version
 */
export function distTag(version) {
  const errors = checkVersionFormat(version);

  if (errors.length) {
    throw new Error(errors.join('\n'));
  }

  // The check allows one form of a prerelease only, for example `rc.2`.
  const [ , prerelease ] = version.split('-');

  return prerelease ? prerelease.split('.')[0] : 'latest';
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    console.log(distTag(JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')).version));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
