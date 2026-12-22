/**
 * Type declarations for the `./dmnlint` export.
 * The dmnlint source. The coordinator for dmn-js is `./dmn`.
 */
import type { DiagnosticsStore } from './core.js';
import type { LintReport, LinterLike, LinterOptions } from './bpmnlint.js';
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

/** The part of a dmn-js instance that the dmnlint source needs. */
export interface DmnModelerLike {
  on(event: string, ...args: any[]): void;
  off(event: string, ...args: any[]): void;
  getActiveViewer(): { get?(name: string, strict?: boolean): any } | null | undefined;
  getDefinitions(): any;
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
