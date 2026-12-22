// Guards for the release preparation (issue #21) and for the maintainer
// decisions of 2026-12-22 about the release (issue #47) and about trusted and
// staged publishing on npmjs.com (issue #80).
//
// Release Please owns the version, the changelog and the tag. These tests are a
// dry check of its files and of the publish workflow.
// Nothing is tagged, released or published.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
  gateEnabled
} from '../tools/check-release-blockers.mjs';
import { readStaged, stageSummary } from '../tools/stage-summary.mjs';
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

    // The workflow without comments and without empty lines.
    const code = workflow.split('\n')
      .map((line) => line.replace(/(^|\s+)#.*$/, ''))
      .filter((line) => line.trim())
      .join('\n') + '\n';

    // The text of each job by its id. A job id has two spaces of indentation.
    const jobs = new Map(
      code.slice(code.indexOf('\njobs:\n') + '\njobs:\n'.length)
        .split(/^(?= {2}\S)/m)
        .map((text) => [ /^ {2}([\w-]+):\n/.exec(text)[1], text ])
    );

    const GITHUB_JOB = 'publish-github-packages';
    const NPM_JOB = 'stage-npmjs';

    const github = jobs.get(GITHUB_JOB) || '';
    const npm = jobs.get(NPM_JOB) || '';

    const STAGE = 'npm stage publish --registry https://registry.npmjs.org --access public --provenance --json'
      + ' | tee "$RUNNER_TEMP/npm-stage.json"';
    const SUMMARY = 'node tools/stage-summary.mjs "$RUNNER_TEMP/npm-stage.json" >> "$GITHUB_STEP_SUMMARY"';

    // The value of a key of the job itself, for example `needs`.
    const jobKey = (job, key) => new RegExp(`^ {4}${key}: (.+)$`, 'm').exec(job)?.[1];

    // The entries of a block with the given indentation of its key.
    const block = (text, key, indent) => {
      const pattern = new RegExp(`^ {${indent}}${key}:\\n((?: {${indent + 2}}[\\w-]+: [^\\n]+\\n)+)`, 'm');

      return Object.fromEntries(
        pattern.exec(text)[1].trim().split('\n').map((line) => line.trim().split(': '))
      );
    };

    const commands = (job) => [ ...job.matchAll(/^\s+(?:- )?run: (.+)$/gm) ].map((match) => match[1]);

    // The inputs of the one setup-node step of a job.
    const setupNode = (job) => {
      const steps = [ ...job.matchAll(/- uses: actions\/setup-node@v\d+\n {8}with:\n((?: {10}[^\n]+\n)+)/g) ];

      assert.equal(steps.length, 1);

      return Object.fromEntries(steps[0][1].trim().split('\n').map((line) => line.trim().split(': ')));
    };

    it('has one job per registry, and their names say which', () => {
      assert.deepEqual([ ...jobs.keys() ], [ 'release-please', GITHUB_JOB, NPM_JOB ]);
    });

    it('needs Release Please only, so that a failed publish job can run again alone', () => {
      assert.equal(jobKey(github, 'needs'), 'release-please');
      assert.equal(jobKey(npm, 'needs'), 'release-please');
      assert.equal(jobKey(jobs.get('release-please'), 'needs'), undefined);
    });

    it('publishes only after Release Please created a release', () => {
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

    it('has no other condition and hides no failure', () => {
      assert.equal(code.match(/\bif: /g).length, 2);
      assert.doesNotMatch(code, /continue-on-error|\|\| true/);
    });

    it('gives each publish job only the permission of its registry', () => {
      assert.deepEqual(block(github, 'permissions', 4), { contents: 'read', packages: 'write' });
      assert.deepEqual(block(npm, 'permissions', 4), { contents: 'read', 'id-token': 'write' });

      // The workflow itself hands neither of the two to the job of Release Please.
      assert.deepEqual(block(code, 'permissions', 0), { contents: 'write', 'pull-requests': 'write' });
      assert.doesNotMatch(jobs.get('release-please'), /permissions:/);
    });

    it('uses the environment npm in the npm job only', () => {
      assert.equal(jobKey(npm, 'environment'), 'npm');
      assert.equal(code.match(/environment:/g).length, 1);
    });

    it('installs the lock file, then runs the quality gate and the release check before it publishes', () => {
      const before = [ 'npm ci --no-audit --no-fund', 'npm run verify', 'npm run release:check' ];

      assert.deepEqual(commands(github), [ ...before, 'npm publish' ]);
      assert.deepEqual(commands(npm), [ ...before, STAGE, SUMMARY ]);
      assert.deepEqual(commands(jobs.get('release-please')), []);
      assert.doesNotMatch(workflow, /\bnpm (install|i)\b/);
    });

    it('points the scope of package.json to the registry of the job', () => {
      const scope = pkg.name.split('/')[0];

      assert.deepEqual(setupNode(github), {
        'node-version': "'24'",
        'registry-url': `'${pkg.publishConfig.registry}'`,
        scope: `'${scope}'`
      });

      // The scope registry of the user configuration wins over --registry. A
      // release build uses no package manager cache.
      assert.deepEqual(setupNode(npm), {
        'node-version': "'24'",
        'registry-url': "'https://registry.npmjs.org'",
        scope: `'${scope}'`,
        'package-manager-cache': 'false'
      });

      assert.ok(pkg.repository.url.includes(`github.com/${scope.slice(1)}/`));
    });

    it('stores no npm token', () => {

      // The npm job signs in with OIDC. It reads no secret. The only token
      // variable is the one that the staging step clears.
      assert.doesNotMatch(npm, /secrets\.|github\.token/);
      assert.deepEqual(npm.match(/.*TOKEN.*/g), [ "          NODE_AUTH_TOKEN: ''" ]);
      assert.match(github, /run: npm publish\n {8}env:\n {10}NODE_AUTH_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}\n/);

      const secrets = [ ...workflow.matchAll(/secrets\.(\w+)/g) ].map((match) => match[1]);

      assert.deepEqual([ ...new Set(secrets) ], [ 'GITHUB_TOKEN' ]);
      assert.doesNotMatch(workflow, /npm_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|_authToken/);
    });

    it('clears the token of setup-node, names the reason of a refused sign-in and fails when npm fails', () => {
      const [ step ] = npm.split(/^(?= {6}- )/m).filter((text) => text.includes('npm stage publish'));

      // setup-node exports a placeholder. With it npm goes on after a refused
      // sign-in and signs the provenance statement. `shell: bash` turns on
      // pipefail. Without it `tee` hides the exit code of npm.
      assert.match(step, /^ {8}shell: bash$/m);
      assert.deepEqual(block(step, 'env', 8), { NODE_AUTH_TOKEN: "''", NPM_CONFIG_LOGLEVEL: 'verbose' });
    });

    it('shows the staged version in the job summary and never approves it', () => {
      const [ last ] = npm.split(/^(?= {6}- )/m).slice(-1);

      assert.ok(last.includes(`run: ${SUMMARY}\n`));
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
    const output = JSON.stringify({ [pkg.name]: { id: `${pkg.name}@0.1.0`, name: pkg.name, version: '0.1.0', files: [], stageId: ID } });

    it('shows the version, the tag, the stage id and the commands to approve or to reject', () => {
      const summary = stageSummary(output);

      for (const text of [
        `| Package | \`${pkg.name}\` |`,
        '| Version | `0.1.0` |',
        '| Tag | `latest` |',
        `| Stage id | \`${ID}\` |`,
        `npm stage approve ${ID} --registry https://registry.npmjs.org\n`,
        `npm stage reject ${ID} --registry https://registry.npmjs.org\n`
      ]) {
        assert.ok(summary.includes(text), text);
      }

      assert.doesNotMatch(summary, /unknown|<stage-id>/);
    });

    it('names the tag that npm takes', () => {

      // npm does not print the tag as JSON. It takes `latest` when neither the
      // command nor package.json names one.
      assert.equal(pkg.publishConfig.tag, undefined);
      assert.doesNotMatch(read(`${WORKFLOWS}/release-please.yml`), /--tag/);
    });

    it('says where to look when npm names no stage id', () => {

      // The version is staged at this point. A red job would invite a second
      // run, and that run fails.
      for (const text of [ '', 'null', '[]', '{}', '{"error":{}}', output.replace(ID, 'none') ]) {
        assert.equal(readStaged(text).stageId, undefined, text);
        assert.match(stageSummary(text), /\| Stage id \| unknown \|[\s\S]*"Staged Packages"[\s\S]*npm stage approve <stage-id> /, text);
      }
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

    it('runs in both publish jobs', () => {
      const steps = read(`${WORKFLOWS}/release-please.yml`).match(/- name: Release blockers\n {8}run: npm run release:check\n/g);

      assert.equal(steps.length, 2);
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
        'The sign-in of GitHub Actions at npmjs.com is not tested for this package.',
        'The provenance statement goes to a public transparency log when the version is staged. That is before the approval.',
        'The job summary shows the version, the tag, the stage id and the two commands to approve or to reject.',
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

    it('creates the package with a placeholder that is never approved', () => {
      const [ , json ] = /```json\n([\s\S]*?)```/.exec(checklist);
      const placeholder = JSON.parse(json);

      assert.deepEqual(Object.keys(placeholder), [ 'name', 'version', 'description', 'repository' ]);
      assert.equal(placeholder.name, pkg.name);
      assert.equal(placeholder.version, '0.0.0-bootstrap.0');
      assert.deepEqual(placeholder.repository, pkg.repository);

      for (const text of [
        'npm login --registry https://registry.npmjs.org\n',
        'npm stage publish --access public --tag bootstrap --registry https://registry.npmjs.org\n',
        'Never approve the staged version `0.0.0-bootstrap.0`.'
      ]) {
        assert.ok(checklist.includes(text), text);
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
        /^Stage the placeholder package/,
        /^Create the trusted publisher/,
        /^Create the repository variable/,
        /^Merge the release PR/,
        /^Approve the staged version/
      ].forEach((pattern, index) => assert.match(steps[index][1], pattern));

      const text = setup.replace(/\s+/g, ' ');

      assert.ok(text.includes('Finish the steps 3 to 5 inside the 2 days after step 2.'));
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
      assert.ok(text.includes('A squash merge replaces the commits by one new commit. Its body must hold the line `Release-As: 0.1.0`.'));
      assert.ok(text.includes('`chore/47-maintainer-decisions`'));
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
