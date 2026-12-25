/**
 * The findings list service. It mounts findings lists and connects them to
 * the editor.
 *
 * Activating a row navigates to the finding. The service selects the element,
 * scrolls the canvas to it and opens the entry in the properties panel.
 *
 * It works in bpmn-js and in the DRD view of dmn-js. In the other views of
 * dmn-js the list shows the findings, but rows cannot be activated. A list
 * that opens the matching view comes from the DMN coordinator, see
 * `src/dmn/DmnDiagnostics.js`.
 *
 * This file imports no bpmn.io package.
 */
import { DESTROY_EVENTS } from '../core/lifecycle.js';
import { CONFIG_KEY, SERVICES } from '../core/names.js';
import { entryIdResolverOf, resolveEntryIds } from '../shared/entries.js';

import {
  FINDINGS_LIST_CONFIG_KEY,
  announceToggle,
  readCollapseOptions,
  resolveCollapseOptions
} from './collapse.js';
import { createFindingsList } from './list.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 *
 * @typedef {Object} NavigationResult
 * @property {Finding} finding
 * @property {Object | null} element   the diagram element of the finding
 * @property {boolean} selected   the selection shows the element
 * @property {boolean} scrolled   the canvas was asked to bring the element into view
 * @property {string | null} entryId   the entry that `propertiesPanel.showEntry` opens
 */

/**
 * The panel event that opens and focuses an entry.
 */
export const SHOW_ENTRY_EVENT = 'propertiesPanel.showEntry';

/**
 * The distance to the edges of the canvas that `scrollToElement` keeps by
 * default, in pixels on the screen.
 */
const DEFAULT_DISTANCE = 100;

/**
 * The room between an element and what lies over the canvas, the palette or the import
 * toast. A marker on a corner and the label below an event reach over the edge of their
 * element. A palette with one column ends at 68 pixels, so it keeps the default distance.
 */
const COVER_ROOM = 30;

export default class BpmPlusDiagnosticsFindingsList {

  /**
   * @param {{ on: Function, fire: Function }} eventBus
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   * @param {import('../core/BpmPlusDiagnostics.js').default} bpmPlusDiagnostics
   * @param {Object} [config]   the diagram options. The service reads `config.bpmPlusDiagnostics.findingsList`.
   */
  constructor(eventBus, injector, bpmPlusDiagnostics, config) {
    this._eventBus = eventBus;
    this._injector = injector;
    this._diagnostics = bpmPlusDiagnostics;

    /** The defaults of `mount` for collapsing. */
    this._collapseConfig = readCollapseOptions(
      config && config[CONFIG_KEY] && config[CONFIG_KEY][FINDINGS_LIST_CONFIG_KEY],
      `config.${CONFIG_KEY}.${FINDINGS_LIST_CONFIG_KEY}`
    );

    /** @type {Set<ReturnType<typeof createFindingsList>>} */
    this._lists = new Set();

    this._currentElementId = null;
    this._pendingShowEntry = null;

    eventBus.on('selection.changed', (event) => {
      const selected = (event && event.newSelection) || [];

      const element = selected.length === 1 ? targetOf(selected[0]) : null;

      this._currentElementId = element && typeof element.id === 'string' ? element.id : null;

      for (const list of this._lists) {
        list.setCurrentElement(this._currentElementId);
      }
    });

    // Labels change and elements come and go.
    eventBus.on([ 'elements.changed', 'import.done', 'root.set' ], () => {
      for (const list of this._lists) {
        list.update();
      }
    });

    eventBus.on(DESTROY_EVENTS, () => {
      this.unmount();
    });
  }

