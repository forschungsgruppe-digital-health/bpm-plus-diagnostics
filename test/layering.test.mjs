// Guards for the dependency rules of arc42 section 5.2 (issue #49).
//
// Every folder of `src` is a building block. The table says which other
// folders a building block may import. The allow-list names the single files
// that may do more. Keep it short. An entry that no import needs fails, so the
// list shrinks with the code.
//
// A type import in a JSDoc comment is no dependency. It does not exist at
// runtime. The tests strip the comments.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, SUBPATHS, pkg } from './helpers.mjs';

/**
 * The folders that the files of a folder may import, besides their own.
 *
 * @type {Record<string, string[]>}
 */
const MAY_IMPORT = {

  // Everything may import the core. The core imports nothing.
  core: [],
  types: [],

  // Internal. No subpath export names it. Only the displays import it.
  shared: [ 'core' ],

  // Sources
  bpmnlint: [ 'core' ],
  dmnlint: [ 'core' ],
  import: [ 'core' ],

  // Displays
  canvas: [ 'core', 'shared' ],
  'findings-list': [ 'core', 'shared' ],
  host: [ 'core', 'shared' ],
  'properties-panel': [ 'core', 'shared' ]
};

/** The folders that no subpath export names. */
const INTERNAL = [ 'shared' ];

/**
 * The files that import more than the table allows.
 *
 * @type {Record<string, string[]>}
 */
const ALLOW_LIST = {

  // The DMN coordinator composes sources and displays. Its home is the open
  // question 17-1. See ADR-0007.
  'dmnlint/DmnDiagnostics.js': [
    'findings-list/list.js',
    'findings-list/module.js',
    'import/dmn.js'
  ],

  // Edges that issue #49 removes.
  'dmnlint/DmnlintSource.js': [ 'bpmnlint/findings.js' ],
  'dmnlint/linter.js': [ 'bpmnlint/linter.js' ],
  'findings-list/BpmPlusDiagnosticsFindingsList.js': [ 'properties-panel/entries.js' ]
};

/**
 * The files that load an optional peer on demand. The name of the peer is a
 * variable there, so no bundler resolves it.
 */
const LOADS_ON_DEMAND = [ 'bpmnlint/linter.js' ];

const FILES = readdirSync(resolve(ROOT, 'src'), { recursive: true })
  .map((file) => String(file).replaceAll('\\', '/'))
  .filter((file) => file.endsWith('.js'))
  .sort();

const folderOf = (file) => file.split('/')[0];

const read = (file) => readFileSync(resolve(ROOT, 'src', file), 'utf8');

const withoutComments = (code) => code
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');

/** The specifiers of every import and re-export with a literal name. */
function specifiersOf(code) {
  return [ ...withoutComments(code).matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g) ]
    .map((match) => match[2]);
}

/** The files of `src` that a file imports, relative to `src`. */
function importsOf(file, code) {
  return specifiersOf(code)
    .filter((specifier) => specifier.startsWith('.'))
    .map((specifier) => posix.join(posix.dirname(file), specifier));
}

/** The imports of a file that neither the table nor the allow-list covers. */
function violationsOf(file, code) {
  const folder = folderOf(file);

  return importsOf(file, code).filter((target) => {
    return folderOf(target) !== folder
      && !MAY_IMPORT[folder].includes(folderOf(target))
      && !(ALLOW_LIST[file] || []).includes(target);
  });
}

describe('layering (arc42 5.2)', () => {

  it('knows every folder of src', () => {
    assert.ok(FILES.length > 60);
    assert.deepEqual([ ...new Set(FILES.map(folderOf)) ].sort(), Object.keys(MAY_IMPORT).sort());
  });

  it('exports no internal folder', () => {
    const exported = SUBPATHS.map((subpath) => pkg.exports[subpath].default.split('/')[2]);

    assert.deepEqual(Object.keys(MAY_IMPORT).filter((folder) => !exported.includes(folder)), INTERNAL);
  });

  it('knows every subpath export', () => {
    for (const subpath of SUBPATHS) {
      const folder = pkg.exports[subpath].default.split('/')[2];

      assert.ok(Object.hasOwn(MAY_IMPORT, folder), subpath);
    }
  });

  for (const folder of Object.keys(MAY_IMPORT)) {

    it(`src/${folder} imports ${[ 'itself', ...MAY_IMPORT[folder] ].join(' and ')} only, apart from the allow-list`, () => {
      const violations = FILES
        .filter((file) => folderOf(file) === folder)
        .flatMap((file) => violationsOf(file, read(file)).map((target) => `${file} imports ${target}`));

      assert.deepEqual(violations, []);
    });
  }

  it('needs every entry of the allow-list', () => {
    for (const [ file, targets ] of Object.entries(ALLOW_LIST)) {
      const imported = importsOf(file, read(file));

      for (const target of targets) {
        assert.ok(imported.includes(target), `${file} does not import ${target} any more`);
        assert.ok(!MAY_IMPORT[folderOf(file)].includes(folderOf(target)), `the table allows ${target} already`);
      }
    }
  });

  it('loads the internal folders without a DOM and without a side effect', async () => {
    assert.equal(typeof globalThis.document, 'undefined');

    for (const file of FILES.filter((name) => INTERNAL.includes(folderOf(name)))) {
      const code = withoutComments(read(file));

      assert.doesNotMatch(code, /\b(window|globalThis|customElements)\b/, `${file} touches a global`);
      assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|domify/, `${file} parses markup`);
      assert.doesNotMatch(code, /__init__|__depends__|\$inject/, `${file} declares a diagram-js module`);

      await assert.doesNotReject(import(new URL(`../src/${file}`, import.meta.url)), file);
    }
  });

  it('imports no package, so every building block loads without an optional peer', () => {
    for (const file of FILES) {
      assert.deepEqual(specifiersOf(read(file)).filter((specifier) => !specifier.startsWith('.')), [], file);
      assert.doesNotMatch(withoutComments(read(file)), /\brequire\s*\(/, file);
    }
  });

  it('loads a package on demand in one place only', () => {
    const files = FILES.filter((file) => /\bimport\s*\(/.test(withoutComments(read(file))));

    assert.deepEqual(files, LOADS_ON_DEMAND);
  });

  it('negative control: finds an edge that the rules forbid', () => {
    const violations = (file, code) => violationsOf(file, code);

    assert.deepEqual(violations('host/banner.js', 'import { a } from \'../import/names.js\';'), [ 'import/names.js' ]);
    assert.deepEqual(violations('import/dmn.js', 'export * from "../canvas/index.js";'), [ 'canvas/index.js' ]);
    assert.deepEqual(violations('core/store.js', 'import \'../types/index.js\';'), [ 'types/index.js' ]);
    assert.deepEqual(violations('canvas/a.js', 'const a = await import(\'../host/index.js\');'), [ 'host/index.js' ]);

    assert.deepEqual(violations('host/banner.js', 'import { a } from \'../core/names.js\';'), []);
    assert.deepEqual(violations('host/banner.js', 'import { a } from \'./notice.js\';'), []);
    assert.deepEqual(violations('host/banner.js', '/** @typedef {import(\'../import/findings.js\').A} A */'), []);
  });
});
