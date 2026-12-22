/**
 * The canvas counter. It counts the findings per severity and toggles the
 * canvas markers.
 *
 * A diagram-js service. It puts one button into the container of the canvas.
 * An editor without the `canvas` service gets no button.
 *
 * The counts come from the core service. They cover every finding, also the
 * ones that get no marker. The visibility belongs to the markers service. The
 * counter only reflects it.
 *
 * The counter is off by default. The switch `displays.counter` turns it on. It
 * stays off without `displays.markers`, because the button would toggle nothing.
 * The service then exists without a button and without a listener.
 *
 * This file imports no bpmn.io package.
 */
import { displaysOf } from '../core/displays.js';
import { CHANGED_EVENT, SERVICES, SERVICE_NAME } from '../core/names.js';
import { MARKERS_TOGGLED_EVENT } from './BpmPlusDiagnosticsMarkers.js';
import { createCounter } from './counter.js';
import { safeTranslate } from './texts.js';

/**
 * @typedef {import('../core/severity.js').SeverityCounts} SeverityCounts
 * @typedef {import('./counter.js').Counter} Counter
 */

export default class BpmPlusDiagnosticsCounter {

  /**
   * @param {{ on: Function }} eventBus
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   * @param {{ getCounts: () => SeverityCounts }} bpmPlusDiagnostics
   * @param {{ isVisible: () => boolean, toggle: () => boolean }} bpmPlusDiagnosticsMarkers
   * @param {Object} [config]   the diagram options. The service reads `config.bpmPlusDiagnostics.displays`.
   */
  constructor(eventBus, injector, bpmPlusDiagnostics, bpmPlusDiagnosticsMarkers, config) {
    this._diagnostics = bpmPlusDiagnostics;
    this._markers = bpmPlusDiagnosticsMarkers;

    /** @type {Counter | null} */
    this._counter = null;

    if (!displaysOf(config).counter) {
      return;
    }

    const canvas = injector.get('canvas', false);
    const container = canvas && typeof canvas.getContainer === 'function' ? canvas.getContainer() : null;

    if (!container) {
      return;
    }

    this._counter = createCounter({
      document: container.ownerDocument,
      translate: safeTranslate(injector.get('translate', false)),
      onToggle: () => this._markers.toggle()
    });

    container.append(this._counter.root);

    const refresh = () => this.refresh();

    eventBus.on(CHANGED_EVENT, refresh);
    eventBus.on(MARKERS_TOGGLED_EVENT, refresh);

    eventBus.on('diagram.destroy', () => {
      this._counter.destroy();
      this._counter = null;
    });

    this.refresh();
  }

  /**
   * The root element of the counter.
   *
   * @return {HTMLElement | null} `null` in an editor without a canvas, after destroy and while
   *   the display is off, which is the default
   */
  getElement() {
    return this._counter ? this._counter.root : null;
  }

  /**
   * Write the counts and the state of the markers into the button. The
   * service calls it itself on every change.
   */
  refresh() {
    if (!this._counter) {
      return;
    }

    this._counter.update({
      counts: this._diagnostics.getCounts(),
      pressed: this._markers.isVisible()
    });
  }
}

BpmPlusDiagnosticsCounter.$inject = [ 'eventBus', 'injector', SERVICE_NAME, SERVICES.MARKERS, 'config' ];
