// The conversion of lint reports to findings. Pure functions, no editor.
import { describe, expect, it } from 'vitest';

import { normalizeFinding } from '../../../src/core/index.js';

import {
  LINT_FAILED_KEY,
  findingFromReport,
  findingsFromReports,
  lintFailedFinding,
  lintKey,
  reportsFromLintResults,
  reportsFromLintingIssues
} from '../../../src/bpmnlint/index.js';

describe('lintKey', () => {

  it('consists of rule, element and message', () => {
    expect(lintKey('label-required', 'Task_1', 'Element is missing label/name'))
      .toBe('label-required:Task_1:Element is missing label/name');
  });

  it('leaves the element empty for a report without one', () => {
    expect(lintKey('sample-rule', undefined, 'Synthetic failure')).toBe('sample-rule::Synthetic failure');
    expect(lintKey('sample-rule', null, 'Synthetic failure')).toBe('sample-rule::Synthetic failure');
  });

  it('differs when rule, element or message differs', () => {
    const keys = new Set([
      lintKey('a', 'Task_1', 'm'),
      lintKey('b', 'Task_1', 'm'),
      lintKey('a', 'Task_2', 'm'),
      lintKey('a', 'Task_1', 'n')
    ]);

    expect(keys.size).toBe(4);
  });
});

describe('reportsFromLintResults', () => {

  it('flattens the reports and adds the rule name', () => {
    const results = {
      'rule-a': [ { id: 'Task_1', message: 'A1', category: 'error' }, { id: 'Task_2', message: 'A2', category: 'error' } ],
      'rule-b': [ { id: 'Task_1', message: 'B1', category: 'warn', path: [ 'name' ] } ]
    };

    expect(reportsFromLintResults(results)).toEqual([
      { rule: 'rule-a', id: 'Task_1', message: 'A1', category: 'error' },
      { rule: 'rule-a', id: 'Task_2', message: 'A2', category: 'error' },
      { rule: 'rule-b', id: 'Task_1', message: 'B1', category: 'warn', path: [ 'name' ] }
    ]);
  });

  it('does not change the reports of the linter', () => {
    const report = Object.freeze({ id: 'Task_1', message: 'A1', category: 'error' });

    expect(reportsFromLintResults({ 'rule-a': [ report ] })[0]).not.toBe(report);
  });

  it('accepts no results', () => {
    expect(reportsFromLintResults(undefined)).toEqual([]);
    expect(reportsFromLintResults(null)).toEqual([]);
    expect(reportsFromLintResults({})).toEqual([]);
  });
});

describe('reportsFromLintingIssues', () => {

  it('keeps a report on a visible element', () => {
    const issues = {
      Task_1: [ { id: 'Task_1', rule: 'rule-a', message: 'A1', category: 'error' } ]
    };

    expect(reportsFromLintingIssues(issues)).toEqual([
      { elementId: 'Task_1', report: { id: 'Task_1', rule: 'rule-a', message: 'A1', category: 'error' } }
    ]);
  });

  it('restores the reported element of a child issue', () => {
    const issues = {
      Participant_1: [ {
        id: 'Participant_1',
        actualElementId: 'Process_1',
        isChildIssue: true,
        rule: 'rule-a',
        message: 'A1',
        category: 'warn'
      } ]
    };

    expect(reportsFromLintingIssues(issues)).toEqual([
      { elementId: 'Participant_1', report: { id: 'Process_1', rule: 'rule-a', message: 'A1', category: 'warn' } }
    ]);
  });

  it('gives a rule-error no element', () => {

    // bpmn-js-bpmnlint files a report without an id under the root element.
    const issues = {
      Process_1: [ {
        id: 'Process_1',
        actualElementId: undefined,
        isChildIssue: true,
        rule: 'rule-a',
        message: 'boom',
        category: 'rule-error'
      } ]
    };

    expect(reportsFromLintingIssues(issues)).toEqual([
      { elementId: null, report: { rule: 'rule-a', message: 'boom', category: 'rule-error' } }
    ]);
  });

  it('leaves out what the plugin files under the root of an empty canvas', () => {
    const child = { isChildIssue: true, rule: 'rule-a', message: 'A1' };

    const issues = {
      __implicitroot_2: [
        { ...child, id: '__implicitroot_2', actualElementId: 'Task_1', category: 'warn' },
        { ...child, id: '__implicitroot_2', actualElementId: undefined, category: 'rule-error' }
      ],
      Task_2: [ { id: 'Task_2', rule: 'rule-a', message: 'A1', category: 'warn' } ]
    };

    expect(reportsFromLintingIssues(issues).map(({ elementId }) => elementId)).toEqual([ 'Task_2' ]);
  });

  it('does not change the issues of the plugin', () => {
    const issue = Object.freeze({
      id: 'Participant_1',
      actualElementId: 'Process_1',
      isChildIssue: true,
      rule: 'rule-a',
      message: 'A1',
      category: 'warn'
    });

    expect(() => reportsFromLintingIssues({ Participant_1: [ issue ] })).not.toThrow();
    expect(issue.id).toBe('Participant_1');
  });

  it('accepts no issues', () => {
    expect(reportsFromLintingIssues(undefined)).toEqual([]);
    expect(reportsFromLintingIssues({})).toEqual([]);
  });
});

