// The mirror rules of the panel adapter (issue #15, sketch number 7).
import { runInNewContext } from 'node:vm';

import { describe, expect, it, vi } from 'vitest';

import {
  MIRROR_SEVERITY,
  collectMirroredHints,
  normalizeMirrorRules,
  resolveMirrorEntryIds,
  toMirroredHint
} from '../../../src/properties-panel/mirror.js';

function applicationFinding(extra = {}) {
  return {
    key: 'network:terminology.example.test',
    source: 'synthetic-terminology',
    severity: 'warning',
    scope: { type: 'application' },
    message: 'Synthetic server is not reachable.',
    ...extra
  };
}

describe('normalizeMirrorRules', () => {

  it('returns no rule without the option', () => {
    expect(normalizeMirrorRules(undefined)).toEqual([]);
    expect(normalizeMirrorRules(null)).toEqual([]);
    expect(normalizeMirrorRules([])).toEqual([]);
  });

  it('accepts one rule and a list of rules', () => {
    expect(normalizeMirrorRules({ source: 'a', entryIds: 'name' })).toEqual([
      { sources: [ 'a' ], key: null, entryIds: 'name' }
    ]);

    expect(normalizeMirrorRules([
      { source: [ 'a', 'b' ], entryIds: [ 'name', 'id' ] },
      { key: 'k', entryIds: 'id' }
    ])).toEqual([
      { sources: [ 'a', 'b' ], key: null, entryIds: [ 'name', 'id' ] },
      { sources: null, key: 'k', entryIds: 'id' }
    ]);
  });

  it('drops the flags of a pattern that keep a position', () => {
    const [ rule ] = normalizeMirrorRules({ key: /^network:/gi, entryIds: 'name' });

    expect(rule.key.flags).toBe('i');
    expect(rule.key.source).toBe('^network:');
  });

  it('accepts a pattern of another realm', () => {
    const foreign = runInNewContext('/^network:/g');

    expect(foreign instanceof RegExp).toBe(false);

    const rules = normalizeMirrorRules({ key: foreign, entryIds: 'name' });

    expect(rules[0].key).toBeInstanceOf(RegExp);
    expect(rules[0].key.flags).toBe('');

    const finding = { key: 'network:example.test', source: 'a', scope: { type: 'application' } };

    expect(resolveMirrorEntryIds(rules, finding)).toEqual([ 'name' ]);
    expect(resolveMirrorEntryIds(rules, { ...finding, key: 'timeout:example.test' })).toEqual([]);
  });

  it.each([
    [ 'text', /must be an object/ ],
    [ { entryIds: 'name' }, /needs "source" or "key"/ ],
    [ { source: '', entryIds: 'name' }, /source/ ],
    [ { source: [], entryIds: 'name' }, /source/ ],
    [ { source: [ 'a', 7 ], entryIds: 'name' }, /source/ ],
    [ { key: 7, entryIds: 'name' }, /key/ ],
    [ { key: '', entryIds: 'name' }, /key/ ],
    [ { source: 'a' }, /entryIds/ ],
    [ { source: 'a', entryIds: [] }, /entryIds/ ],
    [ { source: 'a', entryIds: [ '' ] }, /entryIds/ ]
  ])('rejects the rule %j', (rule, message) => {
    expect(() => normalizeMirrorRules([ rule ], 'path.mirror')).toThrow(TypeError);
    expect(() => normalizeMirrorRules([ rule ], 'path.mirror')).toThrow(message);
    expect(() => normalizeMirrorRules([ rule ], 'path.mirror')).toThrow('path.mirror[0]');
  });

  it('keeps a text of the rule and adds none', () => {
    const [ own, none, missing ] = normalizeMirrorRules([
      { source: 'a', entryIds: 'name', message: 'Bundled code systems only.' },
      { source: 'a', entryIds: 'name' },
      { source: 'a', entryIds: 'name', message: undefined }
    ]);

    expect(own).toEqual({ sources: [ 'a' ], key: null, entryIds: 'name', message: 'Bundled code systems only.' });

    // A rule without a text has the same shape as before the option existed.
    expect(Object.keys(none)).toEqual([ 'sources', 'key', 'entryIds' ]);
    expect(Object.keys(missing)).toEqual([ 'sources', 'key', 'entryIds' ]);
  });

  // `null` is no text either. Every other option of a rule rejects it too.
  it.each([
    [ 'an empty text', '' ],
    [ 'null', null ],
    [ 'a number', 7 ],
    [ 'a boolean', false ],
    [ 'a list', [ 'Bundled code systems only.' ] ],
    [ 'an object', { en: 'Bundled code systems only.' } ],
    [ 'a function', () => 'Bundled code systems only.' ]
  ])('rejects %s as the text of a rule and names the rule', (name, message) => {
    const valid = { source: 'a', entryIds: 'name', message: 'Bundled code systems only.' };

    const check = () => normalizeMirrorRules([ valid, { source: 'a', entryIds: 'name', message } ], 'path.mirror');

    expect(check).toThrow(TypeError);
    expect(check).toThrow('"path.mirror[1]".message must be a non-empty string.');
  });
});

