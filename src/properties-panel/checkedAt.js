/**
 * The check time of a finding in the properties panel (issue #15, sketch
 * number 6).
 *
 * A panel diagnostic has a severity, a message and an action. It has no field
 * for a time. The adapter therefore appends the check time to the message.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { safeTranslate } from '../core/safe-translate.js';

import { PANEL_TEXTS } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 *
 * @typedef {(checkedAt: number, finding: Finding) => string | null | undefined} CheckedAtFormatter
 */

/**
 * The message template. It runs through the `translate` service.
 */
export const CHECKED_AT_TEMPLATE = PANEL_TEXTS.CHECKED_AT;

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

/**
 * The message that the panel shows for a finding. With `checkedAt` it ends
 * with the check time.
 *
 * @param {Finding} finding
 * @param {Object} [options]
 * @param {Translate} [options.translate]
 * @param {CheckedAtFormatter | false} [options.formatCheckedAt]   `false` hides the check time
 *
 * @return {string}
 */
export function describeWithCheckedAt(finding, options = {}) {
  const message = finding.message;

  const format = options.formatCheckedAt === undefined ? formatDefault : options.formatCheckedAt;

  if (typeof format !== 'function' || !Number.isFinite(finding.checkedAt)) {
    return message;
  }

  const time = format(finding.checkedAt, finding);

  if (typeof time !== 'string' || !time) {
    return message;
  }

  const translate = safeTranslate(options.translate);

  return translate(CHECKED_AT_TEMPLATE, { message, time });
}

// The formatter of a host gets the finding as its second argument. The second
// parameter of `formatCheckedAt` holds options. The finding must not end there.
function formatDefault(checkedAt) {
  return formatCheckedAt(checkedAt);
}
