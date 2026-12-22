/**
 * The import source for bpmn-js.
 *
 * bpmn-js fires `import.done` with `{ error, warnings }` on its event bus
 * (`lib/BaseViewer.js`). This service turns the payload into findings of the
 * source `import`. Each import replaces the findings of the import before.
 *
 * dmn-js fires `import.done` on its manager and not on the event bus of a
 * view. Use `bindDmnImport` there.
 *
 * This file imports no bpmn.io package.
 */
import { createImportFindings, createImportSummary } from './findings.js';
import { IMPORT_SOURCE, IMPORT_SUMMARY_EVENT } from './names.js';

/**
 * @typedef {import('./findings.js').ImportSummary} ImportSummary
 */

export default class ImportSource {

  /**
   * @param {{ on: Function, fire: Function }} eventBus
   * @param {{ set: Function }} bpmPlusDiagnostics
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   */
  constructor(eventBus, bpmPlusDiagnostics, injector) {

    /** @type {Readonly<ImportSummary> | null} */
    this._summary = null;

    eventBus.on('import.done', (event) => {

      // Both services are optional. A bare diagram-js diagram has neither.
      const translate = injector.get('translate', false) || undefined;
      const elementRegistry = injector.get('elementRegistry', false);

      const options = {
        translate,
        isKnownElement: elementRegistry
          ? (elementId) => Boolean(elementRegistry.get(elementId))
          : undefined
      };

      const result = { error: event.error, warnings: event.warnings };

      const findings = createImportFindings(result, options);

      this._summary = createImportSummary(result, { ...options, findings });

      bpmPlusDiagnostics.set(IMPORT_SOURCE, findings);

      eventBus.fire(IMPORT_SUMMARY_EVENT, { summary: this._summary });

      // No return value. A value would stop `import.done` for other listeners.
    });
  }

  /**
   * The summary of the last import. `null` before the first import.
   *
   * @return {Readonly<ImportSummary> | null}
   */
  getSummary() {
    return this._summary;
  }
}

ImportSource.$inject = [ 'eventBus', 'bpmPlusDiagnostics', 'injector' ];
