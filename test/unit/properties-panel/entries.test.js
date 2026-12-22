// Entry resolution of the panel adapter. Every step of the order has a test.
import { describe, expect, it, vi } from 'vitest';

import { resolveEntryIds } from '../../../src/properties-panel/index.js';

const element = { id: 'Task_1' };

function finding(extra = {}) {
  return {
    key: 'synthetic:Task_1',
    source: 'sample',
    severity: 'error',
    scope: { type: 'element', elementId: 'Task_1' },
    message: 'Synthetic finding.',
    ...extra
  };
}

describe('resolveEntryIds', () => {

  it('step 1: takes the entry of the scope', () => {
    const getEntryId = vi.fn(() => 'from-provider');

    const entryIds = resolveEntryIds(finding({
      scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
      report: { path: [ 'documentation' ], propertiesPanel: { entryIds: [ 'from-report' ] } }
    }), { element, getEntryId, fallbackEntryId: 'fallback' });

    expect(entryIds).toEqual([ 'name' ]);
    expect(getEntryId).not.toHaveBeenCalled();
  });

  it('step 2: takes the entries of the lint report', () => {
    const getEntryId = vi.fn(() => 'from-provider');

    const entryIds = resolveEntryIds(finding({
      report: { path: [ 'documentation' ], propertiesPanel: { entryIds: [ 'id', 'name', 'id', '', 7 ] } }
    }), { element, getEntryId, fallbackEntryId: 'fallback' });

    expect(entryIds).toEqual([ 'id', 'name' ]);
    expect(getEntryId).not.toHaveBeenCalled();
  });

  it('step 3: asks getEntryId with the element and the path of the report', () => {
    const getEntryId = vi.fn(() => 'documentation');

    const entryIds = resolveEntryIds(finding({
      report: { path: [ 'documentation', 0, 'text' ], propertiesPanel: { entryIds: [] } }
    }), { element, getEntryId, fallbackEntryId: 'fallback' });

    expect(entryIds).toEqual([ 'documentation' ]);
    expect(getEntryId).toHaveBeenCalledWith(element, [ 'documentation', 0, 'text' ]);
  });

  it('step 3 is skipped without getEntryId, without a path and without an element', () => {
    const report = { path: [ 'documentation' ] };
    const getEntryId = vi.fn(() => 'documentation');

    expect(resolveEntryIds(finding({ report }), { element, fallbackEntryId: 'fallback' })).toEqual([ 'fallback' ]);
    expect(resolveEntryIds(finding(), { element, getEntryId, fallbackEntryId: 'fallback' })).toEqual([ 'fallback' ]);
    expect(resolveEntryIds(finding({ report }), { getEntryId, fallbackEntryId: 'fallback' })).toEqual([ 'fallback' ]);
    expect(getEntryId).not.toHaveBeenCalled();
  });

  it('step 4: takes the fallback entry if getEntryId finds none', () => {
    const getEntryId = vi.fn(() => null);

    const entryIds = resolveEntryIds(finding({ report: { path: [ 'unknown' ] } }), {
      element,
      getEntryId,
      fallbackEntryId: 'id'
    });

    expect(entryIds).toEqual([ 'id' ]);
    expect(getEntryId).toHaveBeenCalledTimes(1);
  });

  it('step 4: accepts a function as the fallback', () => {
    const fallbackEntryId = vi.fn((given) => (given.source === 'sample' ? 'name' : null));

    expect(resolveEntryIds(finding(), { element, fallbackEntryId })).toEqual([ 'name' ]);
    expect(resolveEntryIds(finding({ source: 'other' }), { element, fallbackEntryId })).toEqual([]);
    expect(fallbackEntryId).toHaveBeenCalledWith(expect.objectContaining({ source: 'sample' }), element);
  });

  it('step 5: yields no entry without a fallback', () => {
    expect(resolveEntryIds(finding(), { element })).toEqual([]);
    expect(resolveEntryIds(finding())).toEqual([]);
  });

  it('yields no entry for the scopes diagram and application', () => {
    const context = { element, fallbackEntryId: 'id' };

    expect(resolveEntryIds(finding({ scope: { type: 'diagram' } }), context)).toEqual([]);
    expect(resolveEntryIds(finding({ scope: { type: 'application' } }), context)).toEqual([]);
  });
});
