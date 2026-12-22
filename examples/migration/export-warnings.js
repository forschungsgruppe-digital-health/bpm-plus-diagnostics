// Warnings that an operation returns become a source of their own.
//
// docs/migration-guide.md shows this file.
// test/unit/docs-samples/migration.test.js runs it.

// #region export-warnings
export const EXPORT_SOURCE = 'sample-export';

/**
 * Report the warnings of one export run. An empty list removes the source.
 *
 * @param {Object} injector   the injector of the diagram
 * @param {Array<{ code: string, message: string, elementId?: string }>} warnings
 *
 * @return {boolean} whether a diagnostics service took the warnings
 */
export function reportExportWarnings(injector, warnings) {
  const diagnostics = injector.get('bpmPlusDiagnostics', false);

  if (!diagnostics) {

    // No diagnostics layer in this host. The caller keeps its own display.
    return false;
  }

  diagnostics.set(EXPORT_SOURCE, warnings.map((warning) => ({
    key: `export:${warning.code}:${warning.elementId || ''}`,
    severity: 'warning',
    scope: warning.elementId
      ? { type: 'element', elementId: warning.elementId }
      : { type: 'diagram' },
    message: warning.message
  })));

  return true;
}
// #endregion
