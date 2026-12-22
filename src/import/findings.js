/**
 * Turns the payload of `import.done` into findings and into a summary.
 *
 * Pure functions. This file imports no bpmn.io package.
 *
 * The payload is `{ error, warnings }` in bpmn-js (`lib/BaseViewer.js`) and in
 * dmn-js (`dmn-js-shared/lib/base/Manager.js`). A warning is an object.
 *
 * - Lenient parser: `{ message, error }`. The message has several lines.
 * - Unresolved reference: `{ message, element, property, value }`.
 * - Importer: `{ message, context: { element, error } }`.
 */
import { normalizeFinding } from '../core/contract.js';

import { IMPORT_ERROR_KEY, IMPORT_SOURCE, IMPORT_SUMMARY_KEY } from './names.js';
import { IMPORT_TEXTS } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 *
 * @typedef {(template: string, replacements?: Record<string, string>) => string} Translate
 *
 * @typedef {Object} ImportResult
 * @property {Error | { message?: string } | string | null} [error]   set if the import failed
 * @property {Array<unknown> | null} [warnings]
 *
 * @typedef {Object} ImportFindingsOptions
 * @property {Translate} [translate]   the diagram-js `translate` service
 * @property {(elementId: string, element: Object) => boolean} [isKnownElement]
 *   tells whether the editor can address an element. Without it every element
 *   with an ID counts.
 *
 * @typedef {Object} ImportSummary
 * @property {'import:summary'} key
 * @property {'import'} source
 * @property {'error' | 'warning' | 'info'} severity   `error` for a failed
 *   import, `warning` for an import with warnings, else `info`
 * @property {string} message   translated, for example "Import finished with 2 warnings"
 * @property {string} [detail]   the first warning, or the error of a failed import
 * @property {boolean} failed
 * @property {number} warningCount   the number of warnings that the editor reported
 * @property {string | null} firstWarning   the first line of the first warning
 * @property {string | null} error   the first line of the error message
 * @property {ReadonlyArray<Readonly<Finding>>} findings   the findings of this import
 */

/**
 * The fallback for the diagram-js `translate` service. It only fills in the
 * placeholders.
 *
 * @type {Translate}
 */
export function defaultTranslate(template, replacements = {}) {
  return template.replace(/{([^}]+)}/g, (match, key) => (
    Object.hasOwn(replacements, key) ? String(replacements[key]) : match
  ));
}

/**
 * Create the findings of one import.
 *
 * A failed import yields one finding with the severity `error` and the scope
 * `diagram`. It comes first. Every warning yields one finding with the
 * severity `warning`.
 *
 * A warning gets the scope `element` if it names a model element that the
 * editor can address. The nearest such ancestor is taken otherwise. All other
 * warnings get the scope `diagram`. After a failed import every warning gets
 * the scope `diagram`, because the editor may still show the diagram before.
 *
 * @param {ImportResult} result
 * @param {ImportFindingsOptions} [options]
 *
 * @return {Readonly<Finding>[]}
 */
export function createImportFindings(result, options) {
  const { error, warnings } = normalizeResult(result);
  const { isKnownElement } = options || {};

  const translate = safeTranslate(options && options.translate);

  const findings = [];

  if (error) {
    const { summary, rest } = splitMessage(messageOf(error));

    findings.push(detailed({
      key: IMPORT_ERROR_KEY,
      severity: 'error',
      scope: { type: 'diagram' },
      message: summary
        ? translate(IMPORT_TEXTS.FAILED_WITH_MESSAGE, { message: translate(summary) })
        : translate(IMPORT_TEXTS.FAILED)
    }, rest));
  }

  /** @type {Map<string, number>} */
  const occurrences = new Map();

  for (const warning of warnings) {
    const raw = messageOf(warning);
    const { summary, rest } = splitMessage(raw);

    const element = elementOf(warning);
    const ownId = idOf(element);
    const elementId = error ? null : resolveElementId(element, isKnownElement);

    const detail = [ ...rest ];

    // The scope does not name the element itself. The detail keeps its ID.
    if (ownId && ownId !== elementId) {
      detail.push(translate(IMPORT_TEXTS.ELEMENT_DETAIL, { id: ownId }));
    }

    // The same cause yields the same key. Repeats get a counter, so no warning
    // gets lost in the de-duplication of the source.
    const base = `import:warning:${ownId || ''}:${raw}`;
    const count = (occurrences.get(base) || 0) + 1;

    occurrences.set(base, count);

    findings.push(detailed({
      key: count === 1 ? base : `${base}#${count}`,
      severity: 'warning',
      scope: elementId ? { type: 'element', elementId } : { type: 'diagram' },
      message: summary ? translate(summary) : translate(IMPORT_TEXTS.UNKNOWN_WARNING)
    }, detail));
  }

  return findings.map((finding) => normalizeFinding(finding, { source: IMPORT_SOURCE }));
}

