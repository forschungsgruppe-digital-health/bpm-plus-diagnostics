// Guard for the layout of the jobs in the release workflow. It follows the test
// of bpmn-extension-template (tools/test/release-workflow.test.mjs).
//
// A mistake in these jobs shows only in a release run, after Release Please
// created the tag. So this test checks offline what the layout promises.
//
// - Nothing is tagged or published after a failed gate. A failed release PR holds
//   back no package.
// - A job that can publish checks out nothing, installs nothing and runs no script
//   of the repository.
// - Both publish jobs hand npm the tarball of the job `pack`, and only that file.
//   A file with another hash stops the job.
// - A failure of npm fails the job. The answer of npm reaches the job summary.
//
// test/release.test.mjs guards the settings of the jobs. The scripts of the steps
// run here with a stand-in for npm. Nothing is published.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { packList } from '../tools/check-package-contents.mjs';
import { distTag } from '../tools/dist-tag.mjs';
import { ROOT, pkg } from './helpers.mjs';
import { blockOf, jobKey, jobsOf, needsOf, readWorkflow, scriptOf, stepsOf } from './workflow-helpers.mjs';

const jobs = jobsOf(readWorkflow('release-please.yml'));

const RELEASE_JOBS = [ 'release-please', 'release-pr' ];
const PUBLISH_JOBS = [ 'publish-github-packages', 'stage-npmjs' ];

/** The name of an action without its version, for each step that uses one. */
const actionsOf = (job) => stepsOf(job).map((step) => /uses: ([^@\n]+)@/.exec(step)?.[1]).filter(Boolean);

/** The one step of a job whose script has the given text. */
const stepWith = (id, text) => {
  const steps = stepsOf(jobs.get(id)).filter((step) => scriptOf(step)?.includes(text));

  assert.equal(steps.length, 1, `${id}: ${text}`);

  return steps[0];
};

/**
 * The result of every job, as GitHub decides it from `needs` and `if`. A job
 * without a status function in its condition runs only if every needed job
 * passed.
 *
 * @param {{ created?: boolean, variable?: string, results?: Record<string, string> }} [options]
 *
 * @return {Record<string, string>}
 */
function simulate({ created = true, variable = 'true', results = {} } = {}) {
  const done = {};

  for (const [ id, job ] of jobs) {
    const needs = needsOf(job);

    assert.ok(needs.every((name) => name in done), `${id} needs a job that comes later or does not exist`);

    const condition = /^\$\{\{ (.+) \}\}$/.exec(jobKey(job, 'if') || '${{ true }}')[1]
      .replaceAll('needs.release-please.outputs.release_created', created ? "'true'" : "''")
      .replaceAll('vars.NPM_STAGED_PUBLISH', `'${variable}'`);

    assert.match(condition, /^(true|'\w*' == '\w*'( && '\w*' == '\w*')*)$/, `${id}: the test cannot read the condition`);

    const holds = condition === 'true' || condition.split(' && ').every((part) => new Set(part.split(' == ')).size === 1);

    done[id] = holds && needs.every((name) => done[name] === 'success') ? results[id] || 'success' : 'skipped';
  }

  return done;
}

const jobsThatRan = (options) => Object.entries(simulate(options)).filter(([ , result ]) => result !== 'skipped').map(([ id ]) => id);

/**
 * Runs a script of a step as the runner does, in an empty folder. `npm` is a
 * stand-in. It writes its arguments and its token to a file and prints `answer`.
 */
