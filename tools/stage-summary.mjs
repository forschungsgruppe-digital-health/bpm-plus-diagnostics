#!/usr/bin/env node
//
// Print the summary of a staged version as Markdown.
//
// The job `stage-npmjs` stages the version. The job `stage-summary` runs this
// script. The input is a file with the output of `npm stage publish --json`. The
// summary shows the version, the tag, the stage id and the two commands for a
// maintainer. The script only reads the file. It never approves and never talks
// to a registry.
//
// npm staged the version before this script runs. A failure here would look like
// a failed release. The script therefore does not fail when npm names no stage
// id. The summary then says where to look.
//
// Usage:
//   node tools/stage-summary.mjs <file>
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { distTag } from './dist-tag.mjs';

const REGISTRY = 'https://registry.npmjs.org';

const STAGE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * The staged version inside the output of npm. npm puts it under the name of
 * the package.
 *
 * @param {string} output
 *
 * @return {{ name?: string, version?: string, stageId?: string }}
 */
export function readStaged(output) {
  try {
    const [ staged ] = Object.values(JSON.parse(output));

    return {
      name: staged.name,
      version: staged.version,
      stageId: STAGE_ID.test(staged.stageId) ? staged.stageId : undefined
    };
  } catch {
    return {};
  }
}

/**
 * The tag of the staged version. The output of npm does not name it. The job
 * takes it from the same rule and passes it to npm.
 *
 * @param {string | undefined} version
 *
 * @return {string | undefined}
 */
function readTag(version) {
  try {
    return distTag(version);
  } catch {
    return undefined;
  }
}

/**
 * The job summary as Markdown.
 *
 * @param {string} output output of `npm stage publish --json`
 *
 * @return {string}
 */
export function stageSummary(output) {
  const { name, version, stageId } = readStaged(output);
  const tag = readTag(version);

  const lines = [
    '## Staged on npmjs.com, not public yet',
    '',
    '| Point | Value |',
    '|---|---|',
    `| Package | ${name ? `\`${name}\`` : 'unknown'} |`,
    `| Version | ${version ? `\`${version}\`` : 'unknown'} |`,
    `| Tag | ${tag ? `\`${tag}\`` : 'unknown'} |`,
    `| Stage id | ${stageId ? `\`${stageId}\`` : 'unknown'} |`,
    ''
  ];

  if (!stageId) {
    lines.push(
      'npm staged the version, but its output names no stage id. Look for the version',
      'under "Staged Packages" in the avatar menu of npmjs.com. Do not run the job',
      '`stage-npmjs` again.',
      ''
    );
  }

  const id = stageId || '<stage-id>';

  lines.push(
    'A maintainer reviews the version and then approves or rejects it with 2FA. See',
    '`docs/release-checklist.md`.',
    '',
    '```sh',
    '# Approve. The version is then public.',
    `npm stage approve ${id} --registry ${REGISTRY}`,
    '',
    '# Reject. npm removes the staged version.',
    `npm stage reject ${id} --registry ${REGISTRY}`,
    '```'
  );

  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(stageSummary(readFileSync(process.argv[2], 'utf8')));
}
