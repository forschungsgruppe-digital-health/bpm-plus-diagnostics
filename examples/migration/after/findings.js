// After the migration: entry errors become findings.
//
// docs/migration-guide.md shows this file.
// test/unit/docs-samples/migration.test.js runs it.

// #region findings
/** One stable source name per extension. */
export const SOURCE = 'sample-extension';

/**
 * Report or withdraw the error of one panel entry.
 *
 * `set(source, findings)` replaces every finding of the source. The function
 * therefore reads the current list back and replaces one key in it.
 *
 * @param {Object} diagnostics   the service `bpmPlusDiagnostics`
 * @param {{ id: string }} element
 * @param {string} entryId
 * @param {string | null} message   translated. A falsy value withdraws the finding.
 *
 * @return {boolean} whether the findings changed
 */
export function reportEntryError(diagnostics, element, entryId, message) {
  const key = `${SOURCE}:${element.id}:${entryId}`;

  const others = diagnostics.getBySource(SOURCE).filter((finding) => finding.key !== key);

  const own = message
    ? [ {
      key,
      severity: 'error',
      scope: { type: 'entry', elementId: element.id, entryId },
      message
    } ]
    : [];

  return diagnostics.set(SOURCE, [ ...others, ...own ]);
}
// #endregion
