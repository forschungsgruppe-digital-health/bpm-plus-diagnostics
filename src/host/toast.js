/**
 * The default renderer of the import toast (sketch number 9).
 *
 * It shows the summary of one import: "Import finished with N warning(s)" and
 * the first warning. The next import replaces the toast.
 *
 * The host creates the toast. Nothing here runs on import.
 * This file imports no bpmn.io package.
 */
import { isSeverity } from '../core/severity.js';
import { IMPORT_SUMMARY_EVENT } from '../import/names.js';

import { createElement, createNotice, isAction, requireContainer, roleOf } from './notice.js';
import { HOST_TEXTS, safeTranslate } from './translate.js';

/**
 * @typedef {import('./translate.js').Translate} Translate
 * @typedef {import('../import/findings.js').ImportSummary} ImportSummary
 *
 * @typedef {Object} ImportToastAction
 * @property {string} label   translated by the host
 * @property {(summary: ImportSummary) => void} onClick
 *
 * @typedef {Object} ImportToastOptions
 * @property {HTMLElement} container   the element that receives the toast. It needs a CSS position.
 * @property {{ on: Function, off: Function }} [eventBus]   an event bus that fires `bpmPlusDiagnostics.importSummary`
 * @property {Translate} [translate]   the diagram-js `translate` service
 * @property {ImportToastAction | false} [action]   replaces "Show details". `false` shows no action.
 * @property {boolean} [showFailed]   also show a toast for a failed import. Default `false`.
 * @property {number} [maxDetails]   the most warnings that "Show details" lists. Default `5`.
 * @property {number} [hideAfter]   milliseconds until a toast without an action hides. Default `0`, never.
 * @property {(summary: ImportSummary) => void} [onClose]   called after the user closed the toast
 */

let detailsCounter = 0;

/**
 * Create the import toast and mount it into the container.
 *
 * The toast follows `eventBus` if it is given. The host can also pass every
 * summary to `show()`, for example from `bindDmnImport({ onSummary })`.
 *
 * @param {ImportToastOptions} options
 *
 * @return {{
 *   element: HTMLElement,
 *   getSummary: () => ImportSummary | null,
 *   show: (summary: ImportSummary) => void,
 *   close: () => void,
 *   destroy: () => void
 * }}
 */
