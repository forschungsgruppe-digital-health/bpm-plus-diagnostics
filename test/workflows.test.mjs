// Guards for the rights of the workflows, for the audit of the lock file, for
// the publish check and for the check `validate`.
//
// The ruleset of `main` names checks of validate.yml. The job `validate`
// joins their results. test/validate-workflow.test.mjs guards what the release
// workflow of the template relies on. This file guards the jobs of this
// repository. GitHub counts a skipped job as passed. So the join has to
// run in every case and has to fail for every result except `success`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT } from './helpers.mjs';
import { WORKFLOWS, blockOf, jobKey, jobsOf, needsOf, readWorkflow, scriptOf, stepsOf, withoutComments } from './workflow-helpers.mjs';

const files = readdirSync(resolve(ROOT, WORKFLOWS)).filter((file) => /\.ya?ml$/.test(file)).sort();

// The check names of a job. A matrix job has one name per value.
const checksOf = (id, job) => {
  const name = jobKey(job, 'name') || id;
  const values = /^ {8}\w+: \[ (.+) \]$/m.exec(job)?.[1].split(', ') || [];

  return values.length ? values.map((value) => name.replace(/\$\{\{ matrix\.\w+ \}\}/, value)) : [ name ];
};

describe('workflows', () => {

  for (const file of files) {

    describe(file, () => {
      const workflow = readWorkflow(file);
      const jobs = jobsOf(workflow);

      it('is read-only by default', () => {
        assert.deepEqual(blockOf(workflow, 'permissions', 0), { contents: 'read' });
      });

      it('leaves no Git token on the disk after a checkout', () => {
        for (const step of [ ...jobs.values() ].flatMap(stepsOf).filter((text) => text.includes('uses: actions/checkout@'))) {
          assert.equal(blockOf(step, 'with', 8)['persist-credentials'], 'false', step);
        }
      });

      if (file !== 'validate.yml') {
        it('has no job with the name of the joined check', () => {
          for (const [ id, job ] of jobs) {
            assert.ok(!checksOf(id, job).includes('validate'), id);
          }
        });
      }
    });
  }

  describe('the audit of the lock file', () => {
    const workflow = readWorkflow('validate.yml');
    const steps = stepsOf(jobsOf(workflow).get('verify'));

    it('is a step of the job verify and fails on the level high', () => {
      assert.deepEqual(steps.map(scriptOf).filter((script) => script?.includes('npm audit')), [ 'npm audit --audit-level=high' ]);
      assert.doesNotMatch(withoutComments(workflow), /continue-on-error/);
    });

    it('runs after every install that passed, also after a failed step', () => {
      const audit = steps.find((step) => scriptOf(step)?.includes('npm audit'));
      const install = steps.find((step) => step.includes('        id: install\n'));

      assert.match(audit, /^ {8}if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success' \}\}$/m);
      assert.match(scriptOf(install), /^npm ci /);
    });
  });

  describe('the publish check', () => {
    const workflow = readWorkflow('validate.yml');
    const steps = [ ...jobsOf(workflow) ].flatMap(([ id, job ]) => stepsOf(job).map((step) => [ id, step ]))
      .filter(([ , step ]) => scriptOf(step) === 'npm run publish:check');

    it('is one step of the job verify, after the gate', () => {
      assert.deepEqual(steps.map(([ id ]) => id), [ 'verify' ]);

      const scripts = stepsOf(jobsOf(workflow).get('verify')).map(scriptOf);

      assert.ok(scripts.indexOf('npm run validate') < scripts.indexOf('npm run publish:check'));
    });

    it('runs only once a publish variable is set, with the values of the variables', () => {
      const [ [ , step ] ] = steps;

      assert.match(step, /^ {8}if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success' && \(vars\.NPM_PUBLISH != '' \|\| vars\.GITHUB_PACKAGES_PUBLISH != ''\) \}\}$/m);
      assert.deepEqual(blockOf(step, 'env', 8), {
        NPM_PUBLISH: '${{ vars.NPM_PUBLISH }}',
        GITHUB_PACKAGES_PUBLISH: '${{ vars.GITHUB_PACKAGES_PUBLISH }}',
        REPO_PRIVATE: '${{ github.event.repository.private }}'
      });
    });
  });

  describe('the triggers of validate.yml', () => {
    const workflow = withoutComments(readWorkflow('validate.yml'));

    it('runs for every pull request, for a push to main or dev and as a part of the release', () => {
      assert.match(workflow, /^on:\n {2}push:\n {4}branches: \[main, dev\]\n {2}pull_request:\n {2}workflow_call:\n/m);
    });
  });

  describe('the check validate', () => {
    const workflow = readWorkflow('validate.yml');
    const jobs = jobsOf(workflow);
    const validate = jobs.get('validate') || '';

    it('stands next to the checks that the ruleset of main names', () => {
      assert.deepEqual([ ...jobs ].flatMap(([ id, job ]) => checksOf(id, job)), [
        'verify',
        'verify (Node 22)',
        'demo (states 1 to 9)',
        'browser (lowest peers)',
        'browser (latest peers)',
        'validate'
      ]);
    });

    it('waits for every other job and always runs', () => {
      assert.deepEqual(needsOf(validate), [ ...jobs.keys() ].filter((id) => id !== 'validate'));
      assert.equal(jobKey(validate, 'if'), '${{ always() }}');
    });

    it('has no rights', () => {
      assert.equal(jobKey(validate, 'permissions'), '{}');
      assert.doesNotMatch(validate, /uses:/);
    });

    it('passes only when every result is success', () => {
      const [ step, ...others ] = stepsOf(validate);

      assert.equal(others.length, 0);
      assert.deepEqual(blockOf(step, 'env', 8), { RESULTS: "${{ join(needs.*.result, ' ') }}" });

      const exitCode = (RESULTS) => spawnSync('bash', [ '-e', '-c', scriptOf(step) ], {
        env: { PATH: process.env.PATH, RESULTS }
      }).status;

      assert.equal(exitCode('success success success'), 0);

      for (const results of [
        'success failure success',
        'success success cancelled',
        'skipped success success',
        'skipped skipped skipped',
        ''
      ]) {
        assert.equal(exitCode(results), 1, `"${results}"`);
      }
    });

    it('can be part of another workflow without a shared concurrency group', () => {
      assert.match(workflow, /^ {2}workflow_call:$/m);

      // A pull request cancels its older run. Every other run has a group of
      // its own, so a push to main or dev and a release cancel nothing.
      const concurrency = blockOf(workflow, 'concurrency', 0);

      assert.match(concurrency.group, /github\.event\.pull_request\.number/);
      assert.match(concurrency.group, /github\.run_id/);
      assert.match(concurrency['cancel-in-progress'], /pull_request/);
    });
  });
});
