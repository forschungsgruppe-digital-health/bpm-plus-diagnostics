/**
 * The panel adapter (ADR-0003). It shows findings at the entries of the
 * properties panel.
 *
 * The panel events `propertiesPanel.setDiagnostics` and
 * `propertiesPanel.setErrors` replace the whole map. Several senders overwrite
 * each other. In the mode `owner` the adapter is the only sender that reaches
 * the panel. It takes foreign events over as findings of the source `external`
 * and sends the merged map. The option `precedence` decides what an entry
 * shows that a foreign sender and this library both claim.
 *
 * Exception to K7: in the mode `owner` the adapter listens to both panel
 * events with a high priority and stops foreign ones. This is the only place
 * where the library changes what other modules observe. It uses the public
 * event bus API. It patches no object and no prototype.
 *
 * This file imports no bpmn.io package.
 */
import { CHANGED_EVENT, CONFIG_KEY, PANEL_EVENT_MARKER, SOURCES } from '../core/names.js';
import { safeTranslate } from '../core/safe-translate.js';

import {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT,
  isInterceptedFinding,
  readPanelPayload,
  sameDiagnostic,
  sameDiagnosticsMap,
  sameErrorsMap,
  toDiagnostic
} from './diagnostics.js';

import { describeWithCheckedAt } from './checkedAt.js';
import { resolveEntryIds } from './entries.js';
import { collectMirroredHints, normalizeMirrorRules, resolveMirrorEntryIds } from './mirror.js';
import { applyPrecedence, joinDiagnostics, normalizePrecedence } from './precedence.js';
import { PANEL_TEXTS } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('./diagnostics.js').Diagnostic} Diagnostic
 * @typedef {import('./diagnostics.js').DiagnosticsMap} DiagnosticsMap
 * @typedef {import('./diagnostics.js').ErrorsMap} ErrorsMap
 * @typedef {import('./precedence.js').PanelPrecedence} PanelPrecedence
 * @typedef {import('./entries.js').FallbackEntryId} FallbackEntryId
 *
 * @typedef {Object} PanelMaps   what the panel shows for one element
 * @property {DiagnosticsMap} diagnostics   the payload of `setDiagnostics`
 * @property {ErrorsMap} errors   the payload of `setErrors`
 * @property {Record<string, Finding[]>} parts   the findings behind each diagnostic
 * @property {Record<string, Finding[]>} errorParts   the findings behind each error text
 *
 * @typedef {'owner' | 'consumer'} PanelMode
 * @typedef {'auto' | 'diagnostics' | 'errors'} PanelChannel
 *
 * @typedef {Object} PanelAdapterConfig
 * @property {PanelMode} [mode]   the default is `owner`
 * @property {PanelChannel} [channel]   the default is `auto`
 * @property {PanelPrecedence} [precedence]   what an entry shows that a foreign
 *   sender and this library both claim. The default is `foreign-first`.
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

