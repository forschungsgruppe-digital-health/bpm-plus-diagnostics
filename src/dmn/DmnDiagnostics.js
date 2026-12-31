/**
 * The DMN coordinator. It connects the findings layer to a dmn-js instance.
 *
 * dmn-js is a manager with one editor per view type. Each editor has its own
 * injector, so each one has its own service `bpmPlusDiagnostics`. The
 * coordinator works one level above:
 *
 * - `withDmnDiagnostics` adds the modules to every view and makes all views
 *   share one findings store.
 * - `createDmnDiagnostics` binds the sources that belong to the whole model
 *   and navigates from a finding to the view that shows it.
 *
 * It uses the public API of dmn-js only. It patches nothing (K7).
 *
 * This file imports no bpmn.io package.
 */
import { displaysOf } from '../core/displays.js';
import CoreModule from '../core/module.js';
import { CONFIG_KEY, SERVICES } from '../core/names.js';
import { isDiagnosticsStore } from '../core/store.js';

import { announceToggle, readCollapseOptions, resolveCollapseOptions } from '../findings-list/collapse.js';
import FindingsListModule from '../findings-list/module.js';
import { createFindingsList } from '../findings-list/list.js';

import { bindDmnImport } from '../import/dmn.js';

import { bindDmnlint } from '../dmnlint/DmnlintSource.js';
import { indexDmnElements } from '../dmnlint/model.js';
import { DMN_VIEW_TYPES, DRD_VIEW_TYPE } from '../dmnlint/names.js';
import { CHANGE_EVENTS, DESTROY_EVENTS, assertDmnModeler, watchViewers } from '../dmnlint/watch.js';

import { findNavigationTarget, sameView } from './navigation.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/store.js').DiagnosticsStore} DiagnosticsStore
 * @typedef {import('./navigation.js').DmnView} DmnView
 * @typedef {import('./navigation.js').DmnNavigationTarget} DmnNavigationTarget
 *
 * @typedef {Object} WithDmnDiagnosticsOptions
 * @property {DiagnosticsStore} store   the store that all views share
 * @property {Object[] | Record<string, Object[]>} [modules]   further modules
 *   of this library. A list goes to every view. An object names them per view
 *   type.
 *
 * @typedef {Object} DmnDiagnosticsOptions
 * @property {DiagnosticsStore} store   the store that all views share
 * @property {import('../dmnlint/DmnlintSource.js').DmnlintOptions | false} [dmnlint]
 *   the options of the dmnlint source. Without a linter it adopts the results
 *   of dmn-js-dmnlint, if a view runs that plugin. `false` turns it off.
 * @property {false | { onSummary?: Function, translate?: Function }} [import]
 *   the options of the import source. `false` turns it off.
 * @property {import('../findings-list/collapse.js').CollapseOptions} [findingsList]
 *   the defaults of `mountFindingsList` for `collapsible` and `collapsed`
 * @property {Function} [translate]   translates the texts of the sources.
 *   The default is the `translate` service of the active view.
 *
 * @typedef {Object} DmnNavigationResult
 * @property {Finding} finding
 * @property {DmnView | null} view   the view that shows the finding
 * @property {boolean} opened   the view was opened by this call
 * @property {Object | null} element   the diagram element that was selected
 * @property {boolean} selected
 * @property {boolean} scrolled
 * @property {string | null} entryId   the entry that `propertiesPanel.showEntry` opens
 * @property {unknown} [error]   the reason why the view did not open
 */

/**
 * Add the findings layer to the options of dmn-js.
 *
 * Every view type gets the core module and the findings list module. Every
 * view type gets `bpmPlusDiagnostics.store`, so all views share the findings.
 * dmn-js reads the options when it creates an editor. That is why this step
 * comes before `new DmnModeler(...)`.
 *
 * dmn-js creates an editor when it opens the view. A wrong name under `displays`
 * would fail late then. This function checks the option of every view.
 *
 * @param {Object | null | undefined} config   the options of dmn-js. They are not changed.
 * @param {WithDmnDiagnosticsOptions} options
 *
 * @return {Object} a copy of the options with the additions
 *
 * @throws {TypeError} if `options.store` is no findings store, if `options.modules`
 *   is neither a list nor an object with a list per view type, if a view names
 *   another store, and for a wrong name or value under `bpmPlusDiagnostics.displays`
 *   of `common` or of a view
 */
