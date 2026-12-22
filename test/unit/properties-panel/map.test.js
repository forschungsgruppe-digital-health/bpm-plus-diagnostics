// The map builder without a diagram. precedence.test.js checks the rule for one
// entry. adapter.test.js checks the maps in a diagram.
import { describe, expect, it, vi } from 'vitest';

import { SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';
import { buildPanelMaps } from '../../../src/properties-panel/map.js';

import { entryFinding } from './support.js';

const ELEMENT = { id: 'Task_1' };

function foreignFinding(entryId, diagnostic) {
  return {
    key: `external:${entryId}`,
    source: 'external',
    severity: diagnostic.severity,
    scope: { type: 'entry', elementId: 'Task_1', entryId },
    message: diagnostic.message || 'Issue without a message',
    panelEvent: SET_ERRORS_EVENT,
    diagnostic
  };
}

function build(input) {
  return buildPanelMaps({
    element: ELEMENT,
    findings: [],
    precedence: 'foreign-first',
    resolveEntryIds: (finding) => [ finding.scope.entryId ],
    describe: (finding) => finding.message,
    translate: (template, values) => template.replace(/{(\w+)}/g, (match, name) => values[name]),
    ...input
  });
}

describe('buildPanelMaps', () => {

  const own = entryFinding('name', { severity: 'error', message: 'Own error.' });
  const foreignError = foreignFinding('name', { severity: 'error', message: 'Foreign error.' });
  const foreignWarning = foreignFinding('name', { severity: 'warning', message: 'Foreign warning.' });

  it('returns empty maps without a finding', () => {
    expect(build()).toEqual({ diagnostics: {}, errors: {}, parts: {}, errorParts: {} });
  });

  it('collapses the findings of an entry to the most severe one', () => {
    const info = entryFinding('name', { key: 'info', severity: 'info' });
    const second = entryFinding('name', { key: 'second', message: 'Second error.' });

    const maps = build({ findings: [ info, own, second ] });

    expect(maps.diagnostics).toEqual({ name: { severity: 'error', message: 'Own error.' } });
    expect(maps.errors).toEqual({ name: 'Own error.' });
    expect(maps.parts.name).toEqual([ own ]);
    expect(maps.errorParts.name).toEqual([ own ]);
  });

  it('puts a finding at every entry that it resolves to, and at none', () => {
    const lost = entryFinding('lost', { key: 'lost' });

    const maps = build({
      findings: [ own, lost ],
      resolveEntryIds: (finding) => (finding === own ? [ 'name', 'id' ] : [])
    });

    expect(Object.keys(maps.diagnostics)).toEqual([ 'name', 'id' ]);
    expect(maps.errors).toEqual({ name: 'Own error.', id: 'Own error.' });
  });

  it('describes own findings only', () => {
    const describeFinding = vi.fn((finding) => `${finding.message} Checked.`);

    const maps = build({
      findings: [ own, foreignFinding('id', { severity: 'error', message: 'Foreign error.', extra: 1 }) ],
      describe: describeFinding
    });

    expect(maps.diagnostics).toEqual({
      name: { severity: 'error', message: 'Own error. Checked.' },
      id: { severity: 'error', message: 'Foreign error.', extra: 1 }
    });
    expect(new Set(describeFinding.mock.calls.map(([ finding ]) => finding))).toEqual(new Set([ own ]));
  });

  // Every strategy, once for the full map and once for the legacy error map.
  it.each([
    [ 'foreign-first', foreignError, 'Foreign error.', 'Foreign error.' ],
    [ 'foreign-first', foreignWarning, 'Foreign warning.', 'Own error.' ],
    [ 'own-first', foreignError, 'Own error.', 'Own error.' ],
    [ 'own-first', foreignWarning, 'Own error.', 'Own error.' ],
    [ 'most-severe', foreignError, 'Foreign error.', 'Foreign error.' ],
    [ 'most-severe', foreignWarning, 'Own error.', 'Own error.' ],
    [ 'merge', foreignError, 'Foreign error. · Own error.', 'Foreign error. · Own error.' ],
    [ 'merge', foreignWarning, 'Foreign warning. · Own error.', 'Own error.' ]
  ])('decides with %s between $message and an own error', (precedence, foreign, message, error) => {

    // The order in the core service does not matter.
    for (const findings of [ [ own, foreign ], [ foreign, own ] ]) {
      const maps = build({ findings, precedence });

      expect(maps.diagnostics.name.message).toBe(message);
      expect(maps.errors).toEqual({ name: error });
    }
  });

  it('asks a rule function per entry and map, with the element', () => {
    const rule = vi.fn(({ own: candidates }) => candidates[0]);

    const maps = build({ findings: [ own, foreignWarning, entryFinding('id') ], precedence: rule });

    expect(maps.parts.name).toEqual([ own ]);

    // `id` has one side only. The error map of `name` has no foreign error.
    expect(rule).toHaveBeenCalledTimes(1);
    expect(rule.mock.calls[0][0]).toMatchObject({ entryId: 'name', element: ELEMENT });
  });

  it('takes foreign messages that are not stored, also without an element', () => {
    const maps = build({ element: null, foreign: [ foreignError ] });

    expect(maps.diagnostics).toEqual({ name: { severity: 'error', message: 'Foreign error.' } });
    expect(maps.parts.name).toEqual([ foreignError ]);
  });

  it('leaves an error without a text out of the error map', () => {
    const maps = build({ findings: [ foreignFinding('name', { severity: 'error', message: '' }) ] });

    expect(maps.diagnostics).toEqual({ name: { severity: 'error', message: '' } });
    expect(maps.errors).toEqual({});
  });

  it('shows a hint at an entry without any other candidate only', () => {
    const hint = { key: 'network', severity: 'info', scope: { type: 'application' }, message: 'Hint.' };

    const maps = build({
      findings: [ entryFinding('name', { severity: 'info', message: 'Own hint.' }) ],
      collectHints: () => new Map([ [ 'name', hint ], [ 'id', hint ] ])
    });

    expect(maps.diagnostics).toEqual({
      name: { severity: 'info', message: 'Own hint.' },
      id: { severity: 'info', message: 'Hint.' }
    });
    expect(maps.parts.id).toEqual([ hint ]);
    expect(maps.errors).toEqual({});
  });
});
