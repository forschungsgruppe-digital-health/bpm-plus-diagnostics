// Guards for the dependency rules of arc42 section 5.2 (issue #49).
//
// Every folder of `src` is a building block. The table says which other
// folders a building block may import. One building block composes the others.
// The allow-list names single files that may do more. It is empty. An entry
// that no import needs fails, so the list shrinks with the code.
//
// A type import in a JSDoc comment is no dependency. It does not exist at
// runtime. The tests strip the comments.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, SUBPATHS, pkg, specifier } from './helpers.mjs';

/**
 * The folders that the files of a folder may import, besides their own.
 *
 * @type {Record<string, string[]>}
 */
const MAY_IMPORT = {

  // Everything may import the core. The core imports nothing.
  core: [],
  types: [],

  // Internal. No subpath export names them. `lint` is for the lint sources,
  // `shared` is for the displays.
  lint: [ 'core' ],
  shared: [ 'core' ],

  // Sources
  bpmnlint: [ 'core', 'lint' ],
  dmnlint: [ 'core', 'lint' ],
  import: [ 'core' ],

  // Displays
  canvas: [ 'core', 'shared' ],
  'findings-list': [ 'core', 'shared' ],
  host: [ 'core', 'shared' ],
  'properties-panel': [ 'core', 'shared' ],

  // The composition block. The DMN coordinator connects two sources and a
  // display. Nothing imports it. See ADR-0007.
  dmn: [ 'core', 'lint', 'shared', 'dmnlint', 'import', 'findings-list' ]
};

/** The folders that no subpath export names. */
const INTERNAL = [ 'lint', 'shared' ];

const SOURCES = [ 'bpmnlint', 'dmnlint', 'import' ];
const DISPLAYS = [ 'canvas', 'findings-list', 'host', 'properties-panel' ];

/** The one folder that may import sources and displays. */
const COMPOSITION = 'dmn';

/**
 * The files that import more than the table allows. Issue #57 removed the last
 * one. A new entry is a new exception to arc42 5.2 and needs a reason here.
 *
 * @type {Record<string, string[]>}
 */
const ALLOW_LIST = {};

/**
 * The files that load an optional peer on demand. The name of the peer is a
 * variable there, so no bundler resolves it.
 */
const LOADS_ON_DEMAND = [ 'lint/linter.js' ];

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

/** The entry file of a subpath export, relative to `src`. */
const entryOf = (subpath) => posix.relative('./src', pkg.exports[subpath].default);

/** Every file of `src` that a file reaches through static imports, itself included. */
function reachableFrom(file, seen = new Set()) {
  if (!seen.has(file)) {
    seen.add(file);

    importsOf(file, read(file)).forEach((target) => reachableFrom(target, seen));
  }

  return [ ...seen ].sort();
}

/**
 * Every file of `src` that Node loads for a subpath. A process of its own
 * imports the subpath through the package name and records each load.
 */
function loadedBy(subpath) {
  const output = execFileSync(process.execPath, [ '--input-type=module', '--eval', `
    import { registerHooks } from 'node:module';

    const urls = [];

    registerHooks({
      load(url, context, nextLoad) {
        urls.push(url);

        return nextLoad(url, context);
      }
    });

    await import(${JSON.stringify(specifier(subpath))});

    console.log(JSON.stringify(urls));
  ` ], { cwd: ROOT, encoding: 'utf8' });

  const source = new URL('../src/', import.meta.url).href;

  return JSON.parse(output)
    .filter((url) => url.startsWith(source))
    .map((url) => url.slice(source.length))
    .sort();
}

const foldersOf = (files) => [ ...new Set(files.map(folderOf)) ].sort();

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

  it('has one composition block, and nothing imports it', () => {
    const others = [ ...SOURCES, ...DISPLAYS ];

    assert.deepEqual(
      Object.keys(MAY_IMPORT).sort(),
      [ 'core', 'types', ...INTERNAL, ...others, COMPOSITION ].sort()
    );

    for (const [ folder, targets ] of Object.entries(MAY_IMPORT)) {
      if (folder !== COMPOSITION) {
        assert.deepEqual(targets.filter((target) => others.includes(target)), [], folder);
        assert.ok(!targets.includes(COMPOSITION), folder);
      }
    }

    // The coordinator is there. A renamed folder must not leave the rule empty.
    const composed = FILES.filter((file) => folderOf(file) === COMPOSITION)
      .flatMap((file) => importsOf(file, read(file)).map(folderOf));

    for (const target of [ 'dmnlint', 'import', 'findings-list' ]) {
      assert.ok(composed.includes(target), `src/${COMPOSITION} does not import ${target}`);
    }
  });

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

  describe('import graph of "./dmnlint" (issue #57)', () => {
    const files = reachableFrom(entryOf('./dmnlint'));

    it('reaches the core and the shared lint code only: no display, no other source, no coordinator', () => {
      const folders = foldersOf(files);

      for (const folder of [ ...DISPLAYS, 'shared', 'import', 'bpmnlint', COMPOSITION ]) {
        assert.ok(!folders.includes(folder), `./dmnlint reaches src/${folder}`);
      }

      assert.deepEqual(folders, [ 'core', 'dmnlint', 'lint' ]);
    });

    it('is what Node loads for the subpath', () => {
      assert.deepEqual(files, loadedBy('./dmnlint'));
    });

    it('negative control: the same walk finds the sources and the display behind "./dmn"', () => {
      const composed = reachableFrom(entryOf('./dmn'));

      assert.deepEqual(
        foldersOf(composed),
        [ 'core', 'dmn', 'dmnlint', 'findings-list', 'import', 'lint', 'shared' ]
      );
      assert.deepEqual(composed, loadedBy('./dmn'));
    });
  });

  it('negative control: finds an edge that the rules forbid', () => {
    const violations = (file, code) => violationsOf(file, code);

    assert.deepEqual(violations('host/banner.js', 'import { a } from \'../import/names.js\';'), [ 'import/names.js' ]);
    assert.deepEqual(violations('import/dmn.js', 'export * from "../canvas/index.js";'), [ 'canvas/index.js' ]);
    assert.deepEqual(violations('core/store.js', 'import \'../types/index.js\';'), [ 'types/index.js' ]);
    assert.deepEqual(violations('canvas/a.js', 'const a = await import(\'../host/index.js\');'), [ 'host/index.js' ]);

    // Nothing imports the composition block. It imports two sources and one display.
    assert.deepEqual(violations('dmnlint/index.js', 'export * from \'../dmn/index.js\';'), [ 'dmn/index.js' ]);
    assert.deepEqual(violations('host/banner.js', 'import \'../dmn/index.js\';'), [ 'dmn/index.js' ]);
    assert.deepEqual(violations('dmn/index.js', 'import \'../canvas/index.js\';'), [ 'canvas/index.js' ]);
    assert.deepEqual(violations('dmn/index.js', 'import \'../import/dmn.js\';'), []);

    assert.deepEqual(violations('host/banner.js', 'import { a } from \'../core/names.js\';'), []);
    assert.deepEqual(violations('host/banner.js', 'import { a } from \'./notice.js\';'), []);
    assert.deepEqual(violations('host/banner.js', '/** @typedef {import(\'../import/findings.js\').A} A */'), []);
  });
});
