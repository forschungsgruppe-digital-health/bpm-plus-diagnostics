// The entry resolution that the panel adapter and the findings list share
// (issue #49). test/unit/properties-panel/entries.test.js covers every step of
// the order through the public export.
import { describe, expect, it, vi } from 'vitest';

import { resolveEntryIds as exported } from '../../../src/properties-panel/index.js';
import { entryIdResolverOf, resolveEntryIds } from '../../../src/shared/entries.js';

const element = { id: 'Task_1' };

describe('entryIdResolverOf', () => {

  it('asks the panel service with its own `this`', () => {
    const propertiesPanel = {
      prefix: 'entry',
      getEntryId: vi.fn(function(target, path) {
        return `${this.prefix}:${target.id}:${path.join('.')}`;
      })
    };

    const getEntryId = entryIdResolverOf(propertiesPanel);

    expect(getEntryId(element, [ 'documentation', 0 ])).toBe('entry:Task_1:documentation.0');
    expect(propertiesPanel.getEntryId).toHaveBeenCalledWith(element, [ 'documentation', 0 ]);
  });

  it.each([
    [ 'no panel', null ],
    [ 'no panel service at all', undefined ],
    [ 'a panel before bpmn-js-properties-panel 5.63.0', {} ],
    [ 'a panel with another member of that name', { getEntryId: 'name' } ]
  ])('is undefined for %s', (label, propertiesPanel) => {
    expect(entryIdResolverOf(propertiesPanel)).toBeUndefined();

    expect(resolveEntryIds({
      scope: { type: 'element', elementId: 'Task_1' },
      report: { path: [ 'name' ] }
    }, { element, getEntryId: entryIdResolverOf(propertiesPanel) })).toEqual([]);
  });
});

describe('resolveEntryIds', () => {

  it('is the function that ./properties-panel exports', () => {
    expect(resolveEntryIds).toBe(exported);
  });
});
