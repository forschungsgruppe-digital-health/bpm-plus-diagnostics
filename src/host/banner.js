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
import { safeTranslate } from '../core/safe-translate.js';
import { compareSeverity, isSeverity } from '../core/severity.js';
import { isDiagnosticsStore } from '../core/store.js';
import { isAction } from '../shared/action.js';

import { createNotice, requireContainer, roleOf } from './notice.js';
import { requireRenderHook, resolveNotice } from './render.js';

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
 * @typedef {Object} BannerRenderContext
 * @property {BannerFinding} finding   the finding that the banner is about to show
 * @property {'error' | 'warning' | 'info'} severity   the severity of the finding
 * @property {() => HTMLElement} createDefault   the default notice. Built on the first call.
 * @property {Translate} translate
 * @property {() => void} close   closes the banner, like the close button
 *
 * @typedef {Object} BannerOptions
 * @property {HTMLElement} container   the element that receives the banner
 * @property {Object} [diagnostics]   the service `bpmPlusDiagnostics` or a findings store
 * @property {{ on: Function, off: Function }} [eventBus]   an event bus that fires `bpmPlusDiagnostics.changed`
 * @property {Translate} [translate]   the diagram-js `translate` service
 * @property {(finding: BannerFinding) => void} [onClose]   called after the user closed the banner
 * @property {(context: BannerRenderContext) => import('./render.js').RenderResult} [render]
 *   the render hook. It adjusts, replaces or suppresses the notice of a finding.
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

  const hook = requireRenderHook(options.render);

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

  // The findings that the render hook suppressed, by key. A finding that
  // still looks the same is not handed to the hook again. A key that goes
  // away is forgotten.
  const suppressed = new Map();

  let destroyed = false;

  // Stands for the notice that the banner shows.
  let mounted = null;

  // The notice of a finding. Its element is `null` if the render hook
  // suppressed the finding.
  const noticeOf = (finding) => {
    const token = {};

    const notice = resolveNotice({
      hook,
      kind: 'banner',
      region: element,
      context: {
        finding,
        severity: finding.severity,
        translate,

        // A close control of an older notice must not close its successor.
        close() {
          if (mounted === token) {
            close();
          }
        }
      },
      build: () => createNotice(document, {
        kind: 'banner',
        severity: finding.severity,
        message: finding.message,
        detail: finding.detail,
        action: finding.action,
        onClose: close,
        translate
      }).element
    });

    return { notice, token };
  };

  let rendering = false;
  let stale = false;

  const renderOnce = () => {
    let open = candidates.filter((finding) => !dismissed.has(finding.key));

    for (;;) {
      const next = pick(open, arrival);

      if (next && isSuppressed(suppressed, next)) {
        open = open.filter((finding) => finding !== next);

        continue;
      }

      if (sameView(shown, next)) {
        shown = next;

        return;
      }

      const { notice, token } = next ? noticeOf(next) : { notice: null, token: null };

      // The render hook destroyed the banner.
      if (destroyed) {
        return;
      }

      // A suppressed finding makes room for the next one.
      if (next && !notice) {

        // The render hook may have removed the finding in the meantime.
        if (arrival.has(next.key)) {
          suppressed.set(next.key, next);
        }

        // The render hook changed the findings. The next pass decides.
        if (stale) {
          return;
        }

        open = open.filter((finding) => finding !== next);

        continue;
      }

      shown = next;
      mounted = token;
      element.replaceChildren();

      if (!next) {
        return;
      }

      // The role is set before the content. `alert` interrupts, `status` waits.
      element.setAttribute('role', roleOf(next.severity));

      element.appendChild(notice);

      return;
    }
  };

  // A render hook may change the findings of the banner or close it. Such a
  // change is rendered after the running pass, never inside it.
  const render = () => {
    if (rendering) {
      stale = true;

      return;
    }

    rendering = true;

    try {
      do {
        stale = false;

        renderOnce();
      } while (stale && !destroyed);
    } finally {
      rendering = false;
    }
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
        suppressed.delete(key);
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
      mounted = null;
      candidates = [];
      suppressed.clear();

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

// A finding that the render hook suppressed and that still looks the same.
// A finding that looks different is handed to the hook again.
function isSuppressed(suppressed, finding) {
  const before = suppressed.get(finding.key);

  if (!before) {
    return false;
  }

  if (!sameView(before, finding)) {
    suppressed.delete(finding.key);

    return false;
  }

  suppressed.set(finding.key, finding);

  return true;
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