export function withDmnDiagnostics(config, options) {
  const { store, modules } = options || {};

  assertStore(store, 'withDmnDiagnostics');

  if (modules !== undefined && modules !== null && typeof modules !== 'object') {
    throw new TypeError('"options.modules" must be a list of modules or an object with a list per view type.');
  }

  const result = { ...(config || {}) };

  const common = (result.common && result.common[CONFIG_KEY]) || {};

  displaysOf(result.common, 'config.common');

  for (const type of DMN_VIEW_TYPES) {
    const view = result[type] || {};

    const own = view[CONFIG_KEY] || {};

    if (own.store && own.store !== store) {
      throw new TypeError(`"config.${type}.${CONFIG_KEY}.store" is another store than "options.store".`);
    }

    displaysOf(view, `config.${type}`);

    const extra = Array.isArray(modules) ? modules : (modules && modules[type]) || [];

    if (!Array.isArray(extra)) {
      throw new TypeError(`"options.modules.${type}" must be a list of modules.`);
    }

    result[type] = {
      ...view,
      additionalModules: unique([
        ...(view.additionalModules || []),
        CoreModule,
        FindingsListModule,
        ...extra
      ]),

      // dmn-js merges `common` and the view options on the first level only.
      [CONFIG_KEY]: { ...common, ...own, store }
    };
  }

  return result;
}

/**
 * Connect the findings layer to a dmn-js instance.
 *
 * Create the instance with the options of `withDmnDiagnostics` and pass the
 * same store here.
 *
 * @param {Object} dmnModeler   a dmn-js instance
 * @param {DmnDiagnosticsOptions} options
 *
 * @return {DmnDiagnostics}
 *
 * @throws {TypeError} if `dmnModeler` is no dmn-js instance, if `options.store`
 *   is no findings store, if `findingsList.collapsible` or
 *   `findingsList.collapsed` is not a boolean, and for a wrong option of the
 *   import source or the dmnlint source
 */
export function createDmnDiagnostics(dmnModeler, options) {
  return new DmnDiagnostics(dmnModeler, options);
}

export class DmnDiagnostics {

  /**
   * @param {Object} dmnModeler   a dmn-js instance
   * @param {DmnDiagnosticsOptions} options
   */
  constructor(dmnModeler, options) {
    assertDmnModeler(dmnModeler, 'createDmnDiagnostics');

    for (const method of [ 'getViews', 'getActiveView', 'open' ]) {
      if (typeof dmnModeler[method] !== 'function') {
        throw new TypeError(`createDmnDiagnostics() needs a dmn-js instance with "${method}".`);
      }
    }

    const { store, dmnlint, findingsList, translate } = options || {};

    assertStore(store, 'createDmnDiagnostics');

    /** The defaults of `mountFindingsList` for collapsing. */
    this._collapseConfig = readCollapseOptions(findingsList, 'options.findingsList');

    const importOptions = options.import;

    this._dmnModeler = dmnModeler;

    /** @type {DiagnosticsStore} */
    this.store = store;

    /** @type {Set<ReturnType<typeof createFindingsList>>} */
    this._lists = new Set();

    /** @type {import('../dmnlint/model.js').DmnElementIndex | null} */
    this._index = null;

    this._destroyed = false;

    /**
     * The import source. `null` if it is turned off.
     *
     * @type {import('../import/dmn.js').DmnImportBinding | null}
     */
    this.importSource = importOptions === false
      ? null
      : bindDmnImport(dmnModeler, { translate, ...(importOptions || {}), store });

    /**
     * The dmnlint source. `null` if it is turned off.
     *
     * @type {import('../dmnlint/DmnlintSource.js').DmnlintBinding | null}
     */
    this.dmnlint = null;

    try {
      this.dmnlint = dmnlint === false
        ? null
        : bindDmnlint(dmnModeler, { translate, ...(dmnlint || {}), store });
    } catch (error) {
      this.importSource && this.importSource.unbind();

      throw error;
    }

    // Labels change and elements come and go.
    const onModelChanged = () => {
      this._index = null;

      this._updateLists();
    };

    const onSelectionChanged = () => {
      const current = this.getCurrentElementId();

      for (const list of this._lists) {
        list.setCurrentElement(current);
      }
    };

    this._onModelChanged = onModelChanged;

    for (const event of [ 'import.done', 'views.changed' ]) {
      dmnModeler.on(event, onModelChanged);
    }

    this._unwatch = watchViewers(dmnModeler, Object.fromEntries([
      ...CHANGE_EVENTS.map((event) => [ event, onModelChanged ]),
      [ 'selection.changed', onSelectionChanged ],

      // dmn-js destroys its editors together.
      ...DESTROY_EVENTS.map((event) => [ event, () => this.destroy() ])
    ]));
  }

