/**
 * The core service. It aggregates findings per source and announces changes.
 *
 * A plain diagram-js service. It renders nothing. It works in bpmn-js and in
 * every dmn-js view, because it needs the event bus only.
 *
 * This file imports no bpmn.io package.
 */
import { displaysOf } from './displays.js';
import { DESTROY_EVENTS } from './lifecycle.js';
import { CHANGED_EVENT, CONFIG_KEY, NOTIFY_EVENT } from './names.js';
import { createDiagnosticsStore, isDiagnosticsStore } from './store.js';

/**
 * @typedef {import('./contract.js').Finding} Finding
 * @typedef {import('./severity.js').SeverityCounts} SeverityCounts
 * @typedef {import('./store.js').DiagnosticsStore} DiagnosticsStore
 *
 * @typedef {Object} BpmPlusDiagnosticsConfig
 * @property {DiagnosticsStore} [store]   a store that several diagrams share.
 *   Without it the service creates its own store.
 * @property {Partial<import('./displays.js').Displays>} [displays]   the displays
 *   that may appear. A missing name means its default. See `displays.js`.
 */

// Below the diagram-js default priority 1000. The service closes last. A
// producer that cleans up in its own destroy listener still reaches it.
const DETACH_PRIORITY = 250;

// Above the usual priorities. A listener that returns a value or throws ends
// the event for every listener behind it. The service must close then too.
const SAFEGUARD_PRIORITY = 10000;

export default class BpmPlusDiagnostics {

  /**
   * @param {{ on: Function, fire: Function }} eventBus   `on` takes a listener
   *   with and without a priority, like the event bus of diagram-js
   * @param {Object} [config]   the diagram options. The service reads `config.bpmPlusDiagnostics`.
   */
  constructor(eventBus, config) {
    const options = (config && config[CONFIG_KEY]) || {};

    if (options.store !== undefined && options.store !== null && !isDiagnosticsStore(options.store)) {
      throw new TypeError(
        `"config.${CONFIG_KEY}.store" must be a findings store. Create one with createDiagnosticsStore().`
      );
    }

    // The service shows nothing and needs no switch. Every module of the library
    // brings it along. A wrong name fails here, also without the display.
    displaysOf(config);

    const shared = Boolean(options.store);

    /** @type {DiagnosticsStore} */
    this._store = options.store || createDiagnosticsStore();

    const unsubscribe = this._store.subscribe((change) => {
      eventBus.fire(CHANGED_EVENT, {
        sources: change.sources,
        findings: change.findings,
        added: change.added,
        removed: change.removed
      });

      for (const finding of change.notify) {
        eventBus.fire(NOTIFY_EVENT, { finding });
      }
    });

    /**
     * Set when the diagram was destroyed. The service changes nothing then.
     */
    this._detached = false;

    const detach = () => {
      if (this._detached) {
        return;
      }

      this._detached = true;

      // No event fires for this. The diagram and its displays are going away.
      unsubscribe();

      // A shared store outlives the diagram. Other diagrams still use it.
      if (!shared) {
        this._store.clearAll();
      }
    };

    for (const event of DESTROY_EVENTS) {

      // `() => diagnostics.clear(source)` returns a boolean and ends the event.
      // The microtask runs right after the event and before a late producer
      // that waits for a timer or for the network.
      eventBus.on(event, SAFEGUARD_PRIORITY, () => {
        Promise.resolve().then(detach);
      });

      eventBus.on(event, DETACH_PRIORITY, detach);
    }
  }

  /**
   * Replace the findings of one source. See {@link DiagnosticsStore#set}.
   *
   * A service of a destroyed diagram changes nothing and returns `false`.
   * That also holds for `clear` and `clearAll`. A shared store outlives the
   * diagram. A late producer of a dead diagram must not write to it.
   *
   * The service closes after the listeners of `diagram.destroy` and
   * `viewer.destroy` with the default priority. A producer can withdraw its
   * findings in such a listener. If a listener ends the event early, the service
   * closes right after the event.
   *
   * @param {string} source
   * @param {Iterable<Finding>} [findings]
   *
   * @return {boolean} whether the findings changed
   *
   * @throws {TypeError} if the source is empty or `findings` is not a list
   * @throws {import('./contract.js').InvalidFindingError} if a finding breaks the contract
   * @throws the first error of a listener. The findings are changed then.
   */
  set(source, findings) {
    if (this._detached) {
      return false;
    }

    return this._store.set(source, findings);
  }

  /**
   * Remove the findings of one source.
   *
   * @param {string} source
   *
   * @return {boolean} whether the findings changed
   *
   * @throws {TypeError} if the source is empty
   * @throws the first error of a listener. The findings are changed then.
   */
  clear(source) {
    if (this._detached) {
      return false;
    }

    return this._store.clear(source);
  }

  /**
   * Remove the findings of all sources. The change event fires once.
   *
   * @return {boolean} whether the findings changed
   *
   * @throws the first error of a listener. The findings are changed then.
   */
  clearAll() {
    if (this._detached) {
      return false;
    }

    return this._store.clearAll();
  }

  /**
   * All findings, de-duplicated by key, in a stable order.
   *
   * @return {Readonly<Finding>[]}
   */
  getAll() {
    return this._store.getAll();
  }

  /**
   * The findings whose scope names the element.
   *
   * @param {string} elementId
   *
   * @return {Readonly<Finding>[]}
   */
  getByElement(elementId) {
    return this._store.getByElement(elementId);
  }

  /**
   * The findings of one source, as reported.
   *
   * @param {string} source
   *
   * @return {Readonly<Finding>[]}
   */
  getBySource(source) {
    return this._store.getBySource(source);
  }

  /**
   * The names of the sources that hold findings, ordered by name.
   *
   * @return {string[]}
   */
  getSources() {
    return this._store.getSources();
  }

  /**
   * The number of de-duplicated findings per severity.
   *
   * @return {SeverityCounts}
   */
  getCounts() {
    return this._store.getCounts();
  }

  /**
   * The store behind the service. Pass it to another diagram through
   * `config.bpmPlusDiagnostics.store` to share the findings.
   *
   * @return {DiagnosticsStore}
   */
  getStore() {
    return this._store;
  }

  /**
   * Tell whether the diagram of the service was destroyed. Such a service
   * accepts no findings any more.
   *
   * @return {boolean}
   */
  isDestroyed() {
    return this._detached;
  }
}

BpmPlusDiagnostics.$inject = [ 'eventBus', 'config' ];
