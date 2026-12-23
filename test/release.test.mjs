// Guards for the release preparation (issue #21) and for the maintainer
// decisions of 2026-12-22 about the release (issue #47), about trusted and
// staged publishing on npmjs.com (issue #80) and about release candidates
// (issue #86).
//
// Release Please owns the version, the changelog and the tag. These tests are a
// dry check of its files and of the publish workflow.
// Nothing is tagged, released or published.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { spawnSync } from 'node:child_process';

import {
  GATE_FILE,
  LICENSE_PLACEHOLDER,
  checkLicense,
  checkLockVersion,
  checkVersion,
  checkVersionFormat,
  gateEnabled
} from '../tools/check-release-blockers.mjs';
import { distTag } from '../tools/dist-tag.mjs';
import { readStaged, stageSummary } from '../tools/stage-summary.mjs';
import { ROOT, pkg, readJson } from './helpers.mjs';
import { WORKFLOWS, blockOf, jobKey, jobsOf, needsOf, scriptOf, stepsOf, withoutComments } from './workflow-helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

// The versions of the acceptance criteria of issue #86, and more of their kind.
const ACCEPTED = { '0.1.0': 'latest', '1.2.3': 'latest', '0.1.0-rc.2': 'rc', '0.2.0-rc.1': 'rc', '1.0.0-rc.10': 'rc' };
const NO_SEMVER = [ '0.1', 'v0.1.0', '0.1.0-rc.01', '01.0.0', '0.1.0-', ' 0.1.0', '0.1.0\n', '' ];
const NO_CANDIDATE = [ '0.1.0-rc2', '0.1.0-rc.0', '0.1.0-beta.1', '0.1.0-rc', '0.1.0-rc.1.2', '0.1.0-RC.1' ];

/**
 * Runs a callback with a folder that holds the release tools and the files that
 * they read. All files have the given version.
 */
