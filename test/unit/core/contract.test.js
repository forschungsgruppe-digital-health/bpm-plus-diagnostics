// @vitest-environment node
//
// Validation and normalisation of findings (ADR-0002, sections 1 and 2).
import { describe, expect, it } from 'vitest';

import {
  InvalidFindingError,
  SCOPE_TYPES,
  isScopeType,
  normalizeFinding
} from '../../../src/core/index.js';

// Synthetic sample data.
function finding(overrides = {}) {
  return {
    key: 'network:tx.example.org',
    source: 'sample-source',
    severity: 'warning',
    scope: { type: 'application' },
    message: 'The sample server is not reachable.',
    ...overrides
  };
}

describe('scope types', () => {

  it('lists the four scope types', () => {
    expect(SCOPE_TYPES).toEqual([ 'entry', 'element', 'diagram', 'application' ]);
    expect(Object.isFrozen(SCOPE_TYPES)).toBe(true);
  });

  it('tells known from unknown types', () => {
    for (const type of SCOPE_TYPES) {
      expect(isScopeType(type)).toBe(true);
    }

    for (const type of [ 'group', 'Element', '', 'constructor', undefined, null, 1 ]) {
      expect(isScopeType(type)).toBe(false);
    }
  });
});

describe('normalizeFinding', () => {

  describe('valid findings', () => {

    it('accepts a minimal finding', () => {
      expect(normalizeFinding(finding())).toEqual(finding());
    });

    it.each([
      [ { type: 'entry', elementId: 'Task_1', entryId: 'name' } ],
      [ { type: 'element', elementId: 'Task_1' } ],
      [ { type: 'diagram' } ],
      [ { type: 'application' } ]
    ])('accepts the scope %j', (scope) => {
      expect(normalizeFinding(finding({ scope })).scope).toEqual(scope);
    });

    it.each([ 'error', 'warning', 'info' ])('accepts the severity "%s"', (severity) => {
      expect(normalizeFinding(finding({ severity })).severity).toBe(severity);
    });

    it('accepts all optional fields', () => {
      const onClick = () => {};

      const normalized = normalizeFinding(finding({
        detail: 'tx.example.org, HTTP 503',
        action: { label: 'Retry', onClick },
        checkedAt: 1798761600000
      }));

      expect(normalized.detail).toBe('tx.example.org, HTTP 503');
      expect(normalized.action).toEqual({ label: 'Retry', onClick });
      expect(normalized.action.onClick).toBe(onClick);
      expect(normalized.checkedAt).toBe(1798761600000);
    });

    it('accepts an empty detail and a checkedAt of 0', () => {
      const normalized = normalizeFinding(finding({ detail: '', checkedAt: 0 }));

      expect(normalized.detail).toBe('');
      expect(normalized.checkedAt).toBe(0);
    });
  });

  describe('normalisation', () => {

    it('returns a frozen copy and leaves the input alone', () => {
      const input = finding({ scope: { type: 'element', elementId: 'Task_1' } });
      const snapshot = structuredClone(input);

      const normalized = normalizeFinding(input);

      expect(normalized).not.toBe(input);
      expect(normalized.scope).not.toBe(input.scope);
      expect(input).toEqual(snapshot);
      expect(Object.isFrozen(input)).toBe(false);

      expect(Object.isFrozen(normalized)).toBe(true);
      expect(Object.isFrozen(normalized.scope)).toBe(true);
    });

    it('freezes a copy of the action', () => {
      const action = { label: 'Retry', onClick() {}, extra: true };

      const normalized = normalizeFinding(finding({ action }));

      expect(normalized.action).not.toBe(action);
      expect(normalized.action).toEqual({ label: 'Retry', onClick: action.onClick });
      expect(Object.isFrozen(normalized.action)).toBe(true);
      expect(Object.isFrozen(action)).toBe(false);
    });

    it('drops optional fields that are undefined', () => {
      const normalized = normalizeFinding(finding({
        detail: undefined,
        action: undefined,
        checkedAt: undefined
      }));

      expect(Object.keys(normalized).sort()).toEqual([ 'key', 'message', 'scope', 'severity', 'source' ]);
    });

    it('reduces the scope to the fields of its type', () => {
      const normalized = normalizeFinding(finding({
        scope: { type: 'element', elementId: 'Task_1', entryId: 'name', other: 1 }
      }));

      expect(normalized.scope).toEqual({ type: 'element', elementId: 'Task_1' });

      expect(normalizeFinding(finding({
        scope: { type: 'diagram', elementId: 'Task_1' }
      })).scope).toEqual({ type: 'diagram' });
    });

    it('copies properties outside the contract as they are', () => {
      const data = { rule: 'label-required', path: [ 'name' ] };

      const normalized = normalizeFinding(finding({ sampleData: data }));

      expect(normalized.sampleData).toBe(data);
    });

    it('keeps contract fields that the finding inherits or computes', () => {
      class SampleFinding {
        constructor() {
          this.source = 'sample-source';
          this.scope = { type: 'diagram' };
        }

        get key() {
          return 'sample:computed';
        }

        get severity() {
          return 'error';
        }

        get message() {
          return 'A computed sample message.';
        }

        get detail() {
          return 'sample detail';
        }

        get checkedAt() {
          return 1000;
        }

        get action() {
          return { label: 'Retry', onClick() {} };
        }
      }

      const normalized = normalizeFinding(new SampleFinding());

      expect(Object.keys(normalized).sort()).toEqual(
        [ 'action', 'checkedAt', 'detail', 'key', 'message', 'scope', 'severity', 'source' ]
      );
      expect(normalized).toMatchObject({
        key: 'sample:computed',
        source: 'sample-source',
        severity: 'error',
        scope: { type: 'diagram' },
        message: 'A computed sample message.',
        detail: 'sample detail',
        checkedAt: 1000
      });
      expect(normalized.action.label).toBe('Retry');

      // The result passes a second run unchanged.
      expect(normalizeFinding(normalized)).toEqual(normalized);
    });

    it('treats null options as no options', () => {
      expect(normalizeFinding(finding(), null)).toEqual(finding());
    });

    it('is idempotent', () => {
      const once = normalizeFinding(finding({
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
        action: { label: 'Retry', onClick() {} },
        checkedAt: 5
      }));

      expect(normalizeFinding(once)).toEqual(once);
    });
  });

  describe('option "source"', () => {

    it('fills in a missing source', () => {
      const { source, ...withoutSource } = finding();

      expect(source).toBe('sample-source');
      expect(normalizeFinding(withoutSource, { source: 'import' }).source).toBe('import');
    });

    it('accepts the same source', () => {
      expect(normalizeFinding(finding(), { source: 'sample-source' }).source).toBe('sample-source');
    });

    it('rejects a different source', () => {
      expect(() => normalizeFinding(finding(), { source: 'import' }))
        .toThrow(/"source" is "sample-source", but the finding was reported by "import"/);
    });
  });

  describe('invalid findings', () => {

    function expectRejected(value, pattern) {
      let error;

      try {
        normalizeFinding(value);
      } catch (caught) {
        error = caught;
      }

      expect(error).toBeInstanceOf(InvalidFindingError);
      expect(error).toBeInstanceOf(TypeError);
      expect(error.name).toBe('InvalidFindingError');
      expect(error.finding).toBe(value);
      expect(error.message).toMatch(pattern);
      expect(error.message).toContain(error.reason);
    }

    it.each([
      [ 'undefined', undefined ],
      [ 'null', null ],
      [ 'a string', 'finding' ],
      [ 'an array', [ finding() ] ]
    ])('rejects %s', (_, value) => {
      expectRejected(value, /Expected an object/);
    });

    it('names the key and the source in the error', () => {
      expectRejected(
        finding({ severity: 'fatal' }),
        /^Invalid finding "network:tx\.example\.org" from source "sample-source": /
      );
    });

    it.each([
      'warn', 'rule-error', 'success', 'ERROR', '', 'constructor', undefined, null, 2
    ])('rejects the unknown severity %o', (severity) => {
      expectRejected(
        finding({ severity }),
        /Unknown severity .*Expected one of: error, warning, info\./
      );
    });

    it.each([
      'group', 'Element', '', 'constructor', undefined, null, 1
    ])('rejects the unknown scope type %o', (type) => {
      expectRejected(
        finding({ scope: { type, elementId: 'Task_1', entryId: 'name' } }),
        /Unknown scope type .*Expected one of: entry, element, diagram, application\./
      );
    });

    it.each([
      [ 'missing', undefined ],
      [ 'null', null ],
      [ 'a string', 'diagram' ],
      [ 'an array', [ 'diagram' ] ]
    ])('rejects a scope that is %s', (_, scope) => {
      expectRejected(finding({ scope }), /"scope" must be an object/);
    });

    it('rejects an element scope without an element id', () => {
      expectRejected(
        finding({ scope: { type: 'element' } }),
        /"scope\.elementId" must be a non-empty string for the scope type "element"/
      );
      expectRejected(finding({ scope: { type: 'element', elementId: '' } }), /"scope\.elementId"/);
      expectRejected(finding({ scope: { type: 'element', elementId: 7 } }), /"scope\.elementId"/);
    });

    it('rejects an entry scope without an element id or an entry id', () => {
      expectRejected(finding({ scope: { type: 'entry', entryId: 'name' } }), /"scope\.elementId"/);
      expectRejected(
        finding({ scope: { type: 'entry', elementId: 'Task_1' } }),
        /"scope\.entryId" must be a non-empty string for the scope type "entry"/
      );
    });

    it('rejects more than one action', () => {
      const action = { label: 'Retry', onClick() {} };

      expectRejected(
        finding({ action: [ action, { ...action, label: 'Details' } ] }),
        /at most one action, got 2/
      );
      expectRejected(finding({ actions: [ action, action ] }), /at most one action/);
      expectRejected(finding({ action, actions: [ action ] }), /at most one action/);
    });

    it('rejects an action list, even with one item', () => {
      const action = { label: 'Retry', onClick() {} };

      expectRejected(finding({ action: [ action ] }), /not an array/);
      expectRejected(finding({ action: [] }), /not an array/);
      expectRejected(finding({ actions: [] }), /at most one action/);
    });

    it('rejects a malformed action', () => {
      expectRejected(finding({ action: null }), /"action" must be an object/);
      expectRejected(finding({ action: 'Retry' }), /"action" must be an object/);
      expectRejected(finding({ action: { onClick() {} } }), /"action\.label" must be a non-empty string/);
      expectRejected(finding({ action: { label: '', onClick() {} } }), /"action\.label"/);
      expectRejected(finding({ action: { label: 'Retry' } }), /"action\.onClick" must be a function/);
      expectRejected(
        finding({ action: { label: 'Retry', onClick: 'retry()' } }),
        /"action\.onClick" must be a function, got "retry\(\)"/
      );
    });

    it.each([ 'key', 'source', 'message' ])('rejects a missing or empty "%s"', (field) => {
      const pattern = new RegExp(`"${field}" must be a non-empty string`);

      expectRejected(finding({ [field]: undefined }), pattern);
      expectRejected(finding({ [field]: '' }), pattern);
      expectRejected(finding({ [field]: 42 }), pattern);
    });

    it('rejects a detail that is not a string', () => {
      expectRejected(finding({ detail: 503 }), /"detail" must be a string, got 503/);
      expectRejected(finding({ detail: null }), /"detail" must be a string, got null/);
    });

    it('rejects a checkedAt that is not a finite number', () => {
      for (const checkedAt of [ '2026-12-21', NaN, Infinity, null, new Date(0) ]) {
        expectRejected(finding({ checkedAt }), /"checkedAt" must be a finite number/);
      }
    });
  });
});
