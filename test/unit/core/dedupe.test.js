// @vitest-environment node
//
// De-duplication of findings (ADR-0002, section 5).
import { describe, expect, it } from 'vitest';

import { dedupeFindings, preferFinding } from '../../../src/core/index.js';

// Synthetic sample data.
function finding(overrides = {}) {
  return {
    key: 'network:tx.example.org',
    source: 'source-a',
    severity: 'warning',
    scope: { type: 'application' },
    message: 'The sample server is not reachable.',
    ...overrides
  };
}

// Every order of the given items.
function permutations(items) {
  if (items.length < 2) {
    return [ items ];
  }

  return items.flatMap((item, index) => {
    const rest = [ ...items.slice(0, index), ...items.slice(index + 1) ];

    return permutations(rest).map((permutation) => [ item, ...permutation ]);
  });
}

describe('preferFinding', () => {

  it('prefers the more severe finding', () => {
    const error = finding({ severity: 'error' });
    const warning = finding({ severity: 'warning', checkedAt: 99 });
    const info = finding({ severity: 'info', checkedAt: 999 });

    expect(preferFinding(error, warning)).toBe(error);
    expect(preferFinding(warning, error)).toBe(error);
    expect(preferFinding(info, warning)).toBe(warning);
    expect(preferFinding(info, error)).toBe(error);
  });

  it('prefers the more recent checkedAt on equal severity', () => {
    const older = finding({ checkedAt: 100 });
    const newer = finding({ checkedAt: 200 });

    expect(preferFinding(older, newer)).toBe(newer);
    expect(preferFinding(newer, older)).toBe(newer);
  });

  it('prefers a finding with checkedAt over one without', () => {
    const unchecked = finding();
    const checked = finding({ checkedAt: 0 });

    expect(preferFinding(unchecked, checked)).toBe(checked);
    expect(preferFinding(checked, unchecked)).toBe(checked);
  });

  it('prefers the source that sorts first on a full tie', () => {
    const a = finding({ source: 'source-a', checkedAt: 100 });
    const b = finding({ source: 'source-b', checkedAt: 100 });

    expect(preferFinding(a, b)).toBe(a);
    expect(preferFinding(b, a)).toBe(a);
  });

  it('prefers the first one if nothing differs', () => {
    const first = finding();
    const second = finding();

    expect(preferFinding(first, second)).toBe(first);
    expect(preferFinding(second, first)).toBe(second);
  });

  it('rejects an unknown severity', () => {
    expect(() => preferFinding(finding({ severity: 'warn' }), finding())).toThrow(TypeError);
  });
});

describe('dedupeFindings', () => {

  it('returns an empty list for no findings', () => {
    expect(dedupeFindings([])).toEqual([]);
  });

  it('keeps findings with different keys', () => {
    const findings = [ finding({ key: 'a' }), finding({ key: 'b' }), finding({ key: 'c' }) ];

    expect(dedupeFindings(findings)).toEqual(findings);
  });

  it('keeps one finding per key, the most severe one', () => {
    const warning = finding({ source: 'source-a', severity: 'warning' });
    const error = finding({ source: 'source-b', severity: 'error' });
    const info = finding({ source: 'source-c', severity: 'info' });

    expect(dedupeFindings([ warning, error, info ])).toEqual([ error ]);
  });

  it('breaks a tie on severity by the most recent checkedAt', () => {
    const older = finding({ source: 'source-a', checkedAt: 100 });
    const newer = finding({ source: 'source-b', checkedAt: 200 });
    const unchecked = finding({ source: 'source-c' });

    expect(dedupeFindings([ unchecked, older, newer ])).toEqual([ newer ]);
  });

  it('puts severity before checkedAt', () => {
    const oldError = finding({ severity: 'error', checkedAt: 1 });
    const newWarning = finding({ severity: 'warning', checkedAt: 1000 });

    expect(dedupeFindings([ newWarning, oldError ])).toEqual([ oldError ]);
  });

  it('keeps the order in which the keys first occur', () => {
    const result = dedupeFindings([
      finding({ key: 'b', severity: 'info' }),
      finding({ key: 'a', severity: 'info' }),
      finding({ key: 'b', severity: 'error' }),
      finding({ key: 'c', severity: 'warning' }),
      finding({ key: 'a', severity: 'warning' })
    ]);

    expect(result.map(({ key, severity }) => `${key}:${severity}`))
      .toEqual([ 'b:error', 'a:warning', 'c:warning' ]);
  });

  it('returns the same objects and leaves the input alone', () => {
    const first = Object.freeze(finding({ severity: 'info' }));
    const second = Object.freeze(finding({ severity: 'error' }));
    const input = Object.freeze([ first, second ]);

    const result = dedupeFindings(input);

    expect(result).not.toBe(input);
    expect(result[0]).toBe(second);
    expect(input).toEqual([ first, second ]);
  });

  it('accepts any iterable', () => {
    const findings = new Set([ finding({ severity: 'info' }), finding({ severity: 'error' }) ]);

    expect(dedupeFindings(findings)).toHaveLength(1);
  });

  it('is deterministic: the same input gives the same output', () => {
    const findings = [
      finding({ key: 'a', severity: 'info', checkedAt: 3 }),
      finding({ key: 'b', severity: 'error' }),
      finding({ key: 'a', severity: 'info', checkedAt: 7 }),
      finding({ key: 'b', severity: 'warning', checkedAt: 9 })
    ];

    const first = dedupeFindings(findings);

    for (let run = 0; run < 5; run++) {
      const again = dedupeFindings(findings);

      expect(again).toEqual(first);
      again.forEach((item, index) => expect(item).toBe(first[index]));
    }
  });

  it('is deterministic: the winner does not depend on the input order', () => {

    // Each finding differs from the others in severity, checkedAt or source.
    const candidates = [
      finding({ source: 'source-c', severity: 'error', checkedAt: 100 }),
      finding({ source: 'source-a', severity: 'error', checkedAt: 200 }),
      finding({ source: 'source-b', severity: 'error', checkedAt: 200 }),
      finding({ source: 'source-d', severity: 'warning', checkedAt: 900 }),
      finding({ source: 'source-e', severity: 'error' })
    ];

    for (const order of permutations(candidates)) {
      const result = dedupeFindings(order);

      expect(result).toHaveLength(1);
      expect(result[0]).toBe(candidates[1]);
    }
  });

  it('is idempotent', () => {
    const once = dedupeFindings([
      finding({ key: 'a', severity: 'info' }),
      finding({ key: 'a', severity: 'error' }),
      finding({ key: 'b' })
    ]);

    expect(dedupeFindings(once)).toEqual(once);
  });

  describe('option "keyOf"', () => {

    const keyOf = ({ source, key }) => `${source}\n${key}`;

    it('keeps the same key of different sources apart', () => {
      const a = finding({ source: 'source-a', severity: 'info' });
      const b = finding({ source: 'source-b', severity: 'error' });

      expect(dedupeFindings([ a, b ], { keyOf })).toEqual([ a, b ]);
    });

    it('still merges inside one source', () => {
      const info = finding({ source: 'source-a', severity: 'info' });
      const error = finding({ source: 'source-a', severity: 'error' });
      const other = finding({ source: 'source-b', severity: 'info' });

      expect(dedupeFindings([ info, other, error ], { keyOf })).toEqual([ error, other ]);
    });
  });
});