const withRelease = (version, callback) => {

  // The scripts compare their own path with the one of the command line. The
  // folder for temporary files is a link on macOS.
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'bpd-release-')));
  const write = (file, content) => writeFileSync(join(folder, file), JSON.stringify(content));

  try {
    mkdirSync(join(folder, 'tools'));

    for (const file of [ 'tools/check-release-blockers.mjs', 'tools/dist-tag.mjs', 'tools/stage-summary.mjs' ]) {
      cpSync(resolve(ROOT, file), join(folder, file));
    }

    writeFileSync(join(folder, 'LICENSE'), 'Copyright (c) 2026 Example Holder\n');
    write('package.json', { name: pkg.name, version, type: 'module' });
    write('package-lock.json', { version, packages: { '': { version } } });
    write('.release-please-manifest.json', { '.': version });

    return callback(folder);
  } finally {
    rmSync(folder, { recursive: true });
  }
};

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
      assert.deepEqual(checkVersionFormat(pkg.version), []);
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

    it('tags with a leading v and without the package name, for example v0.1.0-rc.2', () => {
      assert.equal(config['include-v-in-tag'], true);
      assert.equal(config['include-component-in-tag'], false);
      assert.equal(config['tag-separator'], undefined);
    });

    it('marks the GitHub Release of a candidate as a pre-release', () => {
      assert.equal(config.prerelease, true);
      assert.equal(config.draft, undefined);
    });

    it('bumps by the commits, so that a candidate only comes from a footer', () => {

      // The strategy `prerelease` would turn every release into a candidate.
      assert.equal(config.versioning, undefined);
      assert.equal(config['prerelease-type'], undefined);
    });

    it('names the release PR as a Conventional Commit', () => {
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

    const code = withoutComments(workflow);
    const jobs = jobsOf(workflow);

    const GITHUB_JOB = 'publish-github-packages';
    const NPM_JOB = 'stage-npmjs';

    const pack = jobs.get('pack') || '';
    const github = jobs.get(GITHUB_JOB) || '';
    const npm = jobs.get(NPM_JOB) || '';

    const PUBLISH = 'npm publish "$RUNNER_TEMP/package/$FILE" --tag "$TAG"';
    const STAGE = 'npm stage publish "$RUNNER_TEMP/package/$FILE" --registry https://registry.npmjs.org --tag "$TAG"'
      + ' --access public --provenance --json | tee "$RUNNER_TEMP/npm-stage.json"';

    const scripts = (job) => stepsOf(job).map(scriptOf).filter((script) => script !== undefined);

    // The step of a job with the given text.
    const stepWith = (job, text) => {
      const steps = stepsOf(job).filter((step) => step.includes(text));

      assert.equal(steps.length, 1, text);

      return steps[0];
    };

    // The inputs of the one setup-node step of a job.
    const setupNode = (job) => blockOf(stepWith(job, 'uses: actions/setup-node@'), 'with', 8);

    it('has one job per registry, and their names say which', () => {
      assert.deepEqual([ ...jobs.keys() ], [
        'verify',
        'release-please',
        'release-pr',
        'pack',
        GITHUB_JOB,
        NPM_JOB,
        'stage-summary'
      ]);
    });

    it('runs the whole gate before Release Please creates a tag', () => {
      assert.equal(jobKey(jobs.get('verify'), 'uses'), './.github/workflows/validate.yml');
      assert.doesNotMatch(jobs.get('verify'), /secrets|with:/);
      assert.deepEqual(needsOf(jobs.get('release-please')), [ 'verify' ]);
      assert.equal(jobKey(jobs.get('release-please'), 'if'), undefined);
    });

    it('needs no other publish job, so that a failed one can run again alone', () => {
      assert.deepEqual(needsOf(pack), [ 'release-please' ]);
      assert.deepEqual(needsOf(github), [ 'release-please', 'pack' ]);
      assert.deepEqual(needsOf(npm), [ 'release-please', 'pack' ]);
    });

    it('publishes only after Release Please created a release', () => {
      assert.equal(jobKey(pack, 'if'), "${{ needs.release-please.outputs.release_created == 'true' }}");
      assert.equal(jobKey(github, 'if'), "${{ needs.release-please.outputs.release_created == 'true' }}");
      assert.match(jobs.get('release-please'), /release_created: \$\{\{ steps\.release\.outputs\.release_created \}\}/);
    });

    it('stages on npmjs.com only when the repository variable NPM_STAGED_PUBLISH is true, too', () => {

      // A missing variable is an empty string. The condition is then false.
      assert.equal(
        jobKey(npm, 'if'),
        "${{ needs.release-please.outputs.release_created == 'true' && vars.NPM_STAGED_PUBLISH == 'true' }}"
      );
    });

    it('does one run at a time and cancels none', () => {

      // A run in progress may hold a tag without its packages.
      assert.deepEqual(blockOf(code, 'concurrency', 0), { group: 'release-please', 'cancel-in-progress': 'false' });
    });

    it('has no other condition and hides no failure', () => {

      // The fourth one belongs to a step that only warns.
      assert.equal(code.match(/\bif: /g).length, 4);
      assert.match(
        stepWith(pack, 'Warn if the tag points to another commit'),
        /^ {8}if: \$\{\{ needs\.release-please\.outputs\.sha != github\.sha \}\}\n {8}run: echo "::warning /m
      );
      assert.doesNotMatch(code, /continue-on-error|\|\| true/);
    });

    it('gives each publish job only the permission of its registry', () => {
      assert.deepEqual(blockOf(github, 'permissions', 4), { contents: 'read', packages: 'write' });
      assert.deepEqual(blockOf(npm, 'permissions', 4), { contents: 'read', 'id-token': 'write' });
    });

    it('gives write rights on the repository to the jobs of Release Please only', () => {
      for (const id of [ 'release-please', 'release-pr' ]) {
        assert.deepEqual(blockOf(jobs.get(id), 'permissions', 4), { contents: 'write', 'pull-requests': 'write' }, id);
      }

      // The workflow itself is read-only. A new job gets no write scope by accident.
      assert.deepEqual(blockOf(code, 'permissions', 0), { contents: 'read' });
      assert.equal(code.match(/contents: write/g).length, 2);
      assert.deepEqual(blockOf(pack, 'permissions', 4), { contents: 'read' });
      assert.deepEqual(blockOf(jobs.get('stage-summary'), 'permissions', 4), { contents: 'read' });
    });

    it('uses the environment npm in the npm job only', () => {
      assert.equal(jobKey(npm, 'environment'), 'npm');
      assert.equal(code.match(/environment:/g).length, 1);
    });

    it('runs the release check and the contents check before it packs, and both before it publishes', () => {
      const [ version, warning, ...checks ] = scripts(pack);

      assert.match(version, /^version=/);
      assert.match(warning, /^echo "::warning /);
      assert.deepEqual(checks.slice(0, 2), [ 'npm run release:check', 'npm run pack:check' ]);
      assert.equal(checks.length, 3);
      assert.match(checks[2], /^tag="\$\(node tools\/dist-tag\.mjs\)"\n[\s\S]*\nnpm pack --ignore-scripts /);

      assert.equal(scripts(github).at(-1), PUBLISH);
      assert.ok(scripts(npm).includes(STAGE));

      for (const id of [ 'release-please', 'release-pr' ]) {
        assert.deepEqual(scripts(jobs.get(id)), [], id);
      }
    });

    // The script of the job `pack` with a stand-in for npm. It writes a file in
    // place of the tarball and packs nothing.
    const packed = (version) => withRelease(version, (folder) => {
      const bin = join(folder, 'bin');
      const output = join(folder, 'output.txt');

      mkdirSync(bin);
      mkdirSync(join(folder, 'temp'));
      writeFileSync(join(bin, 'npm'), '#!/bin/sh\necho "npm $*"\nwhile [ "$1" != --pack-destination ]; do shift; done\necho example > "$2/example.tgz"\n');
      chmodSync(join(bin, 'npm'), 0o755);
      writeFileSync(output, '');

      const result = spawnSync('bash', [ '--noprofile', '--norc', '-eo', 'pipefail', '-c', scripts(pack).at(-1) ], {
        cwd: folder,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${bin}:${process.env.PATH}`,
          RUNNER_TEMP: join(folder, 'temp'),
          GITHUB_OUTPUT: output
        }
      });

      return { ...result, output: readFileSync(output, 'utf8') };
    });

    it('passes the file, its hash and the tag of the version to the publish jobs', () => {
      const hash = createHash('sha256').update('example\n').digest('hex');

      for (const [ version, tag ] of Object.entries(ACCEPTED)) {
        const { status, stderr, output } = packed(version);

        assert.equal(status, 0, stderr);
        assert.equal(output, `file=example.tgz\nsha256=${hash}\ntag=${tag}\n`, version);
      }

      assert.deepEqual(blockOf(pack, 'outputs', 4), {
        file: '${{ steps.pack.outputs.file }}',
        sha256: '${{ steps.pack.outputs.sha256 }}',
        tag: '${{ steps.pack.outputs.tag }}'
      });
    });

    it('packs nothing when the tag names another version', () => {
      const step = stepWith(pack, 'Compare the version with the tag');
      const run = (TAG_NAME) => withRelease('0.1.0-rc.2', (cwd) => spawnSync('bash', [ '-e', '-c', scriptOf(step) ], {
        cwd,
        encoding: 'utf8',
        env: { PATH: process.env.PATH, TAG_NAME }
      }));

      assert.deepEqual(blockOf(step, 'env', 8), { TAG_NAME: '${{ needs.release-please.outputs.tag_name }}' });
      assert.equal(run('v0.1.0-rc.2').status, 0);

      for (const tag of [ 'v0.1.0-rc.3', 'v0.1.0', '0.1.0-rc.2', '' ]) {
        const { status, stdout } = run(tag);

        assert.equal(status, 1, tag);
        assert.match(stdout, /^::error .*0\.1\.0-rc\.2/, tag);
      }
    });

    it('packs nothing when the version gets no tag', () => {
      for (const version of [ '0.1', '0.1.0-rc2', '0.1.0-beta.1' ]) {
        const { status, stdout, stderr, output } = packed(version);

        assert.equal(status, 1, version);
        assert.doesNotMatch(stdout, /npm/, version);
        assert.equal(output, '', version);
        assert.ok(stderr.includes(version), stderr);
      }
    });

    it('leaves the tag to one script and names none itself', () => {
      assert.equal(code.match(/--tag /g).length, 2);
      assert.equal(code.match(/--tag "\$TAG"/g).length, 2);
      assert.equal(code.match(/ TAG: \$\{\{ needs\.pack\.outputs\.tag \}\}\n/g).length, 2);
      assert.equal(code.match(/node tools\/dist-tag\.mjs/g).length, 1);
      assert.equal(pkg.publishConfig.tag, undefined);
    });

    it('points the scope of package.json to the registry of the job', () => {
      const scope = pkg.name.split('/')[0];

      // The scope registry of the user configuration wins over --registry. A
      // release build uses no package manager cache.
      for (const [ job, registry ] of [ [ github, pkg.publishConfig.registry ], [ npm, 'https://registry.npmjs.org' ] ]) {
        assert.deepEqual(setupNode(job), {
          'node-version': "'24'",
          'registry-url': `'${registry}'`,
          scope: `'${scope}'`,
          'package-manager-cache': 'false'
        });
      }

      assert.deepEqual(setupNode(pack), { 'node-version': "'24'", 'package-manager-cache': 'false' });
      assert.ok(pkg.repository.url.includes(`github.com/${scope.slice(1)}/`));
    });

    it('stores no npm token', () => {

      // The npm job signs in with OIDC. It reads no secret. The only token
      // variable is the one that the staging step clears.
      assert.doesNotMatch(npm, /secrets\.|github\.token/);
      assert.deepEqual(npm.match(/.*TOKEN.*/g), [ "          NODE_AUTH_TOKEN: ''" ]);
      assert.equal(blockOf(stepWith(github, 'run: npm publish '), 'env', 8).NODE_AUTH_TOKEN, '${{ secrets.GITHUB_TOKEN }}');

      // The job that runs scripts of the repository gets no token either.
      assert.doesNotMatch(pack + jobs.get('stage-summary'), /secrets\.|github\.token/);

      const secrets = [ ...workflow.matchAll(/secrets\.(\w+)/g) ].map((match) => match[1]);

      assert.deepEqual([ ...new Set(secrets) ], [ 'GITHUB_TOKEN' ]);
      assert.doesNotMatch(workflow, /npm_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|_authToken/);
    });

    it('clears the token variable, names the reason of a refused sign-in and fails when npm fails', () => {
      const step = stepWith(npm, 'npm stage publish');
      const { NODE_AUTH_TOKEN, NPM_CONFIG_LOGLEVEL } = blockOf(step, 'env', 8);

      // The user configuration of setup-node names the variable. npm takes the
      // text of an unset variable as a token. With it npm goes on after a refused
      // sign-in and signs the provenance statement. `shell: bash` turns on
      // pipefail. Without it `tee` hides the exit code of npm.
      assert.match(step, /^ {8}shell: bash$/m);
      assert.deepEqual({ NODE_AUTH_TOKEN, NPM_CONFIG_LOGLEVEL }, { NODE_AUTH_TOKEN: "''", NPM_CONFIG_LOGLEVEL: 'verbose' });
    });

    it('shows the staged version in the job summary and never approves it', () => {
      const summary = jobs.get('stage-summary');

      assert.deepEqual(needsOf(summary), [ NPM_JOB ]);
      assert.match(scripts(summary).join(''), /^node tools\/stage-summary\.mjs "\$RUNNER_TEMP\/npm-stage\.json" >> "\$GITHUB_STEP_SUMMARY"$/m);
      assert.doesNotMatch(code, /npm stage (approve|reject)/);
    });

    it('asks nowhere for the secret NPM_TOKEN', () => {
      for (const file of [
        ...readdirSync(resolve(ROOT, WORKFLOWS)).map((name) => `${WORKFLOWS}/${name}`),
        'README.md',
        'CONTRIBUTING.md',
        'AGENTS.md',
        'docs/arc42/07_deployment_view.md'
      ]) {
        assert.doesNotMatch(read(file), /NPM_TOKEN/, file);
      }

      // The checklist only says that the secret is replaced.
      const sentences = read('docs/release-checklist.md').replace(/\s+/g, ' ')
        .split(/(?<=\.) /)
        .filter((sentence) => sentence.includes('NPM_TOKEN'));

      for (const sentence of sentences) {
        assert.match(sentence, /\breplaced\b/, sentence);
      }
    });

    it('no other workflow and no script publishes, tags or releases', () => {
      for (const file of readdirSync(resolve(ROOT, WORKFLOWS)).filter((name) => name !== 'release-please.yml')) {
        const text = read(`${WORKFLOWS}/${file}`);

        assert.doesNotMatch(text, /npm (stage )?publish|npm stage|packages: write|contents: write|gh release|git tag/, file);
      }

      for (const [ name, script ] of Object.entries(pkg.scripts)) {
        assert.doesNotMatch(script, /\bpublish\b|git tag|gh release|release-please/, `script "${name}"`);
      }
    });
  });

  describe('summary of the staged version', () => {
    const ID = '52c654d5-a1d3-4dcb-bf47-ba2971249b4d';

    // The shape of `npm stage publish --json` of npm 11.
    const staged = (version) => JSON.stringify({
      [pkg.name]: { id: `${pkg.name}@${version}`, name: pkg.name, version, files: [], stageId: ID }
    });
    const output = staged('0.1.0-rc.2');

    it('shows the version, the tag, the stage id and the commands to approve or to reject', () => {
      const summary = stageSummary(output);

      for (const text of [
        `| Package | \`${pkg.name}\` |`,
        '| Version | `0.1.0-rc.2` |',
        '| Tag | `rc` |',
        `| Stage id | \`${ID}\` |`,
        `npm stage approve ${ID} --registry https://registry.npmjs.org\n`,
        `npm stage reject ${ID} --registry https://registry.npmjs.org\n`
      ]) {
        assert.ok(summary.includes(text), text);
      }

      assert.doesNotMatch(summary, /unknown|<stage-id>/);
    });

    it('names the tag that the job passes to npm', () => {

      // npm does not print the tag as JSON. The summary asks the same script.
      for (const [ version, tag ] of Object.entries(ACCEPTED)) {
        assert.ok(stageSummary(staged(version)).includes(`| Tag | \`${tag}\` |`), version);
      }
    });

    it('says where to look when npm names no stage id', () => {

      // The version is staged at this point. A red job would invite a second
      // run, and that run fails.
      for (const text of [ '', 'null', '[]', '{}', '{"error":{}}', output.replace(ID, 'none') ]) {
        assert.equal(readStaged(text).stageId, undefined, text);
        assert.match(stageSummary(text), /\| Stage id \| unknown \|[\s\S]*"Staged Packages"[\s\S]*npm stage approve <stage-id> /, text);
      }

      assert.match(stageSummary(''), /\| Version \| unknown \|\n\| Tag \| unknown \|/);
    });

    it('prints the summary of a file', () => {
      const run = (file) => spawnSync(process.execPath, [ resolve(ROOT, 'tools/stage-summary.mjs'), file ], { encoding: 'utf8' });

      const folder = mkdtempSync(join(tmpdir(), 'bpd-stage-'));

      try {
        const file = join(folder, 'npm-stage.json');

        writeFileSync(file, output);
        assert.equal(run(file).stdout, `${stageSummary(output)}\n`);
        assert.equal(run(join(folder, 'missing.json')).status, 1);
      } finally {
        rmSync(folder, { recursive: true });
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

    it('gives latest to a stable version and rc to a candidate', () => {
      for (const [ version, tag ] of Object.entries(ACCEPTED)) {
        assert.equal(distTag(version), tag, version);
      }

      for (const version of [ ...NO_SEMVER, ...NO_CANDIDATE ]) {
        assert.throws(() => distTag(version), version);
      }
    });

    it('decides the exit code of the release check and of the tag script', () => {
      for (const [ version, tag ] of Object.entries(ACCEPTED)) {
        withRelease(version, (folder) => {
          const check = run(folder, 'check-release-blockers.mjs');
          const print = run(folder, 'dist-tag.mjs');

          assert.equal(check.status, 0, check.stderr);
          assert.equal(print.status, 0, print.stderr);
          assert.equal(print.stdout, `${tag}\n`);
        });
      }

      for (const version of [ ...NO_SEMVER, ...NO_CANDIDATE ]) {
        withRelease(version, (folder) => {
          const check = run(folder, 'check-release-blockers.mjs');
          const print = run(folder, 'dist-tag.mjs');

          assert.equal(check.status, 1, version);
          assert.match(check.stderr, /^ {2}- The version /m, version);
          assert.equal(print.status, 1, version);
          assert.equal(print.stdout, '', version);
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

    it('runs in the job pack, which both publish jobs need', () => {
      const jobs = jobsOf(read(`${WORKFLOWS}/release-please.yml`));

      assert.match(jobs.get('pack'), /- name: Release blockers\n {8}run: npm run release:check\n/);

      for (const id of [ 'publish-github-packages', 'stage-npmjs' ]) {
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
      'The next version number',
      'SemVer',
      'What a breaking change is',
      'Install a candidate',
      'The way to the candidate 0.1.0-rc.2',
      'The way to 0.1.0',
      'Registry and package visibility',
      'One-time setup of npmjs.com',
      'Steps on npmjs.com for each release',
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

    it('describes the registries and what the maintainer creates', () => {
      for (const text of [
        'GitHub Packages',
        'npmjs.com',
        '--access public',
        '--provenance',
        'No npm token is stored anywhere.',
        'Turn on 2FA for your account on npmjs.com.',
        'Check that your account belongs to the organisation `forschungsgruppe-digital-health` on npmjs.com.',
        'Create the environment `npm` on GitHub',
        'Create the repository variable `NPM_STAGED_PUBLISH` with the value `true`',
        'The sign-in of GitHub Actions at npmjs.com works for this package.',
        'The provenance statement goes to a public transparency log when the version is staged. That is before the approval.',
        'The job summary shows the version, the tag, the stage id and the two commands to approve or to reject.',
        'Release Please does this for every version below 1.0.0.',
        'A refused sign-in ends the step "Stage on npmjs.com" with the error `ENEEDAUTH`.',
        '"Require two-factor authentication and disallow tokens" under "Publishing access"'
      ]) {
        assert.ok(checklist.replace(/\s+/g, ' ').includes(text), text);
      }
    });

    it('names the fields of the trusted publisher as the workflow has them', () => {
      const [ , owner, repository ] = /github\.com\/([^/]+)\/([^/]+?)\.git$/.exec(pkg.repository.url);
      const environment = /^ {4}environment: (\S+)$/m.exec(read(`${WORKFLOWS}/release-please.yml`))[1];

      for (const [ field, value ] of Object.entries({
        'Organization or user': owner,
        'Repository': repository,
        'Workflow filename': 'release-please.yml',
        'Environment name': environment
      })) {
        assert.match(checklist, new RegExp(`^ +\\| ${field} \\| \`${value.replace('.', '\\.')}\` \\|$`, 'm'), field);
      }

      assert.ok(checklist.includes('Leave `npm publish` and `npm dist-tag` off.'));
    });

    it('shows the way of the candidate first and then the way to the stable version', () => {
      const places = [
        '## Release steps',
        '### The way to the candidate 0.1.0-rc.2',
        '### The way to 0.1.0',
        '## Versions',
        '## Blockers',
        '### One-time setup of npmjs.com'
      ].map((heading) => checklist.indexOf(`\n${heading}\n`));

      assert.ok(!places.includes(-1), String(places));
      assert.deepEqual(places, [ ...places ].sort((a, b) => a - b));
    });

    it('changes the status note of the README before the stable version', () => {
      const text = checklist.slice(checklist.indexOf('### The way to 0.1.0\n'), checklist.indexOf('## Versions\n')).replace(/\s+/g, ' ');
      const [ , note ] = /- \[ \] Change the status note at the top of the \[README\]\(\.\.\/README\.md\) in the same pull request\. It says "([^"]+)"/.exec(text) || [];

      assert.equal(note, 'No stable version is published yet.');

      // The README is part of the package. The step names the note as it is there.
      if (!existsSync(resolve(ROOT, 'CHANGELOG.md'))) {
        assert.ok(read('README.md').replace(/\n> /g, ' ').includes(note));
      }
    });

    it('uses the staged 0.1.0-rc.1 for the setup and keeps it until the next candidate is approved', () => {
      const text = checklist.replace(/\s+/g, ' ');

      for (const sentence of [
        'The staged `0.1.0-rc.1` created it on 2026-12-22.',
        '`0.1.0-rc.1` is still staged. Do not approve it.',
        'So keep the staged `0.1.0-rc.1` until `0.1.0-rc.2` is approved.',
        'Reject the staged version `0.1.0-rc.1`. Its number stays used.'
      ]) {
        assert.ok(text.includes(sentence), sentence);
      }

      assert.doesNotMatch(checklist, /bootstrap/);
    });

    it('describes both ways to approve or to reject a staged version', () => {
      const text = checklist.slice(
        checklist.indexOf('### Steps on npmjs.com for each release'),
        checklist.indexOf('### GitHub Pages')
      );
      const registry = '--registry https://registry.npmjs.org\n';

      assert.ok(text.includes('**In the browser**') && text.includes('**On the command line**'));
      assert.match(text, /avatar menu at the top right and choose "Staged Packages"/);

      for (const command of [ 'list \\S+', 'view <stage-id>', 'download <stage-id>', 'approve <stage-id>', 'reject <stage-id>' ]) {
        assert.match(text, new RegExp(`^ +npm stage ${command} ${registry}`, 'm'), command);
      }
    });

    it('says what SemVer means for this library', () => {
      const text = checklist.slice(checklist.indexOf('## Versions\n'), checklist.indexOf('## What is proven today'))
        .replace(/\s+/g, ' ');

      for (const sentence of [
        'Every version follows [SemVer 2.0.0](https://semver.org/).',
        'The order is `0.1.0-rc.1`, `0.1.0-rc.2`, `0.1.0`.',
        'A published or staged version is never replaced.',
        'The subpath exports and the names that they export.',
        'The service names and the event names.',
        'The options.',
        'The types.',
        'The lower end of each peer range.',
        'It is also a breaking change to raise the lower end of a peer range.',
        'A range such as `^0.1.0` does not match a candidate.'
      ]) {
        assert.ok(text.includes(sentence), sentence);
      }
    });

    it('says how a host installs a candidate from each registry', () => {
      const text = checklist.slice(checklist.indexOf('### Install a candidate'), checklist.indexOf('## What is proven today'));

      assert.ok(text.includes(`npm install --save-exact ${pkg.name}@rc\n`));
      assert.ok(text.includes(`${pkg.name.split('/')[0]}:registry=${pkg.publishConfig.registry}\n`));
      assert.match(text.replace(/\s+/g, ' '), /needs a token, also for a public package\..*`read:packages`/);

      // A token never stands in the page. The host takes it from its environment.
      assert.deepEqual(text.match(/_authToken=.*/g), [ '_authToken=${GITHUB_PACKAGES_TOKEN}' ]);
    });

    it('decides the visibility on GitHub Packages before a host installs from there', () => {
      const steps = checklist.slice(checklist.indexOf('8. After the release:'), checklist.indexOf('### The way to 0.1.0\n'))
        .replace(/\s+/g, ' ');

      const decide = steps.indexOf('- [ ] Decide the visibility of the package on GitHub Packages. It starts private');
      const install = steps.indexOf('- [ ] A host can install the candidate from each registry.');

      assert.ok(decide !== -1 && decide < install, `${decide}, ${install}`);
      assert.ok(steps.includes('"Change visibility"'));
      assert.ok(steps.includes('A public package can never become private again.'));

      // A package takes over the access permissions of its repository only.
      const text = checklist.replace(/\s+/g, ' ');

      assert.doesNotMatch(text, /takes the visibility of the repository/);
      assert.ok(text.includes('As long as the package is private, the account of the token also needs read access to it.'));
    });

    it('asks each registry for the tags, also when the scope points to the other one', () => {
      const commands = [ ...checklist.matchAll(/^ *npm view (.+)$/gm) ].map((match) => match[1]);
      const scope = pkg.name.split('/')[0];

      // The registry of a scope in the user configuration wins over --registry.
      assert.deepEqual(commands, [ 'https://registry.npmjs.org', pkg.publishConfig.registry ].map(
        (registry) => `${pkg.name} dist-tags --${scope}:registry=${registry}`
      ));

      const text = checklist.replace(/\s+/g, ' ');

      for (const sentence of [
        'An approved candidate does not take `latest`.',
        'The GitHub docs do not say whether the first version of a package also gets `latest`.'
      ]) {
        assert.ok(text.includes(sentence), sentence);
      }
    });

    it('says which version follows with and without a footer', () => {
      const rows = [ ...checklist.matchAll(/^\| (none|`[^`]+`) \| ([^|]+) \| `([^`]+)`(?:, which nobody wants)? \|$/gm) ]
        .map(([ , last, commits, next ]) => [ last.replaceAll('`', ''), commits, next ]);

      assert.equal(rows.length, 8);

      for (const [ last, commits, next ] of rows) {
        const [ , footer ] = /`Release-As: ([^`]+)`/.exec(commits) || [];

        assert.deepEqual(checkVersionFormat(next), [], next);
        assert.equal(footer || next, next, commits);

        // The default strategy of Release Please keeps the prerelease part.
        if (!footer) {
          assert.equal(next.split('-')[1], last.split('-')[1], commits);
        }
      }

      assert.ok(checklist.includes('So every version after a candidate needs a footer.'));
    });

    it('says that Release Please does not read a commit that is older than the last release', () => {
      const text = checklist.replace(/\s+/g, ' ');

      for (const sentence of [
        'Merge any other open pull request into `dev` now when it belongs to the candidate.',
        'See [A branch from before the last release](#a-branch-from-before-the-last-release).',
        '#### A branch from before the last release',
        'A commit that is older than the release but reaches `main` after it is not read.',
        'The merge commit of the pull request is newer, so it is read.',
        'A footer `Release-As:` or a breaking change in such a commit has no effect.',
        'So rebase a branch on `dev` when its commits are older than the last release.'
      ]) {
        assert.ok(text.includes(sentence), sentence);
      }
    });

    it('keeps the order of the first release inside the 2 days of the trusted publisher', () => {
      const setup = checklist.slice(
        checklist.indexOf('### One-time setup of npmjs.com'),
        checklist.indexOf('### Steps on npmjs.com for each release')
      );
      const steps = [ ...setup.matchAll(/^(\d)\. ([^.]+)/gm) ].map(([ , step, text ]) => [ Number(step), text ]);

      assert.deepEqual(steps.map(([ step ]) => step), [ 1, 2, 3, 4, 5, 6 ]);

      [
        /^Create the trusted publisher/,
        /^Create the repository variable/,
        /^Merge the release PR/,
        /^Approve the staged version `0/,
        /^Reject the staged version `0/,
        /^Open the settings of the package/
      ].forEach((pattern, index) => assert.match(steps[index][1], pattern));

      const text = setup.replace(/\s+/g, ' ');

      assert.ok(text.includes('Finish the steps 2 to 4 inside the 2 days after step 1.'));
      assert.ok(text.includes('The npm docs do not say whether staging counts.'));
    });

    it('says how a failed publish job runs again', () => {
      const text = checklist.replace(/\s+/g, ' ');

      assert.ok(text.includes('The two publish jobs do not depend on each other.'));
      assert.ok(text.includes('"Re-run failed jobs"'));
      assert.ok(text.includes('Do not choose "Re-run all jobs".'));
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
      assert.ok(text.includes('Release Please then does not read it and proposes `0.1.0`.'));
      assert.ok(text.includes('The pull request #96 and the one from `dev` to `main` therefore need a merge commit. Do not squash them.'));
      assert.ok(text.includes('The newest commit with such a footer wins.'));
      assert.match(checklist, /^\| `ci\/86-release-candidates` \| `Release-As: 0\.1\.0-rc\.2` \|/m);
    });

    it('brings the changes for the candidate to dev with one pull request', () => {
      const steps = checklist.slice(checklist.indexOf('2. Bring the changes to `main`.'), checklist.indexOf('3. Read the release PR.'))
        .replace(/\s+/g, ' ');

      // GitHub writes the title of a pull request into its merge commit. Release
      // Please reads the title as one more commit. The eight pull requests one by
      // one would therefore repeat entries in CHANGELOG.md.
      for (const sentence of [
        'Merge #96 into `dev` with a merge commit.',
        'It contains the commits of #81, #82, #87, #88, #89, #90, #94 and #95.',
        'Do not merge those eight one by one.',
        'Close #95 by hand.'
      ]) {
        assert.ok(steps.includes(sentence), sentence);
      }

      assert.deepEqual([ ...steps.matchAll(/\bMerge (#\d+)/g) ].map((match) => match[1]), [ '#96' ]);
    });

    it('checks the footer in the way Release Please reads it, so that a squash merge does not pass', () => {
      const [ , command ] = /^ +(git log origin\/main .+)$/m.exec(checklist);
      const footer = (version) => `chore: set the next release version to ${version}\n\nRelease-As: ${version}\nCo-Authored-By: Example <team@example.org>`;
      const folder = mkdtempSync(join(tmpdir(), 'bpd-footer-'));

      // A git hook sets variables such as GIT_DIR. They would point to this repository.
      const inherited = Object.fromEntries(Object.entries(process.env).filter(([ name ]) => !name.startsWith('GIT_')));
      const run = (file, ...args) => {
        const result = spawnSync(file, args, {
          cwd: folder,
          encoding: 'utf8',
          env: {
            ...inherited,
            GIT_CONFIG_GLOBAL: '/dev/null',
            GIT_AUTHOR_NAME: 'Example',
            GIT_AUTHOR_EMAIL: 'team@example.org',
            GIT_COMMITTER_NAME: 'Example',
            GIT_COMMITTER_EMAIL: 'team@example.org'
          }
        });

        assert.equal(result.status, 0, result.stderr);

        return result.stdout.trim();
      };

      // An own repository in the folder for temporary files. The branch has the
      // name of the remote branch in the command.
      const commit = (...paragraphs) => run('git', 'commit', '-q', '--allow-empty', ...paragraphs.flatMap((text) => [ '-m', text ]));

      try {
        run('git', 'init', '-q', '-b', 'origin/main');
        commit(footer('0.1.0'));
        commit('ci: an example (#1)', `* ${footer('0.1.0-rc.2')}`, '* docs: another commit of the same pull request');
        assert.equal(run('bash', '-c', command), 'Release-As: 0.1.0');

        commit(footer('0.1.0-rc.2'));
        commit('Merge pull request #1 from example/branch', 'ci: an example');
        assert.equal(run('bash', '-c', command), 'Release-As: 0.1.0-rc.2');
      } finally {
        rmSync(folder, { recursive: true });
      }
    });

    it('names the three places of the release check', () => {
      for (const text of [ 'The manual script `npm run release:check`', 'The jobs `publish-github-packages` and `stage-npmjs`', 'The step `release:gate` of `npm run verify`' ]) {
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

      // Release Please writes CHANGELOG.md with the first release. The README
      // is part of the package. So the sentence also fits a candidate.
      if (!existsSync(resolve(ROOT, 'CHANGELOG.md'))) {
        assert.match(readme.replace(/\n> /g, ' '), /No stable version is published yet\. A release candidate has the tag `rc`\./);
      }
    });

    it('describes the package contents check and the release check', () => {
      assert.ok(readme.includes('`npm run pack:check`'));
      assert.ok(readme.includes('`npm run release:check`'));
    });
  });
});
