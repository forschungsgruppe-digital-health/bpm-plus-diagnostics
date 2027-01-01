/**
 * The default format of a check time. The properties panel and the findings
 * list use it, so both show the same text.
 *
 * Internal. `src/shared` belongs to the displays. `./properties-panel` exports
 * the function. This file imports nothing.
 */

/**
 * Format a check time for the reader. The same day yields the time only.
 * Another day yields the date and the time. The locale of the runtime applies
 * unless one is given.
 *
 * @param {number} checkedAt   milliseconds since the epoch
 * @param {{ now?: number, locale?: string | string[] }} [options]
 *
 * @return {string} an empty text for an invalid time
 */
export function formatCheckedAt(checkedAt, options = {}) {
  if (!Number.isFinite(checkedAt)) {
    return '';
  }

  const date = new Date(checkedAt);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date(Number.isFinite(options.now) ? options.now : Date.now());

  const sameDay = date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate();

  const format = sameDay
    ? { timeStyle: 'short' }
    : { dateStyle: 'short', timeStyle: 'short' };

  return new Intl.DateTimeFormat(options.locale, format).format(date);
}
