/**
 * The panel adapter (ADR-0003). It shows findings at the entries of the
 * properties panel.
 *
 * The panel events `propertiesPanel.setDiagnostics` and
 * `propertiesPanel.setErrors` replace the whole map. Several senders overwrite
 * each other. In the mode `owner` the adapter is the only sender that reaches
 * the panel. It takes foreign events over as findings of the source `external`
 * and sends the merged map.
 *
 * Exception to K7: in the mode `owner` the adapter listens to both panel
 * events with a high priority and stops foreign ones. This is the only place
 * where the library changes what other modules observe. It uses the public
 * event bus API. It patches no object and no prototype.
 *
 * This file imports no bpmn.io package.
 */
import { CHANGED_EVENT, CONFIG_KEY, PANEL_EVENT_MARKER, SOURCES } from '../core/names.js';

import {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT,
  isInterceptedFinding,
  pickMostSevere,
  readPanelPayload,
  sameDiagnostic,
  sameDiagnosticsMap,
  toDiagnostic,
  toErrorsMap
} from './diagnostics.js';

import { describeWithCheckedAt, interpolate } from './checkedAt.js';
import { resolveEntryIds } from './entries.js';
import { collectMirroredHints, normalizeMirrorRules, resolveMirrorEntryIds } from './mirror.js';
import { PANEL_TEXTS } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('./diagnostics.js').Diagnostic} Diagnostic
 * @typedef {import('./diagnostics.js').DiagnosticsMap} DiagnosticsMap
 * @typedef {import('./entries.js').FallbackEntryId} FallbackEntryId
 *
 * @typedef {'owner' | 'consumer'} PanelMode
 * @typedef {'auto' | 'diagnostics' | 'errors'} PanelChannel
 *
 * @typedef {Object} PanelAdapterConfig
 * @property {PanelMode} [mode]   the default is `owner`
 * @property {PanelChannel} [channel]   the default is `auto`
 * @property {FallbackEntryId} [fallbackEntryId]   the entry of findings that resolve to none
 * @property {import('./mirror.js').MirrorRule | import('./mirror.js').MirrorRule[]} [mirror]
 *   the entries that show application findings as hints
 * @property {import('./checkedAt.js').CheckedAtFormatter | false} [formatCheckedAt]
 *   formats the check time. `false` hides it.
 */

/**
 * The config key below `config.bpmPlusDiagnostics`.
 */
export const PANEL_CONFIG_KEY = 'propertiesPanel';

/**
 * The compatibility modes.
 */
export const PANEL_MODES = Object.freeze({
  OWNER: 'owner',
  CONSUMER: 'consumer'
});

/**
 * The channels to the panel.
 *
 * - `auto` sends `setErrors` first and `setDiagnostics` second. A panel with
 *   `setDiagnostics` ends with the full map. A panel without it ignores the
 *   second event and shows the errors. No detection is needed.
 * - `diagnostics` sends `setDiagnostics` only.
 * - `errors` sends `setErrors` only.
 */
export const PANEL_CHANNELS = Object.freeze({
  AUTO: 'auto',
  DIAGNOSTICS: 'diagnostics',
  ERRORS: 'errors'
});

/**
 * The priority of the listeners that intercept foreign panel events. The panel
 * listens with the diagram-js default priority 1000.
 */
export const INTERCEPT_PRIORITY = 5000;

// How many diagnostics the adapter remembers per entry to recognise echoes.
const ECHO_MEMORY = 8;

// Above the default priority. The adapter sends the map of the new element
// before the panel and its entries react to the selection change.
const SELECTION_PRIORITY = 1500;

// Above the default priority. The core service stops writing at the default
// priority of `diagram.destroy`. The adapter withdraws its snapshots before.
const CLEANUP_PRIORITY = 2000;

let owners = 0;

// The name of one adapter inside a shared store. Two copies of this library
// may write to the same store, so a counter alone is not enough.
function createOwnerId() {
  return `panel-${++owners}-${Math.random().toString(36).slice(2, 8)}`;
}

export default class PanelAdapter {

