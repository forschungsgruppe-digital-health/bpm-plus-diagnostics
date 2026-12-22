// Guards for the producer guide and its example (issue #10).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg } from './helpers.mjs';

const EXAMPLE = 'examples/producers/medical-terminology.js';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

describe('producer guide', () => {
  const guide = read('docs/producer-api.md');

  it('links the example that is under test', () => {
    assert.ok(guide.includes(`(../${EXAMPLE})`));
    assert.ok(guide.includes('test/unit/examples/medical-terminology.test.js'));
  });

  it('names every kind of the example', async () => {
    const { KINDS } = await import(`../${EXAMPLE}`);

    for (const kind of KINDS) {
      assert.ok(guide.includes(`\`${kind}\``), `kind "${kind}" is missing`);
    }
  });

  it('shows the lookup that works without the service', () => {
    assert.ok(guide.includes("injector.get('bpmPlusDiagnostics', false)"));
    assert.match(guide, /## Staying functional without the service/);
  });

  it('describes how a finding is cleared', () => {
    assert.match(guide, /### Clearing a finding/);
    assert.match(guide, /dismiss\(key\)/);
  });
});

describe('producer example', () => {
  const source = read(EXAMPLE);

  it('imports nothing, so it loads without this library and without the extension', () => {
    assert.doesNotMatch(source, /^\s*import\s/m);
    assert.doesNotMatch(source, /\bimport\(|\brequire\(/);
  });

  it('is not part of the published package', () => {
    assert.ok(!pkg.files.some((entry) => entry.startsWith('examples')));
  });

  it('adds no dependency on the terminology extension', () => {
    for (const field of [ 'dependencies', 'devDependencies', 'peerDependencies' ]) {
      assert.ok(!Object.keys(pkg[field] || {}).some((name) => /medical-terminology/.test(name)), field);
    }
  });
});