// Above the default priority. The adapter withdraws its snapshots before the
// other listeners take the diagram down. The core service closes last.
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

    /** @type {PanelPrecedence} */
    this._precedence = options.precedence;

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

    this._translate = safeTranslate(injector.get('translate', false));

    /** The root element that the canvas shows. */
    this._root = null;

    /**
     * What the panel holds: the maps that were sent last, the element they
     * were computed for and the findings behind each entry.
     *
     * @type {(PanelMaps & { elementId: string | null }) | null}
     */
    this._sent = null;

    /**
     * What a sender of each foreign event may have read from the panel while
     * it shows the current element: every message that the adapter sent,
     * unless it was the message of that sender alone. `keep` is the part of
     * the message that came from that sender. See `_resolveEcho`.
     *
     * @type {{
     *   elementId: string | null,
     *   byEvent: Record<string, Map<string, Array<{ shown: Diagnostic, keep: Diagnostic[] }>>>
     * }}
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
   * The precedence between foreign panel messages and own findings. It is the
   * name of a strategy or the rule function of the host.
   *
   * @return {PanelPrecedence}
   */
  getPrecedence() {
    return this._precedence;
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
   * most severe finding of an entry wins. The option `precedence` decides
   * between a foreign panel message and an own finding. A mirrored hint comes
   * last.
   *
   * In the mode `consumer` the adapter holds no foreign message. The owner of
   * the panel map passes its map to `mergeDiagnostics` or `mergeErrors`.
   *
   * @param {Object} [element]   the default is the element that the panel shows
   *
   * @return {DiagnosticsMap} a new map
   */
  getDiagnostics(element = this.getPanelElement()) {
    return { ...this._compute(element).diagnostics };
  }

  /**
   * Merge a foreign diagnostics map with the findings of an element. The
   * option `precedence` decides what an entry shows that both sides claim.
   *
   * This is for the mode `consumer`. The owner of the panel map passes the
   * map that it would send and sends the result instead. The call stores
   * nothing and sends nothing.
   *
   * @param {Record<string, Diagnostic | Diagnostic[] | string> | null | undefined} foreign
   *   the payload of a `propertiesPanel.setDiagnostics` event
   * @param {Object} [element]   the default is the element that the panel shows
   *
   * @return {DiagnosticsMap} a new map
   */
  mergeDiagnostics(foreign, element = this.getPanelElement()) {
    const candidates = this._readForeign(SET_DIAGNOSTICS_EVENT, foreign, element);

    return { ...this._compute(element, candidates).diagnostics };
  }

  /**
   * Merge a foreign error map with the error findings of an element. This is
   * `mergeDiagnostics` for the legacy event `propertiesPanel.setErrors`. That
   * event carries errors only, so the precedence is decided among the errors.
   *
   * @param {Record<string, string> | null | undefined} foreign
   *   the payload of a `propertiesPanel.setErrors` event
   * @param {Object} [element]   the default is the element that the panel shows
   *
   * @return {ErrorsMap} a new map
   */
  mergeErrors(foreign, element = this.getPanelElement()) {
    const candidates = this._readForeign(SET_ERRORS_EVENT, foreign, element);

    return { ...this._compute(element, candidates).errors };
  }

  /**
   * Compute the map again and send it, even if it did not change.
   * Does nothing unless the adapter is active.
   */
  refresh() {
    this._refresh(true);
  }

  /**
   * Compute what the panel shows for an element.
   *
   * The legacy event `propertiesPanel.setErrors` carries errors only. Its map
   * is therefore decided among the errors of an entry. An entry whose winner
   * is a foreign warning still shows an own error on a panel that renders
   * errors only.
   *
   * @param {Object | null | undefined} element
   * @param {Finding[]} [foreign]   foreign messages that are not stored. See `mergeDiagnostics`.
   *
   * @return {PanelMaps}
   */
  _compute(element, foreign = []) {
    const diagnostics = {};
    const errors = {};
    const parts = {};
    const errorParts = {};

    /** @type {Map<string, { foreign: Finding[], own: Finding[] }>} */
    const byEntry = new Map();

    const candidatesOf = (entryId) => {
      if (!byEntry.has(entryId)) {
        byEntry.set(entryId, { foreign: [], own: [] });
      }

      return byEntry.get(entryId);
    };

    for (const finding of foreign) {
      candidatesOf(finding.scope.entryId).foreign.push(finding);
    }

    const shown = Boolean(element) && typeof element.id === 'string';

    for (const finding of shown ? this._diagnostics.getByElement(element.id) : []) {
      const intercepted = isInterceptedFinding(finding);

      // The snapshot of another panel belongs to that panel only.
      if (intercepted && !this._owns(finding)) {
        continue;
      }

      for (const entryId of this.resolveEntryIds(finding, element)) {
        candidatesOf(entryId)[intercepted ? 'foreign' : 'own'].push(finding);
      }
    }

    // An application finding shows as one hint at each configured entry. The
    // core service has de-duplicated the findings by key already.
    const hints = shown && this._mirrorRules.length
      ? collectMirroredHints(this._mirrorRules, this._diagnostics.getAll(), element)
      : new Map();

    for (const entryId of hints.keys()) {
      candidatesOf(entryId);
    }

    const options = { describe: (finding) => this._message(finding) };

    const merge = (findings) => joinDiagnostics(
      findings.map((finding) => toDiagnostic(finding, options)),
      { translate: this._translate }
    );

    for (const [ entryId, candidates ] of byEntry) {
      const context = { entryId, element: element || null };

      const winners = applyPrecedence(this._precedence, { ...context, ...candidates });

      // The hint is the weakest candidate. A finding of the entry itself
      // covers it, also one with the severity `info`.
      if (!winners.length && hints.has(entryId)) {
        winners.push(hints.get(entryId));
      }

      if (winners.length) {
        parts[entryId] = winners;
        diagnostics[entryId] = merge(winners);
      }

      const errorWinners = applyPrecedence(this._precedence, {
        ...context,
        foreign: candidates.foreign.filter(isLegacyError),
        own: candidates.own.filter(isLegacyError)
      });

      if (errorWinners.length) {
        errorParts[entryId] = errorWinners;
        errors[entryId] = merge(errorWinners).message;
      }
    }

    return { diagnostics, errors, parts, errorParts };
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

    const maps = this._compute(element);

    const { diagnostics, errors } = maps;

    const sent = this._sent;

    if (!force && sent
        && sameDiagnosticsMap(sent.diagnostics, diagnostics)
        && sameErrorsMap(sent.errors, errors)) {

      // The panel holds these maps already. Only the bookkeeping moves on.
      // The object stays the same, a running send relies on that.
      Object.assign(sent, maps, { elementId });

      this._remember(elementId, maps);

      return;
    }

    const state = this._sent = { ...maps, elementId };

    this._remember(elementId, maps);

    // Every own event carries the marker. The adapter ignores marked events,
    // so its own events never come back as foreign ones.
    if (this._channel !== PANEL_CHANNELS.DIAGNOSTICS) {
      this._eventBus.fire(SET_ERRORS_EVENT, {
        errors: { ...errors },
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

    // The panel never renders the partial foreign map.
    event.stopPropagation();

    const findings = this._readForeign(eventName, payload, element, true);

    // One snapshot per foreign event name. The other one stays. So does
    // everything that another adapter or another producer holds in the source.
    const others = this._diagnostics.getBySource(SOURCES.EXTERNAL).filter(
      (finding) => !this._owns(finding) || finding.panelEvent !== eventName
    );

    this._store([ ...others, ...findings ]);

    this._refresh(false);
  }

  /**
   * Read a foreign panel map as findings of the source `external`.
   *
   * @param {string} eventName   the event that carries the map
   * @param {unknown} payload   the `errors` or the `diagnostics` map
   * @param {Object | null | undefined} element   the element that the panel shows
   * @param {boolean} [withoutEchoes]   leave out what the adapter sent itself
   *
   * @return {Finding[]}
   */
  _readForeign(eventName, payload, element, withoutEchoes = false) {
    const elementId = element && typeof element.id === 'string' ? element.id : null;

    const counts = new Map();
    const findings = [];

    for (const { entryId, diagnostic: read } of readPanelPayload(eventName, payload)) {
      const echoed = withoutEchoes ? this._resolveEcho(eventName, elementId, entryId, read) : null;

      for (const diagnostic of echoed || [ read ]) {
        const count = counts.get(entryId) || 0;

        counts.set(entryId, count + 1);

        findings.push({
          key: `${this._keyPrefix()}${eventName}:${elementId || ''}:${entryId}${count ? `:${count}` : ''}`,
          source: SOURCES.EXTERNAL,
          severity: diagnostic.severity,
          scope: { type: 'entry', elementId: elementId || '', entryId },
          message: this._describe(diagnostic),
          ...(isFindingAction(diagnostic.action) ? { action: diagnostic.action } : {}),

          // Not part of the contract. They let the adapter send the diagnostic
          // back unchanged and tell the two foreign events apart.
          panelEvent: eventName,
          panelOwner: this._ownerId,
          diagnostic
        });
      }
    }

    return findings;
  }

  /**
   * Remember what the senders of foreign events can read from the panel. The
   * memory covers the time in which the panel shows one element.
   *
   * @param {string | null} elementId
   * @param {PanelMaps} maps
   */
  _remember(elementId, { diagnostics, errors, parts, errorParts }) {
    if (this._echoable.elementId !== elementId) {
      this._echoable = { elementId, byEvent: {} };
    }

    const { byEvent } = this._echoable;

    for (const eventName of [ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ]) {
      const byEntry = byEvent[eventName] || (byEvent[eventName] = new Map());

      const note = (entryId, shown, findings) => {

        // What the sender of this event gets back if it repeats the message.
        const keep = findings
          .filter((finding) => isInterceptedFinding(finding) && finding.panelEvent === eventName)
          .map((finding) => finding.diagnostic);

        // The message of the sender itself is no echo. The sender repeats it
        // to keep it and omits it to remove it.
        if (findings.length === 1 && keep.length === 1) {
          return;
        }

        const known = (byEntry.get(entryId) || []).filter((other) => !sameDiagnostic(other.shown, shown));

        byEntry.set(entryId, [ ...known, { shown, keep } ].slice(-ECHO_MEMORY));
      };

      for (const [ entryId, diagnostic ] of Object.entries(diagnostics)) {
        note(entryId, diagnostic, parts[entryId]);
      }

      // A panel without `setDiagnostics` holds the error map instead.
      for (const [ entryId, message ] of Object.entries(errors)) {
        note(entryId, { severity: 'error', message }, errorParts[entryId]);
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
   * element, unless it was the message of the same foreign event alone.
   *
   * With the precedence `merge` a sent message can hold a part of the sender.
   * The sender gets that part back. The rest is the echo.
   *
   * @return {Diagnostic[] | null} what remains of the entry. `null` if it is no echo.
   */
  _resolveEcho(eventName, elementId, entryId, diagnostic) {
    const echoable = this._echoable;

    if (!this._sent || this._sent.elementId !== elementId || echoable.elementId !== elementId) {
      return null;
    }

    const byEntry = echoable.byEvent[eventName];
    const known = (byEntry && byEntry.get(entryId)) || [];

    // `setErrors` carries the message only.
    const echo = eventName === SET_ERRORS_EVENT
      ? known.findLast(({ shown }) => shown.severity === 'error' && (shown.message || '') === diagnostic.message)
      : known.findLast(({ shown }) => sameDiagnostic(shown, diagnostic));

    return echo ? echo.keep : null;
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

// What `propertiesPanel.setErrors` can carry: an error with a text.
function isLegacyError(finding) {
  const diagnostic = isInterceptedFinding(finding) ? finding.diagnostic : finding;

  return diagnostic.severity === 'error' && Boolean(diagnostic.message);
}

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

  const precedence = normalizePrecedence(options.precedence, `${path}.precedence`);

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

  return { mode, channel, precedence, fallbackEntryId, mirror, formatCheckedAt, shared };
}
