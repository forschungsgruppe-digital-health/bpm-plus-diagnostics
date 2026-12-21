/**
 * All public names of the library (ADR-0004).
 *
 * Every module of the library imports its names from here. A change of a name
 * is a breaking change. It needs an ADR.
 *
 * This file imports nothing.
 */

/**
 * The name of the core service.
 */
export const SERVICE_NAME = 'bpmPlusDiagnostics';

/**
 * The config key. All options live under `config.bpmPlusDiagnostics`.
 */
export const CONFIG_KEY = 'bpmPlusDiagnostics';

/**
 * The prefix of every event of the library.
 */
export const EVENT_PREFIX = 'bpmPlusDiagnostics.';

/**
 * Fires after an effective change of the findings.
 */
export const CHANGED_EVENT = 'bpmPlusDiagnostics.changed';

/**
 * Fires once per new key of a finding with the scope `application`.
 */
export const NOTIFY_EVENT = 'bpmPlusDiagnostics.notify';

/**
 * The events of the library.
 */
export const EVENTS = Object.freeze({
  CHANGED: CHANGED_EVENT,
  NOTIFY: NOTIFY_EVENT
});

/**
 * The names of all services. A service is registered by the module that
 * implements it. The other names are reserved.
 */
export const SERVICES = Object.freeze({
  CORE: SERVICE_NAME,
  PANEL_ADAPTER: 'bpmPlusDiagnosticsPanelAdapter',
  MARKERS: 'bpmPlusDiagnosticsMarkers',
  COUNTER: 'bpmPlusDiagnosticsCounter',
  FINDINGS_LIST: 'bpmPlusDiagnosticsFindingsList',
  BPMNLINT_SOURCE: 'bpmPlusDiagnosticsBpmnlintSource',
  DMNLINT_SOURCE: 'bpmPlusDiagnosticsDmnlintSource',
  IMPORT_SOURCE: 'bpmPlusDiagnosticsImportSource'
});

/**
 * The source names that are reserved for this library.
 */
export const SOURCES = Object.freeze({
  BPMNLINT: 'bpmnlint',
  DMNLINT: 'dmnlint',
  IMPORT: 'import',
  EXTERNAL: 'external'
});

/**
 * The prefix of every CSS class and of every overlay type.
 */
export const CSS_PREFIX = 'bpd-';

/**
 * The overlay type of the canvas markers.
 */
export const MARKER_OVERLAY_TYPE = 'bpd-marker';

/**
 * The editor action that shows and hides the canvas markers.
 */
export const TOGGLE_MARKERS_ACTION = 'toggleBpmPlusDiagnosticsMarkers';

/**
 * The payload property that marks the panel events of this library (ADR-0003).
 */
export const PANEL_EVENT_MARKER = 'bpmPlusDiagnostics';
