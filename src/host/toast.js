/**
 * The default renderer of the import toast (sketch number 9).
 *
 * It shows the summary of one import: "Import finished with N warning(s)" and
 * the first warning. The next import replaces the toast.
 *
 * The host creates the toast. Nothing here runs on import.
 * This file imports no bpmn.io package.
 */
import { IMPORT_SUMMARY_EVENT } from '../core/names.js';
import { safeTranslate } from '../core/safe-translate.js';
import { isSeverity } from '../core/severity.js';
import { isAction } from '../shared/action.js';

import { createElement, createNotice, requireContainer, roleOf } from './notice.js';
import { requireRenderHook, resolveNotice } from './render.js';
import { HOST_TEXTS } from './translate.js';

/**
 * @typedef {import('./translate.js').Translate} Translate
 * @typedef {import('../import/findings.js').ImportSummary} ImportSummary
 *
 * @typedef {Object} ImportToastAction
 * @property {string} label   translated by the host
 * @property {(summary: ImportSummary) => void} onClick
 *
 * @typedef {Object} ImportToastRenderContext
 * @property {ImportSummary} summary   the summary that the toast is about to show
 * @property {'error' | 'warning'} severity   `error` for a failed import
 * @property {() => HTMLElement} createDefault   the default notice. Built on the first call.
 * @property {Translate} translate
 * @property {() => void} close   closes the toast, like the close button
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
 * @property {(context: ImportToastRenderContext) => import('./render.js').RenderResult} [render]
 *   the render hook. It adjusts, replaces or suppresses the notice of a summary.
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

  const hook = requireRenderHook(options.render);

  const document = container.ownerDocument;
  const view = document.defaultView;
  const translate = safeTranslate(options.translate);

  // The live region. It stays in the document and never has a box of its own.
  const element = document.createElement('div');

  // The findings list looks for this class. See `roomForToast` in
  // `src/findings-list`.
  element.className = 'bpd-toast';
  element.setAttribute('role', 'status');

  container.appendChild(element);

  /** @type {ImportSummary | null} */
  let shown = null;

  let timer = null;
  let destroyed = false;

  // Removes the listeners of the hide timer. A render hook may return the
  // same element for the next summary.
  let untrack = () => {};

  // Stands for the notice that the toast shows.
  let mounted = null;

  const stopTimer = () => {
    if (timer !== null) {
      view.clearTimeout(timer);
      timer = null;
    }
  };

  const clear = () => {
    stopTimer();

    untrack();
    untrack = () => {};

    shown = null;
    mounted = null;
    element.replaceChildren();
  };

  function close() {

    // A summary counts as shown once its notice is in the live region. While
    // the render hook runs there is nothing to close.
    if (destroyed || !shown || !mounted) {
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

    const lines = detailLines(summary);

    // Whether the default notice has an action. The options decide this, not
    // the element that a render hook returns.
    const hasAction = isAction(action) || (action !== false && lines.length > 0);

    // The default notice.
    const build = () => {

      /** @type {HTMLElement | null} */
      let list = null;

      /** @type {HTMLButtonElement | null} */
      let toggle = null;

      let noticeAction;

      if (isAction(action)) {
        noticeAction = { label: action.label, onClick: () => action.onClick(summary) };
      } else if (hasAction) {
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

      return notice.element;
    };

    const token = {};

    const notice = resolveNotice({
      hook,
      kind: 'toast',
      region: element,
      context: {
        summary,
        severity,
        translate,

        // A close control of an older notice must not close its successor.
        close() {
          if (mounted === token) {
            close();
          }
        }
      },
      build
    });

    // The render hook showed another summary, or it closed or destroyed the
    // toast.
    if (destroyed || shown !== summary) {
      return;
    }

    // The render hook suppressed the summary. The toast stays empty.
    if (!notice) {
      shown = null;

      return;
    }

    // The role is set before the content. A failed import interrupts.
    // Warnings wait for a pause.
    element.setAttribute('role', roleOf(severity));

    element.appendChild(notice);

    mounted = token;

    // Only a toast without an action hides by itself. A failed import never does.
    if (hideAfter > 0 && !hasAction && !failed) {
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

      const listeners = {
        mouseenter: track(() => { hovered = true; }),
        mouseleave: track(() => { hovered = false; }),
        focusin: track(() => { focused = true; }),
        focusout: track(() => { focused = false; })
      };

      for (const [ type, listener ] of Object.entries(listeners)) {
        notice.addEventListener(type, listener);
      }

      untrack = () => {
        for (const [ type, listener ] of Object.entries(listeners)) {
          notice.removeEventListener(type, listener);
        }
      };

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

    getSummary: () => (mounted ? shown : null),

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
