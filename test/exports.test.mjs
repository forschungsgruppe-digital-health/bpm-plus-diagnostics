// Smoke test for the subpath exports (K4, K9).
//
// Every subpath must be importable on its own. Optional peers must not be
// needed for that.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { ROOT, STYLESHEETS, SUBPATHS, pkg, specifier } from './helpers.mjs';

const EXPECTED_SUBPATHS = [
  '.',
  './properties-panel',
  './bpmnlint',
  './dmnlint',
  './dmn',
  './import',
  './canvas',
  './findings-list',
  './host',
  './types'
];

// One stylesheet per display module. Each module adds its own export. The
// tests of a module only check that its stylesheet is part of this list.
const EXPECTED_STYLESHEETS = {
  './canvas/canvas.css': './src/canvas/canvas.css',
  './findings-list/findings-list.css': './src/findings-list/findings-list.css',
  './host/host.css': './src/host/host.css',

  // The panel renders its messages itself. The file adds the icons (issue #73).
  './properties-panel/properties-panel.css': './src/properties-panel/properties-panel.css'
};

// The runtime exports of the DMN subpaths (issue #57). A name that joins or
// leaves one of them changes the public API. `./dmn` holds the coordinator.
// `./dmnlint` holds the lint source and has no alias for the coordinator. The
// view types are the same constants in both.
const EXPECTED_DMN_EXPORTS = {
  './dmn': [
    'DMN_VIEW_TYPES',
    'DRD_VIEW_TYPE',
    'DmnDiagnostics',
    'createDmnDiagnostics',
    'findNavigationTarget',
    'sameView',
    'withDmnDiagnostics'
  ],
  './dmnlint': [
    'DEFAULT_DEBOUNCE',
    'DMNLINT_FAILED_KEY',
    'DMNLINT_SOURCE',
    'DMNLINT_SOURCE_MODES',
    'DMN_VIEW_TYPES',
    'DRD_VIEW_TYPE',
    'bindDmnlint',
    'createLinter',
    'indexDmnElements',
    'isDrdElement',
    'reportsFromDmnLintingIssues',
    'shownElementId'
  ]
};

const REQUIRED_PEERS = Object.keys(pkg.peerDependencies).filter(
  (peer) => !pkg.peerDependenciesMeta?.[peer]?.optional
);

describe('subpath exports', () => {

  it('declares exactly the agreed subpaths', () => {
    assert.deepEqual([ ...SUBPATHS ].sort(), [ ...EXPECTED_SUBPATHS ].sort());
  });

  it('declares exactly the agreed stylesheets', () => {
    assert.deepEqual([ ...STYLESHEETS ].sort(), Object.keys(EXPECTED_STYLESHEETS).sort());
  });

  for (const [ stylesheet, file ] of Object.entries(EXPECTED_STYLESHEETS)) {

    it(`"${stylesheet}" points to an existing file inside "files"`, () => {
      assert.equal(pkg.exports[stylesheet], file);
      assert.ok(existsSync(resolve(ROOT, file)), `${file} does not exist`);
      assert.ok(pkg.files.some((entry) => file.startsWith(`./${entry}/`)), `${file} is not covered by "files"`);
    });
  }

  for (const [ subpath, names ] of Object.entries(EXPECTED_DMN_EXPORTS)) {

    it(`"${subpath}" exports exactly the agreed names`, async () => {
      assert.deepEqual(Object.keys(await import(specifier(subpath))).sort(), names);
    });
  }

  describe('README', () => {
    const readme = readFileSync(resolve(ROOT, 'README.md'), 'utf8');

    // The rows of the export table: export, content, status, guide.
    const rows = new Map(
      [ ...readme.matchAll(/^\| `(\.[^`]*)` \| ([^|]+) \| ([^|]+) \| ([^|]*) \|$/gm) ]
        .map(([ , subpath, , status, guide ]) => [ subpath, { status: status.trim(), guide: guide.trim() } ])
    );

    // A subpath without an implementation says so in its entry file.
    const isPlaceholder = (subpath) => /^ \* Placeholder\./m.test(
      readFileSync(resolve(ROOT, pkg.exports[subpath].default), 'utf8')
    );

    it('lists every subpath in the export table', () => {
      assert.deepEqual([ ...rows.keys() ].sort(), [ ...EXPECTED_SUBPATHS ].sort());
    });

    for (const subpath of EXPECTED_SUBPATHS) {

      it(`states whether "${subpath}" is implemented`, () => {
        const { status, guide } = rows.get(subpath);

        if (isPlaceholder(subpath)) {
          assert.match(status, /^placeholder/);
        } else {
          assert.match(status, /^implemented/);
          assert.match(guide, /\]\(docs\/[a-z-]+\.md\)/, 'an implemented subpath links its guide');
        }

        for (const [ , target ] of guide.matchAll(/\]\(([^)]+)\)/g)) {
          assert.ok(existsSync(resolve(ROOT, target)), `${target} does not exist`);
        }
      });
    }

    it('lists every stylesheet export', () => {
      for (const stylesheet of Object.keys(EXPECTED_STYLESHEETS)) {
        assert.ok(readme.includes(`| \`${stylesheet}\` |`), `README does not list ${stylesheet}`);
      }
    });
  });

  for (const subpath of EXPECTED_SUBPATHS) {

    it(`"${subpath}" points to existing files inside "files"`, () => {
      const target = pkg.exports[subpath];

      for (const condition of [ 'types', 'default' ]) {
        const file = target[condition];

        assert.equal(typeof file, 'string', `missing "${condition}" condition`);
        assert.ok(existsSync(resolve(ROOT, file)), `${file} does not exist`);
        assert.ok(
          pkg.files.some((entry) => file.startsWith(`./${entry}/`)),
          `${file} is not covered by "files"`
        );
      }

      assert.equal(Object.keys(target)[0], 'types', '"types" must be the first condition');
    });

    it(`"${subpath}" can be imported through the package name`, async () => {
      const namespace = await import(specifier(subpath));

      assert.equal(typeof namespace, 'object');
    });
  }
});

