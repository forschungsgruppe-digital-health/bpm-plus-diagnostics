/**
 * The DOM of one canvas marker and its findings list.
 *
 * ```html
 * <div class="bpd-marker bpd-marker--error" data-severity="error">
 *   <button type="button" class="bpd-marker__button"
 *           aria-label="2 errors, 1 warning" aria-describedby="bpd-marker-list-1">
 *     <svg class="bpd-icon bpd-icon--error" aria-hidden="true">…</svg>
 *   </button>
 *   <div class="bpd-marker__list" id="bpd-marker-list-1" role="tooltip" hidden>
 *     <ul class="bpd-marker__items">
 *       <li class="bpd-marker__item bpd-marker__item--error" data-severity="error">…</li>
 *     </ul>
 *   </div>
 * </div>
 * ```
 *
 * The list follows the tooltip pattern of the ARIA Authoring Practices. It
 * opens above the marker, or below it on a bottom corner, on hover and on focus.
 * Escape closes it. Near an edge of the canvas it opens to the other side. The
 * button references the list through `aria-describedby`, so assistive technology
 * reads the findings after the label. The pointer can move onto the list
 * (WCAG 1.4.13). The list waits a moment for it, because the straight way from
 * the marker to a message crosses the canvas.
 *
 * Messages are set as text. No finding can inject markup.
 *
 * This file imports no bpmn.io package.
 */
import { compareSeverity, maxSeverity, SEVERITIES } from '../core/severity.js';
import { createSeverityIcon } from './icons.js';
import { describeCounts, safeTranslate, severityName } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/severity.js').Severity} Severity
 * @typedef {import('./texts.js').Translate} Translate
 *
 * @typedef {Object} MarkerOptions
 * @property {Document} document
 * @property {Translate} [translate]
 * @property {() => ({ left: number, top: number, right: number, bottom: number } | null)} [getBoundary]
 *   the box that the open list should stay in, in viewport coordinates
 * @property {'above' | 'below'} [listSide]   the side on which the list opens if there is room.
 *   Default `'above'`
 *
 * @typedef {Object} Marker
 * @property {HTMLElement} root     the element to hand to the overlay
 * @property {HTMLButtonElement} button
 * @property {HTMLElement} list
 * @property {(findings: ReadonlyArray<Finding>) => void} update
 * @property {() => boolean} isOpen
 * @property {() => void} close     close the list until the pointer and the focus have left
 * @property {() => void} destroy
 */

const ROOT_CLASS = 'bpd-marker';
const OPEN_CLASS = 'bpd-marker--open';
const LIST_END_CLASS = 'bpd-marker__list--end';
const LIST_BELOW_CLASS = 'bpd-marker__list--below';

// How long a list stays open after the pointer has left, in milliseconds.
const CLOSE_DELAY = 250;

// Unique within the document, also across several editors on one page.
let listIds = 0;

// Closes the list that waits for the pointer. Another list that opens calls it.
let closeWaiting = null;

function createElement(document, name, className, text) {
  const node = document.createElement(name);

  node.className = className;

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
}

/**
 * Order findings for display. The most severe comes first. Findings of the
 * same severity keep their order.
 *
 * @param {ReadonlyArray<Finding>} findings
 *
 * @return {Finding[]}
 */
export function sortFindings(findings) {
  return [ ...findings ].sort((a, b) => compareSeverity(a.severity, b.severity));
}

function createItem(document, finding, translate) {
  const item = createElement(document, 'li', `bpd-marker__item bpd-marker__item--${finding.severity}`);

  item.dataset.severity = finding.severity;
  item.dataset.source = finding.source;

  const text = createElement(document, 'span', 'bpd-marker__text');

  // The icon is hidden from assistive technology. This text replaces it.
  text.append(
    createElement(document, 'span', 'bpd-visually-hidden', `${severityName(finding.severity, translate)}: `),
    createElement(document, 'span', 'bpd-marker__message', finding.message)
  );

  if (typeof finding.detail === 'string' && finding.detail) {
    text.append(' ', createElement(document, 'span', 'bpd-marker__detail', finding.detail));
  }

  text.append(' ', createElement(document, 'span', 'bpd-marker__source', finding.source));

  item.append(createSeverityIcon(document, finding.severity), text);

  return item;
}

/**
 * Create a marker. It shows nothing until {@link Marker#update} is called.
 *
 * @param {MarkerOptions} options
 *
 * @return {Marker}
 */
