// Guards for the repository conversion (issue #1).
//
// The template targeted extensions with their own XML namespace. This library
// has none. These tests keep the removed artefacts from coming back.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg, readJson } from './helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

describe('repository', () => {

  for (const artefact of [
    'extension',

    // The template kept lint fixtures here. `examples/producers` is ours.
    'examples/valid',
    'examples/invalid',
    '.bpmnlintrc',
    'tools/moddle-roundtrip.mjs',
    'tools/moddle-to-xsd.mjs',
    'tools/validate-xsd-ext.mjs',
    'tools/validate-xsd.sh',
    'skills/bpmn-conformance',
    'skills/moddle-extension-review'
  ]) {

    it(`has no namespace artefact "${artefact}"`, () => {
      assert.ok(!existsSync(resolve(ROOT, artefact)));
    });
  }

  it('has no moddle or XSD tool left', () => {
    const leftovers = readdirSync(resolve(ROOT, 'tools')).filter((file) => /moddle|xsd/i.test(file));

    assert.deepEqual(leftovers, []);
  });

  it('keeps the architecture-review skill', () => {
    assert.ok(existsSync(resolve(ROOT, 'skills/architecture-review/SKILL.md')));
  });

  it('has package metadata for GitHub Packages and Node 24', () => {
    assert.equal(pkg.name, '@forschungsgruppe-digital-health/bpm-plus-diagnostics');
    assert.equal(pkg.engines.node, '>=24');
    assert.equal(pkg.publishConfig.registry, 'https://npm.pkg.github.com');
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.dependencies, undefined);
  });

  it('exposes verify as the quality gate and validate as its alias', () => {
    assert.match(pkg.scripts.verify, /npm run lint/);
    assert.match(pkg.scripts.verify, /npm run conventions/);
    assert.match(pkg.scripts.verify, /npm run test/);
    assert.equal(pkg.scripts.validate, 'npm run verify');
  });

  it('has no template placeholders in the Release Please config', () => {
    const config = readJson('release-please-config.json');

    assert.deepEqual(config.packages, { '.': {} });
    assert.doesNotMatch(read('release-please-config.json'), /myext|extension\//i);
  });

  it('states the scope in the first line of the README', () => {
    const firstLine = read('README.md').split('\n')[0];

    assert.match(firstLine, /BPMN and DMN/);
    assert.match(firstLine, /no CMMN/);
  });

  for (const file of [ 'AGENTS.md', 'README.md', 'CONTRIBUTING.md', 'docs/concepts.md' ]) {

    it(`${file} describes this library, not the template`, () => {
      const text = read(file);

      // Plain boolean asserts keep the failure output short.
      assert.ok(/bpm-plus-diagnostics/.test(text), 'does not mention the library');

      const leftover = /myext|MyExtension|bpmn-js-my-extension|moddle descriptor|xsd|Node 22|extension\//i.exec(text);

      assert.equal(leftover && leftover[0], null, 'mentions a template artefact');
    });
  }

  it('keeps the ADR template free of namespace examples', () => {
    const template = read('docs/adr/TEMPLATE.md');

    assert.match(template, /## Decision/);
    assert.doesNotMatch(template, /moddle|xsd|myext/i);
  });

  it('ships the editor mockup', () => {
    const mockup = read('docs/mockups/editor-mockup.html');

    assert.match(mockup, /<html/i);
  });

  it('runs CI on Node 24 with the verify gate', () => {
    const workflow = read('.github/workflows/validate.yml');

    assert.match(workflow, /node-version: '24'/);
    assert.match(workflow, /npm run verify/);
    assert.doesNotMatch(workflow, /branches:/);
  });

  it('ignores the local research cache', () => {
    assert.match(read('.gitignore'), /^\.cache\/$/m);
  });
});
