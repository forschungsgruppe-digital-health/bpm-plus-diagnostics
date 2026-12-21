// The pure part of the import source. No editor is loaded here.
import { describe, expect, it } from 'vitest';

import {
  IMPORT_ERROR_KEY,
  IMPORT_SUMMARY_KEY,
  createImportFindings,
  createImportSummary,
  resolveElementId
} from '../../../src/import/index.js';

const PARSE_WARNING = {
  message: 'unparsable content <syn:unknown> detected\n\tline: 6\n\tcolumn: 8\n\tnested error: unknown type <syn:Unknown>',
  error: new Error('unknown type <syn:Unknown>')
};

const process = { $type: 'bpmn:Process', id: 'Process_1' };
const task = { $type: 'bpmn:Task', id: 'Task_1', $parent: process };
const definition = { $type: 'bpmn:TimerEventDefinition', $parent: task };

const REFERENCE_WARNING = {
  message: 'unresolved reference <Flow_Missing>',
  element: task,
  property: 'bpmn:default',
  value: 'Flow_Missing'
};

describe('createImportFindings', () => {

  it('returns no findings for a clean import', () => {
    expect(createImportFindings({ error: null, warnings: [] })).toEqual([]);
    expect(createImportFindings({})).toEqual([]);
    expect(createImportFindings(null)).toEqual([]);
  });

  it('maps a parser warning to a warning with the scope diagram', () => {
    const [ finding ] = createImportFindings({ warnings: [ PARSE_WARNING ] });

    expect(finding).toEqual({
      key: `import:warning::${PARSE_WARNING.message}`,
      source: 'import',
      severity: 'warning',
      scope: { type: 'diagram' },
      message: 'unparsable content <syn:unknown> detected',
      detail: 'line: 6\ncolumn: 8\nnested error: unknown type <syn:Unknown>'
    });
    expect(Object.isFrozen(finding)).toBe(true);
  });

  it('maps a warning with an element to the scope element', () => {
    const [ finding ] = createImportFindings({ warnings: [ REFERENCE_WARNING ] });

    expect(finding.scope).toEqual({ type: 'element', elementId: 'Task_1' });
    expect(finding.severity).toBe('warning');
    expect(finding.message).toBe('unresolved reference <Flow_Missing>');
    expect(finding.detail).toBeUndefined();
  });

  it('reads the element of an importer warning from its context', () => {
    const [ finding ] = createImportFindings({
      warnings: [ { message: 'synthetic importer problem', context: { element: task, error: new Error('x') } } ]
    });

    expect(finding.scope).toEqual({ type: 'element', elementId: 'Task_1' });
  });

  it('takes the nearest ancestor that the editor knows', () => {
    const [ finding ] = createImportFindings(
      { warnings: [ REFERENCE_WARNING ] },
      { isKnownElement: (elementId) => elementId === 'Process_1' }
    );

    expect(finding.scope).toEqual({ type: 'element', elementId: 'Process_1' });
    expect(finding.detail).toBe('element: Task_1');
  });

  it('falls back to the scope diagram if the editor knows no ancestor', () => {
    const [ finding ] = createImportFindings(
      { warnings: [ REFERENCE_WARNING ] },
      { isKnownElement: () => false }
    );

    expect(finding.scope).toEqual({ type: 'diagram' });
    expect(finding.detail).toBe('element: Task_1');
  });

  it('accepts warnings that are plain strings and skips empty slots', () => {
    const findings = createImportFindings({ warnings: [ 'synthetic text warning', null, undefined, {} ] });

    expect(findings.map((finding) => finding.message)).toEqual([
      'synthetic text warning',
      'Unknown import warning'
    ]);
  });

  it('keeps repeated warnings apart', () => {
    const findings = createImportFindings({ warnings: [ REFERENCE_WARNING, { ...REFERENCE_WARNING } ] });

    expect(findings).toHaveLength(2);
    expect(new Set(findings.map((finding) => finding.key)).size).toBe(2);
  });

  it('yields the same keys for the same import', () => {
    const result = { warnings: [ PARSE_WARNING, REFERENCE_WARNING ] };

    expect(createImportFindings(result)).toEqual(createImportFindings(result));
  });

  it('maps a failed import to an error with the scope diagram', () => {
    const error = new Error('unparsable content <bpmn:definitions detected\n\tline: 0\n\tcolumn: 0\n\tnested error: unclosed tag');

    const findings = createImportFindings({ error, warnings: [ REFERENCE_WARNING ] });

    expect(findings[0]).toEqual({
      key: IMPORT_ERROR_KEY,
      source: 'import',
      severity: 'error',
      scope: { type: 'diagram' },
      message: 'Import failed: unparsable content <bpmn:definitions detected',
      detail: 'line: 0\ncolumn: 0\nnested error: unclosed tag'
    });

    // The editor may still show the diagram before. No element is named.
    expect(findings[1].severity).toBe('warning');
    expect(findings[1].scope).toEqual({ type: 'diagram' });
    expect(findings[1].detail).toBe('element: Task_1');
  });

  it('handles an error without a message', () => {
    const [ finding ] = createImportFindings({ error: {}, warnings: undefined });

    expect(finding.message).toBe('Import failed');
    expect(finding.severity).toBe('error');
  });

  it('sends every text through translate', () => {
    const templates = [];

    const translate = (template, replacements = {}) => {
      templates.push(template);

      return `[${template.replace('{message}', replacements.message)}]`;
    };

    const findings = createImportFindings(
      { error: new Error('synthetic failure'), warnings: [ REFERENCE_WARNING, {} ] },
      { translate }
    );

    expect(findings.map((finding) => finding.message)).toEqual([
      '[Import failed: [synthetic failure]]',
      '[unresolved reference <Flow_Missing>]',
      '[Unknown import warning]'
    ]);
    expect(templates).toContain('Import failed: {message}');
  });

  it('falls back to the English text if translate returns no text', () => {
    for (const translate of [ () => '', () => '  ', () => undefined, () => 42 ]) {
      const findings = createImportFindings(
        { error: new Error('broken'), warnings: [ { message: 'unresolved reference <Flow_Missing>' }, {} ] },
        { translate }
      );

      expect(findings.map((finding) => finding.message)).toEqual([
        'Import failed: broken',
        'unresolved reference <Flow_Missing>',
        'Unknown import warning'
      ]);

      const summary = createImportSummary({ warnings: [ { message: 'first' }, { message: 'second' } ] }, { translate });

      expect(summary.message).toBe('Import finished with 2 warnings');
      expect(summary.firstWarning).toBe('first');
    }
  });
});