  /**
   * Create a findings list and append it to a container.
   *
   * @param {HTMLElement} container
   * @param {Object} [options]
   * @param {Partial<import('./model.js').FindingsFilter>} [options.filter]   the initial filter
   * @param {(finding: Finding, result: NavigationResult) => void} [options.onActivate]
   *   called after the navigation
   * @param {(source: string) => string | null | undefined} [options.describeSource]
   * @param {(checkedAt: number) => string} [options.formatTime]
   * @param {boolean} [options.collapsible]   the user can collapse the list. The
   *   default is `config.bpmPlusDiagnostics.findingsList.collapsible`, else `false`.
   * @param {boolean} [options.collapsed]   the state at the start. The default is
   *   `config.bpmPlusDiagnostics.findingsList.collapsed`, else `false`.
   * @param {(state: { collapsed: boolean }) => void} [options.onToggle]   called
   *   after a change of the state. `canvas.resized()` runs after it.
   *
   * @return {ReturnType<typeof createFindingsList>} the list. Call `destroy()` to remove it.
   */
  mount(container, options) {
    if (!container || typeof container.append !== 'function') {
      throw new TypeError('"container" must be a DOM element.');
    }

    const { filter, onActivate, describeSource, formatTime, onToggle } = options || {};

    const list = createFindingsList({
      diagnostics: this._diagnostics,
      container,
      translate: this._injector.get('translate', false),
      filter,
      describeSource,
      formatTime,
      ...resolveCollapseOptions(options, this._collapseConfig),

      // A host can remove the list or the editor in its callback. The canvas
      // of a destroyed editor cannot read its size any more.
      onToggle: (state) => announceToggle(
        state,
        onToggle,
        () => this._lists.has(list) && this._injector.get('canvas', false)
      ),
      describeElement: (elementId) => this.describeElement(elementId),
      canActivate: (finding) => this.canNavigate(finding),
      onActivate: (finding) => {
        const result = this.navigate(finding);

        if (typeof onActivate === 'function') {
          onActivate(finding, result);
        }
      }
    });

    list.setCurrentElement(this._currentElementId);

    const destroy = list.destroy;

    list.destroy = () => {
      this._lists.delete(list);

      destroy();
    };

    this._lists.add(list);

    return list;
  }

  /**
   * Remove every list that the service mounted.
   */
  unmount() {
    this._cancelShowEntry();

    for (const list of [ ...this._lists ]) {
      list.destroy();
    }
  }

  /**
   * The lists that are mounted.
   *
   * @return {Array<ReturnType<typeof createFindingsList>>}
   */
  getLists() {
    return [ ...this._lists ];
  }

  /**
   * The label of an element. This is the name of its business object.
   *
   * @param {string} elementId
   *
   * @return {string | null} `null` for an unknown element and for one without a name
   */
  describeElement(elementId) {
    const element = this._getElement(elementId);

    const businessObject = element && element.businessObject;

    const name = businessObject && businessObject.name;

    return typeof name === 'string' && name.trim() ? name.trim() : null;
  }

  /**
   * Tell whether `navigate` can do something for a finding.
   *
   * @param {Finding} finding
   *
   * @return {boolean}
   */
  canNavigate(finding) {
    const scope = finding && finding.scope;

    if (!scope || !this._getCanvas()) {
      return false;
    }

    if (scope.type === 'diagram') {
      return true;
    }

    return typeof scope.elementId === 'string' && Boolean(this._getElement(scope.elementId));
  }

  /**
   * Navigate to a finding.
   *
   * - Scope `entry` and `element`: scroll to the element, select it and open
   *   the entry, if the finding resolves to one.
   * - Scope `diagram`: clear the selection. The properties panel then shows
   *   the root element.
   * - Scope `application`: nothing.
   *
   * The entry is resolved through the panel adapter, if the editor has it.
   * `propertiesPanel.showEntry` fires in the next task. The panel renders the
   * entries of the newly selected element first.
   *
   * @param {Finding} finding
   *
   * @return {NavigationResult}
   */
  navigate(finding) {
    const result = { finding, element: null, selected: false, scrolled: false, entryId: null };

    const scope = finding && finding.scope;
    const canvas = this._getCanvas();

    if (!scope || !canvas || scope.type === 'application') {
      return result;
    }

    const selection = this._injector.get('selection', false);
    const canSelect = Boolean(selection) && typeof selection.select === 'function';

    this._cancelShowEntry();

    if (scope.type === 'diagram') {
      if (canSelect) {
        selection.select(null);

        result.selected = true;
      }

      return result;
    }

    const element = targetOf(this._getElement(scope.elementId));

    if (!element) {
      return result;
    }

    result.element = element;

    const isRoot = !element.parent;

    // First the canvas. It switches to the plane of the element, and the
    // selection accepts elements of the visible plane only.
    scrollToElement(canvas, element);

    result.scrolled = !isRoot;

    if (canSelect) {

      // A root element is never selected. The panel shows it without a selection.
      selection.select(isRoot ? null : element);

      result.selected = true;
    }

    const entryId = this._resolveEntryId(finding, element);

    if (entryId) {
      result.entryId = entryId;

      this._pendingShowEntry = setTimeout(() => {
        this._pendingShowEntry = null;

        this._eventBus.fire(SHOW_ENTRY_EVENT, { id: entryId });
      }, 0);
    }

    return result;
  }

