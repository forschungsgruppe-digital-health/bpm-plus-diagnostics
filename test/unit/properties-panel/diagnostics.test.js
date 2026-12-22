// Conversion between findings and panel diagnostics.
import { describe, expect, it } from 'vitest';

import {
  pickMostSevere,
  toDiagnostic,
  toErrorsMap
} from '../../../src/properties-panel/index.js';

import { readPanelPayload, sameDiagnostic } from '../../../src/properties-panel/diagnostics.js';

function finding(extra = {}) {
  return {
    key: 'synthetic',
    source: 'sample',
    severity: 'error',
    scope: { type: 'element', elementId: 'Task_1' },
    message: 'Synthetic finding.',
    ...extra
  };
}

describe('toDiagnostic', () => {

  it.each([ 'error', 'warning', 'info' ])('keeps the severity %s', (severity) => {
    expect(toDiagnostic(finding({ severity }))).toEqual({ severity, message: 'Synthetic finding.' });
  });

  it('turns the action of the finding into the action of the diagnostic', () => {
    const onClick = () => {};

    const diagnostic = toDiagnostic(finding({ action: { label: 'Check again', onClick } }));

    expect(diagnostic.action).toEqual({ label: 'Check again', onClick });
  });

  it('carries only what the panel knows', () => {
    const diagnostic = toDiagnostic(finding({ detail: 'HTTP 503', checkedAt: 1, report: {} }));

    expect(Object.keys(diagnostic)).toEqual([ 'severity', 'message' ]);
  });

  it('returns a foreign diagnostic unchanged', () => {
    const diagnostic = {
      severity: 'warning',
      message: 'Foreign.',
      action: { label: 'Fix', ariaLabel: 'Fix the name', onClick() {} }
    };

    const taken = finding({ source: 'external', panelEvent: 'propertiesPanel.setDiagnostics', diagnostic });

    expect(toDiagnostic(taken)).toBe(diagnostic);
  });
});

describe('pickMostSevere', () => {

  it('picks the most severe finding', () => {
    const findings = [
      finding({ key: 'a', severity: 'info' }),
      finding({ key: 'b', severity: 'error' }),
      finding({ key: 'c', severity: 'warning' })
    ];

    expect(pickMostSevere(findings).key).toBe('b');
  });

  it('picks the first one among equals', () => {
    const findings = [
      finding({ key: 'a', severity: 'warning' }),
      finding({ key: 'b', severity: 'warning' })
    ];

    expect(pickMostSevere(findings).key).toBe('a');
  });

  it('returns null for no finding', () => {
    expect(pickMostSevere([])).toBeNull();
  });
});

describe('toErrorsMap', () => {

  it('keeps the messages of errors only', () => {
    expect(toErrorsMap({
      id: { severity: 'error', message: 'Broken.' },
      name: { severity: 'warning', message: 'Odd.' },
      documentation: { severity: 'info', message: 'Note.' },
      empty: { severity: 'error', message: '' }
    })).toEqual({ id: 'Broken.' });
  });
});

describe('readPanelPayload', () => {

  it('reads a setErrors map as errors', () => {
    expect(readPanelPayload('propertiesPanel.setErrors', {
      id: 'Broken.',
      name: { message: 'Also broken.', severity: 'warning' },
      gone: undefined,
      empty: ''
    })).toEqual([
      { entryId: 'id', diagnostic: { severity: 'error', message: 'Broken.' } },
      { entryId: 'name', diagnostic: { severity: 'error', message: 'Also broken.' } }
    ]);
  });

  it('reads a setDiagnostics map like the panel does', () => {
    const action = { label: 'Fix', onClick() {} };

    expect(readPanelPayload('propertiesPanel.setDiagnostics', {
      id: 'Broken.',
      name: [ { severity: 'warning', message: 'Odd.', action }, null, { severity: 'unknown', message: 'Typo.' } ],
      documentation: { severity: 'info' }
    })).toEqual([
      { entryId: 'id', diagnostic: { severity: 'error', message: 'Broken.' } },
      { entryId: 'name', diagnostic: { severity: 'warning', message: 'Odd.', action } },
      { entryId: 'name', diagnostic: { severity: 'error', message: 'Typo.' } },
      { entryId: 'documentation', diagnostic: { severity: 'info', message: '' } }
    ]);
  });

  // Any extension can fire the events. One bad value must not hide the others.
  it.each([ 'propertiesPanel.setErrors', 'propertiesPanel.setDiagnostics' ])('skips what is no message in %s', (eventName) => {
    expect(readPanelPayload(eventName, {
      '': 'No entry.',
      flag: true,
      count: 42,
      name: [ 7, 'Broken.' ]
    })).toEqual([ { entryId: 'name', diagnostic: { severity: 'error', message: 'Broken.' } } ]);
  });

  it('reads nothing from a missing map', () => {
    expect(readPanelPayload('propertiesPanel.setErrors', undefined)).toEqual([]);
    expect(readPanelPayload('propertiesPanel.setDiagnostics', null)).toEqual([]);
  });
});

describe('sameDiagnostic', () => {

  it('compares severity, message and action', () => {
    const onClick = () => {};

    const a = { severity: 'warning', message: 'Odd.', action: { label: 'Fix', onClick } };

    expect(sameDiagnostic(a, { severity: 'warning', message: 'Odd.', action: { label: 'Fix', onClick } })).toBe(true);
    expect(sameDiagnostic(a, { severity: 'warning', message: 'Odd.' })).toBe(false);
    expect(sameDiagnostic(a, { ...a, severity: 'error' })).toBe(false);
    expect(sameDiagnostic(a, { ...a, action: { label: 'Fix', onClick() {} } })).toBe(false);
  });
});
