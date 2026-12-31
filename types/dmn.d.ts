/**
 * Type declarations for the `./dmn` export.
 * The coordinator between the findings layer and dmn-js.
 */
import type { DiagnosticsStore } from './core.js';
import type { DmnElementIndex, DmnModelerLike, DmnlintBinding, DmnlintOptions } from './dmnlint.js';
import type {
  FindingsFilter,
  FindingsList,
  FindingsListCollapseOptions,
  FindingsListOptions
} from './findings-list.js';
import type { DmnImportBinding, DmnImportOptions } from './import.js';
import type { Finding, Translate } from './index.js';

export { DMN_VIEW_TYPES, DRD_VIEW_TYPE } from './dmnlint.js';

/** A view of dmn-js, as `dmnModeler.getViews()` returns it. */
export interface DmnView {
  element: any;
  id: string;
  name?: string;
  type: string;
}

/** The part of a dmn-js instance that the coordinator needs. */
export interface DmnManagerLike extends DmnModelerLike {
  getViews(): DmnView[];
  getActiveView(): DmnView | null | undefined;
  open(view: DmnView): Promise<unknown>;
}

export interface DmnNavigationTarget {

  /** The view to open. */
  view: DmnView;

  /** The element to select in the DRD. `null` in the other views. */
  elementId: string | null;
}

/** Find the view that shows a finding. `null` if no view shows it. */
export function findNavigationTarget(
  finding: Readonly<Finding> | null | undefined,
  index: DmnElementIndex,
  views: DmnView[] | null | undefined
): DmnNavigationTarget | null;

/** Tell whether two views show the same element in the same editor. */
export function sameView(a: DmnView | null | undefined, b: DmnView | null | undefined): boolean;

/** The options of dmn-js. `drd`, `decisionTable` and the other view types hold the view options. */
export type DmnConfig = Record<string, any>;

export interface WithDmnDiagnosticsOptions {

  /** The store that all views share. */
  store: DiagnosticsStore;

  /**
   * Further modules of this library. A list goes to every view. An object
   * names them per view type.
   */
  modules?: object[] | Record<string, object[]> | null;
}

/**
 * Add the findings layer to the options of dmn-js. Every view type gets the
 * core module, the findings list module and the shared store. The options of
 * the host are not changed.
 *
 * @throws {TypeError} if `options.store` is no findings store, if `options.modules`
 *   is neither a list nor an object with a list per view type, if a view names
 *   another store, and for a wrong name or value under `bpmPlusDiagnostics.displays`
 *   of `common` or of a view
 */
export function withDmnDiagnostics(
  config: DmnConfig | null | undefined,
  options: WithDmnDiagnosticsOptions
): DmnConfig;

export interface DmnDiagnosticsOptions {

  /** The store that all views share. */
  store: DiagnosticsStore;

  /**
   * The options of the dmnlint source. Without them the source adopts the
   * results of dmn-js-dmnlint, if a view runs it. `false` turns it off.
   */
  dmnlint?: false | Omit<DmnlintOptions, 'store'> | null;

  /** The options of the import source. `false` turns it off. */
  import?: false | Omit<DmnImportOptions, 'store'> | null;

  /** The defaults of `mountFindingsList` for `collapsible` and `collapsed`. */
  findingsList?: FindingsListCollapseOptions | null;

  /** Translates the texts of the sources. The default is the `translate` service of the active view. */
  translate?: Translate;
}

export interface DmnNavigationResult {
  finding: Readonly<Finding>;

  /** The view that shows the finding. `null` if no view does. */
  view: DmnView | null;

  /** The view was opened by this call. */
  opened: boolean;

  /** The diagram element that was selected in the DRD. */
  element: any | null;

  selected: boolean;
  scrolled: boolean;

  /** The entry that `propertiesPanel.showEntry` opens. */
  entryId: string | null;

  /** The reason why dmn-js could not open the view. */
  error?: unknown;
}

/**
 * The options of `mountFindingsList`. `collapsible` and `collapsed` fall back
 * to the option `findingsList` of `createDmnDiagnostics`.
 */
export interface DmnMountOptions extends FindingsListCollapseOptions {

  /** The initial filter. */
  filter?: Partial<FindingsFilter>;

  /** Called after the navigation. It does not run for the action of a finding. */
  onActivate?: (finding: Readonly<Finding>, result: DmnNavigationResult) => void;

  describeSource?: (source: string) => string | null | undefined;

  formatTime?: (checkedAt: number) => string;

  /**
   * Called after the list was collapsed or expanded, by the user or by code.
   * The coordinator calls `canvas.resized()` of the active view after it.
   */
  onToggle?: FindingsListOptions['onToggle'];

  /** The default is the `translate` service of the active view. */
  translate?: (template: string, replacements?: Record<string, any>) => string;
}

/** The coordinator between the findings layer and one dmn-js instance. */
export class DmnDiagnostics {
  constructor(dmnModeler: DmnManagerLike, options: DmnDiagnosticsOptions);

  /** The store that all views share. */
  readonly store: DiagnosticsStore;

  /** The import source. `null` if it is turned off. */
  readonly importSource: DmnImportBinding | null;

  /** The dmnlint source. `null` if it is turned off. */
  readonly dmnlint: DmnlintBinding | null;

  /** The view and the element that show a finding. */
  getTarget(finding: Readonly<Finding>): DmnNavigationTarget | null;

  canNavigate(finding: Readonly<Finding>): boolean;

  /**
   * Open the view of a finding. In the DRD the element is then selected and
   * its entry opens in the properties panel. Never rejects.
   */
  navigate(finding: Readonly<Finding>): Promise<DmnNavigationResult>;

  /** The name of an element in the DMN model. */
  describeElement(elementId: string): string | null;

  /** The selected element of the DRD or the decision of another view. */
  getCurrentElementId(): string | null;

  /**
   * Create a findings list for all views and append it to a container.
   *
   * @throws {Error} if the coordinator was destroyed
   * @throws {TypeError} if `container` is no DOM element, or if `collapsible` or
   *   `collapsed` is not a boolean
   */
  mountFindingsList(container: HTMLElement, options?: DmnMountOptions): FindingsList;

  getLists(): FindingsList[];

  /** Remove the listeners and the lists. The findings stay in the store. */
  destroy(): void;

  isDestroyed(): boolean;
}

/**
 * Connect the findings layer to a dmn-js instance.
 *
 * @throws {TypeError} if `dmnModeler` is no dmn-js instance, if `options.store`
 *   is no findings store, if `findingsList.collapsible` or
 *   `findingsList.collapsed` is not a boolean, and for a wrong option of the
 *   import source or the dmnlint source
 */
export function createDmnDiagnostics(dmnModeler: DmnManagerLike, options: DmnDiagnosticsOptions): DmnDiagnostics;
