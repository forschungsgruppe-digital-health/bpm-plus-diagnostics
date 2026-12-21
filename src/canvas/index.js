/**
 * Canvas entry. Markers with a findings list, built on diagram-js overlays,
 * and a counter that toggles them.
 *
 * The default export is the canvas module. It brings the core module along.
 * The host imports the stylesheet `canvas/canvas.css` itself. See
 * `docs/canvas-markers.md` and `docs/canvas-counter.md`.
 *
 * This module must stay importable without any optional peer installed.
 */
export { default } from './module.js';

export { default as MarkersModule } from './markers-module.js';

export { default as CounterModule } from './counter-module.js';

export {
  default as BpmPlusDiagnosticsMarkers,
  LINT_SOURCES,
  MARKERS_CONFIG_KEY,
  MARKERS_TOGGLED_EVENT,
  MARKER_SIZE
} from './BpmPlusDiagnosticsMarkers.js';

export { default as BpmPlusDiagnosticsCounter } from './BpmPlusDiagnosticsCounter.js';

export { createCounter } from './counter.js';

export { createMarker, sortFindings } from './marker.js';

export { createSeverityIcon } from './icons.js';

export {
  COUNTER_TEXTS,
  COUNT_TEMPLATES,
  SEVERITY_NAMES,
  describeCounts,
  describeSeverityCounts,
  fallbackTranslate,
  safeTranslate,
  severityName
} from './texts.js';
