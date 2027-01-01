/**
 * Properties panel adapter for BPMN and DMN (ADR-0003).
 *
 * The default export is the adapter module. It registers the service
 * `bpmPlusDiagnosticsPanelAdapter` and depends on the core module.
 * This module must stay importable without any optional peer installed.
 *
 * The host imports the stylesheet `properties-panel/properties-panel.css` itself.
 * It draws a box and the severity icons at the messages of the panel (ADR-0009).
 */
export { default } from './module.js';

export {
  default as PanelAdapter,
  INTERCEPT_PRIORITY,
  PANEL_CONFIG_KEY,
  PANEL_MODES
} from './PanelAdapter.js';

export { PANEL_CHANNELS } from './channel.js';

export { resolveEntryIds } from '../shared/entries.js';

export {
  DEFAULT_PANEL_PRECEDENCE,
  PANEL_PRECEDENCES,
  applyPrecedence,
  joinDiagnostics,
  normalizePrecedence
} from './precedence.js';

export { MIRROR_SEVERITY, normalizeMirrorRules, resolveMirrorEntryIds } from './mirror.js';

export { CHECKED_AT_TEMPLATE } from './checkedAt.js';

export { formatCheckedAt } from '../shared/checked-at.js';

export { PANEL_TEXTS } from './texts.js';

export {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT,
  isInterceptedFinding,
  pickMostSevere,
  toDiagnostic,
  toErrorsMap
} from './diagnostics.js';
