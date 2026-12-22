import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function readJson(relativePath) {
  return JSON.parse(readFileSync(resolve(ROOT, relativePath), 'utf8'));
}

export const pkg = readJson('package.json');

// Subpath exports that resolve to a stylesheet. The host imports them itself.
export const STYLESHEETS = Object.keys(pkg.exports).filter((key) => key.endsWith('.css'));

// Subpath exports that must resolve to a module. "./package.json" is data.
export const SUBPATHS = Object.keys(pkg.exports)
  .filter((key) => key !== './package.json' && !STYLESHEETS.includes(key));

export function specifier(subpath) {
  return subpath === '.' ? pkg.name : `${pkg.name}/${subpath.slice(2)}`;
}
