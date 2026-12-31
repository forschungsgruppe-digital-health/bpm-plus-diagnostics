/**
 * The findings store. It keeps the findings per source.
 *
 * The store knows no editor. The core service wraps one store per diagram.
 * Several diagrams can share one store. dmn-js runs one diagram per view, so a
 * shared store lets all views show the same findings.
 *
 * This file imports no bpmn.io package.
 */
import { normalizeFinding } from './contract.js';
import { dedupeFindings } from './dedupe.js';
import { countBySeverity } from './severity.js';

/**
 * @typedef {import('./contract.js').Finding} Finding
 * @typedef {import('./severity.js').SeverityCounts} SeverityCounts
 *
 * @typedef {Object} FindingsChange
 * @property {string[]} sources   the sources whose findings changed
 * @property {ReadonlyArray<Readonly<Finding>>} findings   all findings after the change, de-duplicated
 * @property {ReadonlyArray<Readonly<Finding>>} added   findings that the sources hold now and did not hold before
 * @property {ReadonlyArray<Readonly<Finding>>} removed   findings that the sources held before and do not hold now
 * @property {ReadonlyArray<Readonly<Finding>>} notify   added `application` findings whose key no source held before
 *
 * @typedef {(change: FindingsChange) => void} FindingsListener
 */

const STORE_METHODS = [
  'set', 'clear', 'clearAll', 'getAll', 'getByElement', 'getBySource', 'getSources', 'getCounts', 'subscribe'
];

/**
 * Tell whether a value can serve as a findings store. The check looks at the
 * methods only, so two copies of this library accept each other's stores.
 *
 * @param {unknown} value
 *
 * @return {boolean}
 */
export function isDiagnosticsStore(value) {
  return typeof value === 'object' && value !== null
    && STORE_METHODS.every((method) => typeof value[method] === 'function');
}

/**
 * Create an empty findings store.
 *
 * @return {DiagnosticsStore}
 */
export function createDiagnosticsStore() {
  return new DiagnosticsStore();
}

/**
 * Findings per source, with change listeners.
 */
export class DiagnosticsStore {

  constructor() {

    /** @type {Map<string, ReadonlyArray<Readonly<Finding>>>} */
    this._bySource = new Map();

    /** @type {Set<FindingsListener>} */
    this._listeners = new Set();

    /** @type {FindingsChange[]} */
    this._pending = [];

    this._emitting = false;
  }

  /**
   * Replace the findings of one source.
   *
   * The findings of all other sources stay as they are. Each finding is
   * validated and normalised. One invalid finding rejects the whole call, and
   * the store stays unchanged. Listeners are called only if the list differs
   * from the current one.
   *
   * A listener may change the findings. Such a change is stored at once. Its
   * listeners are called after the running delivery, so every listener sees
   * the changes in order.
   *
   * @param {string} source
   * @param {Iterable<Finding>} [findings]   nothing or an empty list removes the source
   *
   * @return {boolean} whether the findings changed
   *
   * @throws {TypeError} if the source is empty or `findings` is not a list
   * @throws {import('./contract.js').InvalidFindingError} if a finding breaks the contract
   * @throws the first error of a listener. The findings are changed then.
   */
  set(source, findings) {
    requireSource(source);

    if (findings === undefined || findings === null) {
      findings = [];
    }

    if (typeof findings === 'string' || typeof findings[Symbol.iterator] !== 'function') {
      throw new TypeError(`The findings of the source ${JSON.stringify(source)} must be a list.`);
    }

    const normalized = [];

    for (const finding of findings) {
      normalized.push(normalizeFinding(finding, { source }));
    }

    // Inside one source a key occurs once (ADR-0002, section 5).
    const next = Object.freeze(dedupeFindings(normalized));

    return this._replace(new Map([ [ source, next ] ]));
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
    requireSource(source);

    return this._replace(new Map([ [ source, EMPTY ] ]));
  }

  /**
   * Remove the findings of all sources. Listeners are called once.
   *
   * @return {boolean} whether the findings changed
   *
   * @throws the first error of a listener. The findings are changed then.
   */
  clearAll() {
    return this._replace(new Map([ ...this._bySource.keys() ].map((source) => [ source, EMPTY ])));
  }

  /**
   * All findings, de-duplicated by key.
   *
   * The order is stable. Sources are ordered by name. Inside a source the
   * findings keep the order in which the source reported them. The order does
   * not depend on the order in which the sources reported.
   *
   * @return {Readonly<Finding>[]} a new list
   */
  getAll() {
    return dedupeFindings(this._ordered());
  }

  /**
   * The findings whose scope names the element. This covers the scope types
   * `element` and `entry`. The list is de-duplicated and ordered like
   * {@link DiagnosticsStore#getAll}.
   *
   * @param {string} elementId
   *
   * @return {Readonly<Finding>[]} a new list
   */
  getByElement(elementId) {
    if (typeof elementId !== 'string' || !elementId) {
      return [];
    }

    return this.getAll().filter((finding) => finding.scope.elementId === elementId);
  }