  /**
   * The view and the element that show a finding. See
   * {@link findNavigationTarget}.
   *
   * @param {Finding} finding
   *
   * @return {DmnNavigationTarget | null} `null` if no view shows the finding
   */
  getTarget(finding) {
    if (this._destroyed) {
      return null;
    }

    return findNavigationTarget(finding, this._getIndex(), this._dmnModeler.getViews());
  }

  /**
   * Tell whether `navigate` can do something for a finding.
   *
   * @param {Finding} finding
   *
   * @return {boolean}
   */
  canNavigate(finding) {
    return this.getTarget(finding) !== null;
  }

  /**
   * Navigate to a finding.
   *
   * The matching view is opened first, if another view is active. In the DRD
   * the element is then selected and scrolled into view, and its entry opens
   * in the properties panel. The findings list service of the DRD does that.
   * A decision table and an expression are opened only. Nothing is selected
   * or highlighted there.
   *
   * @param {Finding} finding
   *
   * @return {Promise<DmnNavigationResult>} never rejects. `error` holds the
   *   reason if dmn-js could not open the view.
   */
  async navigate(finding) {
    const result = {
      finding,
      view: null,
      opened: false,
      element: null,
      selected: false,
      scrolled: false,
      entryId: null
    };

    const target = this.getTarget(finding);

    if (!target) {
      return result;
    }

    const dmnModeler = this._dmnModeler;

    result.view = target.view;

    if (!sameView(dmnModeler.getActiveView(), target.view)) {
      try {
        await dmnModeler.open(target.view);
      } catch (error) {
        result.error = error;

        return result;
      }

      result.opened = true;
    }

    if (this._destroyed || target.view.type !== DRD_VIEW_TYPE) {
      return result;
    }

    const viewer = dmnModeler.getActiveViewer();

    const findingsList = viewer && typeof viewer.get === 'function'
      ? viewer.get(SERVICES.FINDINGS_LIST, false)
      : null;

    if (!findingsList || typeof findingsList.navigate !== 'function') {
      return result;
    }

    const local = findingsList.navigate(retarget(finding, target.elementId));

    result.element = local.element;
    result.selected = local.selected;
    result.scrolled = local.scrolled;
    result.entryId = local.entryId;

    return result;
  }

  /**
   * The label of an element. This is the name in the DMN model. It works for
   * every element of the model, whatever view is open.
   *
   * @param {string} elementId
   *
   * @return {string | null} `null` for an unknown element and for one without a name
   */
  describeElement(elementId) {
    if (this._destroyed || typeof elementId !== 'string') {
      return null;
    }

    const entry = this._getIndex().get(elementId);

    const name = entry && entry.element.name;

    return typeof name === 'string' && name.trim() ? name.trim() : null;
  }

  /**
   * The element that the user looks at. In the DRD this is the selected
   * element. In every other view it is the decision of the view.
   *
   * @return {string | null}
   */
  getCurrentElementId() {
    if (this._destroyed) {
      return null;
    }

    const view = this._dmnModeler.getActiveView();

    if (!view) {
      return null;
    }

    if (view.type !== DRD_VIEW_TYPE) {
      return typeof view.id === 'string' ? view.id : null;
    }

    const viewer = this._dmnModeler.getActiveViewer();

    const selection = viewer && typeof viewer.get === 'function' ? viewer.get('selection', false) : null;

    const selected = (selection && typeof selection.get === 'function' && selection.get()) || [];

    if (!Array.isArray(selected) || selected.length !== 1) {
      return null;
    }

    const element = selected[0].labelTarget || selected[0];

    return typeof element.id === 'string' ? element.id : null;
  }

