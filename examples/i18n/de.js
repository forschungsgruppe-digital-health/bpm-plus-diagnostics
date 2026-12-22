/**
 * Example: a German translation of every text of bpm-plus-diagnostics.
 *
 * The key is the English text. The library passes it to the diagram-js
 * `translate` service. See `docs/i18n.md`.
 *
 * This file is an example. Copy it into the host and adjust the wording. The
 * check `npm run i18n` fails when a key
 * is missing.
 *
 * A value is a text. For a language with more than two plural forms a value
 * may be an object with one text per category of `Intl.PluralRules`. See
 * `createTranslate` in `./translate.js`.
 */
export default Object.freeze({

  // Canvas markers and counter, findings list
  '{count} error': '{count} Fehler',
  '{count} errors': '{count} Fehler',
  '{count} warning': '{count} Warnung',
  '{count} warnings': '{count} Warnungen',
  '{count} info': '{count} Hinweis',
  '{count} infos': '{count} Hinweise',
  'Error': 'Fehler',
  'Warning': 'Warnung',
  'Info': 'Hinweis',
  'No findings': 'Keine Befunde',
  'Show or hide the markers': 'Markierungen ein- oder ausblenden',

  // Findings list
  'Findings': 'Befunde',
  'Message': 'Meldung',
  'Element': 'Element',
  'Source': 'Quelle',
  'Diagram': 'Diagramm',
  'Application': 'Anwendung',
  'Filter by severity': 'Nach Schweregrad filtern',
  'Filter by source': 'Nach Quelle filtern',
  'All': 'Alle',
  'All sources': 'Alle Quellen',
  '{count} finding': '{count} Befund',
  '{count} findings': '{count} Befunde',
  '{shown} of {total} finding': '{shown} von {total} Befund',
  '{shown} of {total} findings': '{shown} von {total} Befunden',
  'There are no findings.': 'Es gibt keine Befunde.',
  'No finding matches the filters.': 'Kein Befund passt zu den Filtern.',
  'checked at {time}': 'geprüft um {time}',

  // Banner and toast
  'Close': 'Schließen',
  'Show details': 'Details anzeigen',
  'and {count} more': 'und {count} weitere',
  'Error:': 'Fehler:',
  'Warning:': 'Warnung:',
  'Information:': 'Hinweis:',

  // Import source
  'Import failed': 'Import fehlgeschlagen',
  'Import failed: {message}': 'Import fehlgeschlagen: {message}',
  'Unknown import warning': 'Unbekannte Importwarnung',
  'Import finished without warnings': 'Import ohne Warnungen abgeschlossen',
  'Import finished with {count} warning': 'Import mit {count} Warnung abgeschlossen',
  'Import finished with {count} warnings': 'Import mit {count} Warnungen abgeschlossen',
  'element: {id}': 'Element: {id}',

  // bpmnlint source
  'The lint rule "{rule}" failed.': 'Die Lint-Regel „{rule}“ ist fehlgeschlagen.',
  'The lint rule "{rule}" reported a problem.': 'Die Lint-Regel „{rule}“ hat ein Problem gemeldet.',
  'The diagram could not be linted.': 'Das Diagramm konnte nicht geprüft werden.',

  // Properties panel
  '{message} (checked at {time})': '{message} (geprüft: {time})',
  'Issue without a message': 'Befund ohne Meldung',
  '{first} · {second}': '{first} · {second}'
});
