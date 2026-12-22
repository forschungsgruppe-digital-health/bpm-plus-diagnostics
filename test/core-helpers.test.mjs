// The helpers of the finding contract are pure (issue #5).
//
// They must not import a bpmn.io package or any other package. They import
// each other through relative paths only.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT } from './helpers.mjs';

const HELPERS = [
  'src/core/contract.js',
  'src/core/severity.js',
  'src/core/dedupe.js'
];

// Static imports, re-exports and dynamic imports.
const IMPORT_PATTERN = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;

function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function importsOf(file) {
  const code = stripComments(readFileSync(resolve(ROOT, file), 'utf8'));

  return [ ...code.matchAll(IMPORT_PATTERN) ].map((match) => match[2]);
}

describe('finding contract helpers', () => {

  it('the import scan finds imports', () => {
    assert.deepEqual(importsOf('src/core/dedupe.js'), [ './severity.js' ]);
    assert.ok(importsOf('test/core-helpers.test.mjs').includes('node:fs'));
  });

  for (const file of HELPERS) {

    it(`${file} imports no package`, () => {
      assert.ok(existsSync(resolve(ROOT, file)), `${file} does not exist`);

      for (const specifier of importsOf(file)) {
        assert.ok(
          specifier.startsWith('./'),
          `${file} imports "${specifier}". Only relative imports of other helpers are allowed.`
        );

        const target = relative(ROOT, resolve(ROOT, dirname(file), specifier)).replaceAll('\\', '/');

        assert.ok(HELPERS.includes(target), `${file} imports "${specifier}", which is not a helper file.`);
      }
    });

    it(`${file} uses no browser or diagram-js API`, () => {
      const code = stripComments(readFileSync(resolve(ROOT, file), 'utf8'));

      assert.doesNotMatch(code, /\b(document|window|eventBus|\$inject)\b/);
    });
  }

  it('the "." export offers the helpers', async () => {
    const core = await import(resolve(ROOT, 'src/core/index.js'));

    for (const name of [
      'InvalidFindingError',
      'SCOPE_TYPES',
      'SEVERITIES',
      'compareSeverity',
      'countBySeverity',
      'dedupeFindings',
      'isScopeType',
      'isSeverity',
      'maxSeverity',
      'normalizeFinding',
      'preferFinding',
      'severityFromLintCategory'
    ]) {
      assert.ok(name in core, `missing export "${name}"`);
    }
  });
});
