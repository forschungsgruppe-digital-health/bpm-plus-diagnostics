// Guards for the release files of this repository.
//
// The release process is the one of bpmn-extension-template (owner decision of
// 2026-12-24): squash merges with the title of the pull request as the commit,
// the release workflow of the template, npmjs.com in staged mode and GitHub
// Packages. test/release-workflow.test.mjs guards the jobs of the workflow,
// test/validate-workflow.test.mjs the gate that a release relies on,
// test/dev-and-main.test.mjs the release helpers. This file guards what is this
// repository's own: its Release Please files, its names on the registries, its
// version rule, its release check and the pages that describe a release.
//
// Nothing is tagged, released or published.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { spawnSync } from 'node:child_process';

import { checkPublish } from '../tools/check-package-conventions.mjs';
import {
  GATE_FILE,
  LICENSE_PLACEHOLDER,
  checkCandidateOrder,
  checkLicense,
  checkLockVersion,
  checkVersion,
  checkVersionFormat,
  gateEnabled
} from '../tools/check-release-blockers.mjs';
import { distTag } from '../tools/lib/publish.mjs';
import { ROOT, pkg, readJson } from './helpers.mjs';
import { WORKFLOWS, blockOf, jobKey, jobsOf, needsOf, withoutComments } from './workflow-helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

const REPOSITORY = 'forschungsgruppe-digital-health/bpm-plus-diagnostics';

// The versions that this package may get, and more of their kind.
const ACCEPTED = { '0.1.0': 'latest', '1.2.3': 'latest', '0.1.0-rc.2': 'rc', '0.2.0-rc.1': 'rc', '1.0.0-rc.10': 'rc' };
const NO_SEMVER = [ '0.1', 'v0.1.0', '0.1.0-rc.01', '01.0.0', '0.1.0-', ' 0.1.0', '0.1.0\n', '' ];
const NO_CANDIDATE = [ '0.1.0-rc2', '0.1.0-rc.0', '0.1.0-beta.1', '0.1.0-rc', '0.1.0-rc.1.2', '0.1.0-RC.1' ];

/**
 * Runs a callback with a folder that holds the release check and the files that
 * it reads. All files have the given version.
 */
const withRelease = (version, callback) => {

  // The script compares its own path with the one of the command line. The
  // folder for temporary files is a link on macOS.
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'bpd-release-')));
  const write = (file, content) => writeFileSync(join(folder, file), JSON.stringify(content));

  try {
    mkdirSync(join(folder, 'tools'));
    cpSync(resolve(ROOT, 'tools/check-release-blockers.mjs'), join(folder, 'tools/check-release-blockers.mjs'));

    writeFileSync(join(folder, 'LICENSE'), 'Copyright (c) 2026 Example Holder\n');
    write('package.json', { name: pkg.name, version, type: 'module' });
    write('package-lock.json', { version, packages: { '': { version } } });
    write('.release-please-manifest.json', { '.': version });

    return callback(folder);
  } finally {
    rmSync(folder, { recursive: true });
  }
};

// Text without fenced code blocks and inline code.
const prose = (text) => text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');