describe('resolveMirrorEntryIds', () => {

  it('matches by source', () => {
    const rules = normalizeMirrorRules({ source: 'synthetic-terminology', entryIds: 'name' });

    expect(resolveMirrorEntryIds(rules, applicationFinding())).toEqual([ 'name' ]);
    expect(resolveMirrorEntryIds(rules, applicationFinding({ source: 'other' }))).toEqual([]);
  });

  it('matches by an exact key and by a key pattern', () => {
    const exact = normalizeMirrorRules({ key: 'network:terminology.example.test', entryIds: 'name' });
    const pattern = normalizeMirrorRules({ key: /^network:/g, entryIds: 'name' });

    expect(resolveMirrorEntryIds(exact, applicationFinding())).toEqual([ 'name' ]);
    expect(resolveMirrorEntryIds(exact, applicationFinding({ key: 'network:other' }))).toEqual([]);

    // Twice. A global pattern would fail the second time.
    expect(resolveMirrorEntryIds(pattern, applicationFinding())).toEqual([ 'name' ]);
    expect(resolveMirrorEntryIds(pattern, applicationFinding())).toEqual([ 'name' ]);
    expect(resolveMirrorEntryIds(pattern, applicationFinding({ key: 'timeout:x' }))).toEqual([]);
  });

  it('needs the source and the key if a rule names both', () => {
    const rules = normalizeMirrorRules({ source: 'synthetic-terminology', key: /^network:/, entryIds: 'name' });

    expect(resolveMirrorEntryIds(rules, applicationFinding())).toEqual([ 'name' ]);
    expect(resolveMirrorEntryIds(rules, applicationFinding({ key: 'timeout:x' }))).toEqual([]);
    expect(resolveMirrorEntryIds(rules, applicationFinding({ source: 'other' }))).toEqual([]);
  });

  it('joins the entries of all matching rules without duplicates', () => {
    const rules = normalizeMirrorRules([
      { source: 'synthetic-terminology', entryIds: [ 'name', 'id' ] },
      { key: /^network:/, entryIds: [ 'id', 'documentation' ] }
    ]);

    expect(resolveMirrorEntryIds(rules, applicationFinding())).toEqual([ 'name', 'id', 'documentation' ]);
  });

  it('asks a function with the finding and the element', () => {
    const entryIds = vi.fn((finding, element) => (element && element.type === 'bpmn:Task' ? [ 'name', '' ] : null));

    const rules = normalizeMirrorRules({ source: 'synthetic-terminology', entryIds });

    const finding = applicationFinding();
    const task = { id: 'Task_1', type: 'bpmn:Task' };

    expect(resolveMirrorEntryIds(rules, finding, task)).toEqual([ 'name' ]);
    expect(entryIds).toHaveBeenCalledWith(finding, task);
    expect(resolveMirrorEntryIds(rules, finding, { id: 'Flow_1', type: 'bpmn:SequenceFlow' })).toEqual([]);
  });

  it.each([
    { type: 'diagram' },
    { type: 'element', elementId: 'Task_1' },
    { type: 'entry', elementId: 'Task_1', entryId: 'id' }
  ])('mirrors no finding with the scope %j', (scope) => {
    const rules = normalizeMirrorRules({ source: 'synthetic-terminology', entryIds: 'name' });

    expect(resolveMirrorEntryIds(rules, applicationFinding({ scope }))).toEqual([]);
  });
});