/**
 * Create the summary of one import. A host shows it as a toast.
 *
 * The summary has the fields of a finding without a scope. `warningCount` is
 * the number of warnings. `firstWarning` is the first line of the first one.
 *
 * @param {ImportResult} result
 * @param {ImportFindingsOptions & { findings?: ReadonlyArray<Readonly<Finding>> }} [options]
 *   pass `findings` to reuse the findings of {@link createImportFindings}
 *
 * @return {Readonly<ImportSummary>}
 */
export function createImportSummary(result, options) {
  const { error, warnings } = normalizeResult(result);

  const translate = safeTranslate(options && options.translate);

  const findings = (options && options.findings) || createImportFindings(result, options);

  const warningCount = warnings.length;

  const firstLine = warningCount ? splitMessage(messageOf(warnings[0])).summary : '';

  const firstWarning = warningCount
    ? (firstLine ? translate(firstLine) : translate(IMPORT_TEXTS.UNKNOWN_WARNING))
    : null;

  const errorLine = error ? splitMessage(messageOf(error)).summary : '';

  const errorMessage = error
    ? (errorLine ? translate(errorLine) : translate(IMPORT_TEXTS.FAILED))
    : null;

  let severity = 'info';
  let message = translate(IMPORT_TEXTS.FINISHED_CLEAN);
  let detail;

  if (error) {
    severity = 'error';
    message = translate(IMPORT_TEXTS.FAILED);
    detail = errorLine ? errorMessage : undefined;
  } else if (warningCount) {
    severity = 'warning';
    message = warningCount === 1
      ? translate(IMPORT_TEXTS.FINISHED_ONE, { count: '1' })
      : translate(IMPORT_TEXTS.FINISHED_MANY, { count: String(warningCount) });
    detail = firstWarning;
  }

  const summary = {
    key: IMPORT_SUMMARY_KEY,
    source: IMPORT_SOURCE,
    severity,
    message,
    detail,
    failed: Boolean(error),
    warningCount,
    firstWarning,
    error: errorMessage,
    findings: Object.freeze([ ...findings ])
  };

  if (detail === undefined) {
    delete summary.detail;
  }

  return Object.freeze(summary);
}

/**
 * Find the ID that the scope of a warning names.
 *
 * The element itself is asked first, then its ancestors along `$parent`.
 * Without `isKnownElement` the first ID wins.
 *
 * @param {unknown} element   a moddle element
 * @param {(elementId: string, element: Object) => boolean} [isKnownElement]
 *
 * @return {string | null}
 */
export function resolveElementId(element, isKnownElement) {
  const seen = new Set();

  for (let current = element; isObject(current) && !seen.has(current); current = current.$parent) {
    seen.add(current);

    const id = idOf(current);

    if (id && (!isKnownElement || isKnownElement(id, current))) {
      return id;
    }
  }

  return null;
}

// A finding needs a message. A host translation that returns no text must not
// break the import, so the English text is used then.
function safeTranslate(translate) {
  if (typeof translate !== 'function') {
    return defaultTranslate;
  }

  return (template, replacements) => {
    const text = translate(template, replacements);

    return typeof text === 'string' && text.trim() ? text : defaultTranslate(template, replacements);
  };
}

function normalizeResult(result) {
  const { error, warnings } = result || {};

  return {
    error: error || null,

    // Some failure paths of the editors deliver no list.
    warnings: Array.isArray(warnings)
      ? warnings.filter((warning) => warning !== null && warning !== undefined)
      : []
  };
}

function detailed(finding, lines) {
  if (lines.length) {
    finding.detail = lines.join('\n');
  }

  return finding;
}

function messageOf(value) {
  if (typeof value === 'string') {
    return value;
  }

  if (isObject(value) && typeof value.message === 'string') {
    return value.message;
  }

  return '';
}

// The first line is the message. The other lines are technical detail.
function splitMessage(message) {
  const lines = message.split('\n').map((line) => line.trim()).filter(Boolean);

  return { summary: lines[0] || '', rest: lines.slice(1) };
}

function elementOf(warning) {
  if (!isObject(warning)) {
    return null;
  }

  if (isObject(warning.element)) {
    return warning.element;
  }

  if (isObject(warning.context) && isObject(warning.context.element)) {
    return warning.context.element;
  }

  return null;
}

function idOf(element) {
  return isObject(element) && typeof element.id === 'string' && element.id ? element.id : null;
}

function isObject(value) {
  return typeof value === 'object' && value !== null;
}