function runStep(step, { env = {}, answer = '', exitCode = 0, files = {} } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'bpd-jobs-'));

  try {
    const [ bin, temp, work ] = [ 'bin', 'temp', 'work' ].map((name) => join(folder, name));

    [ bin, temp, work, join(temp, 'package') ].forEach((path) => mkdirSync(path));
    writeFileSync(join(bin, 'npm'), [
      `#!${process.execPath}`,
      'const { NODE_AUTH_TOKEN, CALLS } = process.env;',
      'require("node:fs").appendFileSync(CALLS, JSON.stringify({ args: process.argv.slice(2), token: NODE_AUTH_TOKEN }) + "\\n");',
      `process.stdout.write(${JSON.stringify(answer)});`,
      `process.exitCode = ${exitCode};`,
      ''
    ].join('\n'));
    chmodSync(join(bin, 'npm'), 0o755);

    for (const [ name, content ] of Object.entries(files)) {
      writeFileSync(join(temp, name), content);
    }

    const [ calls, output, summary ] = [ 'calls.txt', 'output.txt', 'summary.md' ].map((name) => join(folder, name));

    [ calls, output, summary ].forEach((file) => writeFileSync(file, ''));

    // Without `shell` the runner uses `bash -e`. With `shell: bash` it adds pipefail.
    const shell = /^ {8}shell: bash$/m.test(step) ? [ '--noprofile', '--norc', '-eo', 'pipefail' ] : [ '-e' ];

    const result = spawnSync('bash', [ ...shell, '-c', scriptOf(step) ], {
      cwd: work,
      encoding: 'utf8',
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        RUNNER_TEMP: temp,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
        CALLS: calls,
        ...env
      }
    });

    const read = (file) => readFileSync(file, 'utf8');

    return {
      ...result,
      temp,
      calls: read(calls).split('\n').filter(Boolean).map((line) => JSON.parse(line)),
      output: read(output),
      summary: read(summary),
      files: Object.fromEntries(readdirSync(temp, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map(({ name }) => [ name, read(join(temp, name)) ]))
    };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

describe('jobs of the release workflow', () => {

  describe('order', () => {

    it('publishes to both registries after a release', () => {
      assert.deepEqual(jobsThatRan(), [ ...jobs.keys() ]);
    });

    it('goes on when the release PR fails, because no job waits for it', () => {
      assert.deepEqual(jobsThatRan({ results: { 'release-pr': 'failure' } }), [ ...jobs.keys() ]);
    });

    it('only updates the release PR when there is no release', () => {
      assert.deepEqual(jobsThatRan({ created: false }), [ 'verify', ...RELEASE_JOBS ]);
    });

    it('leaves npmjs.com out without the repository variable', () => {
      for (const variable of [ '', 'false' ]) {
        assert.deepEqual(jobsThatRan({ variable }), [ 'verify', ...RELEASE_JOBS, 'pack', 'publish-github-packages' ]);
      }
    });

    it('tags and publishes nothing after a failed gate', () => {
      for (const result of [ 'failure', 'cancelled' ]) {
        assert.deepEqual(jobsThatRan({ results: { verify: result } }), [ 'verify' ]);
      }
    });

    it('publishes nothing after a failed release or a failed pack', () => {
      assert.deepEqual(jobsThatRan({ results: { 'release-please': 'failure' } }), [ 'verify', 'release-please' ]);
      assert.deepEqual(jobsThatRan({ results: { pack: 'failure' } }), [ 'verify', ...RELEASE_JOBS, 'pack' ]);
    });

    it('serves one registry when the other one fails', () => {
      const [ github, npm ] = PUBLISH_JOBS;

      assert.equal(simulate({ results: { [github]: 'failure' } })[npm], 'success');
      assert.equal(simulate({ results: { [npm]: 'failure' } })[github], 'success');
      assert.equal(simulate({ results: { [npm]: 'failure' } })['stage-summary'], 'skipped');
    });
  });

  describe('Release Please', () => {

    it('creates the release in one job and the release PR in the other one', () => {
      const [ release, pr ] = RELEASE_JOBS.map((id) => {
        const [ step, ...others ] = stepsOf(jobs.get(id));

        assert.equal(others.length, 0, id);

        return { uses: /uses: (\S+)/.exec(step)[1], inputs: blockOf(step, 'with', 8) };
      });

      const { 'skip-github-pull-request': noPullRequest, ...shared } = release.inputs;
      const { 'skip-github-release': noRelease, ...same } = pr.inputs;

      assert.equal(noPullRequest, 'true');
      assert.equal(noRelease, 'true');
      assert.equal(pr.uses, release.uses);
      assert.deepEqual(same, shared);
      assert.deepEqual(Object.keys(shared), [ 'token', 'config-file', 'manifest-file' ]);
    });

    it('runs in no other job', () => {
      for (const [ id, job ] of jobs) {
        assert.equal(actionsOf(job).includes('googleapis/release-please-action'), RELEASE_JOBS.includes(id), id);
      }
    });
  });

  describe('rights to publish', () => {

    it('belong to the publish jobs only', () => {
      for (const [ id, job ] of jobs) {
        const scopes = Object.entries(blockOf(job, 'permissions', 4))
          .filter(([ scope, level ]) => level === 'write' && [ 'packages', 'id-token' ].includes(scope));

        assert.equal(scopes.length, PUBLISH_JOBS.includes(id) ? 1 : 0, id);
      }
    });

    for (const id of PUBLISH_JOBS) {

      it(`meet no code of the repository in the job ${id}`, () => {
        const job = jobs.get(id);

        assert.deepEqual(actionsOf(job), [ 'actions/setup-node', 'actions/download-artifact' ]);

        // One command of npm. No script of a package, no install, no download.
        const scripts = stepsOf(job).map(scriptOf).filter(Boolean).join('\n');

        assert.equal(scripts.match(/\bnpm (?!stage\.json)/g).length, 1);
        assert.doesNotMatch(scripts, /\b(npx|node|curl|wget|gh|git)\b/);
      });

      it(`get the artifact of the job pack in the job ${id}`, () => {
        const inputs = (job, action) => blockOf(stepsOf(jobs.get(job)).find((step) => step.includes(`uses: ${action}@`)), 'with', 8);
        const upload = inputs('pack', 'actions/upload-artifact');
        const download = inputs(id, 'actions/download-artifact');

        assert.equal(download.name, upload.name);
        assert.equal(`${download.path}/`, upload.path);
        assert.equal(upload['if-no-files-found'], 'error');
        assert.equal(jobs.get('pack').trim().endsWith('retention-days: 30'), true, 'the upload is not the last step');
      });
    }
  });

  describe('tarball', () => {

    const TARBALL = 'example-1.0.0.tgz';
    const HASH = createHash('sha256').update('tarball').digest('hex');

    for (const id of PUBLISH_JOBS) {

      it(`is compared with the hash of the job pack in the job ${id}`, () => {
        const step = stepWith(id, 'shasum');

        assert.deepEqual(blockOf(step, 'env', 8), {
          FILE: '${{ needs.pack.outputs.file }}',
          SHA256: '${{ needs.pack.outputs.sha256 }}'
        });

        const files = { [`package/${TARBALL}`]: 'tarball' };
        const status = (env, content = files) => runStep(step, { env, files: content }).status;

        assert.equal(status({ FILE: TARBALL, SHA256: HASH }), 0);
        assert.notEqual(status({ FILE: TARBALL, SHA256: HASH }, { [`package/${TARBALL}`]: 'another tarball' }), 0);
        assert.notEqual(status({ FILE: TARBALL, SHA256: HASH }, {}), 0);
        assert.notEqual(status({ FILE: TARBALL, SHA256: '' }), 0);
        assert.notEqual(status({ FILE: '', SHA256: HASH }), 0);
      });
    }

    it('comes from npm pack with the files of the policy and with the tag of the version', () => {
      const folder = mkdtempSync(join(tmpdir(), 'bpd-pack-'));

      try {
        writeFileSync(join(folder, 'output.txt'), '');

        const { status, stderr } = spawnSync('bash', [ '--noprofile', '--norc', '-eo', 'pipefail', '-c', scriptOf(stepWith('pack', 'npm pack')) ], {
          cwd: ROOT,
          encoding: 'utf8',
          env: { ...process.env, RUNNER_TEMP: folder, GITHUB_OUTPUT: join(folder, 'output.txt') }
        });

        assert.equal(status, 0, stderr);

        const { file, sha256, tag } = Object.fromEntries(
          readFileSync(join(folder, 'output.txt'), 'utf8').trim().split('\n').map((line) => line.split('='))
        );

        const tarball = join(folder, 'package', file);

        assert.ok(existsSync(tarball), file);
        assert.ok(file.endsWith(`${pkg.version}.tgz`), file);
        assert.equal(sha256, createHash('sha256').update(readFileSync(tarball)).digest('hex'));
        assert.equal(tag, distTag(pkg.version));

        const list = spawnSync('tar', [ '-tzf', tarball ], { encoding: 'utf8' }).stdout.trim().split('\n');

        assert.deepEqual(list.map((path) => path.replace(/^package\//, '')).sort(), packList().files);
        assert.deepEqual(readdirSync(resolve(ROOT)).filter((name) => name.endsWith('.tgz')), []);
      } finally {
        rmSync(folder, { recursive: true });
      }
    });

    it('is what both publish jobs pass to npm, with the tag of the job pack', () => {
      const env = { FILE: TARBALL, TAG: 'rc' };

      const github = runStep(stepWith('publish-github-packages', 'npm publish'), { env: { ...env, NODE_AUTH_TOKEN: 'token' } });

      assert.equal(github.status, 0, github.stderr);
      assert.deepEqual(github.calls, [
        { args: [ 'publish', join(github.temp, 'package', TARBALL), '--tag', 'rc' ], token: 'token' }
      ]);

      const npm = runStep(stepWith('stage-npmjs', 'npm stage publish'), { env: { ...env, NODE_AUTH_TOKEN: '' } });

      assert.equal(npm.status, 0, npm.stderr);
      assert.deepEqual(npm.calls, [ {
        args: [
          'stage', 'publish', join(npm.temp, 'package', TARBALL), '--registry', 'https://registry.npmjs.org',
          '--tag', 'rc', '--access', 'public', '--provenance', '--json'
        ],
        token: ''
      } ]);
    });

    it('fails the job when npm fails', () => {
      const env = { FILE: TARBALL, TAG: 'rc' };

      for (const [ id, text ] of [ [ 'publish-github-packages', 'npm publish' ], [ 'stage-npmjs', 'npm stage publish' ] ]) {
        assert.notEqual(runStep(stepWith(id, text), { env, exitCode: 1 }).status, 0, id);
      }
    });
  });

  describe('answer of npm', () => {

    const ID = '52c654d5-a1d3-4dcb-bf47-ba2971249b4d';

    // npm prints several lines. The name of a file inside does no harm.
    const answer = JSON.stringify({
      [pkg.name]: { name: pkg.name, version: '0.1.0-rc.2', files: [ { path: 'a\nstaged=b' } ], stageId: ID }
    }, null, 2) + '\n';

    // From the staging step through the output of the job to the summary.
    const summaryOf = (text) => {
      const staging = runStep(stepWith('stage-npmjs', 'npm stage publish'), { env: { FILE: 'x.tgz', TAG: 'rc' }, answer: text });

      assert.equal(staging.files['npm-stage.json'], text);

      const passed = runStep(stepWith('stage-npmjs', 'staged='), { files: { 'npm-stage.json': text } });

      assert.equal(passed.status, 0, passed.stderr);

      const lines = passed.output.trim().split('\n');

      assert.equal(lines.length, 1);

      const step = stepWith('stage-summary', 'stage-summary.mjs');

      assert.deepEqual(blockOf(step, 'env', 8), { STAGED: '${{ needs.stage-npmjs.outputs.staged }}' });

      // The step runs in the checkout of the repository.
      const shown = runStep(step.replace('node tools/', `node ${ROOT}/tools/`), { env: { STAGED: lines[0].replace(/^staged=/, '') } });

      assert.equal(shown.status, 0, shown.stderr);

      return shown.summary;
    };

    it('reaches the job summary with the stage id', () => {
      const summary = summaryOf(answer);

      for (const text of [ `| Package | \`${pkg.name}\` |`, '| Version | `0.1.0-rc.2` |', '| Tag | `rc` |', `| Stage id | \`${ID}\` |` ]) {
        assert.ok(summary.includes(text), text);
      }
    });

    it('fails no job when it holds no stage id, because the version is staged by then', () => {
      for (const text of [ '', 'null\n', '{}\n' ]) {
        assert.match(summaryOf(text), /\| Stage id \| unknown \|/, text);
      }

      // The step after the staging does not even need the file.
      assert.equal(runStep(stepWith('stage-npmjs', 'staged=')).status, 0);
    });
  });
});
