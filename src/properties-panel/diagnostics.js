/**
 * Conversion between findings and the diagnostics of the properties panel.
 *
 * A diagnostic is what `propertiesPanel.setDiagnostics` carries per entry
 * (`@bpmn-io/properties-panel` 3.56.0 and later). The legacy event
 * `propertiesPanel.setErrors` carries one error text per entry.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { SOURCES } from '../core/names.js';
import { compareSeverity, isSeverity } from '../core/severity.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/severity.js').Severity} Severity
 *
 * @typedef {Object} DiagnosticAction
 * @property {string} label
 * @property {() => void} onClick
 * @property {string} [ariaLabel]
 * @property {unknown} [tooltip]
 *
 * @typedef {Object} Diagnostic
 * @property {Severity} severity
 * @property {string} [message]
 * @property {DiagnosticAction} [action]
 *
 * @typedef {Record<string, Diagnostic>} DiagnosticsMap   one diagnostic per entry id
 * @typedef {Record<string, string>} ErrorsMap   one error text per entry id
 */

/**
 * The event of panels from 3.56.0 on.
 */
export const SET_DIAGNOSTICS_EVENT = 'propertiesPanel.setDiagnostics';

/**
 * The legacy event. Every supported panel knows it.
 */
export const SET_ERRORS_EVENT = 'propertiesPanel.setErrors';

/**
 * Tell whether a finding is a foreign panel message that the adapter took
 * over. Such a finding keeps the original diagnostic and the name of the event
 * that carried it.
 *
 * @param {Finding | undefined} finding
 *
 * @return {boolean}
 */
export function isInterceptedFinding(finding) {
  return Boolean(finding)
    && finding.source === SOURCES.EXTERNAL
    && typeof finding.panelEvent === 'string'
    && isObject(finding.diagnostic);
}

/**
 * Convert a finding to a diagnostic.
 *
 * The severity and the message are taken as they are. `finding.action` becomes
 * `Diagnostic.action`. A foreign message that the adapter took over is returned
 * unchanged, so nothing of it gets lost.
 *
 * @param {Finding} finding
 * @param {Object} [options]
 * @param {(finding: Finding) => string} [options.describe]   yields the message. The default is `finding.message`.
 *
 * @return {Diagnostic}
 */
export function toDiagnostic(finding, options) {
  if (isInterceptedFinding(finding)) {
    return finding.diagnostic;
  }

  const describe = options && typeof options.describe === 'function' ? options.describe : null;

  const diagnostic = {
    severity: finding.severity,
    message: describe ? describe(finding) : finding.message
  };

  if (finding.action) {
    diagnostic.action = {
      label: finding.action.label,
      onClick: finding.action.onClick
    };
  }

  return diagnostic;
}

/**
 * Pick the finding that an entry shows.
 *
 * The rule: the most severe finding wins. Among findings of the same severity
 * the first one wins. The panel renders one message per entry, so the others
 * show in the canvas and in the list only.
 *
 * @template {{ severity: Severity }} T
 * @param {Iterable<T>} findings
 *
 * @return {T | null} `null` if there is none
 */
export function pickMostSevere(findings) {
  let winner = null;

  for (const finding of findings) {
    if (winner === null || compareSeverity(finding.severity, winner.severity) < 0) {
      winner = finding;
    }
  }

  return winner;
}

/**
 * Reduce a diagnostics map to what `propertiesPanel.setErrors` can carry.
 * Only errors remain. Each value is the message.
 *
 * @param {DiagnosticsMap} diagnostics
 *
 * @return {ErrorsMap}
 */
export function toErrorsMap(diagnostics) {
  const errors = {};

  for (const [ entryId, diagnostic ] of Object.entries(diagnostics)) {
    if (diagnostic.severity === 'error' && diagnostic.message) {
      errors[entryId] = diagnostic.message;
    }
  }

  return errors;
}

/**
 * Read the payload of a foreign panel event the way the panel reads it.
 *
 * A text is an error. An unknown severity is an error. Empty values are
 * dropped. `setErrors` values are always errors.
 *
 * @param {string} eventName   `propertiesPanel.setErrors` or `propertiesPanel.setDiagnostics`
 * @param {unknown} payload    the `errors` or the `diagnostics` map of the event
 *
 * @return {Array<{ entryId: string, diagnostic: Diagnostic }>}
 */
export function readPanelPayload(eventName, payload) {
  const entries = [];

  if (!isObject(payload)) {
    return entries;
  }

  const errorsOnly = eventName === SET_ERRORS_EVENT;

  for (const [ entryId, value ] of Object.entries(payload)) {
    if (!entryId) {
      continue;
    }

    for (const item of Array.isArray(value) ? value : [ value ]) {
      const diagnostic = readDiagnostic(item, errorsOnly);

      if (diagnostic) {
        entries.push({ entryId, diagnostic });
      }
    }
  }

  return entries;
}

function readDiagnostic(value, errorsOnly) {
  if (!value) {
    return null;
  }

  if (typeof value === 'string') {
    return { severity: 'error', message: value };
  }

  if (!isObject(value)) {
    return null;
  }

  const message = typeof value.message === 'string' ? value.message : '';

  if (errorsOnly) {
    return message ? { severity: 'error', message } : null;
  }

  return {
    ...value,
    message,
    severity: isSeverity(value.severity) ? value.severity : 'error'
  };
}

/**
 * Compare two diagnostics by what the panel shows.
 *
 * @param {Diagnostic | undefined} a
 * @param {Diagnostic | undefined} b
 *
 * @return {boolean}
 */
export function sameDiagnostic(a, b) {
  if (!a || !b) {
    return a === b;
  }

  return a.severity === b.severity
    && (a.message || '') === (b.message || '')
    && sameAction(a.action, b.action);
}

function sameAction(a, b) {
  if (!a || !b) {
    return !a && !b;
  }

  return a.label === b.label
    && a.onClick === b.onClick
    && a.ariaLabel === b.ariaLabel
    && a.tooltip === b.tooltip;
}

/**
 * Compare two diagnostics maps.
 *
 * @param {DiagnosticsMap} a
 * @param {DiagnosticsMap} b
 *
 * @return {boolean}
 */
export function sameDiagnosticsMap(a, b) {
  const keys = Object.keys(a);

  return keys.length === Object.keys(b).length
    && keys.every((key) => Object.hasOwn(b, key) && sameDiagnostic(a[key], b[key]));
}

/**
 * Compare two error maps.
 *
 * @param {ErrorsMap} a
 * @param {ErrorsMap} b
 *
 * @return {boolean}
 */
export function sameErrorsMap(a, b) {
  const keys = Object.keys(a);

  return keys.length === Object.keys(b).length
    && keys.every((key) => Object.hasOwn(b, key) && a[key] === b[key]);
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
