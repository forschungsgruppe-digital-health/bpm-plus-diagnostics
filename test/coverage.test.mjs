// Guards for the coverage gate (issue #50).
//
// `npm run coverage` measures `src` over the unit and the browser tests. These
// tests keep the script, its thresholds, the CI job and the guide in step.
// They start no browser. See docs/testing.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import config from '../vitest.config.js';

import { ROOT, pkg, readJson } from './helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

const PROVIDER = '@vitest/coverage-v8';

describe('coverage gate', () => {
  const { coverage, projects } = config.test;

  it('runs every project in one run', () => {
    assert.equal(pkg.scripts.coverage, 'vitest run --coverage');
    assert.deepEqual(projects.map((project) => project.test.name), [ 'unit', 'browser' ]);
  });

  it('measures the whole library, also a file that no test loads', () => {
    assert.equal(coverage.provider, 'v8');
    assert.deepEqual(coverage.include, [ 'src/**/*.js' ]);
    assert.equal(coverage.exclude, undefined);
  });

  it('has thresholds for the whole of src, not per file and not ratcheted', () => {
    const { lines, statements, functions, branches } = coverage.thresholds;

    // An unknown key would be a threshold for a file pattern.
    assert.deepEqual(Object.keys(coverage.thresholds).sort(), [ 'branches', 'functions', 'lines', 'statements' ]);

    for (const [ name, value ] of Object.entries({ lines, statements, functions })) {
      assert.ok(value >= 80, `${name}: ${value}`);
    }

    assert.ok(branches >= 75, `branches: ${branches}`);
  });

  it('installs the provider in the version of vitest', () => {
    const lock = readJson('package-lock.json');

    assert.equal(pkg.devDependencies[PROVIDER], pkg.devDependencies.vitest);
    assert.equal(lock.packages[`node_modules/${PROVIDER}`].version, lock.packages['node_modules/vitest'].version);
  });

  it('writes the report to a folder that git and ESLint ignore', () => {
    assert.equal(coverage.reportsDirectory, './coverage');
    assert.match(read('.gitignore'), /^coverage\/$/m);
    assert.match(read('eslint.config.js'), /ignores: \[[^\]]*'coverage\/\*\*'/);
  });

  describe('CI', () => {
    const workflow = read('.github/workflows/validate.yml');

    const conditionOf = (script) => {
      const steps = [ ...workflow.matchAll(new RegExp(`(?:if: \\$\\{\\{ (.+) \\}\\}\\n\\s+)?run: npm run ${script}\\n`, 'g')) ];

      assert.equal(steps.length, 1, `${script} runs in ${steps.length} steps`);

      return steps[0][1];
    };

    it('runs no test twice in a job', () => {
      assert.equal(conditionOf('coverage'), "matrix.peers == 'latest'");
      assert.equal(conditionOf('test:unit'), "matrix.peers != 'latest'");
      assert.equal(conditionOf('test:browser'), "matrix.peers != 'latest'");
    });

    it('uploads the report, also after a failed threshold', () => {
      assert.match(
        workflow,
        /if: \$\{\{ always\(\) && matrix\.peers == 'latest' \}\}\n\s+uses: actions\/upload-artifact@[0-9a-f]{40} # v[\d.]+\n\s+with:\n\s+name: coverage\n\s+path: coverage\n/
      );
    });
  });

  it('is documented with the thresholds of the configuration', () => {
    const guide = read('docs/testing.md');

    assert.match(guide, /^## Coverage$/m);

    const rows = new Map(
      [ ...guide.matchAll(/^\| (Lines|Statements|Functions|Branches) \| (\d+) % \|/gm) ]
        .map(([ , name, value ]) => [ name.toLowerCase(), Number(value) ])
    );

    assert.deepEqual(Object.fromEntries(rows), { ...coverage.thresholds });
  });
});
