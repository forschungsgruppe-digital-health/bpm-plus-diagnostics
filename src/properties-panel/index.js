/**
 * Properties panel adapter for BPMN and DMN (ADR-0003).
 *
 * The default export is the adapter module. It registers the service
 * `bpmPlusDiagnosticsPanelAdapter` and depends on the core module.
 * This module must stay importable without any optional peer installed.
 */
export { default } from './module.js';

export {
  default as PanelAdapter,
  INTERCEPT_PRIORITY,
  PANEL_CHANNELS,
  PANEL_CONFIG_KEY,
  PANEL_MODES
} from './PanelAdapter.js';

export { resolveEntryIds } from './entries.js';

export {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT,
  isInterceptedFinding,
  pickMostSevere,
  toDiagnostic,
  toErrorsMap
} from './diagnostics.js';
