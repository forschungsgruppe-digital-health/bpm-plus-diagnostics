// The one policy for the `translate` of a host (issue #49).
import { describe, expect, it, vi } from 'vitest';

import diagramTranslate from 'diagram-js/lib/i18n/translate/translate.js';

import { fallbackTranslate, safeTranslate } from '../../../src/core/safe-translate.js';

describe('fallbackTranslate', () => {

  it('fills in the placeholders', () => {
    expect(fallbackTranslate('{a} and {b}', { a: 0, b: 'two' })).toBe('0 and two');
  });

  it('keeps an unknown placeholder', () => {
    expect(fallbackTranslate('{a} and {b}', { a: 1 })).toBe('1 and {b}');
    expect(fallbackTranslate('{constructor}')).toBe('{constructor}');
    expect(fallbackTranslate('{a}', null)).toBe('{a}');
  });

  it('keeps braces in a replacement', () => {
    expect(fallbackTranslate('{a} {b}', { a: '{b}', b: 'x' })).toBe('{b} x');
  });
});

describe('safeTranslate', () => {

  it.each([ undefined, null, false, {}, 'text' ])('is the fallback without a function: %s', (missing) => {
    expect(safeTranslate(missing)).toBe(fallbackTranslate);
  });

  it.each([
    [ 'throws', () => { throw new Error('synthetic'); } ],
    [ 'returns undefined', () => undefined ],
    [ 'returns null', () => null ],
    [ 'returns a number', () => 42 ],
    [ 'returns an empty text', () => '' ],
    [ 'returns blanks only', () => ' \n ' ]
  ])('uses the English text if translate %s', (label, translate) => {
    expect(safeTranslate(translate)('{count} errors', { count: 0 })).toBe('0 errors');
    expect(safeTranslate(translate)('Close')).toBe('Close');
  });

  it('returns the translation', () => {
    expect(safeTranslate(() => ' Schließen ')('Close')).toBe(' Schließen ');
  });

  it('passes every replacement as a string', () => {
    const translate = vi.fn(() => 'text');

    safeTranslate(translate)('{count} of {total}', { count: 0, total: '3' });

    expect(translate).toHaveBeenCalledWith('{count} of {total}', { count: '0', total: '3' });

    // The service of diagram-js skips a replacement that is falsy.
    expect(diagramTranslate('{count} infos', { count: 0 })).toBe('{count} infos');
    expect(safeTranslate(diagramTranslate)('{count} infos', { count: 0 })).toBe('0 infos');
  });

  it('passes the template alone if there is no replacement', () => {
    const translate = vi.fn(() => 'text');

    safeTranslate(translate)('Close');

    expect(translate.mock.calls).toEqual([ [ 'Close' ] ]);
  });

  it('changes nothing when it wraps twice', () => {
    const once = safeTranslate((template) => (template === 'a' ? 'b' : ''));
    const twice = safeTranslate(once);

    expect(twice('a')).toBe('b');
    expect(twice('{n} c', { n: 1 })).toBe('1 c');
  });
});
