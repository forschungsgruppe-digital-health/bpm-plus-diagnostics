/**
 * The canvas markers. One marker per element with findings.
 *
 * A diagram-js service. It needs the `overlays` service, which bpmn-js and the
 * DRD view of dmn-js bring along. Without `overlays` the service does nothing.
 *
 * It reads the findings from the core service and redraws on every change.
 * It never touches overlays of another type.
 *
 * The switch `displays.markers` turns the markers off for good. The service then
 * draws nothing and listens to nothing. This is not the option `visible`, which
 * only sets the state at the start.
 *
 * This file imports no bpmn.io package.
 */
import { dedupeFindings } from '../core/dedupe.js';
import { displaysOf } from '../core/displays.js';
import {
  CHANGED_EVENT,
  CONFIG_KEY,
  MARKERS_TOGGLED_EVENT,
  MARKER_OVERLAY_TYPE,
  SERVICE_NAME,
  SOURCES,
  TOGGLE_MARKERS_ACTION
} from '../core/names.js';
import { createMarker } from './marker.js';
import { safeTranslate } from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('./marker.js').Marker} Marker
 *
 * @typedef {Object} MarkersConfig
 * @property {'auto' | false | string[]} [skipSources]   the sources that get no marker.
 *   `'auto'` (default) skips the lint sources while a lint plugin shows its own markers.
 *   `false` skips nothing. A list of source names is always skipped.
 * @property {boolean} [visible]   whether the markers are shown at the start. Default `true`.
 * @property {'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'} [corner]   the corner of a
 *   shape that carries the marker. Default `'top-right'`. A connection has no corner.
 */

/**
 * The key of the marker options. They live under `config.bpmPlusDiagnostics.markers`.
 */
export const MARKERS_CONFIG_KEY = 'markers';

/**
 * Fires after the markers were shown or hidden. The payload is
 * `{ visible: boolean }`. The name is defined in `src/core/names.js`.
 */
export { MARKERS_TOGGLED_EVENT };

/**
 * The sources whose findings a lint plugin draws itself.
 */
export const LINT_SOURCES = Object.freeze([ SOURCES.BPMNLINT, SOURCES.DMNLINT ]);

// The services of the lint plugins that tell whether their overlays are on.
// These are names of bpmn-js-bpmnlint and dmn-js-dmnlint, not of this library.
const LINT_PLUGIN_SERVICES = Object.freeze([ 'linting', 'drdLinting' ]);

/**
 * The edge length of a marker in pixels. It is the target size of WCAG 2.5.8.
 */
export const MARKER_SIZE = 24;

// Runs before the listeners of the sources.
const HIGH_PRIORITY = 2000;

// Runs after the editor has updated its own state.
const LOW_PRIORITY = 250;

const HALF = MARKER_SIZE / 2;

const DEFAULT_CORNER = 'top-right';

// The place of a marker on a shape, by corner. The centre of the marker lies on
// the corner. diagram-js measures `right` and `bottom` from the right and the
// bottom edge of the shape to the left and the top edge of the overlay.
const CORNERS = Object.freeze({
  'top-right': Object.freeze({ top: -HALF, right: HALF }),
  'top-left': Object.freeze({ top: -HALF, left: -HALF }),
  'bottom-right': Object.freeze({ bottom: HALF, right: HALF }),
  'bottom-left': Object.freeze({ bottom: HALF, left: -HALF })
});

// The marker never gets smaller than its target size. It grows a little when
// the user zooms in.
const SCALE = Object.freeze({ min: 1, max: 1.5 });

function readOptions(config) {
  return (config && config[CONFIG_KEY] && config[CONFIG_KEY][MARKERS_CONFIG_KEY]) || {};
}

