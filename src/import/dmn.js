/**
 * The import source for dmn-js.
 *
 * dmn-js fires `import.done` with `{ error, warnings }` on its manager
 * (`dmn-js-shared/lib/base/Manager.js`). The event bus of a view never sees
 * it. This helper binds to the manager through its public `on` and `off`.
 *
 * This file imports no bpmn.io package.
 */
import { SERVICE_NAME } from '../core/names.js';
import { isDiagnosticsStore } from '../core/store.js';

import { createImportFindings, createImportSummary } from './findings.js';
import { IMPORT_SOURCE, IMPORT_SUMMARY_EVENT } from './names.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/store.js').DiagnosticsStore} DiagnosticsStore
 * @typedef {import('./findings.js').ImportSummary} ImportSummary
 * @typedef {import('./findings.js').Translate} Translate
 *
 * @typedef {Object} DmnImportOptions
 * @property {DiagnosticsStore} [store]   the store that the views share.
 *   Without it the findings go to the service of the active view.
 * @property {Translate} [translate]   translates the texts. Without it the
 *   `translate` service of the active view is used.
 * @property {(summary: Readonly<ImportSummary>) => void} [onSummary]   called
 *   once per import, after the findings were replaced
 *
 * @typedef {Object} DmnImportBinding
 * @property {() => Readonly<ImportSummary> | null} getSummary   the summary of the last import
 * @property {() => Readonly<Finding>[]} getFindings   the findings of the last import
 * @property {() => void} unbind   removes the listeners. The findings stay.
 */

/**
 * Bind the import source to a dmn-js instance.
 *
 * With `options.store` the findings go to that store. Use it if the views
 * share one store. Without it the findings go to the service
 * `bpmPlusDiagnostics` of the active view. They follow to every view that
 * becomes active later.
 *
 * @param {{ on: Function, off: Function, getActiveViewer: Function }} dmnModeler
 * @param {DmnImportOptions} [options]
 *
 * @return {DmnImportBinding}
 *
 * @throws {TypeError} if `dmnModeler` is no dmn-js instance, if `options.store`
 *   is no findings store, or if `options.onSummary` is not a function
 */
export function bindDmnImport(dmnModeler, options) {
  if (
    !dmnModeler ||
    typeof dmnModeler.on !== 'function' ||
    typeof dmnModeler.off !== 'function' ||
    typeof dmnModeler.getActiveViewer !== 'function'
  ) {
    throw new TypeError('bindDmnImport() needs a dmn-js instance with "on", "off" and "getActiveViewer".');
  }

  const { store, translate, onSummary } = options || {};

  if (store !== undefined && store !== null && !isDiagnosticsStore(store)) {
    throw new TypeError('"options.store" must be a findings store. Create one with createDiagnosticsStore().');
  }

  if (onSummary !== undefined && onSummary !== null && typeof onSummary !== 'function') {
    throw new TypeError('"options.onSummary" must be a function.');
  }

  /** @type {Readonly<Finding>[] | null} */
  let findings = null;

  /** @type {Readonly<ImportSummary> | null} */
  let summary = null;

  // A service of the active view. `null` without a view or without the service.
  const viewService = (name) => {
    const viewer = dmnModeler.getActiveViewer();

    return viewer && typeof viewer.get === 'function' ? viewer.get(name, false) || null : null;
  };

  const deliver = () => {
    if (findings === null) {
      return;
    }

    const target = store || viewService(SERVICE_NAME);

    if (target) {
      target.set(IMPORT_SOURCE, findings);
    }
  };

  const onImportDone = (event) => {
    const result = { error: event.error, warnings: event.warnings };

    const findingOptions = {
      translate: translate || viewService('translate') || undefined,
      isKnownElement: isDrgElement
    };

    findings = createImportFindings(result, findingOptions);
    summary = createImportSummary(result, { ...findingOptions, findings });

    deliver();

    const eventBus = viewService('eventBus');

    if (eventBus) {
      eventBus.fire(IMPORT_SUMMARY_EVENT, { summary });
    }

    if (onSummary) {
      onSummary(summary);
    }
  };

  // Every view type has its own service. A view that opens later gets the
  // findings of the last import then. A shared store needs no such step.
  const onViewsChanged = () => {
    if (!store) {
      deliver();
    }
  };

  // A running import makes the findings of the import before outdated. No
  // view gets them any more. No return value, a value would replace the XML.
  const onImportStart = () => {
    findings = null;
  };

  dmnModeler.on('import.parse.start', onImportStart);
  dmnModeler.on('import.done', onImportDone);
  dmnModeler.on('views.changed', onViewsChanged);

  return {
    getSummary: () => summary,
    getFindings: () => (findings ? [ ...findings ] : []),
    unbind() {
      dmnModeler.off('import.parse.start', onImportStart);
      dmnModeler.off('import.done', onImportDone);
      dmnModeler.off('views.changed', onViewsChanged);
    }
  };
}

// Decisions, input data, business knowledge models and knowledge sources.
// The DRD shows them and the views of dmn-js open them.
function isDrgElement(elementId, element) {
  return typeof element.$instanceOf === 'function' && element.$instanceOf('dmn:DRGElement');
}
