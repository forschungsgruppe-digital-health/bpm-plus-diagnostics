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
 * The switch `displays.propertiesPanel` turns the display off. The adapter then
 * sends nothing and stops nothing, in both modes. Its maps hold no own finding.
 * A foreign message passes. The entry resolution still works, because the
 * navigation of the findings list opens an entry of the panel with it.
 *
 * This class connects the parts of arc42 5.4 to one diagram. `map.js` builds the
 * maps. `channel.js` sends them. `interception.js` holds the foreign messages.
 * `duplicates.js` merges the ones that say the same. `echo.js` recognises own
 * messages that come back.
 *
 * This file imports no bpmn.io package.
 */
import { displaysOf } from '../core/displays.js';
import { CHANGED_EVENT, CONFIG_KEY, PANEL_EVENT_MARKER } from '../core/names.js';
import { safeTranslate } from '../core/safe-translate.js';
import { entryIdResolverOf, resolveEntryIds } from '../shared/entries.js';

import { PANEL_CHANNELS, createChannel } from './channel.js';
import { describeWithCheckedAt } from './checkedAt.js';
import { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT, isInterceptedFinding } from './diagnostics.js';
import { orderByTarget, splitDuplicates } from './duplicates.js';
import { createEchoMemory } from './echo.js';
import { createInterception } from './interception.js';
import { buildPanelMaps } from './map.js';
import { collectMirroredHints, normalizeMirrorRules, resolveMirrorEntryIds } from './mirror.js';
import { normalizePrecedence } from './precedence.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('./channel.js').PanelChannel} PanelChannel
 * @typedef {import('./diagnostics.js').Diagnostic} Diagnostic
 * @typedef {import('./diagnostics.js').DiagnosticsMap} DiagnosticsMap
 * @typedef {import('./diagnostics.js').ErrorsMap} ErrorsMap
 * @typedef {import('./map.js').PanelMaps} PanelMaps
 * @typedef {import('./precedence.js').PanelPrecedence} PanelPrecedence
 * @typedef {import('../shared/entries.js').FallbackEntryId} FallbackEntryId
 *
 * @typedef {'owner' | 'consumer'} PanelMode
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
 * The priority of the listeners that intercept foreign panel events. The panel
 * listens with the diagram-js default priority 1000.
 */
export const INTERCEPT_PRIORITY = 5000;

// Above the default priority. The adapter sends the map of the new element
// before the panel and its entries react to the selection change.
const SELECTION_PRIORITY = 1500;

// Above the default priority. The adapter withdraws its snapshots before the
// other listeners take the diagram down. The core service closes last.
const CLEANUP_PRIORITY = 2000;

export default class PanelAdapter {