describe('collectMirroredHints', () => {

  it('yields one hint per entry, taken from the most severe finding', () => {
    const rules = normalizeMirrorRules({ source: 'synthetic-terminology', entryIds: 'name' });

    const onClick = () => {};

    const hints = collectMirroredHints(rules, [
      applicationFinding(),
      applicationFinding({ key: 'authorization:x', severity: 'error', message: 'Synthetic access denied.', action: { label: 'Sign in', onClick } }),
      applicationFinding({ key: 'other', source: 'other' })
    ]);

    expect([ ...hints.keys() ]).toEqual([ 'name' ]);

    expect(hints.get('name')).toEqual({
      key: 'authorization:x',
      source: 'synthetic-terminology',
      severity: 'info',
      scope: { type: 'application' },
      message: 'Synthetic access denied.',
      mirrored: true
    });
  });

  it('yields nothing without rules', () => {
    expect(collectMirroredHints([], [ applicationFinding() ]).size).toBe(0);
  });

  describe('with a text of the rule', () => {

    const messages = (rules, findings = [ applicationFinding() ]) => Object.fromEntries(
      [ ...collectMirroredHints(normalizeMirrorRules(rules), findings) ].map(([ entryId, hint ]) => [ entryId, hint.message ])
    );

    it('changes the message of the hint only', () => {
      const finding = Object.freeze(applicationFinding({ detail: 'synthetic detail', checkedAt: 1000 }));

      const rule = { source: 'synthetic-terminology', entryIds: 'name' };

      const [ without, own ] = [ rule, { ...rule, message: 'Bundled code systems only.' } ].map(
        (candidate) => collectMirroredHints(normalizeMirrorRules(candidate), [ finding ]).get('name')
      );

      expect(without.message).toBe('Synthetic server is not reachable.');
      expect(own).toEqual({ ...without, message: 'Bundled code systems only.' });
      expect(finding.message).toBe('Synthetic server is not reachable.');
    });

    it('uses the text at every entry of its rule and at no other entry', () => {
      expect(messages([
        { source: 'synthetic-terminology', entryIds: [ 'name', 'id' ], message: 'Bundled code systems only.' },
        { key: /^network:/, entryIds: 'documentation' }
      ])).toEqual({
        name: 'Bundled code systems only.',
        id: 'Bundled code systems only.',
        documentation: 'Synthetic server is not reachable.'
      });
    });

    it('takes the first text if several rules name the same entry', () => {
      expect(messages([
        { source: 'synthetic-terminology', entryIds: [ 'name', 'id' ] },
        { key: /^network:/, entryIds: 'name', message: 'First text.' },
        { key: /^network:/, entryIds: 'name', message: 'Second text.' },
        { key: /^timeout:/, entryIds: 'id', message: 'Text of another key.' }
      ])).toEqual({
        name: 'First text.',
        id: 'Synthetic server is not reachable.'
      });
    });

    it('takes the text of the rule that matches the finding of the hint', () => {
      const denied = applicationFinding({ key: 'authorization:x', severity: 'error', message: 'Synthetic access denied.' });

      const network = { key: /^network:/, entryIds: 'name', message: 'Bundled code systems only.' };

      // The more severe finding provides the hint, whatever text the other one has.
      for (const findings of [ [ applicationFinding(), denied ], [ denied, applicationFinding() ] ]) {
        expect(messages([ network, { key: /^authorization:/, entryIds: 'name' } ], findings))
          .toEqual({ name: 'Synthetic access denied.' });

        expect(messages([ network, { key: /^authorization:/, entryIds: 'name', message: 'Sign in first.' } ], findings))
          .toEqual({ name: 'Sign in first.' });
      }
    });

    it('asks a function for the entries once per finding', () => {
      const entryIds = vi.fn(() => 'name');

      expect(messages([ { source: 'synthetic-terminology', entryIds, message: 'Bundled code systems only.' } ]))
        .toEqual({ name: 'Bundled code systems only.' });
      expect(entryIds).toHaveBeenCalledTimes(1);
    });
  });
});

describe('toMirroredHint', () => {

  it('uses the severity info, drops the action and keeps the finding untouched', () => {
    const finding = Object.freeze(applicationFinding({
      severity: 'error',
      checkedAt: 1000,
      action: { label: 'Retry', onClick() {} }
    }));

    const hint = toMirroredHint(finding);

    expect(MIRROR_SEVERITY).toBe('info');
    expect(hint.severity).toBe('info');
    expect(hint.action).toBeUndefined();
    expect(hint.checkedAt).toBe(1000);
    expect(hint.key).toBe(finding.key);
    expect(finding.severity).toBe('error');
    expect(finding.action.label).toBe('Retry');
  });
});