describe('subpath exports in a consumer without optional peers', () => {

  // A throwaway consumer project. It contains this package and the required
  // peers only. Each subpath is imported in its own Node process, so no
  // subpath can rely on another one being loaded first.
  let consumer;

  before(() => {
    consumer = mkdtempSync(join(tmpdir(), 'bpd-consumer-'));

    const target = join(consumer, 'node_modules', ...pkg.name.split('/'));
    mkdirSync(target, { recursive: true });

    for (const entry of [ 'package.json', ...pkg.files ]) {
      cpSync(resolve(ROOT, entry), join(target, entry), { recursive: true });
    }

    for (const peer of REQUIRED_PEERS) {
      const installed = resolve(ROOT, 'node_modules', peer);

      // Required peers are linked if they are installed. Their own
      // dependencies resolve from the real location.
      if (existsSync(installed)) {
        const link = join(consumer, 'node_modules', ...peer.split('/'));
        mkdirSync(resolve(link, '..'), { recursive: true });
        symlinkSync(installed, link, 'dir');
      }
    }
  });

  after(() => {
    rmSync(consumer, { recursive: true, force: true });
  });

  it('only diagram-js is a required peer', () => {
    assert.deepEqual(REQUIRED_PEERS, [ 'diagram-js' ]);
  });

  it('optional peers are absent from the consumer', () => {
    for (const peer of Object.keys(pkg.peerDependenciesMeta)) {
      assert.ok(
        !existsSync(join(consumer, 'node_modules', ...peer.split('/'))),
        `${peer} must not be installed in the consumer`
      );
    }
  });

  for (const subpath of EXPECTED_SUBPATHS) {

    it(`"${subpath}" can be imported on its own`, () => {
      const output = execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '--eval',
          `await import(${JSON.stringify(specifier(subpath))}); console.log('ok');`
        ],
        { cwd: consumer, encoding: 'utf8' }
      );

      assert.equal(output.trim(), 'ok');
    });
  }

  it('an unknown subpath is rejected', () => {
    assert.throws(() => execFileSync(
      process.execPath,
      [ '--input-type=module', '--eval', `await import(${JSON.stringify(pkg.name + '/unknown')});` ],
      { cwd: consumer, encoding: 'utf8', stdio: 'pipe' }
    ), /ERR_PACKAGE_PATH_NOT_EXPORTED/);
  });
});
