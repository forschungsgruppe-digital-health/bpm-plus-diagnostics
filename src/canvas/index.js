/**
 * Canvas entry. Markers with a findings list, built on diagram-js overlays.
 *
 * The default export is the canvas module. It brings the core module along.
 * The host imports the stylesheet `canvas/canvas.css` itself. See
 * `docs/canvas-markers.md`.
 *
 * This module must stay importable without any optional peer installed.
 */
export { default } from './module.js';

export { default as MarkersModule } from './markers-module.js';

export {
  default as BpmPlusDiagnosticsMarkers,
  LINT_SOURCES,
  MARKERS_CONFIG_KEY,
  MARKER_SIZE
} from './BpmPlusDiagnosticsMarkers.js';

export { createMarker, sortFindings } from './marker.js';

export { createSeverityIcon } from './icons.js';

export {
  COUNT_TEMPLATES,
  SEVERITY_NAMES,
  describeCounts,
  fallbackTranslate,
  safeTranslate,
  severityName
} from './texts.js';