describe('createImportSummary', () => {

  it('carries the number of warnings and the first warning', () => {
    const summary = createImportSummary({ error: null, warnings: [ PARSE_WARNING, REFERENCE_WARNING ] });

    expect(summary).toMatchObject({
      key: IMPORT_SUMMARY_KEY,
      source: 'import',
      severity: 'warning',
      message: 'Import finished with 2 warnings',
      detail: 'unparsable content <syn:unknown> detected',
      failed: false,
      warningCount: 2,
      firstWarning: 'unparsable content <syn:unknown> detected',
      error: null
    });
    expect(summary.findings).toHaveLength(2);
    expect(Object.isFrozen(summary)).toBe(true);
    expect(Object.isFrozen(summary.findings)).toBe(true);
  });

  it('uses the singular for one warning', () => {
    const summary = createImportSummary({ warnings: [ REFERENCE_WARNING ] });

    expect(summary.message).toBe('Import finished with 1 warning');
    expect(summary.warningCount).toBe(1);
  });

  it('describes a clean import', () => {
    const summary = createImportSummary({ error: null, warnings: [] });

    expect(summary).toEqual({
      key: IMPORT_SUMMARY_KEY,
      source: 'import',
      severity: 'info',
      message: 'Import finished without warnings',
      failed: false,
      warningCount: 0,
      firstWarning: null,
      error: null,
      findings: []
    });
  });

  it('describes a failed import', () => {
    const summary = createImportSummary({
      error: new Error('synthetic failure\n\tline: 1'),
      warnings: [ REFERENCE_WARNING ]
    });

    expect(summary).toMatchObject({
      severity: 'error',
      message: 'Import failed',
      detail: 'synthetic failure',
      failed: true,
      warningCount: 1,
      firstWarning: 'unresolved reference <Flow_Missing>',
      error: 'synthetic failure'
    });
    expect(summary.findings.map((finding) => finding.severity)).toEqual([ 'error', 'warning' ]);
  });

  it('reuses given findings', () => {
    const result = { warnings: [ REFERENCE_WARNING ] };
    const findings = createImportFindings(result);

    expect(createImportSummary(result, { findings }).findings[0]).toBe(findings[0]);
  });

  it('translates the summary with the count as a replacement', () => {
    const calls = [];

    const translate = (template, replacements) => {
      calls.push([ template, replacements ]);

      return template;
    };

    createImportSummary({ warnings: [ REFERENCE_WARNING, PARSE_WARNING ] }, { translate, findings: [] });

    expect(calls).toContainEqual([ 'Import finished with {count} warnings', { count: '2' } ]);
  });
});

describe('resolveElementId', () => {

  it('takes the ID of the element', () => {
    expect(resolveElementId(task)).toBe('Task_1');
  });

  it('walks up to the first element with an ID', () => {
    expect(resolveElementId(definition)).toBe('Task_1');
  });

  it('returns null without an element or without an ID', () => {
    expect(resolveElementId(null)).toBeNull();
    expect(resolveElementId('Task_1')).toBeNull();
    expect(resolveElementId({ $type: 'bpmn:Task' })).toBeNull();
  });

  it('survives a cycle of parents', () => {
    const a = { $type: 'x:A' };
    const b = { $type: 'x:B', $parent: a };

    a.$parent = b;

    expect(resolveElementId(a)).toBeNull();
  });
});
