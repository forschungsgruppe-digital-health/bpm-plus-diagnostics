// The code that both lint sources share (issue #49). Each source binds its own
// name and its own optional peer.
import { describe, expect, it } from 'vitest';

import * as bpmnlint from '../../../src/bpmnlint/index.js';
import * as dmnlint from '../../../src/dmnlint/index.js';
import { createLinter } from '../../../src/lint/linter.js';
import {
  findingFromReport,
  findingsFromReports,
  lintFailedFinding,
  lintFailedKey
} from '../../../src/lint/reports.js';
import { LINT_TEXTS } from '../../../src/lint/texts.js';

const report = { rule: 'rule-a', id: 'Task_1', message: 'Synthetic message', category: 'warn' };

describe('lint reports', () => {

  it.each([ 'bpmnlint', 'dmnlint', 'sample-lint' ])('names the given source: %s', (source) => {
    expect(findingFromReport(report, { source }).source).toBe(source);
    expect(findingsFromReports([ { report } ], { source })[0].source).toBe(source);
    expect(lintFailedFinding(new Error('synthetic'), { source })).toEqual({
      key: lintFailedKey(source),
      source,
      severity: 'error',
      scope: { type: 'diagram' },
      message: 'The diagram could not be linted.',
      detail: 'synthetic'
    });
  });

  it('leaves the detail out when the error of a rule or of the linter has no text', () => {
    const source = 'sample-lint';

    const failedRule = findingFromReport({ ...report, message: '', category: 'rule-error' }, { source });

    expect(lintFailedFinding(new Error(), { source })).not.toHaveProperty('detail');
    expect(failedRule.message).toBe('The lint rule "rule-a" failed.');
    expect(failedRule).not.toHaveProperty('detail');
  });

  it('builds the key of a failed linter in one place', () => {
    expect(bpmnlint.LINT_FAILED_KEY).toBe('bpmnlint:failed');
    expect(dmnlint.DMNLINT_FAILED_KEY).toBe('dmnlint:failed');

    expect(lintFailedKey('bpmnlint')).toBe(bpmnlint.LINT_FAILED_KEY);
    expect(lintFailedKey('dmnlint')).toBe(dmnlint.DMNLINT_FAILED_KEY);
    expect(bpmnlint.lintFailedFinding('synthetic').key).toBe(bpmnlint.LINT_FAILED_KEY);
  });

  it('keeps the texts under the name that ./bpmnlint exports', () => {
    expect(bpmnlint.BPMNLINT_TEXTS).toBe(LINT_TEXTS);
  });
});

describe('linter of an optional peer', () => {

  it('names the peer in the message of an error', async () => {
    await expect(createLinter({ linter: {} }, 'sample-lint')).rejects.toThrow(/sample-lint Linter/);
    await expect(createLinter({ config: {}, resolver: {} }, 'bpd-no-such-peer'))
      .rejects.toThrow(/could not load the optional peer "bpd-no-such-peer"/);
  });

  // `node:path` stands for an installed package of another shape.
  it('names a peer that is installed and exports no Linter class', async () => {
    await expect(createLinter({ config: {}, resolver: {} }, 'node:path'))
      .rejects.toThrow('The installed "node:path" exports no Linter class.');
  });
});

// The declarations in types/bpmnlint.d.ts name neither a source nor a peer.
describe('./bpmnlint', () => {

  it('always reports as bpmnlint', () => {
    const options = { source: 'dmnlint' };

    expect(bpmnlint.findingFromReport(report, options).source).toBe('bpmnlint');
    expect(bpmnlint.findingsFromReports([ { report } ], options)[0].source).toBe('bpmnlint');
    expect(bpmnlint.lintFailedFinding('synthetic', options)).toMatchObject({
      key: 'bpmnlint:failed',
      source: 'bpmnlint'
    });
  });

  it('always loads bpmnlint', async () => {
    await expect(bpmnlint.createLinter({ linter: {} }, 'dmnlint')).rejects.toThrow(/bpmnlint Linter/);
    await expect(dmnlint.createLinter({ linter: {} }, 'bpmnlint')).rejects.toThrow(/dmnlint Linter/);
  });
});
