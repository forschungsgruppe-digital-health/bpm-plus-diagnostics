/**
 * The DOM of the canvas counter.
 *
 * ```html
 * <div class="bpd-counter bpd-counter--error" data-severity="error">
 *   <button type="button" class="bpd-counter__button"
 *           aria-pressed="true" title="Show or hide the markers">
 *     <svg class="bpd-icon bpd-icon--error" aria-hidden="true">…</svg>
 *     <span class="bpd-counter__text">1 error, 2 warnings, 2 infos</span>
 *   </button>
 * </div>
 * ```
 *
 * The counter is a toggle button. `aria-pressed` is `true` while the markers
 * are shown. The counts are the accessible name of the button. The `title` is
 * its description.
 *
 * This file imports no bpmn.io package.
 */
import { SEVERITIES } from '../core/severity.js';
import { createSeverityIcon } from './icons.js';
import { COUNTER_TEXTS, describeSeverityCounts, safeTranslate } from './texts.js';

/**
 * @typedef {import('../core/severity.js').Severity} Severity
 * @typedef {import('../core/severity.js').SeverityCounts} SeverityCounts
 * @typedef {import('./texts.js').Translate} Translate
 *
 * @typedef {Object} CounterOptions
 * @property {Document} document
 * @property {Translate} [translate]
 * @property {() => void} [onToggle]   called on a click and on Enter or Space
 *
 * @typedef {Object} CounterState
 * @property {Partial<SeverityCounts>} counts
 * @property {boolean} pressed   whether the markers are shown
 *
 * @typedef {Object} Counter
 * @property {HTMLElement} root
 * @property {HTMLButtonElement} button
 * @property {HTMLElement} text
 * @property {(state: CounterState) => void} update
 * @property {() => void} destroy
 */

const ROOT_CLASS = 'bpd-counter';
const OFF_CLASS = 'bpd-counter--off';

/**
 * Create a counter. It shows "No findings" until {@link Counter#update} is
 * called with counts.
 *
 * @param {CounterOptions} options
 *
 * @return {Counter}
 */
export function createCounter({ document, translate: hostTranslate, onToggle }) {
  const translate = safeTranslate(hostTranslate);

  const root = document.createElement('div');
  const button = document.createElement('button');
  const text = document.createElement('span');

  root.className = ROOT_CLASS;

  button.type = 'button';
  button.className = 'bpd-counter__button';

  text.className = 'bpd-counter__text';

  button.append(text);
  root.append(button);

  /** @type {Severity | null} */
  let shown = null;

  function onClick() {
    if (typeof onToggle === 'function') {
      onToggle();
    }
  }

  button.addEventListener('click', onClick);

  function update({ counts, pressed }) {
    const severity = SEVERITIES.find((known) => counts[known] > 0) || null;

    for (const known of SEVERITIES) {
      root.classList.toggle(`${ROOT_CLASS}--${known}`, known === severity);
    }

    root.classList.toggle(OFF_CLASS, !pressed);

    if (severity) {
      root.dataset.severity = severity;
    } else {
      delete root.dataset.severity;
    }

    // The icon is only replaced when the severity changes. The button keeps
    // its focus either way.
    if (severity !== shown) {
      const icon = button.querySelector('.bpd-icon');

      if (icon) {
        icon.remove();
      }

      if (severity) {
        button.prepend(createSeverityIcon(document, severity));
      }

      shown = severity;
    }

    button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    button.title = translate(COUNTER_TEXTS.toggle);

    text.textContent = describeSeverityCounts(counts, translate) || translate(COUNTER_TEXTS.empty);
  }

  update({ counts: {}, pressed: true });

  return {
    root,
    button,
    text,
    update,

    destroy() {
      button.removeEventListener('click', onClick);

      root.remove();
    }
  };
}
