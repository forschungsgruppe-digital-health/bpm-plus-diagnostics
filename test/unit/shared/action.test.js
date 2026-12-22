// The check of an action. The host renderers and the findings list share it.
import { describe, expect, it } from 'vitest';

import { isAction } from '../../../src/shared/action.js';

import { INVALID_ACTIONS } from '../findings-list/support.js';

describe('isAction', () => {

  it('accepts a label with a handler', () => {
    expect(isAction({ label: 'Retry', onClick() {} })).toBe(true);
    expect(isAction(Object.freeze({ label: ' Retry ', onClick: () => {} }))).toBe(true);
  });

  it.each(INVALID_ACTIONS)('rejects %s', (name, action) => {
    expect(isAction(action)).toBe(false);
  });
});