// The anchor that GitHub gives a heading.
const anchorOf = (heading) => heading.toLowerCase().replace(/[^\w\- ]/g, '').replace(/ /g, '-');
const anchorsOf = (text) => [ ...text.replace(/```[\s\S]*?```/g, '').matchAll(/^#{1,6} (.+)$/gm) ].map((match) => anchorOf(match[1]));

describe('release', () => {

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
      assert.deepEqual(checkVersionFormat(pkg.version), []);
      assert.equal(manifest['.'], pkg.version);
      assert.deepEqual(checkVersion(pkg, manifest), []);

      // The release type `node` updates the version of the lock file too.
      assert.deepEqual(checkLockVersion(pkg, readJson('package-lock.json')), []);
    });

    it('checks the versions as a step of the gate', () => {
      assert.equal(pkg.scripts.versions, 'node tools/check-versions.mjs');
      assert.match(pkg.scripts.verify, /&& npm run versions &&/);
    });

    it('fails the version check when one file has another version', () => {
      const tool = resolve(ROOT, 'tools/check-versions.mjs');
      const folder = realpathSync(mkdtempSync(join(tmpdir(), 'bpd-versions-')));
      const run = () => spawnSync(process.execPath, [ tool, '--root', folder ], { encoding: 'utf8' });

      try {
        for (const file of [ 'package.json', 'package-lock.json', 'release-please-config.json', '.release-please-manifest.json' ]) {
          cpSync(resolve(ROOT, file), join(folder, file));
        }

        const ok = run();

        assert.equal(ok.status, 0, ok.stdout + ok.stderr);

        for (const file of [ 'package.json', '.release-please-manifest.json' ]) {
          const original = readFileSync(join(folder, file), 'utf8');

          writeFileSync(join(folder, file), original.replace(`"${pkg.version}"`, '"9.9.9"'));

          const result = run();

          assert.equal(result.status, 1, file);
          assert.match(result.stdout + result.stderr, /9\.9\.9/, file);

          writeFileSync(join(folder, file), original);
        }
      } finally {
        rmSync(folder, { recursive: true });
      }
    });

    it('forces no version through the configuration', () => {
      assert.equal(config['release-as'], undefined);
      assert.equal(config.packages['.']['release-as'], undefined);
      assert.equal(config['initial-version'], undefined);
    });

    it('bumps as the template does: below 1.0.0 a feature and a breaking change raise the minor version', () => {
      assert.equal(config['bump-minor-pre-major'], true);
      assert.equal(config['bump-patch-for-minor-pre-major'], false);
      assert.match(read('CONTRIBUTING.md'), /`bump-minor-pre-major` and `bump-patch-for-minor-pre-major`/);

      const table = read('CONTRIBUTING.md');

      assert.ok(table.includes('| `fix`, `perf` | patch | patch |'));
      assert.ok(table.includes('| `feat` | minor | minor |'));
      assert.ok(table.includes('| any type with `!`, for a breaking change | minor | major |'));
    });

    it('tags with a leading v and without the package name, for example v0.1.0-rc.3', () => {
      assert.equal(config['include-v-in-tag'], true);
      assert.equal(config['include-component-in-tag'], false);
      assert.equal(config['tag-separator'], undefined);
    });

    it('marks the GitHub Release of a candidate as a pre-release', () => {
      assert.equal(config.prerelease, true);
      assert.equal(config.draft, undefined);
    });

    it('bumps by the commits, so that a candidate only comes from the footer Release-As', () => {

      // The strategy `prerelease` would turn every release into a candidate.
      assert.equal(config.versioning, undefined);
      assert.equal(config['prerelease-type'], undefined);
    });

    it('names the release PR as a Conventional Commit', () => {
      assert.match(config['pull-request-title-pattern'], /^chore\$\{scope\}: release/);
    });

    it('shows features and fixes in the changelog and hides documentation', () => {
      const sections = new Map(config['changelog-sections'].map((section) => [ section.type, section.hidden === true ]));

      for (const type of [ 'feat', 'fix', 'perf' ]) {
        assert.equal(sections.get(type), false, `${type} is hidden`);
      }

      // A type that is hidden makes no release by itself.
      for (const type of [ 'docs', 'chore', 'refactor' ]) {
        assert.equal(sections.get(type), true, `${type} is visible`);
      }

      // Release Please leaves out a type that the list does not name.
      for (const type of [ 'test', 'ci', 'build', 'style' ]) {
        assert.equal(sections.has(type), false, type);
      }
    });

    it('points to the published schema', () => {
      assert.match(config.$schema, /googleapis\/release-please\/.+\/schemas\/config\.json$/);
    });
  });

  describe('workflow', () => {
    const workflow = read(`${WORKFLOWS}/release-please.yml`);
    const code = withoutComments(workflow);
    const jobs = jobsOf(workflow);

    it('keeps the file name and the environment that the trusted publisher on npmjs.com names', () => {
      assert.ok(existsSync(resolve(ROOT, WORKFLOWS, 'release-please.yml')));
      assert.equal(jobKey(jobs.get('publish-npm'), 'environment'), 'npm');
      assert.equal(jobKey(jobs.get('publish-github-packages'), 'environment'), 'github-packages');
      assert.equal(code.match(/^ {4}environment:/gm).length, 2);
    });

    it('has the jobs of the template, with the names of the registries', () => {
      assert.deepEqual([ ...jobs.keys() ], [
        'verify',
        'release-please',
        'release-pr',
        'pack',
        'attest',
        'publish-npm',
        'publish-github-packages',
        'publish-disabled'
      ]);
      assert.equal(jobKey(jobs.get('publish-npm'), 'name'), 'publish (npmjs.com)');
      assert.equal(jobKey(jobs.get('publish-github-packages'), 'name'), 'publish (GitHub Packages)');
    });

    it('runs on pushes to main only, one run at a time', () => {
      assert.match(workflow, /^on:\n {2}push:\n {4}branches: \[main\]\n/m);
      assert.doesNotMatch(code, /pull_request|workflow_dispatch|schedule/);
      assert.deepEqual(blockOf(code, 'concurrency', 0), { group: 'release-please', 'cancel-in-progress': 'false' });
    });

    it('reads the configuration and the manifest of this repository', () => {
      assert.match(workflow, /config-file: release-please-config\.json/);
      assert.match(workflow, /manifest-file: \.release-please-manifest\.json/);
      assert.ok(existsSync(resolve(ROOT, 'release-please-config.json')));
      assert.ok(existsSync(resolve(ROOT, '.release-please-manifest.json')));
    });

    it('runs the whole gate of this repository before Release Please creates a tag', () => {
      assert.equal(jobKey(jobs.get('verify'), 'uses'), './.github/workflows/validate.yml');
      assert.ok(needsOf(jobs.get('release-please')).includes('verify'));
      assert.match(read(`${WORKFLOWS}/validate.yml`), /^ {2}workflow_call:/m);
    });

    it('turns the registries on with the two variables of the template and reads no other one', () => {
      const variables = new Set([ ...code.matchAll(/\bvars\.([A-Z_]+)/g) ].map((match) => match[1]));

      assert.deepEqual([ ...variables ].sort(), [ 'GH_PACKAGES_PUBLISH', 'NPM_PUBLISH' ]);

      // The switch of the earlier workflow is gone from every file.
      for (const file of [
        ...readdirSync(resolve(ROOT, WORKFLOWS)).map((name) => `${WORKFLOWS}/${name}`),
        'README.md',
        'CONTRIBUTING.md',
        'AGENTS.md',
        'docs/releasing.md',
        'docs/publishing.md',
        'docs/continuous-integration.md',
        'docs/arc42/07_deployment_view.md',
        'skills/bpmn-naming-publishing/SKILL.md'
      ]) {
        assert.doesNotMatch(read(file), /NPM_STAGED_PUBLISH|stage-npmjs|stage-summary/, file);
      }

    });

    it('stores no npm token in the repository', () => {

      // The workflow of the template reads the secret of the environment npm
      // for the first publish of a new package. This package exists.
      for (const file of readdirSync(resolve(ROOT, WORKFLOWS)).filter((name) => name !== 'release-please.yml')) {
        assert.doesNotMatch(read(`${WORKFLOWS}/${file}`), /NPM_TOKEN|NODE_AUTH_TOKEN/, file);
      }

      assert.match(read('docs/publishing.md').replace(/\s+/g, ' '), /This package exists, so never add that secret\./);
      assert.equal(existsSync(resolve(ROOT, '.npmrc')) && /_authToken|_auth\b/.test(read('.npmrc')), false);
    });

    it('no other workflow and no script publishes, tags or releases', () => {
      for (const file of readdirSync(resolve(ROOT, WORKFLOWS)).filter((name) => name !== 'release-please.yml')) {
        const text = withoutComments(read(`${WORKFLOWS}/${file}`));

        assert.doesNotMatch(text, /npm (stage )?publish|npm stage|packages: write|contents: write|gh release|git tag/, file);
      }

      for (const [ name, script ] of Object.entries(pkg.scripts)) {
        assert.doesNotMatch(script, /npm (stage )?publish|git tag|gh release|release-please/, `script "${name}"`);
      }
    });

    it('has the scripts that the workflow, the gate and the release steps name', () => {
      assert.equal(pkg.scripts['publish:check'], 'node tools/check-publish.mjs');
      assert.equal(pkg.scripts['release:changes'], 'node tools/release-changes.mjs');
      assert.equal(pkg.scripts['release:sync'], 'node tools/release-sync.mjs');
      assert.equal(pkg.scripts.validate, 'npm run verify');

      for (const tool of [ ...new Set([ ...workflow.matchAll(/\bnode (tools\/[\w./-]+\.mjs)/g) ].map((match) => match[1])) ]) {
        assert.ok(existsSync(resolve(ROOT, tool)), tool);
      }

      // The helpers of the earlier workflow are gone.
      assert.equal(existsSync(resolve(ROOT, 'tools/dist-tag.mjs')), false);
      assert.equal(existsSync(resolve(ROOT, 'tools/stage-summary.mjs')), false);
    });
  });

  describe('registries', () => {
    it('names no registry in package.json, so that one tarball fits both', () => {
      assert.equal(pkg.publishConfig, undefined);
      assert.equal(pkg.private, undefined);
      assert.equal(pkg.repository.url, `git+https://github.com/${REPOSITORY}.git`);
    });

    it('has the scope of the owner of the repository, which GitHub Packages needs', () => {
      assert.equal(pkg.name, `@${REPOSITORY}`);
    });

    it('passes the publish check with the values that the repository gets', () => {
      const result = spawnSync(process.execPath, [
        resolve(ROOT, 'tools/check-publish.mjs'),
        '--npm', 'stage', '--github-packages', 'true', '--repository', REPOSITORY, '--private', 'false'
      ], { cwd: ROOT, encoding: 'utf8' });

      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.ok(result.stdout.includes(`${pkg.name}@${pkg.version} -> npmjs.com and GitHub Packages`), result.stdout);
      assert.match(result.stdout, /npmjs\.com: stage \(a maintainer approves each version with 2FA\)/);
    });

    it('fails the publish check on another value of a variable', () => {
      const result = spawnSync(process.execPath, [
        resolve(ROOT, 'tools/check-publish.mjs'),
        '--npm', 'yes', '--github-packages', 'true', '--repository', REPOSITORY, '--private', 'false'
      ], { cwd: ROOT, encoding: 'utf8' });

      assert.notEqual(result.status, 0);
    });

    it('gives latest to a stable version and rc to a candidate', () => {
      for (const [ version, tag ] of Object.entries(ACCEPTED)) {
        assert.deepEqual(distTag(version), { tag }, version);
      }

      for (const version of NO_SEMVER) {
        assert.equal(distTag(version).tag, undefined, version);
      }
    });
  });

  describe('version', () => {
    const run = (folder, tool) => spawnSync(process.execPath, [ join(folder, 'tools', tool) ], { encoding: 'utf8' });

    it('accepts X.Y.Z and X.Y.Z-rc.N', () => {
      for (const version of Object.keys(ACCEPTED)) {
        assert.deepEqual(checkVersionFormat(version), [], version);
      }
    });

    it('rejects a version that is not valid SemVer', () => {
      for (const version of [ ...NO_SEMVER, undefined ]) {
        assert.match(checkVersionFormat(version).join('\n'), /is not valid SemVer/, version);
      }
    });

    it('rejects a prerelease with another form than rc.N', () => {
      for (const version of NO_CANDIDATE) {
        assert.match(checkVersionFormat(version).join('\n'), /Use rc\.N, with N from 1\./, version);
      }
    });

    it('rejects build metadata, because npm drops it', () => {
      for (const version of [ '0.1.0+build.1', '0.1.0-rc.2+build.1' ]) {
        assert.match(checkVersionFormat(version).join('\n'), /build metadata build\.1/, version);
      }
    });

    it('rejects a candidate that Release Please counted without Release-As', () => {
      const changelog = (...versions) => '# Changelog\n\n' + versions.map((version, index) => index % 2
        ? `## ${version} (2026-12-01)\n\n* a change\n`
        : `## [${version}](https://example.org/compare/a...b) (2026-12-22)\n\n### Bug Fixes\n\n* a fix\n`).join('\n');

      // The changelog of this repository, before and on the release pull request.
      assert.deepEqual(checkCandidateOrder(pkg.version, read('CHANGELOG.md')), []);
      assert.deepEqual(checkCandidateOrder('0.1.0-rc.2', changelog('0.1.0-rc.2')), []);
      assert.deepEqual(checkCandidateOrder('0.1.0-rc.3', changelog('0.1.0-rc.2')), []);
      assert.deepEqual(checkCandidateOrder('0.1.0-rc.3', changelog('0.1.0-rc.3', '0.1.0-rc.2')), []);
      assert.deepEqual(checkCandidateOrder('1.0.0-rc.10', changelog('1.0.0-rc.10', '1.0.0-rc.9', '0.2.0')), []);

      // A first candidate and a stable version follow anything.
      assert.deepEqual(checkCandidateOrder('0.2.0-rc.1', changelog('0.2.0-rc.1', '0.1.0')), []);
      assert.deepEqual(checkCandidateOrder('0.1.0', changelog('0.1.0', '0.1.0-rc.3')), []);
      assert.deepEqual(checkCandidateOrder('0.1.0-rc.3', null), []);

      for (const version of [ '0.1.1-rc.2', '0.2.0-rc.2', '0.1.0-rc.4' ]) {
        for (const text of [ changelog('0.1.0-rc.2'), changelog(version, '0.1.0-rc.2') ]) {
          assert.match(checkCandidateOrder(version, text).join('\n'), /follows 0\.1\.0-rc\.2 in CHANGELOG\.md, not /, version);
        }
      }

      assert.match(
        checkPublish({ ...pkg, version: '0.1.1-rc.2' }, read('LICENSE'), read('CHANGELOG.md')).join('\n'),
        /not 0\.1\.1-rc\.1/
      );

      withRelease('0.1.1-rc.2', (folder) => {
        writeFileSync(join(folder, 'CHANGELOG.md'), changelog('0.1.1-rc.2', '0.1.0-rc.2'));

        const check = run(folder, 'check-release-blockers.mjs');

        assert.equal(check.status, 1, check.stdout);
        assert.match(check.stderr, /Release Please counted it without the footer Release-As/);
      });
    });

    it('decides the exit code of the release check', () => {
      for (const version of Object.keys(ACCEPTED)) {
        withRelease(version, (folder) => {
          const check = run(folder, 'check-release-blockers.mjs');

          assert.equal(check.status, 0, check.stderr);
        });
      }

      for (const version of [ ...NO_SEMVER, ...NO_CANDIDATE ]) {
        withRelease(version, (folder) => {
          const check = run(folder, 'check-release-blockers.mjs');

          assert.equal(check.status, 1, version);
          assert.match(check.stderr, /^ {2}- The version /m, version);
        });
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

    it('runs in the job pack through the publish check, which both publish jobs need', () => {
      const jobs = jobsOf(read(`${WORKFLOWS}/release-please.yml`));

      // The publish check runs the conventions in publish mode. That mode
      // checks the licence and the form of the version.
      assert.match(jobs.get('pack'), /run: node tools\/check-publish\.mjs --pack "\$RUNNER_TEMP\/packages" --release-tag "\$RELEASE_TAG"\n/);
      assert.match(read('tools/check-publish.mjs'), /'check-package-conventions\.mjs'\), '--publish'/);
      assert.deepEqual(checkPublish(pkg, read('LICENSE')), []);
      assert.match(checkPublish({ ...pkg, version: '0.1.0-beta.1' }, read('LICENSE')).join('\n'), /Use rc\.N, with N from 1\./);
      assert.match(checkPublish(pkg, 'MIT License\n\nCopyright (c) <year> <your name>\n').join('\n'), /<year> <your name>/);
      assert.match(checkPublish(pkg, null).join('\n'), /LICENSE is missing/);

      for (const id of [ 'publish-npm', 'publish-github-packages' ]) {
        assert.ok(needsOf(jobs.get(id)).includes('pack'), id);
      }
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

      // The commit that names the holder also sets the switch.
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

    it('has a licence text and a licence field that agree', () => {
      assert.equal(pkg.license, 'MIT');
      assert.match(read('LICENSE'), /^MIT License$/m);
    });
  });

  describe('pages', () => {
    const releasing = read('docs/releasing.md');
    const publishing = read('docs/publishing.md');
    const ci = read('docs/continuous-integration.md');
    const flat = (text) => text.replace(/\s+/g, ' ');

    it('has the headings that the tools and the workflows of the template link', () => {
      const pages = { 'docs/releasing.md': releasing, 'docs/publishing.md': publishing, 'docs/continuous-integration.md': ci };
      const sources = [
        ...readdirSync(resolve(ROOT, WORKFLOWS)).map((name) => `${WORKFLOWS}/${name}`),
        ...readdirSync(resolve(ROOT, 'tools')).filter((name) => name.endsWith('.mjs')).map((name) => `tools/${name}`),
        ...readdirSync(resolve(ROOT, 'tools/lib')).filter((name) => name.endsWith('.mjs')).map((name) => `tools/lib/${name}`)
      ];
      let count = 0;

      for (const source of sources) {
        for (const [ , page, anchor ] of read(source).matchAll(/\b(docs\/(?:releasing|publishing|continuous-integration)\.md)#([\w-]+)/g)) {
          count++;
          assert.ok(anchorsOf(pages[page]).includes(anchor), `${source} names ${page}#${anchor}`);
        }
      }

      assert.ok(count > 10, `${count} links found`);
    });

    it('links only headings that exist on the three pages and in the contributing guide', () => {
      const pages = {
        'releasing.md': releasing,
        'publishing.md': publishing,
        'continuous-integration.md': ci,
        '../CONTRIBUTING.md': read('CONTRIBUTING.md'),
        'testing.md': read('docs/testing.md'),
        '../README.md': read('README.md')
      };

      for (const [ name, text ] of Object.entries(pages).slice(0, 3)) {
        for (const [ , target, anchor ] of text.matchAll(/\]\(([^)#\s]*)#([^)\s]+)\)/g)) {
          const page = target === '' ? text : pages[target];

          if (page) {
            assert.ok(anchorsOf(page).includes(anchor), `${name} -> ${target}#${anchor}`);
          }
        }
      }
    });

    it('names the fields of the trusted publisher as the workflow has them', () => {
      const [ owner, name ] = REPOSITORY.split('/');

      for (const row of [
        '| Publisher | GitHub Actions |',
        `| Organization or user | \`${owner}\` |`,
        `| Repository | \`${name}\` |`,
        '| Workflow filename | `release-please.yml` |',
        '| Environment name | `npm` |',
        '| Allowed action | only `npm stage publish` |'
      ]) {
        assert.ok(publishing.includes(row), row);
      }

      assert.match(flat(publishing), /never rename `release-please\.yml` or the environment `npm`/);
    });

    it('names the variables with the values of this repository, and the two environments', () => {
      assert.ok(publishing.includes('| `NPM_PUBLISH` | `stage` |'));
      assert.ok(publishing.includes('| `GH_PACKAGES_PUBLISH` | `true` |'));
      assert.match(flat(publishing), /Create the environment `github-packages`, for the branch `main` only and without a secret\. Add \*Required reviewers\*\./);
      assert.match(flat(publishing), /\*\*The environment `npm`\*\* \(\*Settings → Environments\*\) allows only the branch `main` to deploy\./);
      assert.ok(publishing.includes(`npm run publish:check -- --npm stage --github-packages true --repository ${REPOSITORY} --private false`));
    });

    it('describes both ways to approve or to reject a staged version', () => {
      assert.match(publishing, /^### Approve a staged version$/m);
      assert.match(publishing, /\*Staged Packages\*/);

      for (const command of [ 'npm stage list', 'npm stage view <stage-id>', 'npm stage approve <stage-id>', 'npm stage reject <stage-id>' ]) {
        assert.ok(publishing.includes(command), command);
      }

      assert.match(flat(publishing), /A published version is final/);
    });

    it('says that a public package on GitHub Packages never becomes private again', () => {
      assert.match(flat(publishing), /a public package can never become private again/);
    });

    it('brings dev into main with a squash merge, a commit override and release:sync', () => {
      const steps = flat(releasing);

      assert.match(releasing, /^## Bringing `dev` into `main`$/m);
      assert.ok(releasing.includes('npm run -s release:changes -- --release-as 0.1.0-rc.<N> > ../changes.md'));
      assert.doesNotMatch(releasing, /(--release-as|Release-As:) [\d.]+-rc\.\d/);
      assert.match(steps, /\*\*Squash-merge it\*\*, with the title GitHub fills in\. Keep the branch `dev`\./);
      assert.ok(releasing.includes('npm run release:sync && git push origin dev'));
      assert.match(steps, /Never use `-s ours` by hand\./);
    });

    it('says that every release after a candidate names its version', () => {
      const steps = flat(releasing);

      assert.match(releasing, /^## Release candidates$/m);
      assert.match(steps, /\*\*Every release after a candidate needs the option again,\*\*/);
      assert.match(steps, /Merge the release pull request only if its title names that version\./);
      assert.match(steps, /a candidate gets the tag `rc`, never `latest`/);
    });

    it('says what SemVer means for this library', () => {
      assert.match(releasing, /^### What a breaking change is$/m);

      for (const part of [ 'subpath exports', 'service names and the event names', 'options', 'types', 'lower end of each peer range' ]) {
        assert.ok(flat(releasing).includes(part), part);
      }

      assert.match(flat(releasing), /A published or staged version is never replaced\./);
    });

    it('changes the status note of the README before the stable version', () => {
      assert.match(releasing, /^## Before you release 0\.1\.0$/m);
      assert.match(flat(releasing), /The status note at the top of the \[README\]\(\.\.\/README\.md\) is changed/);
    });

    it('says how a failed run continues, and never tells anybody to publish by hand', () => {
      assert.match(releasing, /^## When a release run fails$/m);
      assert.match(flat(releasing), /\*\*Re-run only the failed jobs, never \*all jobs\*\.\*\*/);
      assert.match(flat(releasing), /Never create the tag, the release or the release pull request by hand\. Never publish by hand\./);

      for (const text of [ releasing, publishing ]) {
        const blocks = [ ...text.matchAll(/```[\s\S]*?```/g) ].map((match) => match[0]).join('\n');

        assert.doesNotMatch(blocks, /^\s*npm (stage )?publish\b/m);
        assert.doesNotMatch(blocks, /git tag|gh release create/);
      }
    });

    it('lists the settings on GitHub that the owner sets', () => {
      assert.match(ci, /^## Settings on GitHub$/m);
      assert.match(flat(ci), /Squash merging only\. Default commit message: \*Pull request title and commit details\*\./);
      assert.match(flat(ci), /The required check is `validate`\./);
    });

    it('describes no way of a release that is gone', () => {
      assert.equal(existsSync(resolve(ROOT, 'docs/release-checklist.md')), false);

      for (const file of [ 'README.md', 'CONTRIBUTING.md', 'AGENTS.md', 'docs/testing.md', 'docs/arc42/07_deployment_view.md', 'skills/bpmn-naming-publishing/SKILL.md' ]) {
        const text = flat(read(file));

        assert.doesNotMatch(text, /release-checklist/, file);
        assert.doesNotMatch(text, /need(s)? a merge commit|with a merge commit|publishConfig\.registry/, file);
      }

      assert.match(flat(read('CONTRIBUTING.md')), /A pull request is squash-merged\. It becomes one commit with the title of the pull request\./);
      assert.match(flat(read('AGENTS.md')), /PRs are squash-merged with the PR title as the commit title\./);
    });

    it('has no semicolon between clauses', () => {
      for (const text of [ releasing, publishing, ci ]) {
        assert.doesNotMatch(prose(text), /;/);
      }
    });

    it('is linked from the README, the contributing guide and the deployment view', () => {
      for (const page of [ 'releasing.md', 'publishing.md', 'continuous-integration.md' ]) {
        assert.ok(read('README.md').includes(`](docs/${page})`), page);
        assert.ok(read('CONTRIBUTING.md').includes(`](docs/${page})`), page);
      }

      assert.ok(read('docs/arc42/07_deployment_view.md').includes('](../releasing.md)'));
      assert.ok(read('docs/arc42/07_deployment_view.md').includes('](../publishing.md)'));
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

      // Release Please writes CHANGELOG.md with the first release. The README
      // is part of the package. So the sentence also fits a candidate.
      if (!existsSync(resolve(ROOT, 'CHANGELOG.md'))) {
        assert.match(readme.replace(/\n> /g, ' '), /No stable version is published yet\. A release candidate has the tag `rc`\./);
      }
    });

    it('leaves the package contents check and the release check to the contributing guide', () => {
      const contributing = read('CONTRIBUTING.md');

      assert.ok(contributing.includes('`npm run pack:check`'));
      assert.ok(contributing.includes('`npm run release:check`'));
      assert.ok(contributing.includes('`npm run publish:check`'));
      assert.ok(readme.includes('](CONTRIBUTING.md)'));
    });

    it('says how a host installs from each registry', () => {
      assert.ok(readme.includes(`npm install --save-exact ${pkg.name}@rc`));
      assert.ok(readme.includes('@forschungsgruppe-digital-health:registry=https://npm.pkg.github.com'));
      assert.ok(readme.includes('//npm.pkg.github.com/:_authToken=${GH_PACKAGES_TOKEN}'));
      assert.match(readme.replace(/\s+/g, ' '), /scope `read:packages`/);
    });
  });
});