  /**
   * The findings of one source, as reported. They are not de-duplicated
   * against other sources.
   *
   * @param {string} source
   *
   * @return {Readonly<Finding>[]} a new list
   */
  getBySource(source) {
    return [ ...(this._bySource.get(source) || EMPTY) ];
  }

  /**
   * The names of the sources that hold findings, ordered by name.
   *
   * @return {string[]}
   */
  getSources() {
    return [ ...this._bySource.keys() ].sort(compareNames);
  }

  /**
   * The number of findings per severity. It counts the de-duplicated findings.
   *
   * @return {SeverityCounts}
   */
  getCounts() {
    return countBySeverity(this.getAll());
  }

  /**
   * Call a listener after every effective change.
   *
   * @param {FindingsListener} listener
   *
   * @return {() => void} removes the listener
   *
   * @throws {TypeError} if the listener is not a function
   */
  subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('The listener must be a function.');
    }

    // A wrapper per call. The same function can subscribe twice.
    const entry = (change) => listener(change);

    this._listeners.add(entry);

    return () => {
      this._listeners.delete(entry);
    };
  }

  /**
   * @param {Map<string, ReadonlyArray<Readonly<Finding>>>} replacements
   *
   * @return {boolean}
   */
  _replace(replacements) {
    const sources = [];
    const added = [];
    const removed = [];

    for (const [ source, next ] of replacements) {
      const current = this._bySource.get(source) || EMPTY;

      if (sameFindings(current, next)) {
        continue;
      }

      const currentByKey = new Map(current.map((finding) => [ finding.key, finding ]));
      const nextByKey = new Map(next.map((finding) => [ finding.key, finding ]));

      // A finding that changed under its key is removed and added.
      removed.push(...current.filter((finding) => !sameFinding(finding, nextByKey.get(finding.key))));
      added.push(...next.filter((finding) => !sameFinding(finding, currentByKey.get(finding.key))));

      sources.push(source);
    }

    if (!sources.length) {
      return false;
    }

    const knownApplicationKeys = new Set(
      this._ordered().filter(isApplicationFinding).map((finding) => finding.key)
    );

    for (const source of sources) {
      const next = replacements.get(source);

      if (next.length) {
        this._bySource.set(source, next);
      } else {
        this._bySource.delete(source);
      }
    }

    // One notification per key, even if several sources add it in one change.
    const notify = dedupeFindings(
      added.filter((finding) => isApplicationFinding(finding) && !knownApplicationKeys.has(finding.key))
    );

    this._emit(Object.freeze({
      sources: Object.freeze(sources),
      findings: Object.freeze(this.getAll()),
      added: Object.freeze(added),
      removed: Object.freeze(removed),
      notify: Object.freeze(notify)
    }));

    return true;
  }

  _emit(change) {
    this._pending.push(change);

    // A listener changed the findings. The running delivery picks the change
    // up after the current one. Every listener sees the changes in the order
    // in which they happened.
    if (this._emitting) {
      return;
    }

    const errors = [];

    this._emitting = true;

    try {
      while (this._pending.length) {
        const next = this._pending.shift();

        // Every listener is called, even if one of them throws.
        for (const listener of [ ...this._listeners ]) {

          // A listener that was removed during the delivery is skipped.
          if (!this._listeners.has(listener)) {
            continue;
          }

          try {
            listener(next);
          } catch (error) {
            errors.push(error);
          }
        }
      }
    } finally {
      this._emitting = false;
    }

    if (errors.length) {
      throw errors[0];
    }
  }

  _ordered() {
    return this.getSources().flatMap((source) => this._bySource.get(source));
  }
}

const EMPTY = Object.freeze([]);

function requireSource(source) {
  if (typeof source !== 'string' || !source) {
    throw new TypeError(
      `The source must be a non-empty string, got ${typeof source === 'string' ? '""' : String(source)}.`
    );
  }
}

function isApplicationFinding(finding) {
  return finding.scope.type === 'application';
}

// Code unit order. It does not depend on the locale of the runtime.
function compareNames(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sameFindings(a, b) {
  return a.length === b.length && a.every((finding, index) => sameFinding(finding, b[index]));
}

function sameFinding(a, b) {
  return b !== undefined && sameValue(a, b, new Map());
}

/**
 * Compare two values by content. Plain objects and arrays are compared
 * recursively. Everything else is compared by identity. This covers the
 * handler of an action.
 */
function sameValue(a, b, seen) {
  if (Object.is(a, b)) {
    return true;
  }

  const plain = isPlain(a) && isPlain(b);

  if (!plain && !(Array.isArray(a) && Array.isArray(b))) {
    return false;
  }

  // A cycle is equal if it leads back to the same pair.
  if (seen.has(a)) {
    return seen.get(a) === b;
  }

  seen.set(a, b);

  const keysA = Object.keys(a);

  return keysA.length === Object.keys(b).length
    && keysA.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key], seen));
}

function isPlain(value) {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}
