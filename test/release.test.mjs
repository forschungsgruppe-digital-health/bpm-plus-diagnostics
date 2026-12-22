// Guards for the release preparation (issue #21) and for the maintainer
// decisions of 2026-12-22 about the release (issue #47).
//
// Release Please owns the version, the changelog and the tag. These tests are a
// dry check of its files and of the publish workflow. They read files only.
// Nothing is tagged, released or published.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { spawnSync } from 'node:child_process';

import {
  GATE_FILE,
  LICENSE_PLACEHOLDER,
  checkLicense,
  checkLockVersion,
  checkVersion,
  gateEnabled
} from '../tools/check-release-blockers.mjs';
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

    it('keeps the version in package.json, the manifest and the lock file only', () => {
      assert.equal(config['extra-files'], undefined);
      assert.equal(config.packages['.']['extra-files'], undefined);
      assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
      assert.equal(manifest['.'], pkg.version);
      assert.deepEqual(checkVersion(pkg, manifest), []);

      // The release type `node` updates the version of the lock file too.
      assert.deepEqual(checkLockVersion(pkg, readJson('package-lock.json')), []);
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

    it('installs the lock file, then runs the quality gate and the release check before it publishes', () => {
      const install = workflow.indexOf('run: npm ci');
      const verify = workflow.indexOf('run: npm run verify');
      const check = workflow.indexOf('run: npm run release:check');
      const publish = workflow.indexOf('run: npm publish');

      assert.ok(install > -1 && verify > install, 'verify does not follow the install');
      assert.ok(check > verify, 'the release check does not follow verify');
      assert.ok(publish > check, 'a publish step precedes the release check');
      assert.doesNotMatch(workflow, /\bnpm (install|i)\b/);
    });

    it('publishes to GitHub Packages first, as before', () => {
      const steps = [ ...workflow.matchAll(/run: (npm publish[^\n]*)\n\s+env:\n\s+NODE_AUTH_TOKEN: \$\{\{ secrets\.(\w+) \}\}/g) ]
        .map(([ , command, secret ]) => ({ command, secret }));

      assert.deepEqual(steps, [
        { command: 'npm publish', secret: 'GITHUB_TOKEN' },
        {
          command: 'npm publish --registry https://registry.npmjs.org --access public --provenance',
          secret: 'NPM_TOKEN'
        }
      ]);
      assert.equal(workflow.match(/npm publish/g).length, 2);
    });

    it('publishes to npmjs.com only when the secret NPM_TOKEN exists', () => {

      // A step cannot read `secrets` in its `if`. The job copies the fact into its environment.
      assert.match(workflow, /\n {4}env:\n(?: {6}#[^\n]*\n)* {6}HAS_NPM_TOKEN: \$\{\{ secrets\.NPM_TOKEN != '' \}\}\n/);

      const guard = "        if: ${{ env.HAS_NPM_TOKEN == 'true' }}\n";
      const setup = workflow.indexOf("          registry-url: 'https://registry.npmjs.org'");
      const publish = workflow.indexOf('run: npm publish --registry https://registry.npmjs.org');
      const first = workflow.indexOf('run: npm publish\n');

      assert.ok(first > -1 && setup > first && publish > setup, 'the npm steps do not follow the first publish');

      // Both npm steps carry the guard: the one that points the scope to npmjs.com and the publish.
      assert.equal(workflow.split(guard).length - 1, 2);
      assert.ok(workflow.slice(first).split(guard).length - 1 === 2, 'a guard precedes the first publish');
      assert.match(workflow, /- name: Publish to npmjs\.com\n {8}if: \$\{\{ env\.HAS_NPM_TOKEN == 'true' \}\}\n {8}run: npm publish --registry/);
      assert.match(workflow, /- name: Point the scope to npmjs\.com\n {8}if: \$\{\{ env\.HAS_NPM_TOKEN == 'true' \}\}\n {8}uses: actions\/setup-node@/);
    });

    it('may write the provenance statement and holds no token', () => {
      assert.match(workflow, /packages: write/);
      assert.match(workflow, /id-token: write/);

      // Tokens only come from the secrets context.
      assert.doesNotMatch(workflow, /npm_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|_authToken/);

      for (const [ , value ] of workflow.matchAll(/NODE_AUTH_TOKEN: ([^\n]+)/g)) {
        assert.match(value, /^\$\{\{ secrets\.(GITHUB_TOKEN|NPM_TOKEN) \}\}$/);
      }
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

    const TOOL = resolve(ROOT, 'tools/check-release-blockers.mjs');
    const gate = readJson(GATE_FILE);
    const placeholder = read('LICENSE').match(LICENSE_PLACEHOLDER);

    const run = (args, env = {}) => spawnSync(process.execPath, [ TOOL, ...args ], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, BPD_RELEASE_CHECK: '', ...env }
    });

    it('stays a manual script that always checks', () => {
      assert.equal(pkg.scripts['release:check'], 'node tools/check-release-blockers.mjs');
      assert.doesNotMatch(pkg.scripts.verify, /release:check/);

      const result = run([]);

      assert.equal(result.status, placeholder ? 1 : 0, result.stdout + result.stderr);
    });

    it('runs in the job publish', () => {
      assert.match(read(`${WORKFLOWS}/release-please.yml`), /- name: Release blockers\n {8}run: npm run release:check\n/);
    });

    it('is a step of verify behind a switch', () => {
      assert.equal(pkg.scripts['release:gate'], 'node tools/check-release-blockers.mjs --gate');
      assert.match(pkg.scripts.verify, /&& npm run release:gate &&/);
      assert.equal(typeof gate.verify, 'boolean');
    });

    it('skips the check in verify while the switch is off', () => {
      const result = run([ '--gate' ], { BPD_RELEASE_CHECK: '0' });

      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /Release check skipped/);
    });

    it('checks in verify once the switch is on', () => {
      const result = run([ '--gate' ], { BPD_RELEASE_CHECK: '1' });

      assert.equal(result.status, placeholder ? 1 : 0, result.stdout + result.stderr);
      assert.doesNotMatch(result.stdout, /Release check skipped/);
    });

    it('reads the switch from the file, and the environment wins', () => {
      assert.equal(gateEnabled({ verify: true }, {}), true);
      assert.equal(gateEnabled({ verify: false }, {}), false);
      assert.equal(gateEnabled({}, {}), false);
      assert.equal(gateEnabled({ verify: 'true' }, {}), false);
      assert.equal(gateEnabled({ verify: false }, { BPD_RELEASE_CHECK: '1' }), true);
      assert.equal(gateEnabled({ verify: true }, { BPD_RELEASE_CHECK: '0' }), false);
      assert.equal(gateEnabled({ verify: true }, { BPD_RELEASE_CHECK: '' }), true);
    });

    it('has the switch on once LICENSE names the copyright holder', () => {

      // The holder is open. The commit that names it also sets the switch.
      if (!placeholder) {
        assert.equal(gate.verify, true, `set "verify" to true in ${GATE_FILE}`);
      } else {
        assert.equal(gate.verify, false, 'the switch is on while LICENSE holds the placeholder, so verify fails');
      }
    });

    it('reports a lock file with another version or no lock file', () => {
      assert.deepEqual(checkLockVersion({ version: '0.1.0' }, { version: '0.1.0', packages: { '': { version: '0.1.0' } } }), []);
      assert.equal(checkLockVersion({ version: '0.1.1' }, { version: '0.1.0', packages: { '': { version: '0.1.0' } } }).length, 1);
      assert.equal(checkLockVersion({ version: '0.1.0' }, { version: '0.1.0', packages: { '': { version: '0.1.1' } } }).length, 1);
      assert.equal(checkLockVersion({ version: '0.1.0' }, null).length, 1);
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
      'The common history of `main` and `dev`',
      'The first version number',
      'Registry and package visibility',
      'GitHub Pages',
      'Repository settings for Release Please',
      'Peer ranges',
      'Lock file',
      'Release check',
      'Screenshots, fonts and language',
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

    it('describes the registries, the secret and what the maintainer creates', () => {
      for (const text of [
        'GitHub Packages',
        'npmjs.com',
        '`NPM_TOKEN`',
        '--access public',
        '--provenance',
        'Create the organisation `forschungsgruppe-digital-health` on npmjs.com',
        'Store the token as the repository secret `NPM_TOKEN`'
      ]) {
        assert.ok(checklist.replace(/\s+/g, ' ').includes(text), text);
      }
    });

    it('never tells anybody to publish by hand', () => {
      const text = checklist.replace(/\s+/g, ' ');

      assert.ok(text.includes('Do not run `npm publish` by hand.'));
      assert.ok(text.includes('Do not publish the missing registry by hand.'));

      // A sentence that names a publish by hand forbids it.
      for (const sentence of text.split(/(?<=\.) /).filter((part) => /publish[^.]* by hand/i.test(part))) {
        assert.match(sentence, /^Do not /, sentence);
      }
    });

    it('says that the footer Release-As must survive the merge', () => {
      const text = checklist.replace(/\s+/g, ' ');

      assert.ok(text.includes('The footer must survive every merge on the way to `main`.'));
      assert.ok(text.includes('A squash merge replaces the commits by one new commit. Its body must hold the line `Release-As: 0.1.0`.'));
      assert.ok(text.includes('`chore/47-maintainer-decisions`'));
    });

    it('names the three places of the release check', () => {
      for (const text of [ 'The manual script `npm run release:check`', 'The job `publish`', 'The step `release:gate` of `npm run verify`' ]) {
        assert.ok(checklist.includes(text), text);
      }
    });

    it('merges the stack from the bottom to the top, the milestone M6 after the release preparation', () => {
      const rows = [ ...checklist.matchAll(/^\| (\d+) \| ([^|]+) \| ([^|]+) \| `([^`]+)` \|$/gm) ]
        .map(([ , step, , branches, base ]) => ({
          step: Number(step),
          branches: [ ...branches.matchAll(/`([^`]+)`/g) ].map((match) => match[1]),
          base
        }));

      assert.ok(rows.length >= 14);
      assert.deepEqual(rows.map((row) => row.step), rows.map((_, index) => index + 1));
      assert.deepEqual(rows[0], { step: 1, branches: [ 'chore/1-convert-template' ], base: 'dev' });
      assert.deepEqual(rows[13].branches, [ 'chore/21-release-prep' ]);
      assert.deepEqual(rows[14], { step: 15, branches: [ 'chore/47-maintainer-decisions' ], base: 'chore/21-release-prep' });

      // Issue #48 joins the milestone M6. Its branch holds the merges of the
      // branches of the issues #45 and #46.
      assert.deepEqual(rows[15], { step: 16, branches: [ 'feat/48-docker-demo' ], base: 'chore/47-maintainer-decisions' });
      assert.ok(checklist.includes('`feat/45-precedence`') && checklist.includes('`feat/46-host-render-hook`'));

      // The notice of the README and the issues #49, #50 and #57 follow in one
      // line. The issues #62 to #66 fork into two lines. The branch of issue #66
      // joins them. The branches of the issues #72, #73 and #76 follow it.
      assert.deepEqual(rows.slice(16), [
        { step: 17, branches: [ 'docs/readme-disclaimer-stack' ], base: 'feat/48-docker-demo' },
        { step: 18, branches: [ 'refactor/49-solid-foundation' ], base: 'docs/readme-disclaimer-stack' },
        { step: 19, branches: [ 'refactor/49-solid-panel-and-lint' ], base: 'refactor/49-solid-foundation' },
        { step: 20, branches: [ 'test/50-coverage-gate' ], base: 'refactor/49-solid-panel-and-lint' },
        { step: 21, branches: [ 'refactor/57-dmn-subpath' ], base: 'test/50-coverage-gate' },
        {
          step: 22,
          branches: [ 'feat/62-collapsible-findings-list', 'feat/63-display-switches' ],
          base: 'refactor/57-dmn-subpath'
        },
        { step: 23, branches: [ 'feat/64-list-application-action' ], base: 'feat/62-collapsible-findings-list' },
        { step: 24, branches: [ 'feat/65-mirror-text' ], base: 'feat/63-display-switches' },
        { step: 25, branches: [ 'docs/66-recommended-display-set' ], base: 'feat/64-list-application-action' },
        { step: 26, branches: [ 'feat/72-default-displays' ], base: 'docs/66-recommended-display-set' },
        { step: 27, branches: [ 'feat/73-severity-icons' ], base: 'feat/72-default-displays' },
        { step: 28, branches: [ 'feat/76-application-findings-first' ], base: 'feat/73-severity-icons' }
      ]);

      // A branch is merged after the branch it targets.
      const merged = new Set([ 'dev' ]);

      for (const row of rows) {
        assert.ok(merged.has(row.base), `step ${row.step} targets ${row.base}, which is not merged yet`);
        row.branches.forEach((branch) => merged.add(branch));
      }

      // The shorter way merges one branch. It must be the last one of the
      // table. An earlier one would leave the later steps out.
      const [ , only ] = checklist.replace(/\s+/g, ' ').match(/merge only `([^`]+)` into `dev` with a merge commit/) || [];

      assert.deepEqual([ only ], rows.at(-1).branches);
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
