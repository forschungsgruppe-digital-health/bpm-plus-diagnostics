// @vitest-environment node
//
// Severity helpers of the finding contract (ADR-0002, section 4).
import { describe, expect, it } from 'vitest';

import {
  SEVERITIES,
  compareSeverity,
  countBySeverity,
  isSeverity,
  maxSeverity,
  severityFromLintCategory
} from '../../../src/core/index.js';

describe('severities', () => {

  it('lists the three severities, most severe first', () => {
    expect(SEVERITIES).toEqual([ 'error', 'warning', 'info' ]);
    expect(Object.isFrozen(SEVERITIES)).toBe(true);
  });

  it.each([ 'error', 'warning', 'info' ])('knows "%s"', (severity) => {
    expect(isSeverity(severity)).toBe(true);
  });

  it.each([
    'warn', 'rule-error', 'success', 'ERROR', '', 'constructor', 'toString', '__proto__',
    undefined, null, 0, {}, []
  ])('does not know %o', (value) => {
    expect(isSeverity(value)).toBe(false);
  });
});

describe('compareSeverity', () => {

  it('orders error over warning over info', () => {
    expect(compareSeverity('error', 'warning')).toBeLessThan(0);
    expect(compareSeverity('warning', 'info')).toBeLessThan(0);
    expect(compareSeverity('error', 'info')).toBeLessThan(0);
    expect(compareSeverity('info', 'error')).toBeGreaterThan(0);
    expect(compareSeverity('warning', 'warning')).toBe(0);
  });

  it('sorts a list, most severe first', () => {
    const sorted = [ 'info', 'error', 'warning', 'info', 'error' ].sort(compareSeverity);

    expect(sorted).toEqual([ 'error', 'error', 'warning', 'info', 'info' ]);
  });

  it('rejects an unknown severity', () => {
    expect(() => compareSeverity('warn', 'error')).toThrow(TypeError);
    expect(() => compareSeverity('error', undefined)).toThrow(/Unknown severity undefined/);
    expect(() => compareSeverity('constructor', 'error')).toThrow(/Unknown severity "constructor"/);
  });
});

describe('maxSeverity', () => {

  it.each([
    [ [ 'info', 'warning', 'error' ], 'error' ],
    [ [ 'info', 'warning', 'info' ], 'warning' ],
    [ [ 'info' ], 'info' ],
    [ [ 'error', 'error' ], 'error' ]
  ])('of %j is %s', (severities, expected) => {
    expect(maxSeverity(severities)).toBe(expected);
  });

  it('is null without severities', () => {
    expect(maxSeverity([])).toBeNull();
  });

  it('accepts any iterable', () => {
    expect(maxSeverity(new Set([ 'info', 'warning' ]))).toBe('warning');
  });

  it('rejects an unknown severity', () => {
    expect(() => maxSeverity([ 'warn' ])).toThrow(/Unknown severity "warn"/);
    expect(() => maxSeverity([ 'error', 'fatal' ])).toThrow(/Unknown severity "fatal"/);
  });
});

describe('severityFromLintCategory', () => {

  it.each([
    [ 'error', 'error' ],
    [ 'rule-error', 'error' ],
    [ 'warn', 'warning' ],
    [ 'info', 'info' ]
  ])('maps "%s" to "%s"', (category, severity) => {
    expect(severityFromLintCategory(category)).toBe(severity);
  });

  it.each([
    'off', 'warning', 'ERROR', '', 'constructor', undefined, null, 2, {}
  ])('returns null for %o', (category) => {
    expect(severityFromLintCategory(category)).toBeNull();
  });
});

describe('countBySeverity', () => {

  it('counts per severity', () => {
    const findings = [ 'error', 'info', 'error', 'warning', 'error' ].map((severity) => ({ severity }));

    expect(countBySeverity(findings)).toEqual({ error: 3, warning: 1, info: 1 });
  });

  it('returns zeros without findings', () => {
    expect(countBySeverity([])).toEqual({ error: 0, warning: 0, info: 0 });
  });

  it('returns a fresh object on every call', () => {
    expect(countBySeverity([])).not.toBe(countBySeverity([]));
  });

  it('rejects a finding with an unknown severity', () => {
    expect(() => countBySeverity([ { severity: 'warn' } ])).toThrow(/Unknown severity "warn"/);
  });
});
