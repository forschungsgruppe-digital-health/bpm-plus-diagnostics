#!/usr/bin/env node
//
// Peer version matrix (K5).
//
// test/matrix.json is the single place that defines the peer versions.
// This tool installs one set of the matrix or checks the installed versions.
//
// Usage:
//   node tools/peer-matrix.mjs list <set>      print the npm specs of a set
//   node tools/peer-matrix.mjs install <set>   npm install --no-save the set, then check it
//   node tools/peer-matrix.mjs check <set>     compare node_modules with the set
//
// The exit code is the decision. 0 means the set is installed, 1 means it is not.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const MATRIX_FILE = resolve(ROOT, 'test/matrix.json');

/**
 * @typedef {{ sets: string[], peers: Record<string, Record<string, string>> }} Matrix
 */

/**
 * @param {string} [file]
 * @return {Matrix}
 */
export function loadMatrix(file = MATRIX_FILE) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/**
 * Peer versions of one set.
 *
 * @param {Matrix} matrix
 * @param {string} set
 * @return {Record<string, string>} peer name to exact version
 */
export function versionsOf(matrix, set) {
  if (!matrix.sets.includes(set)) {
    throw new Error(`unknown matrix set "${set}". Known sets: ${matrix.sets.join(', ')}`);
  }

  const versions = {};

  for (const [ peer, entry ] of Object.entries(matrix.peers)) {
    if (typeof entry[set] !== 'string' || !/^\d+\.\d+\.\d+$/.test(entry[set])) {
      throw new Error(`peer "${peer}" has no exact version for the set "${set}"`);
    }

    versions[peer] = entry[set];
  }

  return versions;
}

/**
 * npm install specs of one set, for example "bpmn-js@18.9.1".
 *
 * @param {Matrix} matrix
 * @param {string} set
 * @return {string[]}
 */
export function specsOf(matrix, set) {
  return Object.entries(versionsOf(matrix, set)).map(([ peer, version ]) => `${peer}@${version}`);
}

/**
 * Version of a peer in node_modules, or null if it is not installed.
 *
 * @param {string} peer
 * @param {string} [root]
 * @return {string | null}
 */
export function installedVersion(peer, root = ROOT) {
  try {
    return JSON.parse(readFileSync(resolve(root, 'node_modules', peer, 'package.json'), 'utf8')).version;
  } catch {
    return null;
  }
}

/**
 * Compare the installed peers with one set.
 *
 * @param {Matrix} matrix
 * @param {string} set
 * @param {(peer: string) => string | null} [lookup]
 * @return {string[]} mismatches, empty if the set is installed
 */
export function checkInstalled(matrix, set, lookup = installedVersion) {
  const mismatches = [];

  for (const [ peer, expected ] of Object.entries(versionsOf(matrix, set))) {
    const actual = lookup(peer);

    if (actual !== expected) {
      mismatches.push(`${peer}: expected ${expected}, found ${actual || 'nothing'}`);
    }
  }

  return mismatches;
}

function main(argv) {
  const [ command, set ] = argv.slice(2);

  if (![ 'list', 'install', 'check' ].includes(command) || !set) {
    console.error('usage: node tools/peer-matrix.mjs <list|install|check> <set>');
    return 1;
  }

  let matrix, specs;
  try {
    matrix = loadMatrix();
    specs = specsOf(matrix, set);
  } catch (error) {
    console.error(error.message);
    return 1;
  }

  if (command === 'list') {
    console.log(specs.join('\n'));
    return 0;
  }

  if (command === 'install') {

    // --no-save keeps package.json untouched. The versions only live in node_modules.
    const result = spawnSync(
      'npm',
      [ 'install', '--no-save', '--no-audit', '--no-fund', ...specs ],
      { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' }
    );

    if (result.status !== 0) {
      console.error(`npm install failed for the set "${set}"`);
      return 1;
    }
  }

  const mismatches = checkInstalled(matrix, set);

  if (mismatches.length) {
    console.error(`peer set "${set}" is not installed:`);
    mismatches.forEach((mismatch) => console.error(' - ' + mismatch));
    return 1;
  }

  console.log(`peer set "${set}" is installed:`);
  specs.forEach((spec) => console.log(' - ' + spec));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv);
}
