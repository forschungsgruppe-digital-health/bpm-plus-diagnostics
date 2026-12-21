#!/usr/bin/env node
//
// Peer version matrix (K5).
//
// test/matrix.json is the single place that defines the peer versions.
// This tool installs one set of the matrix or checks the installed versions.
//
// A set also has companions. They are not peers. They are pinned so that a set
// is not mixed with newer transitive versions. dmn-js, for example, requires
// its view packages with a caret range. Without a pin, dmn-js 17.5.0 runs the
// newest dmn-js-drd 17.x and a second, newer copy of diagram-js.
//
// Usage:
//   node tools/peer-matrix.mjs list <set>      print the npm specs of a set
//   node tools/peer-matrix.mjs install <set>   npm install --no-save the set, then check it
//   node tools/peer-matrix.mjs check <set>     compare node_modules with the set
//
// The exit code is the decision. 0 means the set is installed, 1 means it is not.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const MATRIX_FILE = resolve(ROOT, 'test/matrix.json');

const EXACT_VERSION = /^\d+\.\d+\.\d+$/;

/**
 * @typedef {{
 *   sets: string[],
 *   peers: Record<string, Record<string, string>>,
 *   companions?: Record<string, Record<string, string>>
 * }} Matrix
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
    if (typeof entry[set] !== 'string' || !EXACT_VERSION.test(entry[set])) {
      throw new Error(`peer "${peer}" has no exact version for the set "${set}"`);
    }

    versions[peer] = entry[set];
  }

  return versions;
}

/**
 * Companion versions of one set. A companion without a version for the set
 * is not pinned in that set.
 *
 * @param {Matrix} matrix
 * @param {string} set
 * @return {Record<string, string>} package name to exact version
 */
export function companionsOf(matrix, set) {
  if (!matrix.sets.includes(set)) {
    throw new Error(`unknown matrix set "${set}". Known sets: ${matrix.sets.join(', ')}`);
  }

  const versions = {};

  for (const [ name, entry ] of Object.entries(matrix.companions || {})) {
    if (name in matrix.peers) {
      throw new Error(`companion "${name}" is already a peer`);
    }

    if (entry[set] === undefined) {
      continue;
    }

    if (typeof entry[set] !== 'string' || !EXACT_VERSION.test(entry[set])) {
      throw new Error(`companion "${name}" has no exact version for the set "${set}"`);
    }

    versions[name] = entry[set];
  }

  return versions;
}

/**
 * npm install specs of one set, for example "bpmn-js@18.9.1".
 * Peers come first, companions follow.
 *
 * @param {Matrix} matrix
 * @param {string} set
 * @return {string[]}
 */
export function specsOf(matrix, set) {
  return Object.entries({ ...versionsOf(matrix, set), ...companionsOf(matrix, set) })
    .map(([ name, version ]) => `${name}@${version}`);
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
 * Copies of packages below the top level of node_modules, for example
 * node_modules/dmn-js-drd/node_modules/diagram-js. npm nests a copy if a
 * dependent does not accept the top-level version.
 *
 * @param {string[]} names
 * @param {string} [root]
 * @return {{ name: string, version: string | null, path: string }[]}
 */
export function nestedCopies(names, root = ROOT) {
  const found = [];

  const read = (dir) => {
    try {

      // Symbolic links are workspaces. They are not part of the installed set.
      return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    } catch {
      return [];
    }
  };

  const visit = (packageDir, top) => {
    const modules = resolve(packageDir, 'node_modules');

    for (const entry of read(modules)) {
      if (entry.name.startsWith('.')) {
        continue;
      }

      const packages = entry.name.startsWith('@')
        ? read(resolve(modules, entry.name)).map((scoped) => `${entry.name}/${scoped.name}`)
        : [ entry.name ];

      for (const name of packages) {
        const dir = resolve(modules, name);

        if (!top && names.includes(name)) {
          let version = null;

          try {
            version = JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')).version;
          } catch {

            // Not a package. Report it without a version.
          }

          found.push({ name, version, path: relative(root, dir) });
        }

        visit(dir, false);
      }
    }
  };

  visit(root, true);

  return found;
}

/**
 * Compare the installed peers and companions with one set.
 *
 * A peer must also not exist a second time in another version. Otherwise a
 * part of the editors runs against a version that the set does not name.
 *
 * @param {Matrix} matrix
 * @param {string} set
 * @param {(name: string) => string | null} [lookup]
 * @param {(names: string[]) => { name: string, version: string | null, path: string }[]} [nested]
 * @return {string[]} mismatches, empty if the set is installed
 */
export function checkInstalled(matrix, set, lookup = installedVersion, nested = nestedCopies) {
  const mismatches = [];

  const peers = versionsOf(matrix, set);

  for (const [ name, expected ] of Object.entries({ ...peers, ...companionsOf(matrix, set) })) {
    const actual = lookup(name);

    if (actual !== expected) {
      mismatches.push(`${name}: expected ${expected}, found ${actual || 'nothing'}`);
    }
  }

  for (const { name, version, path } of nested(Object.keys(peers))) {
    if (version !== peers[name]) {
      mismatches.push(`${name}: expected ${peers[name]} only, found a second copy ${version || 'without a version'} in ${path}`);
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
