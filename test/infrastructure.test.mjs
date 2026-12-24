// Guards for the test infrastructure (issue #4).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg, readJson } from './helpers.mjs';
import { jobsOf } from './workflow-helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

const TEST_TOOLS = [ 'vitest', '@vitest/browser-playwright', '@vitest/coverage-v8', 'playwright', 'jsdom' ];

describe('test infrastructure', () => {

  it('has the test scripts', () => {
    assert.equal(pkg.scripts['test:unit'], 'vitest run --project unit');
    assert.equal(pkg.scripts['test:browser'], 'vitest run --project browser');
    assert.match(pkg.scripts.test, /npm run test:node/);
    assert.match(pkg.scripts.test, /npm run test:unit/);
  });

  it('keeps lint, conventions, the style and text checks and the unit tests in verify, without a browser', () => {
    assert.equal(
      pkg.scripts.verify,
      'npm run lint && npm run conventions && npm run versions && npm run pack:check && npm run release:gate && ' +
      'npm run styles && npm run contrast && npm run i18n && ' +
      'npm run test:types && npm run test'
    );
    assert.doesNotMatch(pkg.scripts.test, /browser/);
  });

  it('declares test tools and peers as devDependencies only', () => {
    assert.equal(pkg.dependencies, undefined);
    assert.equal(pkg.optionalDependencies, undefined);

    for (const tool of TEST_TOOLS) {
      assert.ok(pkg.devDependencies[tool], `${tool} is not a devDependency`);
      assert.equal(pkg.peerDependencies[tool], undefined, `${tool} must not be a peer`);
    }

    for (const peer of Object.keys(pkg.peerDependencies)) {
      assert.ok(pkg.devDependencies[peer], `peer ${peer} is not installed for tests`);
    }
  });

  it('does not ship tests or test tooling', () => {
    assert.deepEqual(pkg.files, [ 'src', 'types' ]);
  });

  it('defines the peer versions in one file', () => {
    const matrix = readJson('test/matrix.json');

    assert.deepEqual(matrix.sets, [ 'lowest', 'latest' ]);
    assert.deepEqual(Object.keys(matrix.peers).sort(), Object.keys(pkg.peerDependencies).sort());

    // No workflow and no script repeats a version of the matrix.
    const workflow = read('.github/workflows/validate.yml');

    for (const [ peer, versions ] of Object.entries({ ...matrix.peers, ...matrix.companions })) {
      for (const version of Object.values(versions)) {
        assert.ok(!workflow.includes(`${peer}@${version}`), `${peer}@${version} is repeated in the workflow`);
      }
    }
  });

  it('has helpers, fixtures and sample tests', () => {
    for (const file of [
      'vitest.config.js',
      'test/helpers/index.js',
      'test/helpers/bootstrap.js',
      'test/helpers/setup.js',
      'test/fixtures/simple.bpmn',
      'test/fixtures/simple.dmn',
      'test/unit/environment.test.js',
      'test/browser/bootstrap-bpmn.test.js',
      'test/browser/bootstrap-dmn.test.js',
      'test/browser/peers.test.js',
      'docs/testing.md'
    ]) {
      assert.ok(existsSync(resolve(ROOT, file)), `${file} is missing`);
    }
  });

  it('marks fixtures as synthetic', () => {
    for (const file of [ 'simple.bpmn', 'import-warning.bpmn', 'simple.dmn' ]) {
      assert.match(read(`test/fixtures/${file}`), /Synthetic test diagram/);
    }
  });

  describe('CI', () => {
    const workflow = read('.github/workflows/validate.yml');

    it('runs the gate with the unit tests on the Node of .nvmrc, which is 24', () => {
      assert.equal(read('.nvmrc').trim(), '24');
      assert.match(jobsOf(workflow).get('verify'), /node-version-file: \.nvmrc/);
      assert.doesNotMatch(workflow, /node-version: '(?!22')/);
      assert.equal(pkg.scripts.validate, 'npm run verify');
      assert.match(jobsOf(workflow).get('verify'), /run: npm run validate\n/);
    });

    // `devEngines` binds only in this repository. npm stops there on a Node
    // that the CI does not test. `engines` is published and stays an open floor.
    it('runs verify on every Node major of devEngines, and on no other', () => {
      const { name, version, onFail } = pkg.devEngines.runtime;
      const ranges = version.split(' || ').map((range) => /^\^(\d+)\.\d+\.\d+$/.exec(range));

      assert.deepEqual([ name, onFail ], [ 'node', 'error' ]);
      assert.ok(ranges.every(Boolean), `devEngines lists one caret range per major, found "${version}"`);

      const majors = ranges.map(([ , major ]) => major);
      const tested = [ ...workflow.matchAll(/node-version: '(\d+)'/g) ].map(([ , major ]) => major);

      // The other jobs read the major from .nvmrc.
      if (workflow.includes('node-version-file: .nvmrc')) {
        tested.push(read('.nvmrc').trim());
      }

      assert.deepEqual([ ...new Set(tested) ].sort(), [ ...majors ].sort());

      for (const major of majors.filter((major) => major !== '24')) {
        const job = jobsOf(workflow).get(`node-${major}`) || '';

        assert.match(job, new RegExp(`node-version: '${major}'`));
        assert.match(job, /run: npm run validate\n/);
      }
    });

    it('publishes an open floor in engines on the oldest major of devEngines', () => {
      const floor = /^>=(\d+)\.\d+$/.exec(pkg.engines.node);

      assert.ok(floor, `engines.node reads ">=<major>.<minor>", found "${pkg.engines.node}"`);
      assert.ok(pkg.devEngines.runtime.version.startsWith(`^${floor[1]}.`));
    });

    it('runs the browser tests for the sets lowest and latest', () => {
      assert.match(workflow, /peers: \[ lowest, latest \]/);
      assert.match(workflow, /BPD_PEER_SET: \$\{\{ matrix\.peers \}\}/);
      assert.match(workflow, /npm run matrix:install -- \$\{\{ matrix\.peers \}\}/);
      assert.match(workflow, /npx playwright install --with-deps chromium/);
      assert.match(workflow, /npm run test:unit/);
      assert.match(workflow, /npm run test:browser/);
      assert.match(workflow, /fail-fast: false/);
    });
  });

  describe('peer matrix command line', () => {
    const TOOL = resolve(ROOT, 'tools/peer-matrix.mjs');
    const run = (...args) => spawnSync(process.execPath, [ TOOL, ...args ], { encoding: 'utf8' });

    it('lists the exact specs of a set', () => {
      const matrix = readJson('test/matrix.json');
      const result = run('list', 'lowest');

      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(
        result.stdout.trim().split('\n'),
        Object.entries({ ...matrix.peers, ...matrix.companions })
          .filter(([ , versions ]) => versions.lowest)
          .map(([ name, versions ]) => `${name}@${versions.lowest}`)
      );
    });

    it('exits with 1 for an unknown set', () => {
      const result = run('check', 'oldest');

      assert.equal(result.status, 1);
      assert.match(result.stderr, /unknown matrix set "oldest"/);
    });

    it('exits with 1 without a command', () => {
      const result = run();

      assert.equal(result.status, 1);
      assert.match(result.stderr, /usage:/);
    });
  });
});
