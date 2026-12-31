// It comes from bpmn-extension-template (tools/test/check-versions.test.mjs). Only the
// cases about release candidates are here, with the files that this repository has. The
// template tests the rest: a descriptor, its XSD, a lint plugin and a package in a
// workspace. test/release.test.mjs compares the version files of this repository.
//
// Tests for the last two entries of CHANGELOG.md in tools/check-versions.mjs: after a
// release candidate, the check must fail on a version that nobody asked for.
//
// Run: npm run test:node
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterCandidate } from '../tools/lib/versions.mjs';

const cli = fileURLToPath(new URL('../tools/check-versions.mjs', import.meta.url));

let scratch;
before(() => { scratch = mkdtempSync(join(tmpdir(), 'check-versions-')); });
after(() => rmSync(scratch, { recursive: true, force: true }));

// A repository with one package at its root, like this one, and the same version in every file.
function tree(name, version) {
  const dir = join(scratch, name);
  mkdirSync(dir);
  const root = { name: 'bpmn-js-acme', version };
  for (const [file, data] of Object.entries({
    '.release-please-manifest.json': { '.': version },
    'release-please-config.json': { 'release-type': 'node', packages: { '.': {} } },
    'package.json': root,
    'package-lock.json': { ...root, lockfileVersion: 3, requires: true, packages: { '': root } }
  })) writeFileSync(join(dir, file), `${JSON.stringify(data, null, 2)}\n`);
  return dir;
}

function run(args) {
  // Node 22.12 warns about fs.globSync, with a process id that differs each time.
  const env = { ...process.env, NODE_NO_WARNINGS: '1' };
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: scratch, env, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

// A CHANGELOG.md as Release Please writes it, from [version, ...lines] with the
// newest entry first. The first release has no link: there is nothing to compare.
const changelog = (...entries) => ['# Changelog', ...entries.map(([version, ...lines], i) => {
  const before = entries[i + 1]?.[0];
  const title = before ? `[${version}](https://github.com/acme-org/bpmn-js-acme/compare/v${before}...v${version})` : version;
  return `## ${title} (2026-12-22)\n\n\n### Bug Fixes\n\n* a fix (abc1234)\n\n\n### Miscellaneous\n\n${lines.join('\n')}`;
})].join('\n\n') + '\n';

// Release Please keeps the suffix of a candidate and counts the other numbers, so
// the next version is right only if somebody asked for it. Its entry then lists
// the commit "chore: release <version>".
describe('the version after a release candidate', () => {
  let count = 0;
  const check = (version, text) => {
    const dir = tree(`candidate-${++count}`, version);
    if (text !== undefined) writeFileSync(join(dir, 'CHANGELOG.md'), text);
    return run(['--root', dir]);
  };
  const passes = (version, text) => {
    const r = check(version, text);
    assert.equal(r.code, 0, `${text}\n${r.out}`);
  };
  const fails = (version, text) => {
    const r = check(version, text);
    assert.equal(r.code, 1, `${text}\n${r.out}`);
    assert.ok(r.out.startsWith(`FAIL versions: nobody asked for ${version}: its entry in CHANGELOG.md has no line "release ${version}".\n`), r.out);
    return r.out;
  };
  const candidate = ['1.0.0-rc.1', '* release 1.0.0-rc.1 (#5) (abc1234)'];

  test('fails on a number that Release Please counted by itself, and says what to do', () => {
    for (const version of ['1.0.1-rc.1', '1.1.0-rc.1', '2.0.0-rc.1', '1.1.0', '0.9.1']) {
      const out = fails(version, changelog([version], candidate, ['0.9.0']));
      assert.match(out, /^ +The release before it is the candidate 1\.0\.0-rc\.1, and 1\.0\.0 is not out\./m);
      assert.match(out, /^ +Do not merge the release pull request/m);
      assert.match(out, /docs\/releasing\.md#the-release-pull-request, step 1/);
      // To copy as it stands: Release Please does not read an indented footer.
      assert.ok(out.includes('\nBEGIN_NESTED_COMMIT\nchore: release 1.0.0-rc.2\n\nRelease-As: 1.0.0-rc.2\nEND_NESTED_COMMIT\n'), out);
    }
  });

  test('a version that is merged already passes with the line the message names', () => {
    const line = /Add the line "(.*)" to its entry in\n +CHANGELOG\.md/.exec(fails('1.0.1-rc.1', changelog(['1.0.1-rc.1'], candidate)))?.[1];
    passes('1.0.1-rc.1', changelog(['1.0.1-rc.1', line], candidate));
  });

  test('passes for the next candidate and the final version', () => {
    for (const version of ['1.0.0-rc.2', '1.0.0']) passes(version, changelog([version], candidate));
  });

  test('passes for any version somebody asked for', () => {
    const link = 'https://github.com/acme-org/bpmn-js-acme';
    for (const [version, line] of [
      ['1.1.0-rc.1', `* release 1.1.0-rc.1 ([abc1234](${link}/commit/abc1234))`],
      ['1.1.0', `* release 1.1.0 ([#12](${link}/issues/12)) ([abc1234](${link}/commit/abc1234))`],
      ['1.1.0', '* release 1.1.0 (#12) (abc1234)'],
      ['1.0.1-rc.1', '* release 1.0.1-rc.1']
    ]) {
      passes(version, changelog([version, '* tidy up (abc1234)', line], candidate));
      passes(version, changelog([version, line], candidate).replaceAll('\n', '\r\n'));
    }
  });

  test('fails if only a similar line is there, or the line of another entry', () => {
    for (const line of ['* release 1.0.1-rc.10 (abc1234)', '* release 1.0.1 (abc1234)', '* say what release 1.0.1-rc.1 brings (abc1234)']) {
      fails('1.0.1-rc.1', changelog(['1.0.1-rc.1', line], candidate));
    }
    fails('1.0.1-rc.1', changelog(['1.0.1-rc.1'], [...candidate, '* release 1.0.1-rc.1 (abc1234)']));
  });

  test('passes after a stable version, for a first release, and without an entry of this version', () => {
    passes('1.0.1', changelog(['1.0.1'], ['1.0.0'], candidate));
    passes('1.1.0-rc.1', changelog(['1.1.0-rc.1'], ['1.0.0']));
    passes('1.0.1-rc.1', changelog(['1.0.1-rc.1']));
    passes('1.0.1-rc.1', changelog(['1.0.0-rc.2'], candidate));
    passes('1.0.1-rc.1', '# Changelog\n');
    passes('1.0.1-rc.1');
  });

  test('judges the last release only, not an older one', () => {
    passes('1.0.1-rc.2', changelog(['1.0.1-rc.2'], ['1.0.1-rc.1'], candidate));
  });

  test('afterCandidate names the next candidate and the final version', () => {
    for (const [version, next, final] of [
      ['1.0.0-rc.1', '1.0.0-rc.2', '1.0.0'], ['0.2.0-rc.9', '0.2.0-rc.10', '0.2.0'], ['1.0.0-rc.1+build.5', '1.0.0-rc.2', '1.0.0'],
      ['1.2.3-beta', '1.2.3-beta.1', '1.2.3']
    ]) {
      assert.deepEqual(afterCandidate(version), { next, final }, version);
    }
    for (const version of ['1.0.0', '1.0.0+build-5', undefined]) assert.equal(afterCandidate(version), null, version);
  });
});
