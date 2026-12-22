// The precedence between foreign panel messages and own findings, as pure
// functions. `adapter-precedence.test.js` runs the option inside the adapter.
import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_PANEL_PRECEDENCE,
  PANEL_PRECEDENCES,
  PANEL_TEXTS,
  applyPrecedence,
  joinDiagnostics,
  normalizePrecedence
} from '../../../src/properties-panel/index.js';

function finding(key, severity = 'error') {
  return { key, severity, scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' }, message: `${key}.` };
}

const STRATEGIES = [ 'foreign-first', 'own-first', 'most-severe', 'merge' ];

describe('PANEL_PRECEDENCES', () => {

  it('names the four strategies', () => {
    expect(Object.values(PANEL_PRECEDENCES)).toEqual(STRATEGIES);
    expect(Object.isFrozen(PANEL_PRECEDENCES)).toBe(true);
  });

  it('adopts foreign results by default', () => {
    expect(DEFAULT_PANEL_PRECEDENCE).toBe('foreign-first');
  });
});

describe('normalizePrecedence', () => {

  it.each([ undefined, null ])('returns the default for %s', (value) => {
    expect(normalizePrecedence(value)).toBe('foreign-first');
  });

  it.each(STRATEGIES)('accepts the strategy %s', (strategy) => {
    expect(normalizePrecedence(strategy)).toBe(strategy);
  });

  it('accepts a function', () => {
    const rule = () => 'merge';

    expect(normalizePrecedence(rule)).toBe(rule);
  });

  it.each([ 'severity', '', 7, true, {}, [ 'merge' ] ])('rejects %j', (value) => {
    expect(() => normalizePrecedence(value, 'config.x.precedence'))
      .toThrow(/"config\.x\.precedence" must be a function or one of: foreign-first, own-first, most-severe, merge\./);
  });
});

describe('applyPrecedence', () => {

  const foreignWarning = finding('foreign-warning', 'warning');
  const foreignInfo = finding('foreign-info', 'info');
  const ownError = finding('own-error');
  const ownWarning = finding('own-warning', 'warning');

  const conflict = { entryId: 'name', element: { id: 'Task_1' }, foreign: [ foreignInfo, foreignWarning ], own: [ ownWarning, ownError ] };

  it('foreign-first shows the foreign message, whatever the severities', () => {
    expect(applyPrecedence('foreign-first', conflict)).toEqual([ foreignWarning ]);
  });

  it('own-first shows the own finding, whatever the severities', () => {
    expect(applyPrecedence('own-first', { ...conflict, foreign: [ finding('foreign-error') ], own: [ ownWarning ] }))
      .toEqual([ ownWarning ]);
  });

  it('most-severe shows the more severe one', () => {
    expect(applyPrecedence('most-severe', conflict)).toEqual([ ownError ]);
  });

  it('most-severe gives a tie to the foreign message', () => {
    expect(applyPrecedence('most-severe', { ...conflict, own: [ ownWarning ] })).toEqual([ foreignWarning ]);
  });

  it('merge shows the most severe of each side, the foreign one first', () => {
    expect(applyPrecedence('merge', conflict)).toEqual([ foreignWarning, ownError ]);
  });

  it.each(STRATEGIES)('%s has nothing to decide without a conflict', (strategy) => {
    expect(applyPrecedence(strategy, { entryId: 'name', foreign: [], own: [ ownWarning, ownError ] })).toEqual([ ownError ]);
    expect(applyPrecedence(strategy, { entryId: 'name', foreign: [ foreignInfo, foreignWarning ], own: [] }))
      .toEqual([ foreignWarning ]);
    expect(applyPrecedence(strategy, { entryId: 'name', foreign: [], own: [] })).toEqual([]);
  });

  it('keeps the order of the core service among findings of the same severity', () => {
    const first = finding('first');
    const second = finding('second');

    expect(applyPrecedence('own-first', { entryId: 'name', foreign: [ foreignInfo ], own: [ first, second ] }))
      .toEqual([ first ]);
  });

  describe('a rule function', () => {

    it('receives the entry, the element and both sides, most severe first', () => {
      const rule = vi.fn(() => 'own-first');

      applyPrecedence(rule, conflict);

      expect(rule).toHaveBeenCalledTimes(1);

      const [ context ] = rule.mock.calls[0];

      expect(context).toEqual({
        entryId: 'name',
        element: { id: 'Task_1' },
        foreign: [ foreignWarning, foreignInfo ],
        own: [ ownError, ownWarning ]
      });
      expect(Object.isFrozen(context)).toBe(true);
      expect(Object.isFrozen(context.foreign)).toBe(true);
      expect(Object.isFrozen(context.own)).toBe(true);
    });

    it('receives null for the element without one', () => {
      const rule = vi.fn();

      applyPrecedence(rule, { entryId: 'name', foreign: [ foreignInfo ], own: [ ownError ] });

      expect(rule.mock.calls[0][0].element).toBeNull();
    });

    it('is not called without a conflict', () => {
      const rule = vi.fn();

      applyPrecedence(rule, { entryId: 'name', foreign: [], own: [ ownError ] });
      applyPrecedence(rule, { entryId: 'name', foreign: [ foreignInfo ], own: [] });

      expect(rule).not.toHaveBeenCalled();
    });

    it.each([
      [ 'foreign-first', [ foreignWarning ] ],
      [ 'own-first', [ ownError ] ],
      [ 'most-severe', [ ownError ] ],
      [ 'merge', [ foreignWarning, ownError ] ]
    ])('can name the strategy %s', (strategy, expected) => {
      expect(applyPrecedence(() => strategy, conflict)).toEqual(expected);
    });

    it('can pick one finding', () => {
      expect(applyPrecedence(({ own }) => own[1], conflict)).toEqual([ ownWarning ]);
    });

    it('can pick a list, which is merged in its order', () => {
      expect(applyPrecedence(({ foreign, own }) => [ own[0], foreign[0], own[0] ], conflict))
        .toEqual([ ownError, foreignWarning ]);
    });

    it.each([
      [ 'nothing', undefined ],
      [ 'null', null ],
      [ 'an unknown name', 'loudest' ],
      [ 'a finding that is no candidate', finding('stranger') ],
      [ 'an empty list', [] ]
    ])('falls back to the default for %s', (label, result) => {
      expect(applyPrecedence(() => result, conflict)).toEqual([ foreignWarning ]);
    });

    it('drops what is no candidate from a list', () => {
      expect(applyPrecedence(({ own }) => [ finding('stranger'), own[0] ], conflict)).toEqual([ ownError ]);
    });
  });
});

describe('joinDiagnostics', () => {

  const onClick = () => {};

  it('returns null for no diagnostic and a single one unchanged', () => {
    const only = { severity: 'warning', message: 'Only.', extra: true };

    expect(joinDiagnostics([])).toBeNull();
    expect(joinDiagnostics([ only ])).toBe(only);
  });

  it('joins the messages in the given order and takes the highest severity', () => {
    expect(joinDiagnostics([
      { severity: 'warning', message: 'Foreign.' },
      { severity: 'error', message: 'Own.' }
    ])).toEqual({ severity: 'error', message: 'Foreign. · Own.' });
  });

  it('joins more than two messages', () => {
    expect(joinDiagnostics([
      { severity: 'info', message: 'One.' },
      { severity: 'info', message: 'Two.' },
      { severity: 'warning', message: 'Three.' }
    ])).toEqual({ severity: 'warning', message: 'One. · Two. · Three.' });
  });

  it('passes the template through translate', () => {
    const translate = vi.fn((template, { first, second }) => `${first} und ${second}`);

    expect(joinDiagnostics([
      { severity: 'error', message: 'Fremd.' },
      { severity: 'error', message: 'Eigen.' }
    ], { translate })).toEqual({ severity: 'error', message: 'Fremd. und Eigen.' });

    expect(translate).toHaveBeenCalledWith(PANEL_TEXTS.MERGED, { first: 'Fremd.', second: 'Eigen.' });
    expect(PANEL_TEXTS.MERGED).toBe('{first} · {second}');
  });

  it('shows a message once that both sides report', () => {
    const foreign = { severity: 'error', message: 'Same.' };

    expect(joinDiagnostics([ foreign, { severity: 'error', message: 'Same.' } ])).toBe(foreign);

    // The other side still raises the severity.
    expect(joinDiagnostics([ { severity: 'warning', message: 'Same.' }, { severity: 'error', message: 'Same.' } ]))
      .toEqual({ severity: 'error', message: 'Same.' });
  });

  it('carries the first action', () => {
    const action = { label: 'Retry', onClick, ariaLabel: 'Retry the check' };

    expect(joinDiagnostics([
      { severity: 'error', message: 'Foreign.' },
      { severity: 'warning', message: 'Own.', action },
      { severity: 'info', message: 'Third.', action: { label: 'Other', onClick } }
    ])).toEqual({ severity: 'error', message: 'Foreign. · Own.' + ' · Third.', action });
  });

  it('skips a diagnostic without a message', () => {
    expect(joinDiagnostics([
      { severity: 'error', message: '', action: { label: 'Fix', onClick } },
      { severity: 'warning', message: 'Own.' }
    ])).toEqual({ severity: 'error', message: 'Own.', action: { label: 'Fix', onClick } });
  });
});