function readVisible(config) {
  const value = readOptions(config).visible;

  if (value === undefined || value === null) {
    return true;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  throw new TypeError(`"config.${CONFIG_KEY}.${MARKERS_CONFIG_KEY}.visible" must be a boolean.`);
}

function readSkipSources(config) {
  const value = readOptions(config).skipSources;

  if (value === undefined || value === null || value === 'auto') {
    return 'auto';
  }

  if (value === false) {
    return [];
  }

  if (Array.isArray(value) && value.every((source) => typeof source === 'string' && source)) {
    return [ ...value ];
  }

  throw new TypeError(
    `"config.${CONFIG_KEY}.${MARKERS_CONFIG_KEY}.skipSources" must be 'auto', false or a list of source names.`
  );
}

function readCorner(config) {
  const value = readOptions(config).corner;

  if (value === undefined || value === null) {
    return DEFAULT_CORNER;
  }

  const known = Object.keys(CORNERS);

  if (known.includes(value)) {
    return value;
  }

  throw new TypeError(
    `"config.${CONFIG_KEY}.${MARKERS_CONFIG_KEY}.corner" must be one of ${known.map((name) => `'${name}'`).join(', ')}.`
  );
}

function isConnection(element) {
  return Array.isArray(element.waypoints) && element.waypoints.length > 1;
}

/**
 * Where the marker sits, relative to the box of the element.
 *
 * A shape carries it on the configured corner. A connection carries it on the
 * middle of its path.
 */
function positionOf(element, corner) {
  if (!isConnection(element)) {
    return CORNERS[corner];
  }

  const waypoints = element.waypoints;

  const first = Math.floor((waypoints.length - 1) / 2);
  const a = waypoints[first];
  const b = waypoints[waypoints.length % 2 ? first : first + 1];

  const left = Math.min(...waypoints.map((point) => point.x));
  const top = Math.min(...waypoints.map((point) => point.y));

  return {
    top: Math.round((a.y + b.y) / 2 - top - HALF),
    left: Math.round((a.x + b.x) / 2 - left - HALF)
  };
}

/**
 * The side of the marker on which its list opens. It leads away from the shape.
 * So an open list covers neither the shape nor what else sits on its corners.
 */
function listSideOf(element, corner) {
  return !isConnection(element) && corner.startsWith('bottom') ? 'below' : 'above';
}

function samePosition(a, b) {
  return a.top === b.top && a.left === b.left && a.right === b.right && a.bottom === b.bottom;
}

export default class BpmPlusDiagnosticsMarkers {

  /**
   * @param {{ on: Function, fire: Function }} eventBus
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   * @param {{ getSources: () => string[], getBySource: (source: string) => Finding[] }} bpmPlusDiagnostics
   * @param {Object} [config]   the diagram options. The service reads
   *   `config.bpmPlusDiagnostics.markers` and `config.bpmPlusDiagnostics.displays`.
   */
  constructor(eventBus, injector, bpmPlusDiagnostics, config) {
    this._eventBus = eventBus;
    this._injector = injector;
    this._diagnostics = bpmPlusDiagnostics;

    /** Whether the display is switched on. It never changes. */
    this._enabled = displaysOf(config).markers;

    // A wrong option fails, also while the display is switched off.
    this._visible = readVisible(config) && this._enabled;

    /** @type {'auto' | string[]} */
    this._skipSources = readSkipSources(config);

    /** The corner of a shape that carries the marker. It never changes. */
    this._corner = readCorner(config);

    this._overlays = injector.get('overlays', false);
    this._elementRegistry = injector.get('elementRegistry', false);
    this._canvas = injector.get('canvas', false);
    this._translate = safeTranslate(injector.get('translate', false));

    /** @type {Map<string, { marker: Marker, overlayId: string, element: Object, position: Object }>} */
    this._markers = new Map();

    this._lintCompleted = false;
    this._destroyed = false;

    // The action stays registered while the display is switched off. A shortcut
    // or a button of the host must not fail because of a configuration file.
    this._registerEditorAction();

    if (!this._enabled) {
      return;
    }

    const refresh = () => this.refresh();

    eventBus.on(CHANGED_EVENT, refresh);

    // Elements appear, disappear, move and change their ID.
    eventBus.on([ 'import.render.complete', 'import.done', 'commandStack.changed' ], LOW_PRIORITY, refresh);

    // The overlays service drops every overlay here.
    eventBus.on('diagram.clear', () => this._forgetAll());

    // A lint plugin announces its results with this event. The flag is set
    // before a lint source hands the results to the core service.
    eventBus.on('linting.completed', HIGH_PRIORITY, (event) => {
      if (event && typeof event.issues === 'object' && event.issues !== null) {
        this._lintCompleted = true;
      }

      this.refresh();
    });

    eventBus.on('linting.toggle', LOW_PRIORITY, refresh);

    eventBus.on('diagram.destroy', () => {
      this._destroyed = true;
      this._forgetAll();
    });
  }

  /**
   * Tell whether the markers are shown.
   *
   * @return {boolean}
   */
  isVisible() {
    return this._visible;
  }

  /**
   * Show or hide the markers. Hidden markers leave the document, so they also
   * leave the tab order. The findings stay in the core service.
   *
   * Fires `bpmPlusDiagnostics.markers.toggled` after an effective change.
   *
   * Changes nothing while the display is switched off. The state stays `false`.
   *
   * @param {boolean} visible
   *
   * @return {boolean} the new state
   *
   * @throws {TypeError} if `visible` is not a boolean
   */
  setVisible(visible) {
    if (typeof visible !== 'boolean') {
      throw new TypeError('"visible" must be a boolean.');
    }

    if (visible === this._visible || this._destroyed || !this._enabled) {
      return this._visible;
    }

    this._visible = visible;

    this.refresh();

    this._eventBus.fire(MARKERS_TOGGLED_EVENT, { visible });

    return this._visible;
  }

  /**
   * Switch between shown and hidden markers.
   *
   * @return {boolean} the new state
   */
  toggle() {
    return this.setVisible(!this._visible);
  }

  /**
   * The sources that get no marker right now (K3).
   *
   * A display that is switched off does not watch the lint plugins. With
   * `'auto'` the list is empty then.
   *
   * @return {string[]}
   */
  getSkippedSources() {
    if (this._skipSources !== 'auto') {
      return [ ...this._skipSources ];
    }

    return this._lintPluginShowsMarkers() ? [ ...LINT_SOURCES ] : [];
  }

  /**
   * The marker of an element.
   *
   * @param {string} elementId
   *
   * @return {HTMLElement | null} the root of the marker, `null` if the element has none
   */
  getMarker(elementId) {
    const record = this._markers.get(elementId);

    return record ? record.marker.root : null;
  }

  /**
   * Redraw the markers from the findings of the core service.
   *
   * Markers that stay keep their DOM, their focus and their open list.
   */
  refresh() {
    if (this._destroyed || !this._overlays || !this._elementRegistry || !this._canvas) {
      return;
    }

    const findingsByElement = this._visible ? this._collect() : new Map();

    for (const [ elementId, record ] of [ ...this._markers ]) {
      const overlay = this._overlays.get(record.overlayId);
      const element = this._elementRegistry.get(elementId);

      // The element is gone, was replaced or has lost its findings. The
      // overlays service may also have removed the overlay on its own.
      if (!findingsByElement.has(elementId) || !overlay || !element || element !== record.element) {
        this._remove(elementId, record, Boolean(overlay));
      }
    }

    for (const [ elementId, findings ] of findingsByElement) {
      const element = this._elementRegistry.get(elementId);

      // An element without a shape gets no marker. The root element is one.
      if (!element || !element.parent) {
        continue;
      }

      const position = positionOf(element, this._corner);

      let record = this._markers.get(elementId);
      let refocus = false;

      if (!record) {
        record = { marker: this._createMarker(element), overlayId: null, element, position };

        this._markers.set(elementId, record);
      } else if (!samePosition(record.position, position)) {

        // A connection changed its path. The overlay is placed again. That
        // takes the marker out of the document for a moment, and the browser
        // drops the focus. The marker gets it back below.
        const root = record.marker.root;

        refocus = root.contains(root.ownerDocument.activeElement);

        this._overlays.remove(record.overlayId);

        record.overlayId = null;
        record.position = position;
      }

      // The content is set before the overlay shows it.
      record.marker.update(findings);

      if (record.overlayId === null) {
        record.overlayId = this._overlays.add(element, MARKER_OVERLAY_TYPE, {
          position,
          html: record.marker.root,
          scale: SCALE
        });

        if (refocus) {
          record.marker.button.focus({ preventScroll: true });
        }
      }
    }
  }

  /**
   * @return {Map<string, Finding[]>} the findings to show, by element ID
   */
  _collect() {
    const skipped = new Set(this.getSkippedSources());

    const shown = this._diagnostics.getSources()
      .filter((source) => !skipped.has(source))
      .flatMap((source) => this._diagnostics.getBySource(source));

    /** @type {Map<string, Finding[]>} */
    const byElement = new Map();

    // A skipped source never hides the finding of another source. That is why
    // the de-duplication runs after the filter.
    for (const finding of dedupeFindings(shown)) {
      const elementId = finding.scope.elementId;

      if (typeof elementId !== 'string') {
        continue;
      }

      if (!byElement.has(elementId)) {
        byElement.set(elementId, []);
      }

      byElement.get(elementId).push(finding);
    }

    return byElement;
  }

  /**
   * Tell whether a lint plugin draws its own markers right now.
   *
   * bpmn-js-bpmnlint, dmn-js-dmnlint and `@camunda/linting` all register a
   * service named `linting`. The name alone proves nothing. The check looks at
   * the behaviour: a service of the plugin reports an active state, and the
   * plugin has announced results through `linting.completed`.
   *
   * bpmn-js-bpmnlint reports the state on `linting`. dmn-js-dmnlint reports
   * it on `drdLinting`. Its service `linting` holds the configuration only.
   */
  _lintPluginShowsMarkers() {
    if (!this._lintCompleted) {
      return false;
    }

    return LINT_PLUGIN_SERVICES.some((name) => {
      const service = this._injector.get(name, false);

      if (!service || typeof service.isActive !== 'function') {
        return false;
      }

      try {
        return service.isActive() === true;
      } catch {
        return false;
      }
    });
  }

  /**
   * Register the editor action that toggles the markers. An editor without
   * the `editorActions` service gets none. A viewer is one of them.
   */
  _registerEditorAction() {
    const editorActions = this._injector.get('editorActions', false);

    if (!editorActions || typeof editorActions.register !== 'function') {
      return;
    }

    // `register` throws for a name that is taken.
    if (typeof editorActions.isRegistered === 'function' && editorActions.isRegistered(TOGGLE_MARKERS_ACTION)) {
      return;
    }

    editorActions.register(TOGGLE_MARKERS_ACTION, () => this.toggle());
  }

  _createMarker(element) {
    const canvas = this._canvas;

    return createMarker({
      document: canvas.getContainer().ownerDocument,
      translate: this._translate,
      listSide: listSideOf(element, this._corner),
      getBoundary: () => canvas.getContainer().getBoundingClientRect()
    });
  }

  _remove(elementId, record, removeOverlay) {
    if (removeOverlay) {
      this._overlays.remove(record.overlayId);
    }

    record.marker.destroy();

    this._markers.delete(elementId);
  }

  _forgetAll() {
    for (const [ elementId, record ] of [ ...this._markers ]) {
      this._remove(elementId, record, false);
    }
  }
}

BpmPlusDiagnosticsMarkers.$inject = [ 'eventBus', 'injector', SERVICE_NAME, 'config' ];
