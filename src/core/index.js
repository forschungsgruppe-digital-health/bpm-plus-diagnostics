/**
 * Core entry. Finding contract, helpers and the core diagram-js module.
 *
 * The default export is the core module. It registers the service
 * `bpmPlusDiagnostics`.
 * This module must stay importable without any optional peer installed.
 */
export { default } from './module.js';

export { default as BpmPlusDiagnostics } from './BpmPlusDiagnostics.js';

export {
  DiagnosticsStore,
  createDiagnosticsStore,
  isDiagnosticsStore
} from './store.js';

export {
  CHANGED_EVENT,
  CONFIG_KEY,
  CSS_PREFIX,
  EVENTS,
  EVENT_PREFIX,
  IMPORT_SUMMARY_EVENT,
  MARKERS_TOGGLED_EVENT,
  MARKER_OVERLAY_TYPE,
  NOTIFY_EVENT,
  PANEL_EVENT_MARKER,
  SERVICES,
  SERVICE_NAME,
  SOURCES,
  TOGGLE_MARKERS_ACTION
} from './names.js';

export { readDisplays } from './displays.js';

export {
  InvalidFindingError,
  SCOPE_TYPES,
  isScopeType,
  normalizeFinding
} from './contract.js';

export {
  SEVERITIES,
  compareSeverity,
  countBySeverity,
  isSeverity,
  maxSeverity,
  severityFromLintCategory
} from './severity.js';

export {
  dedupeFindings,
  preferFinding
} from './dedupe.js';
