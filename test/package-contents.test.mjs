// Guards for the contents of the published package (issue #21).
//
// `npm pack --dry-run` reports the files of the tarball. Nothing is written and
// nothing is published. The policy is an allow-list: the library source, the
// type declarations, the README and the licence. The changelog is tolerated.
// npm 11 does not pack it, because "files" does not name it.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { before, describe, it } from 'node:test';

import {
  MAX_UNPACKED_BYTES,
  OPTIONAL_TOP_LEVEL,
  PUBLISHED_FOLDERS,
  REQUIRED_TOP_LEVEL,
  checkPackContents,
  checkPackage,
  exportTargets,
  filesBelow,
  packList
} from '../tools/check-package-contents.mjs';
import { ROOT, pkg, readJson } from './helpers.mjs';

describe('package contents', () => {

  let pack;

  before(() => {
    pack = packList();
  });

  it('packs this package in its current version', () => {
    assert.equal(pack.name, pkg.name);
    assert.equal(pack.version, pkg.version);
  });

  it('publishes exactly the folders src and types', () => {
    assert.deepEqual(pkg.files, [ 'src', 'types' ]);
    assert.deepEqual(pkg.files, [ ...PUBLISHED_FOLDERS ]);
  });

  it('has no .npmignore that could override "files"', () => {
    assert.ok(!existsSync(resolve(ROOT, '.npmignore')));

    for (const folder of PUBLISHED_FOLDERS) {
      assert.deepEqual(filesBelow(folder).filter((file) => /(^|\/)\.(npm|git)ignore$/.test(file)), []);
    }
  });

  it('the tarball holds exactly the intended files', () => {
    const expected = [
      ...REQUIRED_TOP_LEVEL,
      ...PUBLISHED_FOLDERS.flatMap((folder) => filesBelow(folder))
    ].sort();

    // Whether npm packs an existing CHANGELOG.md depends on the npm version.
    // The gate of a release runs this test after Release Please wrote the file.
    assert.deepEqual(pack.files.filter((file) => !OPTIONAL_TOP_LEVEL.includes(file)), expected);
  });

  it('the tarball holds the README, the licence and package.json', () => {
    for (const file of [ 'README.md', 'LICENSE', 'package.json' ]) {
      assert.ok(pack.files.includes(file), `${file} is missing`);
    }
  });

  for (const folder of [
    'test',
    'demo',
    '.cache',
    'docs',
    'examples',
    'tools',
    'skills',
    '.github',
    '.devcontainer',
    '.claude',
    '.agents',
    'node_modules'
  ]) {

    it(`the tarball holds nothing from ${folder}/`, () => {
      assert.deepEqual(pack.files.filter((file) => file.startsWith(`${folder}/`)), []);
    });
  }

  it('the tarball holds no test, no config and no agent file', () => {
    const unwanted = pack.files.filter((file) => (
      /\.(test|spec)\./.test(file) ||
      /(^|\/)(AGENTS|CLAUDE|CONTRIBUTING)\.md$/.test(file) ||
      /(^|\/)(eslint|vitest|vite)\.config\./.test(file) ||
      /release-please/.test(file) ||
      /\.(png|jpe?g|gif|html|map|tgz|bpmn|dmn)$/.test(file)
    ));

    assert.deepEqual(unwanted, []);
  });

  it('src holds JavaScript and stylesheets only, types holds declarations only', () => {
    for (const file of pack.files.filter((entry) => entry.startsWith('src/'))) {
      assert.match(file, /\.(js|css)$/);
    }

    for (const file of pack.files.filter((entry) => entry.startsWith('types/'))) {
      assert.match(file, /\.d\.ts$/);
    }
  });

  it('every target of "exports" is part of the tarball', () => {
    const targets = exportTargets(pkg);

    // Ten modules with their declarations, four stylesheets, package.json.
    assert.equal(targets.length, 10 * 2 + 4 + 1);

    for (const target of targets) {
      assert.ok(pack.files.includes(target), `${target} is not packed`);
    }
  });

  it('the tarball stays small', () => {
    assert.ok(pack.unpackedSize > 0);
    assert.ok(pack.unpackedSize < MAX_UNPACKED_BYTES, `${pack.unpackedSize} bytes unpacked`);
  });

  it('the deployment view names the files of the tarball', () => {
    const files = pack.files.filter((file) => !OPTIONAL_TOP_LEVEL.includes(file));
    const count = (pattern) => files.filter((file) => pattern.test(file)).length;

    const checklist = readFileSync(resolve(ROOT, 'docs/arc42/07_deployment_view.md'), 'utf8').replace(/\s+/g, ' ');
    const [ , total, size ] = /`npm pack --dry-run` listed (\d+) files with about (\d+) kB unpacked/.exec(checklist) || [];

    assert.equal(Number(total), files.length);

    // The size moves with every change of a source file. A rough value is enough.
    assert.ok(Math.abs(Number(size) * 1000 - pack.unpackedSize) < pack.unpackedSize / 10, `${size} kB, ${pack.unpackedSize} bytes`);

    for (const row of [
      `| \`package.json\`, \`README.md\`, \`LICENSE\` | ${count(/^[^/]+$/)} |`,
      `| \`src/\` | ${count(/^src\/.*\.js$/)} JavaScript files and ${count(/^src\/.*\.css$/)} stylesheets |`,
      `| \`types/\` | ${count(/^types\/.*\.d\.ts$/)} declaration files |`
    ]) {
      assert.ok(checklist.includes(row), row);
    }
  });

  it('the package is public by its manifest and has no install hooks', () => {
    assert.notEqual(pkg.private, true);
    assert.equal(pkg.bin, undefined);

    for (const hook of [
      'preinstall',
      'install',
      'postinstall',
      'prepare',
      'prepack',
      'postpack',
      'prepublish',
      'prepublishOnly',
      'publish',
      'postpublish'
    ]) {
      assert.equal(pkg.scripts[hook], undefined, `unexpected lifecycle script "${hook}"`);
    }
  });

  it('the demo workspace is private and never published', () => {
    const demo = readJson('demo/package.json');

    assert.equal(demo.private, true);
    assert.equal(demo.version, '0.0.0');
    assert.deepEqual(pkg.workspaces, [ 'demo' ]);
  });

  describe('gate', () => {

    it('the check passes for this package', () => {
      assert.deepEqual(checkPackage().errors, []);
    });

    it('the check passes once Release Please has written CHANGELOG.md', (t) => {
      const root = mkdtempSync(join(tmpdir(), 'bpd-pack-'));

      t.after(() => rmSync(root, { recursive: true, force: true }));

      mkdirSync(join(root, 'src'));
      mkdirSync(join(root, 'types'));

      writeFileSync(join(root, 'package.json'), JSON.stringify({
        name: 'bpd-pack-fixture',
        version: '0.1.1',
        type: 'module',
        files: [ ...PUBLISHED_FOLDERS ],
        exports: { '.': { types: './types/index.d.ts', default: './src/index.js' } }
      }));
      writeFileSync(join(root, 'src/index.js'), 'export {};\n');
      writeFileSync(join(root, 'types/index.d.ts'), 'export {};\n');
      writeFileSync(join(root, 'README.md'), '# Fixture\n');
      writeFileSync(join(root, 'LICENSE'), 'MIT License\n');
      writeFileSync(join(root, 'CHANGELOG.md'), '# Changelog\n');

      const { errors, files } = checkPackage(root);

      assert.deepEqual(errors, []);
      assert.deepEqual(
        files.filter((file) => !OPTIONAL_TOP_LEVEL.includes(file)),
        [ 'LICENSE', 'README.md', 'package.json', 'src/index.js', 'types/index.d.ts' ]
      );
    });

    it('has a script that is a step of the quality gate', () => {
      assert.equal(pkg.scripts['pack:check'], 'node tools/check-package-contents.mjs');
      assert.match(pkg.scripts.verify, /npm run pack:check/);
    });
  });

  describe('policy', () => {
    const good = [ 'LICENSE', 'README.md', 'package.json', 'src/core/index.js', 'src/host/host.css', 'types/core.d.ts' ];

    it('accepts the intended files, with and without a changelog', () => {
      assert.deepEqual(checkPackContents(good), []);
      assert.deepEqual(checkPackContents([ ...good, 'CHANGELOG.md' ]), []);
    });

    for (const [ file, message ] of [
      [ 'test/exports.test.mjs', /outside the published folders/ ],
      [ 'demo/src/main.js', /outside the published folders/ ],
      [ '.cache/plan/upstream-check.md', /outside the published folders/ ],
      [ 'docs/concepts.md', /outside the published folders/ ],
      [ 'examples/i18n/de.js', /outside the published folders/ ],
      [ 'AGENTS.md', /unexpected file at the top level/ ],
      [ 'release-please-config.json', /unexpected file at the top level/ ],
      [ 'src/core/store.test.js', /test file in the tarball/ ],
      [ 'src/core/test/store.js', /test file in the tarball/ ],
      [ 'src/canvas/marker.png', /unexpected file type in src/ ],
      [ 'types/core.ts', /unexpected file type in types/ ],
      [ 'types/nested/core.d.ts', /unexpected file type in types/ ]
    ]) {

      it(`rejects ${file}`, () => {
        const errors = checkPackContents([ ...good, file ]);

        assert.equal(errors.length, 1, errors.join('\n'));
        assert.match(errors[0], message);
        assert.ok(errors[0].endsWith(file));
      });
    }

    it('reports a missing licence, a missing README and a lost source file', () => {
      assert.deepEqual(
        checkPackContents(good.filter((file) => file !== 'LICENSE' && file !== 'README.md'), {
          expected: [ 'src/core/index.js', 'src/core/store.js' ]
        }),
        [ 'missing file: LICENSE', 'missing file: README.md', 'missing file: src/core/store.js' ]
      );
    });

    it('reports an export that points outside the tarball', () => {
      const errors = checkPackContents(good, {
        pkg: { files: [ 'src', 'types' ], exports: { '.': { types: './types/core.d.ts', default: './src/missing.js' } } }
      });

      assert.deepEqual(errors, [ '"exports" points to a file outside the tarball: src/missing.js' ]);
    });

    it('reports a widened "files" list and an oversized tarball', () => {
      const errors = checkPackContents(good, {
        pkg: { files: [ 'src', 'types', 'docs' ], exports: {} },
        unpackedSize: MAX_UNPACKED_BYTES + 1
      });

      assert.equal(errors.length, 2);
      assert.match(errors[0], /"files" should be \["src","types"\]/);
      assert.match(errors[1], /exceeds/);
    });
  });
});
