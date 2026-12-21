// The bpmnlint source inside bpmn-js in a real browser, with and without
// bpmn-js-bpmnlint (matrix cases a and b).
import { describe, expect, it } from 'vitest';

import { Linter } from 'bpmnlint';
import LintModule from 'bpmn-js-bpmnlint';

import BpmnlintSourceModule from '../../src/bpmnlint/index.js';

import { describeBpmnlintSource } from '../helpers/bpmnlint-suite.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../helpers/index.js';

import { lintConfig, lintResolver } from '../fixtures/bpmnlint.js';

describeBpmnlintSource();

async function waitFor(check, timeout = 3000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe('bpmnlint source in the canvas', () => {

  it('renders nothing in the mode standalone', async () => {
    const { modeler, get, container } = await bootstrapBpmnModeler({
      modules: [ BpmnlintSourceModule ],
      config: { bpmPlusDiagnostics: { bpmnlint: { Linter, config: lintConfig, resolver: lintResolver } } }
    });

    await modeler.importXML(simpleBpmn);
    await waitFor(() => get('bpmPlusDiagnostics').getBySource('bpmnlint').length);

    expect(container.querySelectorAll('.djs-overlay')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="bpd-"]')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="bjsl-"]')).toHaveLength(0);
  });

  it('leaves the overlays of bpmn-js-bpmnlint alone in the mode adopt', async () => {
    const { modeler, get, container } = await bootstrapBpmnModeler({
      modules: [ LintModule, BpmnlintSourceModule ],
      config: { linting: { active: true, bpmnlint: { config: lintConfig, resolver: lintResolver } } }
    });

    const completed = [];

    get('eventBus').on('linting.completed', (event) => completed.push(event));

    await modeler.importXML(simpleBpmn);
    await waitFor(() => completed.length);

    // The plugin shows no overlay for the `rule-error`. The source reports it anyway.
    expect(get('bpmPlusDiagnostics').getBySource('bpmnlint')).toHaveLength(4);
    expect(container.querySelectorAll('.bjsl-overlay').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[class*="bpd-"]')).toHaveLength(0);

    // The plugin still owns its issue objects. The source changed none of them.
    const issues = completed.at(-1).issues;

    expect(Object.values(issues).flat().every((issue) => typeof issue.rule === 'string')).toBe(true);
    expect(Object.isFrozen(Object.values(issues).flat()[0])).toBe(false);
  });
});
