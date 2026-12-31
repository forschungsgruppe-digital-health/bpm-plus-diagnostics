// Guards for the producer guide and its example.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg } from './helpers.mjs';

const EXAMPLE = 'examples/producers/service-error.js';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

describe('producer guide', () => {
  const guide = read('docs/producer-api.md');

  it('links the example that is under test', () => {
    assert.ok(guide.includes(`(../${EXAMPLE})`));
    assert.ok(guide.includes('test/unit/examples/service-error.test.js'));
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

  it('names the two events and the source of the example', async () => {
    const { ERROR_EVENT, SUCCESS_EVENT, SOURCE, PRODUCER_SERVICE } = await import(`../${EXAMPLE}`);

    for (const name of [ ERROR_EVENT, SUCCESS_EVENT, SOURCE, PRODUCER_SERVICE ]) {
      assert.ok(guide.includes(name), `"${name}" is missing`);
    }
  });

  // The extension reports its findings itself since 1.0.0-rc.5. A second
  // module in the host would double them.
  it('does not tell a host to turn medicalTerminology.error into findings', () => {
    for (const file of [ 'docs/producer-api.md', 'docs/integration-guide.md', 'docs/migration-guide.md' ]) {
      assert.doesNotMatch(read(file), /medicalTerminology\.error/, file);
    }
  });
});

describe('producer example', () => {
  const source = read(EXAMPLE);

  it('imports nothing, so it loads without this library', () => {
    assert.doesNotMatch(source, /^\s*import\s/m);
    assert.doesNotMatch(source, /\bimport\(|\brequire\(/);
  });

  it('is not part of the published package', () => {
    assert.ok(!pkg.files.some((entry) => entry.startsWith('examples')));
  });

  it('uses a source name and events of its own, not those of a real extension', () => {
    assert.doesNotMatch(source, /medical-?terminology/i);
  });

  it('adds no dependency on the terminology extension', () => {
    for (const field of [ 'dependencies', 'devDependencies', 'peerDependencies' ]) {
      assert.ok(!Object.keys(pkg[field] || {}).some((name) => /medical-terminology/.test(name)), field);
    }
  });
});
