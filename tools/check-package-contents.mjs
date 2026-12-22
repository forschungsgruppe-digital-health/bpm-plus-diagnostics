#!/usr/bin/env node
//
// Check the files that `npm pack` puts into the tarball (`npm run pack:check`).
//
// The policy is an allow-list. The package ships the library source, the type
// declarations and the files that npm always adds. Nothing else is required.
// CHANGELOG.md is tolerated.
//
// Usage: node tools/check-package-contents.mjs
// The exit code is the decision. 0 means the tarball holds only intended files.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The value of "files" in package.json.
export const PUBLISHED_FOLDERS = Object.freeze([ 'src', 'types' ]);

// Files at the top level. npm adds package.json, the README and the licence on
// its own. Release Please writes CHANGELOG.md with the first release. npm 11 does
// not pack it, because "files" does not name it. Older npm versions did. The
// policy tolerates the file, it does not require it.
export const REQUIRED_TOP_LEVEL = Object.freeze([ 'LICENSE', 'README.md', 'package.json' ]);
export const OPTIONAL_TOP_LEVEL = Object.freeze([ 'CHANGELOG.md' ]);

// What a published folder may hold.
export const ALLOWED_PATTERNS = Object.freeze({
  src: /^src\/[\w/.-]+\.(js|css)$/,
  types: /^types\/[\w.-]+\.d\.ts$/
});

// A test file never belongs into the tarball, wherever it lies.
export const TEST_FILE = /(^|\/)(__tests__|test|tests)\/|\.(test|spec)\.[cm]?[jt]s$/;

// The tarball stays small. A screenshot or a bundle would exceed this at once.
export const MAX_UNPACKED_BYTES = 1024 * 1024;

/**
 * The files of the tarball, as `npm pack --dry-run` reports them.
 *
 * Nothing is written and nothing is uploaded. Lifecycle scripts do not run.
 *
 * @param {string} [cwd]
 *
 * @return {{ name: string, version: string, files: string[], unpackedSize: number }}
 */
export function packList(cwd = ROOT) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  const output = execFileSync(npm, [ 'pack', '--dry-run', '--json', '--ignore-scripts' ], {
    cwd,
    encoding: 'utf8',
    stdio: [ 'ignore', 'pipe', 'pipe' ]
  });

  const [ report ] = JSON.parse(output);

  return {
    name: report.name,
    version: report.version,
    files: report.files.map((file) => file.path).sort(),
    unpackedSize: report.unpackedSize
  };
}

/**
 * Every file below a folder, relative to the root, with forward slashes.
 *
 * @param {string} folder
 * @param {string} [root]
 *
 * @return {string[]}
 */
export function filesBelow(folder, root = ROOT) {
  return readdirSync(resolve(root, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/**
 * The files that the "exports" map of a package.json points to.
 *
 * @param {Record<string, any>} pkg
 *
 * @return {string[]} paths without the leading "./"
 */
export function exportTargets(pkg) {
  const targets = [];

  const collect = (value) => {
    if (typeof value === 'string') {
      targets.push(value.replace(/^\.\//, ''));
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(collect);
    }
  };

  collect(pkg.exports);

  return [ ...new Set(targets) ].sort();
}

/**
 * Check a file list against the policy.
 *
 * @param {string[]} files paths inside the tarball
 * @param {Object} [options]
 * @param {Record<string, any>} [options.pkg] the package.json of the package
 * @param {string[]} [options.expected] the files that must be in the tarball
 * @param {number} [options.unpackedSize]
 *
 * @return {string[]} violations, empty if the list follows the policy
 */
export function checkPackContents(files, { pkg, expected = [], unpackedSize } = {}) {
  const errors = [];
  const topLevel = [ ...REQUIRED_TOP_LEVEL, ...OPTIONAL_TOP_LEVEL ];

  for (const file of files) {
    const folder = file.includes('/') ? file.split('/')[0] : null;

    if (folder === null) {
      if (!topLevel.includes(file)) {
        errors.push(`unexpected file at the top level: ${file}`);
      }

      continue;
    }

    if (!PUBLISHED_FOLDERS.includes(folder)) {
      errors.push(`file outside the published folders (${PUBLISHED_FOLDERS.join(', ')}): ${file}`);

      continue;
    }

    if (TEST_FILE.test(file)) {
      errors.push(`test file in the tarball: ${file}`);
    } else if (!ALLOWED_PATTERNS[folder].test(file)) {
      errors.push(`unexpected file type in ${folder}/: ${file}`);
    }
  }

  for (const file of REQUIRED_TOP_LEVEL) {
    if (!files.includes(file)) {
      errors.push(`missing file: ${file}`);
    }
  }

  for (const file of expected) {
    if (!files.includes(file)) {
      errors.push(`missing file: ${file}`);
    }
  }

  if (pkg) {
    if (JSON.stringify(pkg.files) !== JSON.stringify(PUBLISHED_FOLDERS)) {
      errors.push(`"files" should be ${JSON.stringify(PUBLISHED_FOLDERS)}`);
    }

    for (const target of exportTargets(pkg)) {
      if (!files.includes(target)) {
        errors.push(`"exports" points to a file outside the tarball: ${target}`);
      }
    }
  }

  if (typeof unpackedSize === 'number' && unpackedSize > MAX_UNPACKED_BYTES) {
    errors.push(`the unpacked size ${unpackedSize} exceeds ${MAX_UNPACKED_BYTES} bytes`);
  }

  return errors;
}

/**
 * Run the check for the package in a folder.
 *
 * @param {string} [root]
 *
 * @return {{ errors: string[], files: string[], unpackedSize: number }}
 */
export function checkPackage(root = ROOT) {
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  const { files, unpackedSize } = packList(root);

  // Nothing of the published folders is lost on the way into the tarball.
  const expected = PUBLISHED_FOLDERS.flatMap((folder) => filesBelow(folder, root));

  return { errors: checkPackContents(files, { pkg, expected, unpackedSize }), files, unpackedSize };
}

function main() {
  const { errors, files, unpackedSize } = checkPackage();

  if (errors.length) {
    console.error('Package contents check failed:');
    errors.forEach((error) => console.error(`  - ${error}`));
    process.exit(1);
  }

  console.log(`Package contents OK: ${files.length} files, ${unpackedSize} bytes unpacked.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
