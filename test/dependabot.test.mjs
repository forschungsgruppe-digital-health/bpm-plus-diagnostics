// Guard for the version updates by Dependabot (.github/dependabot.yml).
//
// The lock file holds exactly the set `latest` of test/matrix.json. A test of the
// maintainer decisions compares the two. An update of one of these packages by
// Dependabot would always fail. So Dependabot leaves them out.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg, readJson } from './helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

describe('version updates by Dependabot', () => {
  const config = read('.github/dependabot.yml');

  // The text of each entry by its ecosystem.
  const entries = new Map(
    config.split(/^(?= {2}- package-ecosystem: )/m).slice(1)
      .map((text) => [ /package-ecosystem: (\S+)/.exec(text)[1], text ])
  );

  const npm = entries.get('npm') || '';

  const demo = readJson('demo/package.json');

  it('cover the packages and the actions', () => {
    assert.deepEqual([ ...entries.keys() ], [ 'npm', 'github-actions' ]);

    // One lock file covers the root and the workspace. The demo has none.
    assert.ok(existsSync(resolve(ROOT, 'package-lock.json')));
    assert.ok(!existsSync(resolve(ROOT, 'demo/package-lock.json')));
  });

  it('target dev with a commit type that starts no release', () => {
    const shown = readJson('release-please-config.json')['changelog-sections']
      .filter(({ hidden }) => !hidden)
      .map(({ type }) => type);

    for (const [ ecosystem, text ] of entries) {
      assert.match(text, /^ {4}directory: \/$/m, ecosystem);
      assert.match(text, /^ {4}target-branch: dev$/m, ecosystem);

      const prefixes = [ ...text.matchAll(/^ {6}prefix(?:-development)?: (\S+)$/gm) ].map((match) => match[1]);

      assert.ok(prefixes.length > 0, ecosystem);

      for (const prefix of prefixes) {
        assert.ok(!shown.includes(prefix), `${prefix}: starts a release`);
      }
    }
  });

  it('leave out the packages of the peer matrix and the theme', () => {
    const matrix = readJson('test/matrix.json');
    const direct = new Set([ ...Object.keys(pkg.devDependencies), ...Object.keys(demo.devDependencies) ]);

    // Dependabot updates the direct dependencies only.
    const pinned = Object.keys({ ...matrix.peers, ...matrix.companions }).filter((name) => direct.has(name));

    // The stylesheets repeat the values of one version of the theme.
    const expected = [ ...pinned, '@bpmn-io/theme' ].sort();

    const ignored = [ ...npm.matchAll(/^ {6}- dependency-name: "?([^"\n]+)"?$/gm) ].map((match) => match[1]);

    assert.deepEqual(ignored.sort(), expected);
  });

  it('keep Vitest and its providers in one pull request', () => {
    assert.match(npm, /patterns:\n {10}- vitest\n {10}- "@vitest\/\*"\n/);
  });
});
