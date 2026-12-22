/**
 * Type declarations for the `./dmnlint` export.
 * The dmnlint source and the coordinator for dmn-js.
 */
import type { DiagnosticsStore } from './core.js';
import type { LintReport, LinterLike, LinterOptions } from './bpmnlint.js';
import type { FindingsFilter, FindingsList } from './findings-list.js';
import type { DmnImportBinding, DmnImportOptions } from './import.js';
import type { Finding, Translate } from './index.js';

export type { LintReport, LinterLike, LinterOptions };

export const DMNLINT_SOURCE: 'dmnlint';

/** The key of the finding that says that the linter itself failed. */
export const DMNLINT_FAILED_KEY: 'dmnlint:failed';

/** The view types of dmn-js. Each one has an editor of its own. */
export const DMN_VIEW_TYPES: ReadonlyArray<'drd' | 'decisionTable' | 'literalExpression' | 'boxedExpression'>;

export const DRD_VIEW_TYPE: 'drd';

/** The default delay between a change and the lint run in milliseconds. */
export const DEFAULT_DEBOUNCE: 300;

/**
 * Where the lint results come from.
 *
 * - `auto`: the editor plugin dmn-js-dmnlint, as soon as a view runs it.
 *   Until then the linter of the host, if the options describe one.
 * - `adopt`: the results of the plugin. The source never lints.
 * - `standalone`: the linter of the host. The plugin is ignored.
 */
export type DmnlintSourceMode = 'auto' | 'adopt' | 'standalone';

export const DMNLINT_SOURCE_MODES: ReadonlyArray<DmnlintSourceMode>;

/**
 * Read the payload of the event `linting.completed` of dmn-js-dmnlint. The
 * result holds a copy of every report. A report of a failed rule loses the
 * root element that the plugin files it under.
 */
export function reportsFromDmnLintingIssues(issues: Record<string, LintReport[]> | null | undefined): LintReport[];

/**
 * A finding of the source `dmnlint`.
 *
 * `scope.elementId` is the element that the DRD draws. `report.id` is the
 * element that the rule reported. `report` is not part of the finding contract.
 */
export interface DmnLintFinding extends Finding {
  source: 'dmnlint';

  /** A frozen copy of the lint report. */
  report: Readonly<LintReport>;
}

/** A view of dmn-js, as `dmnModeler.getViews()` returns it. */
export interface DmnView {
  element: any;
  id: string;
  name?: string;
  type: string;
}

/** The part of a dmn-js instance that the dmnlint source needs. */
export interface DmnModelerLike {
  on(event: string, ...args: any[]): void;
  off(event: string, ...args: any[]): void;
  getActiveViewer(): { get?(name: string, strict?: boolean): any } | null | undefined;
  getDefinitions(): any;
}

/** The part of a dmn-js instance that the coordinator needs. */
export interface DmnManagerLike extends DmnModelerLike {
  getViews(): DmnView[];
  getActiveView(): DmnView | null | undefined;
  open(view: DmnView): Promise<unknown>;
}

export interface DmnlintOptions extends LinterOptions {

  /** The default is `auto`. `standalone` needs a linter. */
  mode?: DmnlintSourceMode | null;

  /**
   * The store that the views share.
   * Without it the findings go to the service of the active view.
   */
  store?: DiagnosticsStore | null;

  /** Translates the messages. Without it the `translate` service of the active view is used. */
  translate?: Translate;

  /** The delay between a change and the lint run in milliseconds. The default is 300. */
  debounce?: number | null;
}

export interface DmnlintBinding {

  /**
   * Lint the model now. Rejects if the linter fails. The failure is then
   * reported as a finding with the key `dmnlint:failed`.
   */
  lint(): Promise<Array<Readonly<DmnLintFinding | Finding>>>;

  /** The findings of the last run. */
  getFindings(): Array<Readonly<DmnLintFinding | Finding>>;

  /**
   * The mode in use. `auto` resolves to `adopt` or `standalone`. `null`
   * means idle: no plugin was found and the options describe no linter.
   */
  getMode(): Exclude<DmnlintSourceMode, 'auto'> | null;

  /** Remove the listeners from the dmn-js instance. The findings stay. */
  unbind(): void;
}

/**
 * Bind the dmnlint source to a dmn-js instance. It adopts the results of
 * dmn-js-dmnlint, or it lints after an import and after changes in any view.
 * See `DmnlintSourceMode`.
 *
 * @throws {TypeError} for an unknown mode, for linter options that describe
 *   no linter and for the mode `standalone` without a linter
 */
export function bindDmnlint(dmnModeler: DmnModelerLike, options?: DmnlintOptions | null): DmnlintBinding;

/**
 * Create the linter that the options describe. dmnlint is loaded only if the
 * options hold neither `linter` nor `Linter`.
 */
export function createLinter(options: LinterOptions): Promise<LinterLike>;

/** One element of the DMN model with the elements that show it. */
export interface DmnElementEntry {

  /** The moddle element. */
  element: any;

  /** The element that the DRD draws for it. `null` for the definitions. */
  shown: any | null;

  /** The closest DRG element. A decision is one. */
  drgElement: any | null;
}

export type DmnElementIndex = Map<string, DmnElementEntry>;

/** Index every element of a DMN model by its id. */
export function indexDmnElements(definitions: any): DmnElementIndex;

/** Tell whether the DRD draws a moddle element. */
export function isDrdElement(element: any): boolean;

/**
 * The element of the DRD that shows a reported element. `null` for a report
 * without an element.
 */
export function shownElementId(
  index: DmnElementIndex,
  definitions: any,
  id: string | null | undefined
): string | null;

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

export interface DmnMountOptions {

  /** The initial filter. */
  filter?: Partial<FindingsFilter>;

  /** Called after the navigation. */
  onActivate?: (finding: Readonly<Finding>, result: DmnNavigationResult) => void;

  describeSource?: (source: string) => string | null | undefined;

  formatTime?: (checkedAt: number) => string;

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

  /** Create a findings list for all views and append it to a container. */
  mountFindingsList(container: HTMLElement, options?: DmnMountOptions): FindingsList;

  getLists(): FindingsList[];

  /** Remove the listeners and the lists. The findings stay in the store. */
  destroy(): void;

  isDestroyed(): boolean;
}

/** Connect the findings layer to a dmn-js instance. */
export function createDmnDiagnostics(dmnModeler: DmnManagerLike, options: DmnDiagnosticsOptions): DmnDiagnostics;
