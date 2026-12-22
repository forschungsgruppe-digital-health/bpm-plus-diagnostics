/**
 * The default renderer of the system status banner (sketch number 1).
 *
 * It shows findings with the scope `application`. At most one banner is
 * visible. The most severe finding wins. The newest wins among equals.
 *
 * The host creates the banner. Nothing here runs on import.
 * This file imports no bpmn.io package.
 */
import { dedupeFindings } from '../core/dedupe.js';
import { CHANGED_EVENT } from '../core/names.js';
import { compareSeverity, isSeverity } from '../core/severity.js';
import { isDiagnosticsStore } from '../core/store.js';

import { createNotice, isAction, requireContainer, roleOf } from './notice.js';
import { safeTranslate } from './translate.js';

/**
 * @typedef {import('./translate.js').Translate} Translate
 *
 * @typedef {Object} BannerFinding
 * @property {string} key   stable de-duplication key
 * @property {'error' | 'warning' | 'info'} severity
 * @property {string} message   translated, user-facing
 * @property {string} [detail]
 * @property {{ label: string, onClick: () => void }} [action]   at most one
 * @property {{ type: string }} [scope]
 *
 * @typedef {Object} BannerOptions
 * @property {HTMLElement} container   the element that receives the banner
 * @property {Object} [diagnostics]   the service `bpmPlusDiagnostics` or a findings store
 * @property {{ on: Function, off: Function }} [eventBus]   an event bus that fires `bpmPlusDiagnostics.changed`
 * @property {Translate} [translate]   the diagram-js `translate` service
 * @property {(finding: BannerFinding) => void} [onClose]   called after the user closed the banner
 */

/**
 * Create the banner and mount it into the container.
 *
 * The banner follows `diagnostics` if it is given, else `eventBus`. Without
 * both the host passes the findings to `set()`.
 *
 * @param {BannerOptions} options
 *
 * @return {{
 *   element: HTMLElement,
 *   getFinding: () => BannerFinding | null,
 *   set: (findings: Iterable<BannerFinding>) => void,
 *   close: () => void,
 *   destroy: () => void
 * }}
 */
export function createBanner(options) {
  const { diagnostics, eventBus, onClose } = options || {};

  const container = requireContainer(options && options.container, 'createBanner()');
  const store = diagnostics === undefined || diagnostics === null ? null : storeOf(diagnostics);

  if (!store && eventBus !== undefined && eventBus !== null && !isEventBus(eventBus)) {
    throw new TypeError('"eventBus" must be an event bus with "on" and "off".');
  }

  if (onClose !== undefined && onClose !== null && typeof onClose !== 'function') {
    throw new TypeError('"onClose" must be a function.');
  }

  const document = container.ownerDocument;
  const translate = safeTranslate(options.translate);

  // The live region. It stays in the document and never has a box of its own.
  // A screen reader announces what appears inside it.
  const element = document.createElement('div');

  element.className = 'bpd-banner';
  element.setAttribute('role', 'status');

  container.appendChild(element);

  /** @type {BannerFinding[]} */
  let candidates = [];

  /** @type {BannerFinding | null} */
  let shown = null;

  // The order in which the keys arrived. A key that goes away is forgotten.
  const arrival = new Map();
  let counter = 0;

  // The keys that the user closed. A key that goes away is forgotten.
  const dismissed = new Set();

  let destroyed = false;

  const render = () => {
    const next = pick(candidates.filter((finding) => !dismissed.has(finding.key)), arrival);

    if (sameView(shown, next)) {
      shown = next;

      return;
    }

    shown = next;
    element.replaceChildren();

    if (!next) {
      return;
    }

    // The role is set before the content. `alert` interrupts, `status` waits.
    element.setAttribute('role', roleOf(next.severity));

    element.appendChild(createNotice(document, {
      kind: 'banner',
      severity: next.severity,
      message: next.message,
      detail: next.detail,
      action: next.action,
      onClose: close,
      translate
    }).element);
  };

  const update = (findings) => {
    if (destroyed) {
      return;
    }

    candidates = dedupeFindings(findings);

    const keys = new Set(candidates.map((finding) => finding.key));

    for (const key of [ ...arrival.keys() ]) {
      if (!keys.has(key)) {
        arrival.delete(key);
        dismissed.delete(key);
      }
    }

    for (const key of keys) {
      if (!arrival.has(key)) {
        arrival.set(key, ++counter);
      }
    }

    render();
  };

  function close() {
    if (destroyed || !shown) {
      return;
    }

    const closed = shown;

    // The banner as a whole is closed. A less severe finding does not move up.
    for (const finding of candidates) {
      dismissed.add(finding.key);
    }

    render();

    if (onClose) {
      onClose(closed);
    }
  }

  const onChanged = (event) => update(applicationFindings(event && event.findings));

  let unbind = () => {};

  if (store) {
    unbind = store.subscribe((change) => update(applicationFindings(change.findings)));

    update(applicationFindings(store.getAll()));
  } else if (eventBus) {
    eventBus.on(CHANGED_EVENT, onChanged);

    unbind = () => eventBus.off(CHANGED_EVENT, onChanged);
  }

  return {
    element,

    getFinding: () => shown,

    set(findings) {
      update(checked(findings));
    },

    close,

    destroy() {
      if (destroyed) {
        return;
      }

      destroyed = true;
      shown = null;
      candidates = [];

      unbind();
      element.replaceChildren();
      element.remove();
    }
  };
}

// The store behind `diagnostics`. The service hands out its store.
function storeOf(diagnostics) {
  if (isDiagnosticsStore(diagnostics)) {
    return diagnostics;
  }

  const store = typeof diagnostics.getStore === 'function' ? diagnostics.getStore() : null;

  if (!isDiagnosticsStore(store)) {
    throw new TypeError('"diagnostics" must be the service "bpmPlusDiagnostics" or a findings store.');
  }

  return store;
}

function isEventBus(value) {
  return typeof value.on === 'function' && typeof value.off === 'function';
}

function applicationFindings(findings) {
  return [ ...(findings || []) ].filter((finding) => finding.scope && finding.scope.type === 'application');
}

// Findings that the host passes in by hand. They need no scope.
function checked(findings) {
  const list = [ ...(findings || []) ];

  for (const finding of list) {
    if (
      !finding ||
      typeof finding.key !== 'string' || !finding.key ||
      typeof finding.message !== 'string' || !finding.message ||
      !isSeverity(finding.severity)
    ) {
      throw new TypeError('A banner finding needs "key", "message" and a "severity" of the contract.');
    }
  }

  return list;
}

// The most severe finding wins. The newest wins among equals.
function pick(findings, arrival) {
  let best = null;

  for (const finding of findings) {
    if (!best) {
      best = finding;

      continue;
    }

    const order = compareSeverity(finding.severity, best.severity);

    if (order < 0 || (order === 0 && arrival.get(finding.key) > arrival.get(best.key))) {
      best = finding;
    }
  }

  return best;
}

// A finding that looks the same is not rendered again. A screen reader would
// announce it a second time.
function sameView(a, b) {
  if (a === b) {
    return true;
  }

  if (!a || !b) {
    return false;
  }

  const actionA = isAction(a.action) ? a.action : null;
  const actionB = isAction(b.action) ? b.action : null;

  return a.key === b.key &&
    a.severity === b.severity &&
    a.message === b.message &&
    (a.detail || '') === (b.detail || '') &&
    (actionA && actionA.label) === (actionB && actionB.label) &&
    (actionA && actionA.onClick) === (actionB && actionB.onClick);
}
