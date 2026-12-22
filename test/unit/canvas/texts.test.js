// The texts of the canvas markers.
import { describe, expect, it, vi } from 'vitest';

import {
  COUNT_TEMPLATES,
  SEVERITY_NAMES,
  describeCounts,
  fallbackTranslate,
  safeTranslate,
  severityName
} from '../../../src/canvas/index.js';

const findings = (...severities) => severities.map((severity) => ({ severity }));

describe('describeCounts', () => {

  it('matches the example of the issue', () => {
    expect(describeCounts(findings('warning', 'error', 'error'))).toBe('2 errors, 1 warning');
  });

  it('uses the singular for one finding', () => {
    expect(describeCounts(findings('error'))).toBe('1 error');
    expect(describeCounts(findings('warning'))).toBe('1 warning');
    expect(describeCounts(findings('info'))).toBe('1 info');
  });

  it('orders by severity and leaves out empty severities', () => {
    expect(describeCounts(findings('info', 'info', 'error'))).toBe('1 error, 2 infos');
    expect(describeCounts(findings('info', 'warning', 'warning'))).toBe('2 warnings, 1 info');
  });

  it('is empty without findings', () => {
    expect(describeCounts([])).toBe('');
  });

  it('passes every text through translate', () => {
    const translate = vi.fn((template, replacements) => {
      const german = {
        '{count} errors': '{count} Fehler',
        '{count} warning': '{count} Warnung'
      };

      return fallbackTranslate(german[template] || template, replacements);
    });

    expect(describeCounts(findings('error', 'error', 'warning'), translate)).toBe('2 Fehler, 1 Warnung');
    expect(translate.mock.calls).toEqual([
      [ '{count} errors', { count: '2' } ],
      [ '{count} warning', { count: '1' } ]
    ]);
  });

  it('has a singular and a plural template per severity', () => {
    expect(Object.keys(COUNT_TEMPLATES)).toEqual([ 'error', 'warning', 'info' ]);

    for (const templates of Object.values(COUNT_TEMPLATES)) {
      expect(templates).toHaveLength(2);
      expect(templates.every((template) => template.includes('{count}'))).toBe(true);
    }
  });
});

describe('severityName', () => {

  it('names every severity', () => {
    expect(severityName('error')).toBe('Error');
    expect(severityName('warning')).toBe('Warning');
    expect(severityName('info')).toBe('Info');
    expect(Object.keys(SEVERITY_NAMES)).toEqual([ 'error', 'warning', 'info' ]);
  });

  it('passes the name through translate', () => {
    expect(severityName('warning', () => 'Warnung')).toBe('Warnung');
  });
});

describe('fallbackTranslate', () => {

  it('replaces placeholders like diagram-js does', () => {
    expect(fallbackTranslate('{a} and {b}', { a: 1, b: 'two' })).toBe('1 and two');
  });

  it('keeps an unknown placeholder', () => {
    expect(fallbackTranslate('{a} and {b}', { a: 1 })).toBe('1 and {b}');
    expect(fallbackTranslate('{constructor}')).toBe('{constructor}');
  });
});

describe('safeTranslate', () => {

  it('falls back when the editor has no translate service', () => {
    for (const missing of [ undefined, null, false, {} ]) {
      expect(safeTranslate(missing)('{count} errors', { count: 3 })).toBe('3 errors');
    }
  });

  it('uses the given service', () => {
    const translate = safeTranslate((template) => template.toUpperCase());

    expect(translate('Error')).toBe('ERROR');
  });

  it('falls back when the service throws or returns no string', () => {
    const throwing = safeTranslate(() => {
      throw new Error('synthetic failure');
    });

    expect(throwing('{count} errors', { count: 2 })).toBe('2 errors');
    expect(safeTranslate(() => undefined)('Error')).toBe('Error');
  });
});
