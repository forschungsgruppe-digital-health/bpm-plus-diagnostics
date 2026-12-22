// Guards for the integration matrix a–e (issue #18).
//
// The suites themselves run in a browser, once per peer set. These tests keep
// the structure in place: one suite per case, the label of the test double
// and the rule that the foreign packages stay out of the published package.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg, readJson } from './helpers.mjs';

const MATRIX_DIR = 'test/browser/matrix';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

const CASES = {
  a: 'case-a-library-alone.test.js',
  b: 'case-b-bpmn-js-bpmnlint.test.js',
  c: 'case-c-medical-terminology.test.js',
  d: 'case-d-camunda-linting.test.js',
  e: 'case-e-dmn.test.js'
};

const TERMINOLOGY_PACKAGE = '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

describe('integration matrix', () => {

  for (const [ name, file ] of Object.entries(CASES)) {

    it(`has a browser suite for case ${name}`, () => {
      assert.match(read(`${MATRIX_DIR}/${file}`), new RegExp(`'matrix ${name}: `));
    });
  }

  it('runs with the browser tests of both peer sets', () => {
    const config = read('vitest.config.js');

    // The browser project includes the folder. The CI job runs it per set.
    assert.match(config, /include: \[ 'test\/browser\/\*\*\/\*\.test\.js' \]/);

    const workflow = read('.github/workflows/validate.yml');

    assert.match(workflow, /peers: \[ lowest, latest \]/);
    assert.match(workflow, /npm run test:browser/);
  });

  it('runs every case against real packages, except the private terminology extension', () => {
    assert.match(read(`${MATRIX_DIR}/${CASES.b}`), /from 'bpmn-js-bpmnlint'/);
    assert.match(read(`${MATRIX_DIR}/${CASES.d}`), /from '@camunda\/linting\/modeler'/);
    assert.match(read(`${MATRIX_DIR}/${CASES.e}`), /from 'dmn-js-properties-panel'/);
  });

  it('installs the foreign linter for tests only, in a version for each set', () => {
    const matrix = readJson('test/matrix.json');

    assert.ok(pkg.devDependencies['@camunda/linting']);
    assert.equal(pkg.peerDependencies['@camunda/linting'], undefined);
    assert.equal(pkg.dependencies, undefined);

    assert.deepEqual(Object.keys(matrix.companions['@camunda/linting']).sort(), [ 'latest', 'lowest' ]);
    assert.equal(pkg.devDependencies['@camunda/linting'], `^${matrix.companions['@camunda/linting'].latest}`);
  });

  it('labels the test double and keeps the private extension out of package.json', () => {
    assert.match(read(`${MATRIX_DIR}/support/medical-terminology-double.js`), /^\/\/ TEST DOUBLE /);
    assert.match(read(`${MATRIX_DIR}/${CASES.c}`), /TEST DOUBLE/);

    assert.ok(!JSON.stringify(pkg).includes(TERMINOLOGY_PACKAGE));

    // The suite against the real extension is opt-in.
    const real = read(`${MATRIX_DIR}/case-c-medical-terminology.real.test.js`);

    assert.match(real, /BPD_MT_PATH/);
    assert.match(real, /from 'bpd-opt-in\/medical-terminology'/);
    assert.match(read('vitest.config.js'), /process\.env\.BPD_MT_PATH/);
  });

  it('never imports a foreign extension from the library source', () => {
    const files = readdirSync(resolve(ROOT, 'src'), { recursive: true }).filter((file) => file.endsWith('.js'));

    assert.ok(files.length > 20);

    for (const file of files) {
      const source = read(`src/${file}`);

      assert.doesNotMatch(source, /from '@camunda\/linting/, file);
      assert.doesNotMatch(source, /bpmn-extension-medical-terminology'/, file);
    }
  });

  it('documents every suite of the matrix', () => {
    const guide = read('docs/testing.md');

    for (const file of readdirSync(resolve(ROOT, MATRIX_DIR)).filter((name) => name.endsWith('.test.js'))) {
      assert.ok(guide.includes(`\`${file}\``), `docs/testing.md does not name ${file}`);
    }

    assert.match(guide, /bpmn-extension-fhir-mapping/);
  });
});
