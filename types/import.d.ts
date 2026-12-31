/**
 * Type declarations for the `./import` export.
 * Source for import warnings of bpmn-js and dmn-js.
 */
import type { BpmPlusDiagnostics, DiagnosticsStore, EventBusLike } from './core.js';
import type { Finding, Translate } from './index.js';

export type { Translate };

/** The payload of `import.done` in bpmn-js and in dmn-js. */
export interface ImportResult {

  /** Set if the import failed. */
  error?: Error | { message?: string } | string | null;

  /** The warnings of the parser and of the importer. Objects with a `message`. */
  warnings?: ReadonlyArray<unknown> | null;
}

export interface ImportFindingsOptions {

  /** The diagram-js `translate` service. Without it the texts stay English. */
  translate?: Translate;

  /**
   * Tells whether the editor can address an element.
   * Without it every element with an ID counts.
   */
  isKnownElement?: (elementId: string, element: object) => boolean;
}

/**
 * The summary of one import. A host shows it as a toast.
 * It has the fields of a finding without a scope.
 */
export interface ImportSummary {
  key: 'import:summary';
  source: 'import';

  /** `error` for a failed import, `warning` for an import with warnings, else `info`. */
  severity: 'error' | 'warning' | 'info';

  /** Translated, for example "Import finished with 2 warnings". */
  message: string;

  /** The first warning, or the error of a failed import. */
  detail?: string;

  failed: boolean;

  /** The number of warnings that the editor reported. */
  warningCount: number;

  /** The first line of the first warning. `null` without warnings. */
  firstWarning: string | null;

  /** The first line of the error message. `null` if the import succeeded. */
  error: string | null;

  /** The findings of this import. */
  findings: ReadonlyArray<Readonly<Finding>>;
}

/** The payload of the event `bpmPlusDiagnostics.importSummary`. */
export interface ImportSummaryEvent {
  summary: Readonly<ImportSummary>;
}

/**
 * Create the findings of one import.
 * A failed import yields a finding with the severity `error` and the scope `diagram`.
 */
export function createImportFindings(
  result: ImportResult | null | undefined,
  options?: ImportFindingsOptions | null
): Readonly<Finding>[];

/** Create the summary of one import. */
export function createImportSummary(
  result: ImportResult | null | undefined,
  options?: (ImportFindingsOptions & { findings?: ReadonlyArray<Readonly<Finding>> }) | null
): Readonly<ImportSummary>;

/**
 * Find the ID that the scope of a warning names. The element itself is asked
 * first, then its ancestors along `$parent`.
 */
export function resolveElementId(
  element: unknown,
  isKnownElement?: (elementId: string, element: object) => boolean
): string | null;

/** The import source service of bpmn-js, `bpmPlusDiagnosticsImportSource`. */
export class ImportSource {
  static $inject: string[];

  constructor(
    eventBus: EventBusLike,
    bpmPlusDiagnostics: Pick<BpmPlusDiagnostics, 'set'>,
    injector: { get(name: string, strict?: boolean): any }
  );

  /** The summary of the last import. `null` before the first import. */
  getSummary(): Readonly<ImportSummary> | null;
}

/** The part of a dmn-js instance that the binding needs. */
export interface DmnModelerLike {
  on(event: string, ...args: any[]): void;
  off(event: string, ...args: any[]): void;
  getActiveViewer(): { get?(name: string, strict?: boolean): any } | null | undefined;
}

export interface DmnImportOptions {

  /**
   * The store that the views share.
   * Without it the findings go to the service of the active view.
   */
  store?: DiagnosticsStore | null;

  /** Translates the texts. Without it the `translate` service of the active view is used. */
  translate?: Translate;

  /** Called once per import, after the findings were replaced. */
  onSummary?: ((summary: Readonly<ImportSummary>) => void) | null;
}

export interface DmnImportBinding {

  /** The summary of the last import. `null` before the first import. */
  getSummary(): Readonly<ImportSummary> | null;

  /** The findings of the last import. Empty while an import runs. */
  getFindings(): Readonly<Finding>[];

  /** Remove the listeners from the dmn-js instance. The findings stay. */
  unbind(): void;
}

/**
 * Bind the import source to a dmn-js instance. dmn-js fires `import.done` on its manager.
 *
 * @throws {TypeError} if `dmnModeler` is no dmn-js instance, if `options.store`
 *   is no findings store, or if `options.onSummary` is not a function
 */
export function bindDmnImport(
  dmnModeler: DmnModelerLike,
  options?: DmnImportOptions | null
): DmnImportBinding;

export const IMPORT_SOURCE_SERVICE: 'bpmPlusDiagnosticsImportSource';
export const IMPORT_SOURCE: 'import';
export const IMPORT_SUMMARY_EVENT: 'bpmPlusDiagnostics.importSummary';
export const IMPORT_SUMMARY_KEY: 'import:summary';
export const IMPORT_ERROR_KEY: 'import:error';

/** The diagram-js module for bpmn-js. It brings the core module along. */
declare const BpmPlusDiagnosticsImportModule: {
  __depends__: object[];
  __init__: string[];
  bpmPlusDiagnosticsImportSource: [ 'type', typeof ImportSource ];
};

export default BpmPlusDiagnosticsImportModule;

/**
 * Every template of the import source. A translation needs these keys.
 * `FINISHED_ONE` and `FINISHED_MANY` are the two forms of one count.
 */
export const IMPORT_TEXTS: Readonly<{
  FAILED: string,
  FAILED_WITH_MESSAGE: string,
  UNKNOWN_WARNING: string,
  FINISHED_CLEAN: string,
  FINISHED_ONE: string,
  FINISHED_MANY: string,
  ELEMENT_DETAIL: string
}>;