  _cancelShowEntry() {
    if (this._pendingShowEntry !== null) {
      clearTimeout(this._pendingShowEntry);

      this._pendingShowEntry = null;
    }
  }

  _resolveEntryId(finding, element) {
    const adapter = this._injector.get(SERVICES.PANEL_ADAPTER, false);

    if (adapter && typeof adapter.resolveEntryIds === 'function') {
      return adapter.resolveEntryIds(finding, element)[0] || null;
    }

    // Without the adapter there is no configured fallback entry.
    const getEntryId = entryIdResolverOf(this._injector.get('propertiesPanel', false));

    return resolveEntryIds(finding, { element, getEntryId })[0] || null;
  }

  // Only a diagram-js canvas can scroll to an element. table-js has none.
  _getCanvas() {
    const canvas = this._injector.get('canvas', false);

    return canvas && typeof canvas.scrollToElement === 'function' ? canvas : null;
  }

  _getElement(elementId) {
    const elementRegistry = this._injector.get('elementRegistry', false);

    if (!elementRegistry || typeof elementRegistry.get !== 'function' || typeof elementId !== 'string') {
      return null;
    }

    return elementRegistry.get(elementId) || null;
  }
}

BpmPlusDiagnosticsFindingsList.$inject = [ 'eventBus', 'injector', 'bpmPlusDiagnostics', 'config' ];

// A label stands for its target.
function targetOf(element) {
  return element && element.labelTarget ? element.labelTarget : element || null;
}

// The palette lies over the left edge of the canvas. With two columns it is wider
// than the default distance and would cover the element or its marker.
function scrollToElement(canvas, element) {
  const left = Math.max(paletteEnd(canvas) + COVER_ROOM, DEFAULT_DISTANCE);

  // diagram-js keeps the default distance to every edge that has no other one.
  if (left > DEFAULT_DISTANCE) {
    canvas.scrollToElement(element, { left });
  } else {
    canvas.scrollToElement(element);
  }

  // The toast covers a part of the canvas only. So the element gives way only if the
  // toast covers its new place.
  const room = roomForToast(canvas, element);

  if (room) {
    canvas.scrollToElement(element, { left, ...room });
  }
}

/**
 * The distance from the left edge of the canvas to the right edge of the palette.
 *
 * @param {Object} canvas
 *
 * @return {number} 0 without a palette at the left edge. A host can hide it, lay
 *   it along the upper edge or put it on the right side.
 */
function paletteEnd(canvas) {
  const container = typeof canvas.getContainer === 'function' ? canvas.getContainer() : null;
  const palette = container && container.querySelector('.djs-palette');

  if (!palette) {
    return 0;
  }

  const bounds = container.getBoundingClientRect();
  const { right, width, height } = palette.getBoundingClientRect();

  const end = right - bounds.left;

  return width > height || end > bounds.width / 2 ? 0 : end;
}

/**
 * The distance to an edge of the canvas that brings an element out from behind an import
 * toast. The element moves above the toast, if the canvas is high enough for that. Else it
 * moves to the left of the toast. Without the room for that, diagram-js puts it into the
 * upper left corner.
 *
 * The host picks the container of the toast. It is rarely a child of the canvas. So the
 * place on the screen decides whether a toast covers the element.
 *
 * @param {Object} canvas
 * @param {Object} element
 *
 * @return {{ bottom: number } | { right: number } | null} `null` if no toast covers the element
 */
function roomForToast(canvas, element) {
  const container = typeof canvas.getContainer === 'function' ? canvas.getContainer() : null;

  if (!container || !element.parent) {
    return null;
  }

  const bounds = container.getBoundingClientRect();

  for (const node of container.getRootNode().querySelectorAll('.bpd-toast')) {
    const toast = node.getBoundingClientRect();
    const { x, y, width, height } = canvas.getAbsoluteBBox(element);

    const left = bounds.left + x - COVER_ROOM;
    const top = bounds.top + y - COVER_ROOM;

    // The live region of a closed toast stays in the page. It has no height.
    if (
      toast.height === 0 ||
      left > toast.right || left + width + 2 * COVER_ROOM < toast.left ||
      top > toast.bottom || top + height + 2 * COVER_ROOM < toast.top
    ) {
      continue;
    }

    const bottom = bounds.bottom - toast.top + COVER_ROOM;

    // The context pad is at the right side of the element. It fits into the default distance.
    return bounds.height - DEFAULT_DISTANCE - bottom > height
      ? { bottom }
      : { right: bounds.right - toast.left + DEFAULT_DISTANCE };
  }

  return null;
}
