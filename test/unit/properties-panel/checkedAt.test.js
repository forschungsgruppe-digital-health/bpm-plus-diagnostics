// The check time in the message of a panel diagnostic (issue #15, sketch number 6).
import { describe, expect, it, vi } from 'vitest';

import { CHECKED_AT_TEMPLATE, describeWithCheckedAt } from '../../../src/properties-panel/checkedAt.js';
import { formatCheckedAt } from '../../../src/shared/checked-at.js';

// Local times. The assertions must not depend on the time zone of the machine.
const checkedAt = new Date(2026, 11, 21, 14, 5).getTime();
const sameDay = new Date(2026, 11, 21, 18, 30).getTime();
const nextDay = new Date(2026, 11, 22, 9, 0).getTime();

function finding(extra = {}) {
  return {
    key: 'synthetic',
    source: 'sample',
    severity: 'warning',
    scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
    message: 'Synthetic code is unknown.',
    ...extra
  };
}

describe('formatCheckedAt', () => {

  it('shows the time only on the same day', () => {
    expect(formatCheckedAt(checkedAt, { now: sameDay, locale: 'en-GB' })).toBe('14:05');
    expect(formatCheckedAt(checkedAt, { now: sameDay, locale: 'de-DE' })).toBe('14:05');
  });

  it('shows the date and the time on another day', () => {
    expect(formatCheckedAt(checkedAt, { now: nextDay, locale: 'en-GB' })).toBe('21/12/2026, 14:05');
    expect(formatCheckedAt(checkedAt, { now: nextDay, locale: 'de-DE' })).toBe('21.12.26, 14:05');
  });

  it('uses the current time and the locale of the runtime by default', () => {
    expect(formatCheckedAt(Date.now())).toBe(
      new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date())
    );
  });

  it.each([ undefined, null, NaN, Infinity, '1000', 8.64e15 + 1 ])('returns an empty text for %s', (value) => {
    expect(formatCheckedAt(value)).toBe('');
  });
});

describe('describeWithCheckedAt', () => {

  it('returns the message without a check time', () => {
    expect(describeWithCheckedAt(finding())).toBe('Synthetic code is unknown.');
  });

  it('appends the check time', () => {
    const formatter = vi.fn(() => '14:05');
    const item = finding({ checkedAt });

    expect(describeWithCheckedAt(item, { formatCheckedAt: formatter })).toBe(
      'Synthetic code is unknown. (checked at 14:05)'
    );

    expect(formatter).toHaveBeenCalledWith(checkedAt, item);
  });

  it('uses the default format without a formatter', () => {
    expect(describeWithCheckedAt(finding({ checkedAt }))).toBe(
      `Synthetic code is unknown. (checked at ${formatCheckedAt(checkedAt)})`
    );
  });

  it.each([
    [ 'an invalid locale', { locale: 'de_DE' } ],
    [ 'another locale', { locale: 'ar-EG' } ],
    [ 'its own "now"', { now: 0 } ]
  ])('does not read a finding with %s as options of the default format', (label, extra) => {
    // A finding may carry properties that the contract does not know.
    const recent = Date.now();

    expect(describeWithCheckedAt(finding({ checkedAt: recent, ...extra }))).toBe(
      `Synthetic code is unknown. (checked at ${formatCheckedAt(recent)})`
    );
  });

  it('sends the template through translate', () => {
    const translate = vi.fn((template, { message, time }) => `${message} (geprüft um ${time})`);

    expect(describeWithCheckedAt(finding({ checkedAt }), { translate, formatCheckedAt: () => '14:05' })).toBe(
      'Synthetic code is unknown. (geprüft um 14:05)'
    );

    expect(translate).toHaveBeenCalledWith(CHECKED_AT_TEMPLATE, {
      message: 'Synthetic code is unknown.',
      time: '14:05'
    });
  });

  it('keeps braces in the message', () => {
    expect(describeWithCheckedAt(finding({ message: 'Synthetic {time} text.', checkedAt }), {
      formatCheckedAt: () => '14:05'
    })).toBe('Synthetic {time} text. (checked at 14:05)');
  });

  it.each([ false, () => '', () => null ])('hides the check time with the formatter %s', (formatter) => {
    expect(describeWithCheckedAt(finding({ checkedAt }), { formatCheckedAt: formatter })).toBe(
      'Synthetic code is unknown.'
    );
  });
});
