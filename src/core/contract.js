/**
 * The finding contract (ADR-0002) with validation and normalisation.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { SEVERITIES, isSeverity } from './severity.js';

/**
 * @typedef {import('./severity.js').Severity} Severity
 *
 * @typedef {{ type: 'entry', elementId: string, entryId: string }
 *   | { type: 'element', elementId: string }
 *   | { type: 'diagram' }
 *   | { type: 'application' }} Scope
 *
 * @typedef {{ label: string, onClick: () => void }} FindingAction
 *
 * @typedef {Object} Finding
 * @property {string} key        stable de-duplication key
 * @property {string} source     e.g. 'bpmnlint', 'dmnlint', 'import', 'medical-terminology'
 * @property {Severity} severity
 * @property {Scope} scope
 * @property {string} message    translated, user-facing
 * @property {string} [detail]   technical detail such as host or HTTP status
 * @property {FindingAction} [action]   at most one
 * @property {number} [checkedAt]   time of the check in milliseconds since the epoch
 */

/**
 * @typedef {Object} NormalizeFindingOptions
 * @property {string} [source]   the source that reports the finding.
 *   It fills in a missing `finding.source`. A different `finding.source` is rejected.
 */

/**
 * All scope types of the contract.
 *
 * @type {ReadonlyArray<Scope['type']>}
 */
export const SCOPE_TYPES = Object.freeze([ 'entry', 'element', 'diagram', 'application' ]);

// The identifiers that each scope type requires.
const SCOPE_FIELDS = Object.freeze(Object.assign(Object.create(null), {
  entry: [ 'elementId', 'entryId' ],
  element: [ 'elementId' ],
  diagram: [],
  application: []
}));

/**
 * Thrown for a finding that breaks the contract.
 */
export class InvalidFindingError extends TypeError {

  /**
   * @param {string} reason    what is wrong, as a full sentence
   * @param {unknown} finding  the rejected value
   */
  constructor(reason, finding) {
    super(`Invalid finding${describeOrigin(finding)}: ${reason}`);

    this.name = 'InvalidFindingError';

    /** @type {string} */
    this.reason = reason;

    /** @type {unknown} */
    this.finding = finding;
  }
}

/**
 * Tell whether a value is a scope type of the contract.
 *
 * @param {unknown} value
 *
 * @return {value is Scope['type']}
 */
export function isScopeType(value) {
  return typeof value === 'string' && value in SCOPE_FIELDS;
}

/**
 * Validate a finding and return a normalised copy.
 *
 * The copy is frozen. Its scope and its action are frozen copies too. They hold
 * the contract fields only. Other properties that the contract does not know
 * are copied as they are. They are not part of the contract.
 *
 * @param {unknown} finding
 * @param {NormalizeFindingOptions} [options]
 *
 * @return {Readonly<Finding>}
 *
 * @throws {InvalidFindingError} if the finding breaks the contract
 */
export function normalizeFinding(finding, options) {
  if (!isObject(finding)) {
    throw new InvalidFindingError(`Expected an object, got ${describe(finding)}.`, finding);
  }

  // `null` counts as no options.
  options = options || {};

  const reject = (reason) => {
    throw new InvalidFindingError(reason, finding);
  };

  const source = finding.source === undefined ? options.source : finding.source;

  requireText(source, 'source', reject);

  if (options.source !== undefined && source !== options.source) {
    reject(
      `"source" is ${describe(source)}, but the finding was reported by ${describe(options.source)}.`
    );
  }

  requireText(finding.key, 'key', reject);
  requireText(finding.message, 'message', reject);

  if (!isSeverity(finding.severity)) {
    reject(
      `Unknown severity ${describe(finding.severity)}. Expected one of: ${SEVERITIES.join(', ')}.`
    );
  }

  // The contract fields are assigned by name. The spread copies own properties
  // only, so a field that the finding inherits or computes would get lost.
  const normalized = {
    ...finding,
    key: finding.key,
    source,
    severity: finding.severity,
    scope: normalizeScope(finding.scope, reject),
    message: finding.message,
    detail: finding.detail,
    checkedAt: finding.checkedAt
  };

  if (finding.detail === undefined) {
    delete normalized.detail;
  } else if (typeof finding.detail !== 'string') {
    reject(`"detail" must be a string, got ${describe(finding.detail)}.`);
  }

  if (finding.checkedAt === undefined) {
    delete normalized.checkedAt;
  } else if (!Number.isFinite(finding.checkedAt)) {
    reject(
      `"checkedAt" must be a finite number of milliseconds, got ${describe(finding.checkedAt)}.`
    );
  }

  if ('actions' in finding) {
    reject(
      'A finding has at most one action. Use "action" for it. "actions" is not part of the contract.'
    );
  }

  if (finding.action === undefined) {
    delete normalized.action;
  } else {
    normalized.action = normalizeAction(finding.action, reject);
  }

  return Object.freeze(normalized);
}

function normalizeScope(scope, reject) {
  if (!isObject(scope)) {
    reject(`"scope" must be an object, got ${describe(scope)}.`);
  }

  if (!isScopeType(scope.type)) {
    reject(
      `Unknown scope type ${describe(scope.type)}. Expected one of: ${SCOPE_TYPES.join(', ')}.`
    );
  }

  const normalized = { type: scope.type };

  for (const field of SCOPE_FIELDS[scope.type]) {
    requireText(scope[field], `scope.${field}`, reject, ` for the scope type "${scope.type}"`);

    normalized[field] = scope[field];
  }

  return Object.freeze(normalized);
}

function normalizeAction(action, reject) {
  if (Array.isArray(action)) {
    reject(
      action.length > 1
        ? `A finding has at most one action, got ${action.length}.`
        : '"action" must be one object with "label" and "onClick", not an array.'
    );
  }

  if (!isObject(action)) {
    reject(`"action" must be an object with "label" and "onClick", got ${describe(action)}.`);
  }

  requireText(action.label, 'action.label', reject);

  if (typeof action.onClick !== 'function') {
    reject(`"action.onClick" must be a function, got ${describe(action.onClick)}.`);
  }

  return Object.freeze({ label: action.label, onClick: action.onClick });
}

function requireText(value, name, reject, suffix = '') {
  if (typeof value !== 'string' || !value) {
    reject(`"${name}" must be a non-empty string${suffix}, got ${describe(value)}.`);
  }
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function describe(value) {
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return 'an array';
  }

  if (typeof value === 'function') {
    return 'a function';
  }

  if (typeof value === 'object' && value !== null) {
    return 'an object';
  }

  return String(value);
}

function describeOrigin(finding) {
  if (!isObject(finding)) {
    return '';
  }

  const parts = [];

  if (typeof finding.key === 'string') {
    parts.push(` ${JSON.stringify(finding.key)}`);
  }

  if (typeof finding.source === 'string') {
    parts.push(` from source ${JSON.stringify(finding.source)}`);
  }

  return parts.join('');
}
