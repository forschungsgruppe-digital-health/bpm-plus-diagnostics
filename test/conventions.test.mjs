// Tests for tools/check-package-conventions.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ALLOWED_NAMES, PUBLISH_CONFIG, checkConventions } from '../tools/check-package-conventions.mjs';
import { ROOT, pkg } from './helpers.mjs';

const TOOL = resolve(ROOT, 'tools/check-package-conventions.mjs');

function withPkg(changes) {
  return { ...structuredClone(pkg), ...changes };
}

function run(candidate) {
  const dir = mkdtempSync(join(tmpdir(), 'bpd-conventions-'));
  const file = join(dir, 'package.json');

  try {
    writeFileSync(file, JSON.stringify(candidate));

    return spawnSync(process.execPath, [ TOOL, file ], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('package conventions', () => {

  it('accepts this package', () => {
    assert.deepEqual(checkConventions(pkg), []);
  });

  it('allow-lists exactly this package name', () => {
    assert.deepEqual(ALLOWED_NAMES, [ '@forschungsgruppe-digital-health/bpm-plus-diagnostics' ]);
    assert.equal(pkg.name, ALLOWED_NAMES[0]);
  });

  for (const name of [
    'bpm-plus-diagnostics',
    '@forschungsgruppe-digital-health/bpm-plus-diagnostics-extra',
    '@forschungsgruppe-digital-health/other',
    '@someone-else/bpm-plus-diagnostics',
    'arbitrary-name',
    ''
  ]) {

    it(`rejects the arbitrary name "${name}"`, () => {
      const errors = checkConventions(withPkg({ name }));

      assert.ok(errors.some((error) => error.startsWith('name ')), errors.join('\n'));
    });
  }

  it('still accepts bpmn.io names', () => {
    const errors = checkConventions({
      name: '@org/bpmn-js-foo',
      license: 'MIT',
      type: 'module',
      peerDependencies: { 'bpmn-js': '>=18' }
    });

    assert.deepEqual(errors, []);
  });

  it('rejects runtime dependencies', () => {
    const errors = checkConventions(withPkg({ dependencies: { 'min-dash': '^5.0.0' } }));

    assert.match(errors.join('\n'), /runtime "dependencies" are not allowed/);
  });

  it('rejects a non-optional peer other than diagram-js', () => {
    const candidate = withPkg({});
    delete candidate.peerDependenciesMeta['bpmn-js'];

    assert.match(checkConventions(candidate).join('\n'), /peer "bpmn-js" must be optional/);
  });

  it('rejects an optional or missing diagram-js peer', () => {
    const optional = withPkg({});
    optional.peerDependenciesMeta['diagram-js'] = { optional: true };

    assert.match(checkConventions(optional).join('\n'), /"diagram-js" must be a required peer/);

    const missing = withPkg({});
    delete missing.peerDependencies['diagram-js'];

    assert.match(checkConventions(missing).join('\n'), /"diagram-js" must be declared/);
  });

  it('rejects a Node engine below 22', () => {
    assert.match(
      checkConventions(withPkg({ engines: { node: '>=20' } })).join('\n'),
      /"engines.node" should be ">=22"/
    );
    assert.match(checkConventions(withPkg({ engines: undefined })).join('\n'), /"engines.node"/);
  });

  it('rejects a registry, a tag or a restricted access in publishConfig', () => {

    // One tarball goes to both registries. The publish jobs name them.
    for (const [ key, value ] of [
      [ 'registry', 'https://npm.pkg.github.com' ],
      [ 'registry', 'https://registry.npmjs.org' ],
      [ 'tag', 'rc' ],
      [ 'access', 'restricted' ]
    ]) {
      assert.match(
        checkConventions(withPkg({ publishConfig: { [key]: value } })).join('\n'),
        new RegExp(`"publishConfig" must not set "${key}"`),
        key
      );
    }

    assert.deepEqual(checkConventions(withPkg({ publishConfig: PUBLISH_CONFIG })), []);
    assert.deepEqual(PUBLISH_CONFIG, { access: 'public' });
    assert.equal(pkg.publishConfig, undefined);
  });

  it('rejects a package without the URL of its repository', () => {
    assert.match(checkConventions(withPkg({ repository: undefined })).join('\n'), /missing "repository\.url"/);
    assert.match(checkConventions(withPkg({ repository: { type: 'git' } })).join('\n'), /missing "repository\.url"/);
  });

  it('rejects a missing license and a non-module type', () => {
    const errors = checkConventions(withPkg({ license: undefined, type: 'commonjs' })).join('\n');

    assert.match(errors, /missing "license"/);
    assert.match(errors, /"type" should be "module"/);
  });

  describe('command line', () => {

    it('exits with 0 for this package', () => {
      const result = run(pkg);

      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /conventions OK/);
    });

    it('exits with 1 for an arbitrary name', () => {
      const result = run(withPkg({ name: 'arbitrary-name' }));

      assert.equal(result.status, 1);
      assert.match(result.stderr, /name "arbitrary-name"/);
    });

    it('checks in publish mode what the release needs, and exits with 2 for an unknown option', () => {
      const publish = spawnSync(process.execPath, [ TOOL, '--publish' ], { cwd: ROOT, encoding: 'utf8' });

      assert.equal(publish.status, 0, publish.stderr);
      assert.match(publish.stdout, /publish mode: nothing of the template is left/);

      const unknown = spawnSync(process.execPath, [ TOOL, '--bogus' ], { cwd: ROOT, encoding: 'utf8' });

      assert.equal(unknown.status, 2);
      assert.match(unknown.stderr, /usage: /);
    });

    it('exits with 1 for a missing file', () => {
      const result = spawnSync(process.execPath, [ TOOL, join(tmpdir(), 'bpd-missing', 'package.json') ], { encoding: 'utf8' });

      assert.equal(result.status, 1);
      assert.match(result.stderr, /cannot read/);
    });
  });
});