describe('findingFromReport', () => {

  const report = {
    rule: 'rule-a',
    id: 'Task_1',
    message: 'Synthetic message',
    category: 'warn',
    path: [ 'extensionElements', 'values', 0 ],
    propertiesPanel: { entryIds: [ 'name', 'id' ] },
    meta: { documentation: { url: 'https://example.test/rule-a' } }
  };

  it('yields a valid finding of the source bpmnlint', () => {
    const finding = findingFromReport(report, { elementId: 'Task_1' });

    expect(finding).toMatchObject({
      key: 'rule-a:Task_1:Synthetic message',
      source: 'bpmnlint',
      severity: 'warning',
      scope: { type: 'element', elementId: 'Task_1' },
      message: 'Synthetic message'
    });

    expect(() => normalizeFinding(finding)).not.toThrow();
  });

  it('keeps path, entry ids and meta data in a frozen copy of the report', () => {
    const finding = findingFromReport(report, { elementId: 'Task_1' });

    expect(finding.report).toEqual(report);
    expect(finding.report).not.toBe(report);
    expect(finding.report.path).toEqual([ 'extensionElements', 'values', 0 ]);
    expect(finding.report.propertiesPanel.entryIds).toEqual([ 'name', 'id' ]);
    expect(Object.isFrozen(finding.report)).toBe(true);
  });

  it.each([
    [ 'error', 'error' ],
    [ 'rule-error', 'error' ],
    [ 'warn', 'warning' ],
    [ 'info', 'info' ]
  ])('maps the category %s to the severity %s', (category, severity) => {
    expect(findingFromReport({ ...report, category }, { elementId: 'Task_1' }).severity).toBe(severity);
  });

  it('skips a report with an unknown category', () => {
    expect(findingFromReport({ ...report, category: 'off' })).toBeNull();
    expect(findingFromReport({ ...report, category: undefined })).toBeNull();
  });

  it('turns a rule-error into an error of the diagram', () => {
    const finding = findingFromReport({ rule: 'rule-a', message: 'x is not a function', category: 'rule-error' });

    expect(finding).toMatchObject({
      key: 'rule-a::x is not a function',
      severity: 'error',
      scope: { type: 'diagram' },
      message: 'The lint rule "rule-a" failed.',
      detail: 'x is not a function'
    });

    expect(() => normalizeFinding(finding)).not.toThrow();
  });

  it('uses the reported element for the key and the shown element for the scope', () => {
    const finding = findingFromReport({ ...report, id: 'Process_1' }, { elementId: 'Participant_1' });

    expect(finding.key).toBe('rule-a:Process_1:Synthetic message');
    expect(finding.scope).toEqual({ type: 'element', elementId: 'Participant_1' });
    expect(finding.report.id).toBe('Process_1');
  });

  it('translates the message and keeps the key stable', () => {
    const translate = (template, replacements = {}) => {
      const text = template === 'Synthetic message' ? 'Synthetische Meldung' : template;

      return text.replace(/{([^}]+)}/g, (_, key) => replacements[key]);
    };

    const finding = findingFromReport(report, { elementId: 'Task_1', translate });

    expect(finding.message).toBe('Synthetische Meldung');
    expect(finding.key).toBe('rule-a:Task_1:Synthetic message');
    expect(finding.report.message).toBe('Synthetic message');
  });

  it('gives a report without a message a message', () => {
    const finding = findingFromReport({ rule: 'rule-a', id: 'Task_1', message: '', category: 'error' }, { elementId: 'Task_1' });

    expect(finding.message).toBe('The lint rule "rule-a" reported a problem.');
    expect(() => normalizeFinding(finding)).not.toThrow();
  });
});

describe('findingsFromReports', () => {

  it('converts every report and leaves out unknown categories', () => {
    const findings = findingsFromReports([
      { elementId: 'Task_1', report: { rule: 'rule-a', id: 'Task_1', message: 'A1', category: 'error' } },
      { elementId: 'Task_1', report: { rule: 'rule-b', id: 'Task_1', message: 'B1', category: 'off' } },
      { elementId: null, report: { rule: 'rule-c', message: 'C1', category: 'rule-error' } }
    ]);

    expect(findings.map((finding) => finding.key)).toEqual([ 'rule-a:Task_1:A1', 'rule-c::C1' ]);
  });

  it('leaves out reports at the root of an empty canvas', () => {
    const report = { rule: 'rule-a', id: 'Task_1', message: 'A1', category: 'error' };

    expect(findingsFromReports([ { elementId: '__implicitroot_2', report } ])).toEqual([]);
  });
});

describe('lintFailedFinding', () => {

  it('is an error of the diagram with the cause as detail', () => {
    const finding = lintFailedFinding(new Error('unknown rule <sample>'));

    expect(finding).toEqual({
      key: LINT_FAILED_KEY,
      source: 'bpmnlint',
      severity: 'error',
      scope: { type: 'diagram' },
      message: 'The diagram could not be linted.',
      detail: 'unknown rule <sample>'
    });

    expect(() => normalizeFinding(finding)).not.toThrow();
  });
});