  /**
   * @param {{ on: Function, fire: Function }} eventBus
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   * @param {import('../core/BpmPlusDiagnostics.js').default} bpmPlusDiagnostics
   * @param {Object} [config]   the diagram options. The adapter reads `config.bpmPlusDiagnostics.propertiesPanel`.
   */
  constructor(eventBus, injector, bpmPlusDiagnostics, config) {
    const options = readOptions(config);

    this._eventBus = eventBus;
    this._injector = injector;
    this._diagnostics = bpmPlusDiagnostics;

    /** @type {PanelMode} */
    this._mode = options.mode;

    /** @type {PanelChannel} */
    this._channel = options.channel;

    this._fallbackEntryId = options.fallbackEntryId;

    this._mirrorRules = options.mirror;

    this._formatCheckedAt = options.formatCheckedAt;

    /**
     * Tells the foreign snapshots of this adapter apart from those of another
     * adapter. Diagrams that share a store also share the source `external`.
     * dmn-js runs one diagram per view. Empty without a shared store.
     *
     * @type {string}
     */
    this._ownerId = options.shared ? createOwnerId() : '';

    // The panel is an optional peer. Without it the adapter stays inert (K4).
    this._propertiesPanel = injector.get('propertiesPanel', false) || null;

    this._translate = injector.get('translate', false) || interpolate;

    /** The root element that the canvas shows. */
    this._root = null;

    /**
     * What the panel holds: the map that was sent last, the element it was
     * computed for and the finding behind each entry.
     *
     * @type {{ elementId: string | null, diagnostics: DiagnosticsMap, winners: Record<string, Finding> } | null}
     */
    this._sent = null;

    /**
     * What a sender of each foreign event may have read from the panel while
     * it shows the current element: every diagnostic that the adapter sent
     * and that did not come from that sender itself. See `_isEcho`.
     *
     * @type {{ elementId: string | null, byEvent: Record<string, Map<string, Diagnostic[]>> }}
     */
    this._echoable = { elementId: null, byEvent: {} };

    this._storing = false;
    this._destroyed = false;

    if (!this._propertiesPanel) {
      return;
    }

    // `canvas.getRootElement()` creates an implicit root if there is none.
    // The event has no such side effect.
    eventBus.on('root.set', (event) => {
      this._root = event.element || null;
    });

    if (this._mode !== PANEL_MODES.OWNER) {
      return;
    }

    eventBus.on(SET_ERRORS_EVENT, INTERCEPT_PRIORITY, (event) => {
      this._intercept(SET_ERRORS_EVENT, event, event.errors);
    });

    eventBus.on(SET_DIAGNOSTICS_EVENT, INTERCEPT_PRIORITY, (event) => {
      this._intercept(SET_DIAGNOSTICS_EVENT, event, event.diagnostics);
    });

    eventBus.on(CHANGED_EVENT, () => {

      // The adapter stores foreign messages itself. It sends once, after that.
      if (!this._storing) {
        this._refresh(false);
      }
    });

    eventBus.on('selection.changed', SELECTION_PRIORITY, () => {
      this._refresh(false);
    });

    eventBus.on([ 'root.set', 'import.done' ], () => {
      this._refresh(false);
    });

    // The panel subscribes when it renders. It misses every earlier event.
    eventBus.on([ 'propertiesPanel.attach', 'propertiesPanel.rendered' ], () => {
      this._refresh(true);
    });

    // The foreign snapshot describes a panel that shows an element of this
    // diagram. It goes with the diagram. A shared store would keep it.
    eventBus.on([ 'diagram.clear', 'diagram.destroy' ], CLEANUP_PRIORITY, () => {
      this._dropOwnForeign();
    });

    eventBus.on('diagram.destroy', () => {
      this._destroyed = true;
    });
  }

  /**
   * The compatibility mode.
   *
   * @return {PanelMode}
   */
  getMode() {
    return this._mode;
  }

  /**
   * The channel to the panel.
   *
   * @return {PanelChannel}
   */
  getChannel() {
    return this._channel;
  }

  /**
   * Tell whether the adapter sends to the panel. It does so in the mode
   * `owner` and only if the service `propertiesPanel` exists.
   *
   * @return {boolean}
   */
  isActive() {
    return Boolean(this._propertiesPanel) && this._mode === PANEL_MODES.OWNER && !this._destroyed;
  }

  /**
   * The element that the panel shows. This is the selected element or, without
   * a selection, the root element. A label stands for its target.
   *
   * @return {Object | null} `null` for several selected elements and without a diagram
   */
  getPanelElement() {
    const selection = this._injector.get('selection', false);

    const selected = (selection && selection.get()) || [];

    if (selected.length > 1) {
      return null;
    }

    let element = selected[0] || this._root;

    if (element && element.labelTarget) {
      element = element.labelTarget;
    }

    if (!element || typeof element.id !== 'string' || !element.id) {
      return null;
    }

    if (element.isImplicit || element.id === '__implicitroot') {
      return null;
    }

    return element;
  }