  /**
   * @param {{ on: Function, fire: Function }} eventBus
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   * @param {import('../core/BpmPlusDiagnostics.js').default} bpmPlusDiagnostics
   * @param {Object} [config]   the diagram options. The adapter reads
   *   `config.bpmPlusDiagnostics.propertiesPanel` and `config.bpmPlusDiagnostics.displays`.
   */
  constructor(eventBus, injector, bpmPlusDiagnostics, config) {
    const options = readOptions(config);

    this._injector = injector;
    this._diagnostics = bpmPlusDiagnostics;

    /** Whether the display is switched on. It never changes. */
    this._enabled = displaysOf(config).propertiesPanel;

    /** @type {PanelMode} */
    this._mode = options.mode;

    /** @type {PanelPrecedence} */
    this._precedence = options.precedence;

    this._fallbackEntryId = options.fallbackEntryId;

    this._mirrorRules = options.mirror;

    this._formatCheckedAt = options.formatCheckedAt;

    // The panel is an optional peer. Without it the adapter stays inert (K4).
    this._propertiesPanel = injector.get('propertiesPanel', false) || null;

    this._translate = safeTranslate(injector.get('translate', false));

    /** The root element that the canvas shows. */
    this._root = null;

    this._channel = createChannel(eventBus, options.channel);

    this._echo = createEchoMemory();

    this._interception = createInterception(bpmPlusDiagnostics, {
      shared: options.shared,
      translate: this._translate
    });

    this._destroyed = false;

    if (!this._propertiesPanel) {
      return;
    }

    // `canvas.getRootElement()` creates an implicit root if there is none.
    // The event has no such side effect.
    eventBus.on('root.set', (event) => {
      this._root = event.element || null;
    });

    if (!this._enabled || this._mode !== PANEL_MODES.OWNER) {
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
      if (!this._interception.isStoring()) {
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
      if (this.isActive()) {
        this._interception.withdraw();
      }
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
    return this._channel.name;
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
   * `owner` and only if the service `propertiesPanel` exists. A display that is
   * switched off never sends.
   *
   * @return {boolean}
   */
  isActive() {
    return this._enabled
      && Boolean(this._propertiesPanel)
      && this._mode === PANEL_MODES.OWNER
      && !this._destroyed;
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
   * A foreign message can appear at several entries. The one that the user
   * should get to comes first. The method then reads the document of the panel.
   * See `orderByTarget` in `duplicates.js`.
   *
   * @param {Finding} finding
   * @param {Object} [element]   the diagram element. `propertiesPanel.getEntryId` needs it.
   *
   * @return {string[]}
   */
  resolveEntryIds(finding, element) {
    if (isInterceptedFinding(finding) && finding.panelEntries) {
      const entryIds = [ finding, ...finding.panelEntries ].map(({ scope }) => scope.entryId);

      return orderByTarget([ ...new Set(entryIds) ], this._getDocument());
    }

    return resolveEntryIds(finding, {
      element,
      getEntryId: entryIdResolverOf(this._propertiesPanel),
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
   * The map is empty while the display is switched off.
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
   * While the display is switched off, the result holds the foreign map only.
   *
   * @param {Record<string, Diagnostic | Diagnostic[] | string> | null | undefined} foreign
   *   the payload of a `propertiesPanel.setDiagnostics` event
   * @param {Object} [element]   the default is the element that the panel shows
   *
   * @return {DiagnosticsMap} a new map
   */
  mergeDiagnostics(foreign, element = this.getPanelElement()) {
    const candidates = this._interception.read(SET_DIAGNOSTICS_EVENT, foreign, idOf(element));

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
    const candidates = this._interception.read(SET_ERRORS_EVENT, foreign, idOf(element));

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
   * Compute what the panel shows for an element. See `map.js`.
   *
   * @param {Object | null | undefined} element
   * @param {Finding[]} [foreign]   foreign messages that are not stored. See `mergeDiagnostics`.
   *
   * @return {PanelMaps}
   */
  _compute(element, foreign = []) {
    const elementId = idOf(element);

    // A display that is switched off adds nothing to a foreign map.
    const shown = this._enabled && elementId !== null;

    const findings = shown ? this._diagnostics.getByElement(elementId) : [];

    const own = findings.filter((finding) => !isInterceptedFinding(finding));

    // The snapshot of another panel belongs to that panel only. The panel shows
    // a message at every entry that its sender named.
    const adopted = splitDuplicates(findings.filter((finding) => this._interception.owns(finding)));

    // An application finding shows as one hint at each configured entry. The
    // core service has de-duplicated the findings by key already.
    const collectHints = () => (shown && this._mirrorRules.length
      ? collectMirroredHints(this._mirrorRules, this._diagnostics.getAll(), element)
      : new Map());

    return buildPanelMaps({
      element: element || null,
      findings: [ ...adopted, ...own ],
      foreign,
      resolveEntryIds: (finding) => this.resolveEntryIds(finding, element),
      collectHints,
      precedence: this._precedence,
      describe: (finding) => this._message(finding),
      translate: this._translate
    });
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

    // A foreign map belongs to the element that the panel showed when it
    // arrived. It goes away when the panel shows another element.
    this._interception.keepOnly(elementId);

    const maps = this._compute(element);

    // A sender may echo the first event right away. The memory comes first.
    this._echo.remember(elementId, maps);

    this._channel.send(elementId, maps, force);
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
      this._channel.reset();
      this._echo.reset();

      return;
    }

    // The panel never renders the partial foreign map.
    event.stopPropagation();

    this._interception.take(eventName, payload, element.id, (entryId, diagnostic) => {
      return this._resolveEcho(eventName, element.id, entryId, diagnostic);
    });

    this._refresh(false);
  }

  /**
   * Tell whether a foreign entry repeats what the adapter sent. See `echo.js`.
   *
   * @return {Diagnostic[] | null} what remains of the entry. `null` if it is no echo.
   */
  _resolveEcho(eventName, elementId, entryId, diagnostic) {
    if (!this._channel.shows(elementId)) {
      return null;
    }

    return this._echo.resolve(eventName, elementId, entryId, diagnostic);
  }

  // The document of the editor. A host can render it into another window.
  _getDocument() {
    const canvas = this._injector.get('canvas', false);

    return canvas ? canvas.getContainer().ownerDocument : globalThis.document;
  }

  // The message of an own finding in the panel. It ends with the check time.
  _message(finding) {
    return describeWithCheckedAt(finding, {
      translate: this._translate,
      formatCheckedAt: this._formatCheckedAt
    });
  }
}

PanelAdapter.$inject = [ 'eventBus', 'injector', 'bpmPlusDiagnostics', 'config' ];

function idOf(element) {
  return element && typeof element.id === 'string' ? element.id : null;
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