export function createImportToast(options) {
  const { eventBus, action, onClose } = options || {};

  const container = requireContainer(options && options.container, 'createImportToast()');

  if (eventBus !== undefined && eventBus !== null &&
      (typeof eventBus.on !== 'function' || typeof eventBus.off !== 'function')) {
    throw new TypeError('"eventBus" must be an event bus with "on" and "off".');
  }

  if (action !== undefined && action !== null && action !== false && !isAction(action)) {
    throw new TypeError('"action" must be { label, onClick } or false.');
  }

  if (onClose !== undefined && onClose !== null && typeof onClose !== 'function') {
    throw new TypeError('"onClose" must be a function.');
  }

  const hideAfter = options.hideAfter === undefined || options.hideAfter === null ? 0 : options.hideAfter;

  if (!Number.isFinite(hideAfter) || hideAfter < 0) {
    throw new TypeError('"hideAfter" must be a number of milliseconds, 0 or more.');
  }

  const maxDetails = options.maxDetails === undefined || options.maxDetails === null ? 5 : options.maxDetails;

  if (!Number.isInteger(maxDetails) || maxDetails < 1) {
    throw new TypeError('"maxDetails" must be an integer, 1 or more.');
  }

  const showFailed = options.showFailed === true;

  const document = container.ownerDocument;
  const view = document.defaultView;
  const translate = safeTranslate(options.translate);

  // The live region. It stays in the document and never has a box of its own.
  const element = document.createElement('div');

  element.className = 'bpd-toast';
  element.setAttribute('role', 'status');

  container.appendChild(element);

  /** @type {ImportSummary | null} */
  let shown = null;

  let timer = null;
  let destroyed = false;

  const stopTimer = () => {
    if (timer !== null) {
      view.clearTimeout(timer);
      timer = null;
    }
  };

  const clear = () => {
    stopTimer();

    shown = null;
    element.replaceChildren();
  };

  function close() {
    if (destroyed || !shown) {
      return;
    }

    const closed = shown;

    clear();

    if (onClose) {
      onClose(closed);
    }
  }

  function show(summary) {
    if (destroyed) {
      return;
    }

    if (!isSummary(summary)) {
      throw new TypeError('show() needs an import summary, as createImportSummary() returns it.');
    }

    // Every import replaces the toast of the import before.
    clear();

    const failed = summary.failed === true;
    const warningCount = Number.isFinite(summary.warningCount) ? summary.warningCount : 0;

    if (failed ? !showFailed : warningCount < 1) {
      return;
    }

    shown = summary;

    const severity = failed ? 'error' : 'warning';

    // A failed import interrupts. Warnings wait for a pause.
    element.setAttribute('role', roleOf(severity));

    const lines = detailLines(summary);

    /** @type {HTMLElement | null} */
    let list = null;

    /** @type {HTMLButtonElement | null} */
    let toggle = null;

    let noticeAction;

    if (isAction(action)) {
      noticeAction = { label: action.label, onClick: () => action.onClick(summary) };
    } else if (action !== false && lines.length) {
      noticeAction = {
        label: translate(HOST_TEXTS.SHOW_DETAILS),
        onClick() {
          list.hidden = !list.hidden;
          toggle.setAttribute('aria-expanded', String(!list.hidden));
        }
      };
    }

    const notice = createNotice(document, {
      kind: 'toast',
      severity,
      message: summary.message,
      detail: summary.detail,
      action: noticeAction,
      onClose: close,
      translate
    });

    if (noticeAction && !isAction(action)) {
      list = createElement(document, 'ul', 'bpd-notice__list');
      list.id = `bpd-toast-details-${++detailsCounter}`;
      list.hidden = true;

      for (const line of lines.slice(0, maxDetails)) {
        const item = createElement(document, 'li', 'bpd-notice__list-item');

        item.appendChild(createElement(document, 'span', 'bpd-notice__list-message', line.message));

        if (line.detail) {
          item.appendChild(createElement(document, 'span', 'bpd-notice__list-detail', line.detail));
        }

        list.appendChild(item);
      }

      // The toast stays small. The findings list shows the rest.
      if (lines.length > maxDetails) {
        list.appendChild(createElement(document, 'li', 'bpd-notice__list-item bpd-notice__list-more', translate(
          HOST_TEXTS.MORE,
          { count: String(lines.length - maxDetails) }
        )));
      }

      notice.element.appendChild(list);

      toggle = notice.actionButton;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-controls', list.id);
    }

    element.appendChild(notice.element);

    // Only a toast without an action hides by itself. A failed import never does.
    if (hideAfter > 0 && !noticeAction && !failed) {
      let hovered = false;
      let focused = false;

      const startTimer = () => {

        // A notice that was replaced or closed must not touch the timer of
        // its successor.
        if (shown !== summary) {
          return;
        }

        stopTimer();

        // The toast stays while the pointer or the focus is on it.
        if (hovered || focused) {
          return;
        }

        timer = view.setTimeout(() => {
          timer = null;

          if (shown === summary) {
            clear();
          }
        }, hideAfter);
      };

      const track = (update) => () => {
        update();
        startTimer();
      };

      notice.element.addEventListener('mouseenter', track(() => { hovered = true; }));
      notice.element.addEventListener('mouseleave', track(() => { hovered = false; }));
      notice.element.addEventListener('focusin', track(() => { focused = true; }));
      notice.element.addEventListener('focusout', track(() => { focused = false; }));

      startTimer();
    }
  }

  const onSummary = (event) => {
    if (event && isSummary(event.summary)) {
      show(event.summary);
    }
  };

  if (eventBus) {
    eventBus.on(IMPORT_SUMMARY_EVENT, onSummary);
  }

  return {
    element,

    getSummary: () => shown,

    show,

    close,

    destroy() {
      if (destroyed) {
        return;
      }

      clear();

      destroyed = true;

      if (eventBus) {
        eventBus.off(IMPORT_SUMMARY_EVENT, onSummary);
      }

      element.remove();
    }
  };
}

function isSummary(value) {
  return Boolean(value) &&
    typeof value === 'object' &&
    typeof value.message === 'string' &&
    value.message !== '' &&
    (value.severity === undefined || isSeverity(value.severity));
}

// The lines of the details list. One line per finding of the import.
function detailLines(summary) {
  const lines = [];

  for (const finding of summary.findings || []) {
    if (finding && typeof finding.message === 'string' && finding.message) {
      lines.push({
        message: finding.message,
        detail: typeof finding.detail === 'string' ? finding.detail : ''
      });
    }
  }

  return lines;
}