export function createMarker({ document, translate: hostTranslate, getBoundary, listSide = 'above' }) {
  const translate = safeTranslate(hostTranslate);

  const root = createElement(document, 'div', ROOT_CLASS);
  const button = createElement(document, 'button', 'bpd-marker__button');
  const list = createElement(document, 'div', 'bpd-marker__list');
  const items = createElement(document, 'ul', 'bpd-marker__items');

  button.type = 'button';

  list.id = `bpd-marker-list-${++listIds}`;
  list.setAttribute('role', 'tooltip');
  list.hidden = true;
  list.append(items);

  button.setAttribute('aria-describedby', list.id);

  root.append(button, list);

  let hovered = false;
  let focused = false;

  // Escape closes the list. It stays closed until pointer and focus have left.
  let dismissed = false;
  let open = false;

  // Runs while the list waits for the pointer to come back.
  let timer = null;

  function stopWaiting() {
    clearTimeout(timer);

    timer = null;

    if (closeWaiting === leave) {
      closeWaiting = null;
    }
  }

  function leave() {
    stopWaiting();

    hovered = false;
    sync();
  }

  function dismiss() {
    dismissed = true;

    // Move focus out of a scrolling list before hiding it.
    if (list.contains(document.activeElement)) {
      button.focus();
    }

    // The pointer of a list that waits has left already.
    if (timer === null) {
      sync();
    } else {
      leave();
    }
  }

  function onDocumentKeydown(event) {
    if (event.key !== 'Escape' || !open) {
      return;
    }

    dismiss();

    // With the focus in the marker the key press is used up. The editor must
    // not treat it as a second command. With the focus elsewhere the list
    // closes and the key press goes on.
    if (root.contains(event.target)) {
      event.stopPropagation();
      event.preventDefault();
    }
  }

  function place() {
    const prefersBelow = listSide === 'below';

    list.classList.remove(LIST_END_CLASS);
    list.classList.toggle(LIST_BELOW_CLASS, prefersBelow);
    list.style.transform = '';

    const boundary = typeof getBoundary === 'function' ? getBoundary() : null;

    if (!boundary) {
      return;
    }

    const box = list.getBoundingClientRect();
    const anchor = root.getBoundingClientRect();

    // Flip only if the other side has the room.
    if (box.right > boundary.right && anchor.right - box.width >= boundary.left) {
      list.classList.add(LIST_END_CLASS);
    }

    const roomAbove = anchor.top - box.height >= boundary.top;
    const roomBelow = anchor.bottom + box.height <= boundary.bottom;

    if (prefersBelow ? !roomBelow && roomAbove : !roomAbove && roomBelow) {
      list.classList.toggle(LIST_BELOW_CLASS);
    }

    // The list lines up with the marker. An edge of the canvas can still cut it,
    // because the edge cuts the marker or because the canvas is narrow. The list
    // moves back to the inside. If it is wider than the canvas, its start stays
    // visible. It does not follow a marker that is out of sight.
    if (anchor.right > boundary.left && anchor.left < boundary.right) {
      const { left, right } = list.getBoundingClientRect();
      const shift = Math.max(boundary.left - left, Math.min(boundary.right - right, 0));

      // The overlay can be scaled. The boxes are measured after the scaling.
      const scale = root.offsetWidth ? anchor.width / root.offsetWidth : 1;

      list.style.transform = shift ? `translateX(${shift / scale}px)` : '';
    }
  }

  function sync() {
    if (!hovered && !focused) {
      dismissed = false;
    }

    const next = (hovered || focused) && !dismissed;

    if (next === open) {
      return;
    }

    open = next;

    root.classList.toggle(OPEN_CLASS, open);
    list.hidden = !open;

    // The listener only exists while a list is open. Capture phase, so the
    // key reaches it before the keyboard handling of the editor.
    if (open) {
      closeWaiting?.();

      document.addEventListener('keydown', onDocumentKeydown, true);

      place();
    } else {
      document.removeEventListener('keydown', onDocumentKeydown, true);
    }
  }

  root.addEventListener('mouseenter', () => {
    stopWaiting();

    hovered = true;
    sync();
  });

  root.addEventListener('mouseleave', () => {
    if (!open || focused) {
      leave();

      return;
    }

    timer = setTimeout(leave, CLOSE_DELAY);
    closeWaiting = leave;
  });

  root.addEventListener('focusin', () => {
    focused = true;
    sync();
  });

  root.addEventListener('focusout', (event) => {
    if (event.relatedTarget && root.contains(event.relatedTarget)) {
      return;
    }

    focused = false;
    sync();
  });

  // A click or a key press on the button brings a dismissed list back.
  button.addEventListener('click', () => {
    if (dismissed) {
      dismissed = false;
      sync();
    }
  });

  return {
    root,
    button,
    list,

    update(findings) {
      const sorted = sortFindings(findings);
      const severity = maxSeverity(sorted.map((finding) => finding.severity));

      for (const known of SEVERITIES) {
        root.classList.toggle(`${ROOT_CLASS}--${known}`, known === severity);
      }

      if (severity) {
        root.dataset.severity = severity;
      } else {
        delete root.dataset.severity;
      }

      button.setAttribute('aria-label', describeCounts(sorted, translate));
      button.replaceChildren(...(severity ? [ createSeverityIcon(document, severity) ] : []));

      items.replaceChildren(...sorted.map((finding) => createItem(document, finding, translate)));

      if (open) {
        place();
      }
    },

    isOpen() {
      return open;
    },

    close() {
      if (open) {
        dismiss();
      }
    },

    destroy() {
      focused = false;
      leave();

      root.remove();
    }
  };
}