  /**
   * Resolve the entries at which a finding appears. See {@link resolveEntryIds}.
   *
   * @param {Finding} finding
   * @param {Object} [element]   the diagram element. `propertiesPanel.getEntryId` needs it.
   *
   * @return {string[]}
   */
  resolveEntryIds(finding, element) {
    const propertiesPanel = this._propertiesPanel;

    // `getEntryId` exists from bpmn-js-properties-panel 5.63.0 on.
    const getEntryId = propertiesPanel && typeof propertiesPanel.getEntryId === 'function'
      ? (target, path) => propertiesPanel.getEntryId(target, path)
      : undefined;

    return resolveEntryIds(finding, {
      element,
      getEntryId,
      fallbackEntryId: this._fallbackEntryId
    });
  }

  /**
   * The entries at which an application finding is mirrored as a hint. The
   * option `mirror` names them.
   *
   * @param {Finding} finding
   * @param {Object} [element]   the diagram element. A rule with a function reads it.
   *
   * @return {string[]} empty for a finding with another scope
   */
  getMirrorEntryIds(finding, element) {
    return resolveMirrorEntryIds(this._mirrorRules, finding, element);
  }

  /**
   * The diagnostics map of an element. It holds one diagnostic per entry. The
   * most severe finding of an entry wins. Among findings of the same severity
   * a foreign panel message wins. A mirrored hint comes last.
   *
   * In the mode `consumer` the owner of the panel map merges this into its map.
   *
   * @param {Object} [element]   the default is the element that the panel shows
   *
   * @return {DiagnosticsMap} a new map
   */
  getDiagnostics(element = this.getPanelElement()) {
    return { ...this._compute(element).diagnostics };
  }

  /**
   * Compute the map again and send it, even if it did not change.
   * Does nothing unless the adapter is active.
   */
  refresh() {
    this._refresh(true);
  }

  /**
   * @param {Object | null | undefined} element
   *
   * @return {{ diagnostics: DiagnosticsMap, winners: Record<string, Finding> }}
   */
  _compute(element) {
    const diagnostics = {};
    const winners = {};

    if (!element || typeof element.id !== 'string') {
      return { diagnostics, winners };
    }

    /** @type {Map<string, Finding[]>} */
    const byEntry = new Map();

    for (const finding of this._diagnostics.getByElement(element.id)) {

      // The snapshot of another panel belongs to that panel only.
      if (isInterceptedFinding(finding) && !this._owns(finding)) {
        continue;
      }

      for (const entryId of this.resolveEntryIds(finding, element)) {
        if (!byEntry.has(entryId)) {
          byEntry.set(entryId, []);
        }

        byEntry.get(entryId).push(finding);
      }
    }

    // An application finding shows as one hint at each configured entry. The
    // core service has de-duplicated the findings by key already.
    const hints = this._mirrorRules.length
      ? collectMirroredHints(this._mirrorRules, this._diagnostics.getAll(), element)
      : new Map();

    for (const entryId of hints.keys()) {
      if (!byEntry.has(entryId)) {
        byEntry.set(entryId, []);
      }
    }

    const options = { describe: (finding) => this._message(finding) };

    for (const [ entryId, findings ] of byEntry) {

      // Among findings of the same severity a foreign panel message wins. Its
      // sender then sees its own message in the panel. Senders like the hook
      // of bpmn-extension-medical-terminology withdraw a message only as long
      // as the panel still shows it.
      const winner = pickMostSevere([
        ...findings.filter(isInterceptedFinding),
        ...findings.filter((finding) => !isInterceptedFinding(finding)),

        // The hint is the weakest candidate. A finding of the entry itself
        // covers it, also one with the severity `info`.
        ...(hints.has(entryId) ? [ hints.get(entryId) ] : [])
      ]);

      winners[entryId] = winner;
      diagnostics[entryId] = toDiagnostic(winner, options);
    }

    return { diagnostics, winners };
  }

