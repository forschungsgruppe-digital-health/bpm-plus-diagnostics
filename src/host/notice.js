/**
 * The shared presentation of banner and toast.
 *
 * A notice shows a finding-like object: `{ severity, message, detail, action }`.
 * It has an icon, a text, at most one action and a close button.
 *
 * Every value is written through `textContent`. No markup string is parsed.
 * This file imports no bpmn.io package.
 */
import { createCloseIcon, createSeverityIcon } from './icons.js';
import { HOST_TEXTS, severityPrefix } from './translate.js';

/**
 * @typedef {import('./translate.js').Translate} Translate
 *
 * @typedef {Object} NoticeAction
 * @property {string} label
 * @property {() => void} onClick
 *
 * @typedef {Object} NoticeOptions
 * @property {'banner' | 'toast'} kind
 * @property {'error' | 'warning' | 'info'} severity
 * @property {string} message
 * @property {string} [detail]
 * @property {NoticeAction} [action]   at most one
 * @property {() => void} onClose
 * @property {Translate} translate
 *
 * @typedef {Object} Notice
 * @property {HTMLElement} element
 * @property {HTMLButtonElement | null} actionButton
 * @property {HTMLButtonElement} closeButton
 */

/**
 * Create an element with a class and a text.
 *
 * @param {Document} document
 * @param {string} tag
 * @param {string} className
 * @param {string} [text]
 *
 * @return {HTMLElement}
 */
export function createElement(document, tag, className, text) {
  const node = document.createElement(tag);

  node.className = className;

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
}

/**
 * Check the container of a renderer.
 *
 * @param {unknown} container
 * @param {string} caller
 *
 * @return {HTMLElement}
 */
export function requireContainer(container, caller) {
  if (
    !container ||
    container.nodeType !== 1 ||
    typeof container.appendChild !== 'function' ||
    !container.ownerDocument
  ) {
    throw new TypeError(`${caller} needs "container", a DOM element that the host owns.`);
  }

  return /** @type {HTMLElement} */ (container);
}

/**
 * Tell whether a value can be shown as an action.
 *
 * @param {unknown} action
 *
 * @return {action is NoticeAction}
 */
export function isAction(action) {
  return Boolean(action) &&
    typeof action.label === 'string' &&
    action.label.trim() !== '' &&
    typeof action.onClick === 'function';
}

/**
 * Create a notice.
 *
 * @param {Document} document
 * @param {NoticeOptions} options
 *
 * @return {Notice}
 */
export function createNotice(document, options) {
  const { kind, severity, message, detail, action, onClose, translate } = options;

  const element = createElement(document, 'div', `bpd-notice bpd-notice--${kind} bpd-notice--${severity}`);

  element.appendChild(createSeverityIcon(document, severity));

  const body = createElement(document, 'div', 'bpd-notice__body');

  const messageNode = createElement(document, 'p', 'bpd-notice__message');

  // The severity as text. A screen reader does not see the shape of the icon.
  messageNode.appendChild(
    createElement(document, 'span', 'bpd-notice__severity', `${severityPrefix(severity, translate)} `)
  );
  messageNode.appendChild(createElement(document, 'span', 'bpd-notice__text', message));

  body.appendChild(messageNode);

  if (typeof detail === 'string' && detail.trim()) {
    body.appendChild(createElement(document, 'p', 'bpd-notice__detail', detail));
  }

  element.appendChild(body);

  let actionButton = null;

  if (isAction(action)) {
    actionButton = /** @type {HTMLButtonElement} */ (
      createElement(document, 'button', 'bpd-notice__action', action.label)
    );
    actionButton.type = 'button';
    actionButton.addEventListener('click', () => action.onClick());

    element.appendChild(actionButton);
  }

  const closeButton = /** @type {HTMLButtonElement} */ (createElement(document, 'button', 'bpd-notice__close'));

  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', translate(HOST_TEXTS.CLOSE));
  closeButton.appendChild(createCloseIcon(document));
  closeButton.addEventListener('click', () => onClose());

  element.appendChild(closeButton);

  return { element, actionButton, closeButton };
}

/**
 * The live region role of a severity. An error interrupts, everything else
 * waits for a pause.
 *
 * @param {'error' | 'warning' | 'info'} severity
 *
 * @return {'alert' | 'status'}
 */
export function roleOf(severity) {
  return severity === 'error' ? 'alert' : 'status';
}
