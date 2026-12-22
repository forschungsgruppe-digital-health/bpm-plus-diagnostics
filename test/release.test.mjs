// Guards for the release preparation (issue #21).
//
// Release Please owns the version, the changelog and the tag. These tests are a
// dry check of its files and of the publish workflow. They read files only.
// Nothing is tagged, released or published.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { LICENSE_PLACEHOLDER, checkLicense, checkVersion } from '../tools/check-release-blockers.mjs';
import { ROOT, pkg, readJson } from './helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

const WORKFLOWS = '.github/workflows';

describe('release preparation', () => {

  describe('Release Please', () => {
    const config = readJson('release-please-config.json');
    const manifest = readJson('.release-please-manifest.json');

    it('releases one node package from the repository root', () => {
      assert.equal(config['release-type'], 'node');
      assert.deepEqual(config.packages, { '.': {} });
      assert.deepEqual(Object.keys(manifest), Object.keys(config.packages));
    });

    it('keeps the version in package.json and the manifest only', () => {
      assert.equal(config['extra-files'], undefined);
      assert.equal(config.packages['.']['extra-files'], undefined);
      assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
      assert.equal(manifest['.'], pkg.version);
      assert.deepEqual(checkVersion(pkg, manifest), []);
    });

    it('forces no version through the configuration', () => {
      assert.equal(config['release-as'], undefined);
      assert.equal(config.packages['.']['release-as'], undefined);
      assert.equal(config['initial-version'], undefined);
    });

    it('bumps conservatively while the package is below 1.0.0', () => {
      assert.equal(config['bump-minor-pre-major'], true);
      assert.equal(config['bump-patch-for-minor-pre-major'], true);
      assert.match(read('CONTRIBUTING.md'), /`bump-minor-pre-major`\s+and `bump-patch-for-minor-pre-major`/);
    });

    it('tags with a leading v and names the release PR as a Conventional Commit', () => {
      assert.equal(config['include-v-in-tag'], true);
      assert.match(config['pull-request-title-pattern'], /^chore\$\{scope\}: release/);
    });

    it('shows features, fixes and documentation in the changelog', () => {
      const visible = config['changelog-sections']
        .filter((section) => section.hidden !== true)
        .map((section) => section.type);

      for (const type of [ 'feat', 'fix', 'docs' ]) {
        assert.ok(visible.includes(type), `${type} is hidden`);
      }
    });

    it('points to the published schema', () => {
      assert.match(config.$schema, /googleapis\/release-please\/.+\/schemas\/config\.json$/);
    });
  });

  describe('workflow', () => {
    const workflow = read(`${WORKFLOWS}/release-please.yml`);

    it('runs on pushes to main only', () => {
      assert.match(workflow, /^on:\n {2}push:\n {4}branches: \[main\]\n/m);
      assert.doesNotMatch(workflow, /pull_request|workflow_dispatch|schedule/);
    });

    it('reads the configuration and the manifest of this repository', () => {
      assert.match(workflow, /config-file: release-please-config\.json/);
      assert.match(workflow, /manifest-file: \.release-please-manifest\.json/);
      assert.ok(existsSync(resolve(ROOT, 'release-please-config.json')));
      assert.ok(existsSync(resolve(ROOT, '.release-please-manifest.json')));
    });

    it('publishes only after Release Please created a release', () => {
      assert.match(workflow, /publish:\n\s+needs: release-please\n\s+if: \$\{\{ needs\.release-please\.outputs\.release_created == 'true' \}\}/);
    });

    it('runs the quality gate before it publishes', () => {
      const verify = workflow.indexOf('npm run verify');
      const publish = workflow.indexOf('npm publish');

      assert.ok(verify > -1 && publish > verify);
    });

    it('publishes to the registry and the scope of package.json', () => {
      const scope = pkg.name.split('/')[0];

      assert.ok(workflow.includes(`registry-url: '${pkg.publishConfig.registry}'`));
      assert.ok(workflow.includes(`scope: '${scope}'`));
      assert.ok(pkg.repository.url.includes(`github.com/${scope.slice(1)}/`));
    });

    it('no other workflow and no script publishes, tags or releases', () => {
      for (const file of readdirSync(resolve(ROOT, WORKFLOWS)).filter((name) => name !== 'release-please.yml')) {
        const text = read(`${WORKFLOWS}/${file}`);

        assert.doesNotMatch(text, /npm publish|packages: write|contents: write|gh release|git tag/, file);
      }

      for (const [ name, script ] of Object.entries(pkg.scripts)) {
        assert.doesNotMatch(script, /\bpublish\b|git tag|gh release|release-please/, `script "${name}"`);
      }
    });
  });

  describe('release blockers', () => {

    it('has a script outside the quality gate', () => {
      assert.equal(pkg.scripts['release:check'], 'node tools/check-release-blockers.mjs');
      assert.doesNotMatch(pkg.scripts.verify, /release:check/);
      assert.doesNotMatch(read(`${WORKFLOWS}/release-please.yml`), /release:check/);
    });

    it('reports the placeholder of the licence template', () => {
      const errors = checkLicense('MIT License\n\nCopyright (c) <year> <your name>\n');

      assert.equal(errors.length, 1);
      assert.match(errors[0], /<year> <your name>/);
    });

    it('accepts a licence with a year and a holder', () => {
      assert.deepEqual(checkLicense('MIT License\n\nCopyright (c) 2026 Example Holder\n'), []);
    });

    it('accepts a holder with an e-mail address or a URL in angle brackets', () => {
      assert.deepEqual(checkLicense('Copyright (c) 2026 Example Holder <team@example.org>\n'), []);
      assert.deepEqual(checkLicense('Copyright (c) 2026 Example Holder <https://example.org>\n'), []);
      assert.equal(checkLicense('Copyright (c) 2026 <your name> <team@example.org>\n').length, 1);
    });

    it('reports a licence without a copyright line', () => {
      assert.equal(checkLicense('MIT License\n').length, 1);
    });

    it('reports a version that differs between package.json and the manifest', () => {
      assert.deepEqual(checkVersion({ version: '0.1.0' }, { '.': '0.1.0' }), []);
      assert.equal(checkVersion({ version: '0.1.1' }, { '.': '0.1.0' }).length, 1);
    });

    it('the checklist names the licence blocker for as long as the placeholder is there', () => {
      const placeholder = read('LICENSE').match(LICENSE_PLACEHOLDER);

      if (placeholder) {
        assert.match(read('docs/release-checklist.md'), /### 1\. Copyright holder in `LICENSE`/);
      }

      assert.equal(pkg.license, 'MIT');
      assert.match(read('LICENSE'), /^MIT License$/m);
    });
  });

  describe('checklist', () => {
    const checklist = read('docs/release-checklist.md');

    for (const topic of [
      'Copyright holder in `LICENSE`',
      '`main` and `dev` share no history',
      'The first version number',
      'Registry and package visibility',
      'GitHub Pages',
      'Repository settings for Release Please',
      'Peer ranges',
      'Merge order of the stacked pull requests',
      'Release steps'
    ]) {

      it(`covers "${topic}"`, () => {
        assert.match(checklist, new RegExp(`^#{2,3} (\\d+\\. )?${topic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
      });
    }

    it('names the tools that prove the package contents', () => {
      for (const name of [ 'npm run pack:check', 'npm run release:check', 'test/package-contents.test.mjs' ]) {
        assert.ok(checklist.includes(name), name);
      }
    });

    it('merges the stack from the bottom to the top and ends with this branch', () => {
      const rows = [ ...checklist.matchAll(/^\| (\d+) \| ([^|]+) \| ([^|]+) \| `([^`]+)` \|$/gm) ]
        .map(([ , step, , branches, base ]) => ({
          step: Number(step),
          branches: [ ...branches.matchAll(/`([^`]+)`/g) ].map((match) => match[1]),
          base
        }));

      assert.ok(rows.length >= 14);
      assert.deepEqual(rows.map((row) => row.step), rows.map((_, index) => index + 1));
      assert.deepEqual(rows[0], { step: 1, branches: [ 'chore/1-convert-template' ], base: 'dev' });
      assert.deepEqual(rows.at(-1).branches, [ 'chore/21-release-prep' ]);

      // A branch is merged after the branch it targets.
      const merged = new Set([ 'dev' ]);

      for (const row of rows) {
        assert.ok(merged.has(row.base), `step ${row.step} targets ${row.base}, which is not merged yet`);
        row.branches.forEach((branch) => merged.add(branch));
      }
    });

    it('forbids manual tags, releases and publishing', () => {
      assert.match(checklist, /Do not create the tag, the release or the release PR by hand\./);
      assert.match(checklist, /Do not run\s+`npm publish` by hand\./);
    });

    it('has no semicolon between clauses', () => {
      const prose = checklist.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');

      assert.doesNotMatch(prose, /;/);
    });

    it('is linked from the README, the contributing guide and the deployment view', () => {
      assert.ok(read('README.md').includes('](docs/release-checklist.md)'));
      assert.ok(read('CONTRIBUTING.md').includes('](docs/release-checklist.md)'));
      assert.ok(read('docs/arc42/07_deployment_view.md').includes('](../release-checklist.md)'));
    });
  });

  describe('README', () => {
    const readme = read('README.md');

    it('lists every peer with the range of package.json', () => {
      const rows = new Map(
        [ ...readme.matchAll(/^\| `([^`]+)` \| `([^`]+)` \| (yes|optional) \|$/gm) ]
          .map(([ , peer, range, required ]) => [ peer, { range, required } ])
      );

      assert.deepEqual([ ...rows.keys() ].sort(), Object.keys(pkg.peerDependencies).sort());

      for (const [ peer, { range, required } ] of rows) {
        assert.equal(range, pkg.peerDependencies[peer], peer);
        assert.equal(required === 'optional', pkg.peerDependenciesMeta?.[peer]?.optional === true, peer);
      }
    });

    it('does not claim a published version before the first release', () => {

      // Release Please writes CHANGELOG.md with the first release.
      if (!existsSync(resolve(ROOT, 'CHANGELOG.md'))) {
        assert.match(readme, /Nothing is published yet\./);
      }
    });

    it('describes the package contents check and the release check', () => {
      assert.ok(readme.includes('`npm run pack:check`'));
      assert.ok(readme.includes('`npm run release:check`'));
    });
  });
});