  /**
   * @param {boolean} force   send even if the panel holds the same map
   */
  _refresh(force) {
    if (!this.isActive()) {
      return;
    }

    const element = this.getPanelElement();
    const elementId = element ? element.id : null;

    this._dropForeignOfOtherElements(elementId);

    const { diagnostics, winners } = this._compute(element);

    const sent = this._sent;

    if (!force && sent && sameDiagnosticsMap(sent.diagnostics, diagnostics)) {

      // The panel holds this map already. Only the bookkeeping moves on. The
      // object stays the same, a running send relies on that.
      sent.elementId = elementId;
      sent.winners = winners;

      this._remember(elementId, diagnostics, winners);

      return;
    }

    const state = this._sent = { elementId, diagnostics, winners };

    this._remember(elementId, diagnostics, winners);

    // Every own event carries the marker. The adapter ignores marked events,
    // so its own events never come back as foreign ones.
    if (this._channel !== PANEL_CHANNELS.DIAGNOSTICS) {
      this._eventBus.fire(SET_ERRORS_EVENT, {
        errors: toErrorsMap(diagnostics),
        [PANEL_EVENT_MARKER]: true
      });
    }

    // A listener of the first event may have caused a newer map.
    if (this._sent !== state) {
      return;
    }

    if (this._channel !== PANEL_CHANNELS.ERRORS) {
      this._eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { ...diagnostics },
        [PANEL_EVENT_MARKER]: true
      });
    }
  }

  /**
   * Take a foreign panel event over.
   *
   * @param {string} eventName
   * @param {{ stopPropagation: () => void }} event
   * @param {unknown} payload
   */
  _intercept(eventName, event, payload) {
    if (!this.isActive() || event[PANEL_EVENT_MARKER]) {
      return;
    }

    const element = this.getPanelElement();

    if (!element) {

      // The panel shows no single element, so the map cannot be bound to one.
      // The event passes. The next own event replaces it.
      this._sent = null;
      this._echoable = { elementId: null, byEvent: {} };

      return;
    }

    const elementId = element.id;

    // The panel never renders the partial foreign map.
    event.stopPropagation();

    const counts = new Map();
    const findings = [];

    for (const { entryId, diagnostic } of readPanelPayload(eventName, payload)) {
      if (this._isEcho(eventName, elementId, entryId, diagnostic)) {
        continue;
      }

      const count = counts.get(entryId) || 0;

      counts.set(entryId, count + 1);

      findings.push({
        key: `${this._keyPrefix()}${eventName}:${elementId}:${entryId}${count ? `:${count}` : ''}`,
        severity: diagnostic.severity,
        scope: { type: 'entry', elementId, entryId },
        message: this._describe(diagnostic),
        ...(isFindingAction(diagnostic.action) ? { action: diagnostic.action } : {}),

        // Not part of the contract. They let the adapter send the diagnostic
        // back unchanged and tell the two foreign events apart.
        panelEvent: eventName,
        panelOwner: this._ownerId,
        diagnostic
      });
    }

    // One snapshot per foreign event name. The other one stays. So does
    // everything that another adapter or another producer holds in the source.
    const others = this._diagnostics.getBySource(SOURCES.EXTERNAL).filter(
      (finding) => !this._owns(finding) || finding.panelEvent !== eventName
    );

    this._store([ ...others, ...findings ]);

    this._refresh(false);
  }

  /**
   * Remember what the senders of foreign events can read from the panel. The
   * memory covers the time in which the panel shows one element.
   *
   * @param {string | null} elementId
   * @param {DiagnosticsMap} diagnostics
   * @param {Record<string, Finding>} winners
   */
  _remember(elementId, diagnostics, winners) {
    if (this._echoable.elementId !== elementId) {
      this._echoable = { elementId, byEvent: {} };
    }

    const { byEvent } = this._echoable;

    for (const eventName of [ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ]) {
      const byEntry = byEvent[eventName] || (byEvent[eventName] = new Map());

      for (const [ entryId, diagnostic ] of Object.entries(diagnostics)) {
        const winner = winners[entryId];

        // The message of the sender itself is no echo. The sender repeats it
        // to keep it and omits it to remove it.
        if (isInterceptedFinding(winner) && winner.panelEvent === eventName) {
          continue;
        }

        const known = byEntry.get(entryId) || [];

        if (known.some((other) => sameDiagnostic(other, diagnostic))) {
          continue;
        }

        byEntry.set(entryId, [ ...known, diagnostic ].slice(-ECHO_MEMORY));
      }
    }
  }

  /**
   * Tell whether a foreign entry repeats what the adapter sent. Some senders
   * read the complete map from the panel and send it back.
   *
   * Such a sender may also send an older message back. The hook of
   * bpmn-extension-medical-terminology keeps the message that it displaced at
   * an entry and restores it when its own error goes away. So every message
   * counts that the adapter sent for the entry since the panel shows the
   * element, unless it came from the same foreign event.
   */
  _isEcho(eventName, elementId, entryId, diagnostic) {
    const echoable = this._echoable;

    if (!this._sent || this._sent.elementId !== elementId || echoable.elementId !== elementId) {
      return false;
    }

    const byEntry = echoable.byEvent[eventName];
    const known = (byEntry && byEntry.get(entryId)) || [];

    // `setErrors` carries the message only.
    if (eventName === SET_ERRORS_EVENT) {
      return known.some(
        (shown) => shown.severity === 'error' && (shown.message || '') === diagnostic.message
      );
    }

    return known.some((shown) => sameDiagnostic(shown, diagnostic));
  }

  /**
   * A foreign map belongs to the element that the panel showed when it
   * arrived. It goes away when the panel shows another element.
   */
  _dropForeignOfOtherElements(elementId) {
    const external = this._diagnostics.getBySource(SOURCES.EXTERNAL);

    const kept = external.filter(
      (finding) => !this._owns(finding) || finding.scope.elementId === elementId
    );

    if (kept.length !== external.length) {
      this._store(kept);
    }
  }

  /**
   * Withdraw every foreign snapshot of this adapter.
   */
  _dropOwnForeign() {
    if (!this.isActive()) {
      return;
    }

    const external = this._diagnostics.getBySource(SOURCES.EXTERNAL);

    const kept = external.filter((finding) => !this._owns(finding));

    if (kept.length !== external.length) {
      this._store(kept);
    }
  }

  /**
   * Tell whether this adapter took a finding over from its panel. A snapshot
   * without an owner comes from a diagram with a store of its own.
   */
  _owns(finding) {
    return isInterceptedFinding(finding) && (finding.panelOwner || '') === this._ownerId;
  }

  // The owner is part of the key. Two views can show an element with the same
  // id, and a key occurs once per source.
  _keyPrefix() {
    return `${SOURCES.EXTERNAL}:${this._ownerId ? `${this._ownerId}:` : ''}`;
  }

  _store(findings) {

    // The change event of this call must not start a second send.
    this._storing = true;

    try {
      this._diagnostics.set(SOURCES.EXTERNAL, findings);
    } finally {
      this._storing = false;
    }
  }

  // The message of an own finding in the panel. It ends with the check time.
  _message(finding) {
    return describeWithCheckedAt(finding, {
      translate: this._translate,
      formatCheckedAt: this._formatCheckedAt
    });
  }

  // A finding needs a message. A diagnostic may come without one.
  _describe(diagnostic) {
    return diagnostic.message
      || (diagnostic.action && typeof diagnostic.action.label === 'string' && diagnostic.action.label)
      || this._translate(PANEL_TEXTS.NO_MESSAGE);
  }
}

