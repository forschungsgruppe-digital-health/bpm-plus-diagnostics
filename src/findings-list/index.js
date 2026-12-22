/**
 * Findings list entry. An accessible list of all findings with filters and
 * navigation.
 *
 * The default export is the findings list module. It registers the service
 * `bpmPlusDiagnosticsFindingsList` and brings the core module along.
 * `createFindingsList` builds a list without an editor.
 * The host imports the stylesheet `findings-list/findings-list.css` itself.
 * See `docs/findings-list.md`.
 *
 * This module must stay importable without any optional peer installed.
 */
export { default } from './module.js';

export {
  default as BpmPlusDiagnosticsFindingsList,
  SHOW_ENTRY_EVENT
} from './BpmPlusDiagnosticsFindingsList.js';

export { createFindingsList } from './list.js';

export {
  applyFilter,
  describeScope,
  matchesFilter,
  normalizeFilter,
  sortFindings
} from './model.js';

export {
  COUNT_TEMPLATES,
  SEVERITY_NAMES,
  TEXTS,
  describeSeverityCount,
  describeStatus,
  fallbackTranslate,
  safeTranslate,
  severityName
} from './texts.js';