  /**
   * Create a findings list for all views and append it to a container.
   *
   * The list reads the shared store. It stays when the view changes. A row
   * opens the view of its finding. The host imports the stylesheet
   * `findings-list/findings-list.css` itself.
   *
   * @param {HTMLElement} container
   * @param {Object} [options]
   * @param {Partial<import('../findings-list/model.js').FindingsFilter>} [options.filter]
   * @param {(finding: Finding, result: DmnNavigationResult) => void} [options.onActivate]
   *   called after the navigation
   * @param {(source: string) => string | null | undefined} [options.describeSource]
   * @param {(checkedAt: number) => string} [options.formatTime]
   * @param {boolean} [options.collapsible]   the user can collapse the list. The
   *   default is `findingsList.collapsible` of `createDmnDiagnostics`, else `false`.
   * @param {boolean} [options.collapsed]   the state at the start. The default is
   *   `findingsList.collapsed` of `createDmnDiagnostics`, else `false`.
   * @param {(state: { collapsed: boolean }) => void} [options.onToggle]   called
   *   after a change of the state. `canvas.resized()` of the active view runs
   *   after it.
   * @param {Function} [options.translate]   the default is the `translate`
   *   service of the view that is active when a text is needed
   *
   * @return {ReturnType<typeof createFindingsList>} the list. Call `destroy()` to remove it.
   *
   * @throws {Error} if the coordinator was destroyed
   * @throws {TypeError} if `container` is no DOM element, or if `collapsible` or
   *   `collapsed` is not a boolean
   */
  mountFindingsList(container, options) {
    if (this._destroyed) {
      throw new Error('The DMN diagnostics were destroyed.');
    }

    if (!container || typeof container.append !== 'function') {
      throw new TypeError('"container" must be a DOM element.');
    }

    const { filter, onActivate, describeSource, formatTime, onToggle, translate } = options || {};

    const list = createFindingsList({
      diagnostics: this.store,
      container,
      translate: translate || ((...args) => this._translate(...args)),
      filter,
      describeSource,
      formatTime,
      ...resolveCollapseOptions(options, this._collapseConfig),

      // A host can remove the list or dmn-js in its callback. The canvas of a
      // destroyed editor cannot read its size any more.
      onToggle: (state) => announceToggle(state, onToggle, () => this._lists.has(list) && this._getCanvas()),
      describeElement: (elementId) => this.describeElement(elementId),
      canActivate: (finding) => this.canNavigate(finding),
      onActivate: (finding) => {
        this.navigate(finding).then((result) => {
          if (typeof onActivate === 'function') {
            onActivate(finding, result);
          }
        });
      }
    });

    list.setCurrentElement(this.getCurrentElementId());

    const destroy = list.destroy;

    list.destroy = () => {
      this._lists.delete(list);

      destroy();
    };

    this._lists.add(list);

    return list;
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
   * Remove the listeners and the lists. The findings stay in the store. The
   * store belongs to the host. dmn-js has no destroy event on its manager.
   * The coordinator calls this itself when an editor of dmn-js is destroyed.
   */
  destroy() {
    if (this._destroyed) {
      return;
    }

    this._destroyed = true;

    for (const event of [ 'import.done', 'views.changed' ]) {
      this._dmnModeler.off(event, this._onModelChanged);
    }

    this._unwatch();

    if (this.importSource) {
      this.importSource.unbind();
    }

    if (this.dmnlint) {
      this.dmnlint.unbind();
    }

    for (const list of [ ...this._lists ]) {
      list.destroy();
    }

    this._index = null;
  }

  /**
   * Tell whether `destroy` ran.
   *
   * @return {boolean}
   */
  isDestroyed() {
    return this._destroyed;
  }

  _getIndex() {
    if (!this._index) {
      this._index = indexDmnElements(this._dmnModeler.getDefinitions());
    }

    return this._index;
  }

  // The canvas of the active view. A decision table and an expression have
  // none. The DRD reads its size itself when dmn-js opens it again.
  _getCanvas() {
    const viewer = this._dmnModeler.getActiveViewer();

    return viewer && typeof viewer.get === 'function' ? viewer.get('canvas', false) : null;
  }

  _updateLists() {
    const current = this.getCurrentElementId();

    for (const list of this._lists) {
      list.setCurrentElement(current);
      list.update();
    }
  }

  // Each editor has its own `translate` service. A host registers the same
  // translation in every view.
  _translate(template, replacements) {
    const viewer = this._destroyed ? null : this._dmnModeler.getActiveViewer();

    const translate = viewer && typeof viewer.get === 'function' ? viewer.get('translate', false) : null;

    return typeof translate === 'function' ? translate(template, replacements) : undefined;
  }
}

// The findings list service of the DRD selects `scope.elementId`.
function retarget(finding, elementId) {
  const scope = finding.scope;

  if (!elementId || !scope || scope.elementId === elementId || typeof scope.elementId !== 'string') {
    return finding;
  }

  return { ...finding, scope: { type: 'element', elementId } };
}

function assertStore(store, caller) {
  if (!isDiagnosticsStore(store)) {
    throw new TypeError(
      `${caller}() needs "options.store". Create one with createDiagnosticsStore() and pass the same ` +
      'store to withDmnDiagnostics() and to createDmnDiagnostics().'
    );
  }
}

function unique(list) {
  return [ ...new Set(list) ];
}