PanelAdapter.$inject = [ 'eventBus', 'injector', 'bpmPlusDiagnostics', 'config' ];

// The contract accepts an action with a label and a handler only.
function isFindingAction(action) {
  return typeof action === 'object' && action !== null
    && typeof action.label === 'string' && action.label !== ''
    && typeof action.onClick === 'function';
}

function readOptions(config) {
  const core = (config && config[CONFIG_KEY]) || {};
  const options = core[PANEL_CONFIG_KEY] || {};

  const path = `config.${CONFIG_KEY}.${PANEL_CONFIG_KEY}`;

  const mode = options.mode === undefined ? PANEL_MODES.OWNER : options.mode;

  if (!Object.values(PANEL_MODES).includes(mode)) {
    throw new TypeError(
      `"${path}.mode" must be one of: ${Object.values(PANEL_MODES).join(', ')}.`
    );
  }

  const channel = options.channel === undefined ? PANEL_CHANNELS.AUTO : options.channel;

  if (!Object.values(PANEL_CHANNELS).includes(channel)) {
    throw new TypeError(
      `"${path}.channel" must be one of: ${Object.values(PANEL_CHANNELS).join(', ')}.`
    );
  }

  const fallbackEntryId = options.fallbackEntryId === null ? undefined : options.fallbackEntryId;

  if (fallbackEntryId !== undefined
      && typeof fallbackEntryId !== 'function'
      && (typeof fallbackEntryId !== 'string' || !fallbackEntryId)) {
    throw new TypeError(`"${path}.fallbackEntryId" must be an entry id or a function.`);
  }

  const mirror = normalizeMirrorRules(options.mirror, `${path}.mirror`);

  const formatCheckedAt = options.formatCheckedAt === null ? undefined : options.formatCheckedAt;

  if (formatCheckedAt !== undefined && formatCheckedAt !== false && typeof formatCheckedAt !== 'function') {
    throw new TypeError(`"${path}.formatCheckedAt" must be a function or false.`);
  }

  // The core service validates the store.
  const shared = Boolean(core.store);

  return { mode, channel, fallbackEntryId, mirror, formatCheckedAt, shared };
}
