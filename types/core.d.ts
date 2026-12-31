/**
 * Type declarations for the `.` export.
 * Finding contract, helpers and the core diagram-js module.
 */
import type {
  Finding,
  FindingAction,
  LintCategory,
  Scope,
  ScopeType,
  Severity,
  SeverityCounts
} from './index.js';
import type { BpmnlintSourceConfig } from './bpmnlint.js';
import type { PanelAdapterConfig } from './properties-panel.js';

export type {
  ApplicationScope,
  DiagramScope,
  ElementScope,
  EntryScope,
  Finding,
  FindingAction,
  LintCategory,
  Scope,
  ScopeType,
  Severity,
  SeverityCounts
} from './index.js';

/** All severities, most severe first. */
export const SEVERITIES: ReadonlyArray<Severity>;

/** All scope types of the contract. */
export const SCOPE_TYPES: ReadonlyArray<ScopeType>;

/** Tell whether a value is a severity of the contract. */
export function isSeverity(value: unknown): value is Severity;

/** Tell whether a value is a scope type of the contract. */
export function isScopeType(value: unknown): value is ScopeType;

/**
 * Compare two severities for sorting. The more severe one sorts first.
 *
 * @throws {TypeError} if a value is not a severity
 */
export function compareSeverity(a: Severity, b: Severity): number;

/**
 * Return the most severe of the given severities. Returns `null` if there is none.
 *
 * @throws {TypeError} if a value is not a severity
 */
export function maxSeverity(severities: Iterable<Severity>): Severity | null;

/**
 * Map a report category of bpmnlint or dmnlint to a severity.
 * `error` and `rule-error` become `error`. `warn` becomes `warning`.
 */
export function severityFromLintCategory(category: LintCategory): Severity;

/** Returns `null` for a category that the contract does not know. */
export function severityFromLintCategory(category: unknown): Severity | null;

/**
 * Count findings per severity.
 *
 * @throws {TypeError} if a finding has an unknown severity
 */
export function countBySeverity(findings: Iterable<{ severity: Severity }>): SeverityCounts;

export interface NormalizeFindingOptions {

  /**
   * The source that reports the finding. It fills in a missing `finding.source`.
   * A different `finding.source` is rejected.
   */
  source?: string;
}

/** Thrown for a finding that breaks the contract. */
export class InvalidFindingError extends TypeError {
  constructor(reason: string, finding: unknown);

  name: 'InvalidFindingError';

  /** What is wrong, as a full sentence. */
  reason: string;

  /** The rejected value. */
  finding: unknown;
}

/**
 * What `normalizeFinding` returns for a finding of the type `T`.
 *
 * The scope holds the contract fields of its type only. The action holds
 * `label` and `onClick` only. Every other property keeps its type.
 */
export type NormalizedFinding<T extends Finding = Finding> = {
  readonly [K in keyof T]: K extends 'scope'
    ? Readonly<Extract<Scope, { type: T['scope']['type'] }>>
    : K extends 'action'
      ? Readonly<FindingAction> | Extract<T[K], undefined>
      : T[K]
};

/**
 * Validate a finding and return a normalised, frozen copy.
 *
 * The scope of the copy holds the contract fields of its type only. The action
 * of the copy holds `label` and `onClick` only. Both are frozen. Other
 * properties that the contract does not know are copied as they are. They are
 * not frozen in depth.
 *
 * @throws {InvalidFindingError} if the finding breaks the contract
 */
export function normalizeFinding<T extends Finding>(
  finding: T,
  options?: NormalizeFindingOptions
): NormalizedFinding<T>;

export function normalizeFinding(
  finding: unknown,
  options?: NormalizeFindingOptions
): NormalizedFinding;

export interface DedupeOptions<T extends Finding = Finding> {

  /** The identity of a finding. The default is `finding.key`. */
  keyOf?: (finding: T) => string;
}

/**
 * Decide which of two findings with the same key is shown.
 * The more severe one wins, then the more recent `checkedAt`, then the
 * `source` that sorts first, then the first one.
 */
export function preferFinding<T extends Finding>(a: T, b: T): T;

/**
 * Remove duplicates from a list of findings. The result keeps the order in
 * which the keys first occur.
 */
export function dedupeFindings<T extends Finding>(
  findings: Iterable<T>,
  options?: DedupeOptions<T>
): T[];

/** The payload of a change of the findings. */
export interface FindingsChange {

  /** The sources whose findings changed. */
  sources: ReadonlyArray<string>;

  /** All findings after the change, de-duplicated and in a stable order. */
  findings: ReadonlyArray<Readonly<Finding>>;

  /** Findings that the sources hold now and did not hold before. */
  added: ReadonlyArray<Readonly<Finding>>;

  /** Findings that the sources held before and do not hold now. */
  removed: ReadonlyArray<Readonly<Finding>>;
}

/** What a store passes to its listeners. */
export interface StoreChange extends FindingsChange {

  /** Added `application` findings whose key no source held before. */
  notify: ReadonlyArray<Readonly<Finding>>;
}

/** The payload of the event `bpmPlusDiagnostics.changed`. */
export type ChangedEvent = FindingsChange;

/** The payload of the event `bpmPlusDiagnostics.notify`. */
export interface NotifyEvent {

  /** The new finding with the scope `application`. */
  finding: Readonly<Finding>;
}

/** The read and write API that the store and the service share. */
export interface DiagnosticsApi {

  /**
   * Replace the findings of one source. The findings of all other sources stay
   * as they are. Returns whether the findings changed.
   *
   * @throws {TypeError} if the source is empty or `findings` is not a list
   * @throws {InvalidFindingError} if a finding breaks the contract
   * @throws the first error of a listener. The findings are changed then.
   */
  set(source: string, findings?: Iterable<Omit<Finding, 'source'> & { source?: string }> | null): boolean;

  /**
   * Remove the findings of one source. Returns whether the findings changed.
   *
   * @throws {TypeError} if the source is empty
   * @throws the first error of a listener. The findings are changed then.
   */
  clear(source: string): boolean;

  /**
   * Remove the findings of all sources. The change is announced once.
   *
   * @throws the first error of a listener. The findings are changed then.
   */
  clearAll(): boolean;

  /** All findings, de-duplicated by key, in a stable order. */
  getAll(): Readonly<Finding>[];

  /** The findings whose scope names the element. */
  getByElement(elementId: string): Readonly<Finding>[];

  /** The findings of one source, as reported. */
  getBySource(source: string): Readonly<Finding>[];

  /** The names of the sources that hold findings, ordered by name. */
  getSources(): string[];

  /** The number of de-duplicated findings per severity. */
  getCounts(): SeverityCounts;
}

/** Findings per source, with change listeners. It knows no editor. */
export class DiagnosticsStore implements DiagnosticsApi {
  set(source: string, findings?: Iterable<Omit<Finding, 'source'> & { source?: string }> | null): boolean;
  clear(source: string): boolean;
  clearAll(): boolean;
  getAll(): Readonly<Finding>[];
  getByElement(elementId: string): Readonly<Finding>[];
  getBySource(source: string): Readonly<Finding>[];
  getSources(): string[];
  getCounts(): SeverityCounts;

  /**
   * Call a listener after every effective change. Returns a function that removes it.
   *
   * @throws {TypeError} if the listener is not a function
   */
  subscribe(listener: (change: StoreChange) => void): () => void;
}

/** Create an empty findings store. */
export function createDiagnosticsStore(): DiagnosticsStore;

/** Tell whether a value can serve as a findings store. */
export function isDiagnosticsStore(value: unknown): value is DiagnosticsStore;

/**
 * The name of a display switch.
 *
 * `propertiesPanel` covers the group badge, the error, the warning and the
 * mirrored hint. The properties panel draws them from one map.
 */
export type DisplayName =
  | 'banner'
  | 'toast'
  | 'propertiesPanel'
  | 'markers'
  | 'findingsList'
  | 'counter';

/**
 * The option `displays`. A missing name means its default. `markers`,
 * `propertiesPanel` and `findingsList` are on. `banner`, `toast` and `counter`
 * are off.
 */
export type DisplaysConfig = Partial<Record<DisplayName, boolean>>;

/** All six switches. The result of `readDisplays`. */
export type Displays = Readonly<Record<DisplayName, boolean>>;

/**
 * Read the display switches of the configuration.
 *
 * `config` is the object that the host passes as `bpmPlusDiagnostics`. It is
 * the content of the configuration file. It is neither the options of the
 * editor nor the object under `displays`. The other options in it are not read.
 *
 * A missing name means its default. `markers`, `propertiesPanel` and
 * `findingsList` are on. `banner`, `toast` and `counter` are off. `counter` is
 * `false` whenever `markers` is `false`, because the counter toggles the markers.
 * The result is frozen.
 *
 * The markers, the counter and the panel adapter read their switch themselves.
 * The host creates the banner, the toast and the findings list. It asks this
 * function first.
 *
 * @throws {TypeError} for an unknown name and for a value that is not a
 *   boolean. The message lists the known names.
 */
export function readDisplays(config?: { displays?: DisplaysConfig; [option: string]: any } | null): Displays;

/** A corner of a shape. */
export type MarkerCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

/** The options under `config.bpmPlusDiagnostics.markers`. */
export interface MarkersConfig {

  /**
   * The sources that get no marker (K3).
   *
   * `'auto'` is the default. It skips the lint sources while a lint plugin
   * shows its own markers. `false` skips nothing. A list of source names is
   * always skipped.
   */
  skipSources?: 'auto' | false | string[];

  /** Whether the markers are shown at the start. The default is `true`. */
  visible?: boolean;

  /**
   * The corner of a shape that carries the marker. The default is `'top-right'`.
   * A connection has no corner. It carries the marker on the middle of its path.
   */
  corner?: MarkerCorner;
}

/**
 * How a list collapses to its header. The service reads these options from
 * `config.bpmPlusDiagnostics.findingsList`. The DMN coordinator reads them from
 * its option `findingsList`. An option of the call that mounts a list wins.
 */
export interface FindingsListCollapseOptions {

  /** The user can collapse the list. The default is `false`. */
  collapsible?: boolean;

  /**
   * The state at the start. The default is `false`. It has no effect without
   * `collapsible`.
   */
  collapsed?: boolean;
}

/** The options under `config.bpmPlusDiagnostics`. */
export interface BpmPlusDiagnosticsConfig {

  /** A store that several diagrams share. Without it the service creates its own. */
  store?: DiagnosticsStore;

  /** The displays that may appear. A missing name means its default. See `readDisplays`. */
  displays?: DisplaysConfig;

  /** The canvas markers. The service `bpmPlusDiagnosticsMarkers` of `./canvas` reads them. */
  markers?: MarkersConfig;

  /** The panel adapter of `./properties-panel`. */
  propertiesPanel?: PanelAdapterConfig;

  /** The lint source of `./bpmnlint`. */
  bpmnlint?: BpmnlintSourceConfig;

  /** The start state of the findings list. The service of `./findings-list` reads it. */
  findingsList?: FindingsListCollapseOptions;
}

/**
 * The part of the diagram-js event bus that the services need. `on` takes a
 * listener with and without a priority.
 */
export interface EventBusLike {
  on(events: string | string[], callback: (...args: any[]) => unknown): void;
  on(events: string | string[], priority: number, callback: (...args: any[]) => unknown): void;
  fire(type: string, data?: object): unknown;
}

/** The core service `bpmPlusDiagnostics`. */
export class BpmPlusDiagnostics implements DiagnosticsApi {
  static $inject: string[];

  constructor(eventBus: EventBusLike, config?: { bpmPlusDiagnostics?: BpmPlusDiagnosticsConfig } | null);

  set(source: string, findings?: Iterable<Omit<Finding, 'source'> & { source?: string }> | null): boolean;
  clear(source: string): boolean;
  clearAll(): boolean;
  getAll(): Readonly<Finding>[];
  getByElement(elementId: string): Readonly<Finding>[];
  getBySource(source: string): Readonly<Finding>[];
  getSources(): string[];
  getCounts(): SeverityCounts;

  /** The store behind the service. */
  getStore(): DiagnosticsStore;

  /**
   * Tell whether the diagram of the service was destroyed. Such a service
   * changes nothing. `set`, `clear` and `clearAll` return `false` then.
   *
   * It is still `false` inside a listener of `diagram.destroy` or
   * `viewer.destroy` with the default priority. A producer can withdraw its
   * findings there. A listener that returns a value or throws ends the event
   * early. The service then closes in a microtask right after the event.
   */
  isDestroyed(): boolean;
}

export const SERVICE_NAME: 'bpmPlusDiagnostics';
export const CONFIG_KEY: 'bpmPlusDiagnostics';
export const EVENT_PREFIX: 'bpmPlusDiagnostics.';
export const CHANGED_EVENT: 'bpmPlusDiagnostics.changed';
export const NOTIFY_EVENT: 'bpmPlusDiagnostics.notify';

/** Fires once per import. The payload is `{ summary }`. `./import` fires it. */
export const IMPORT_SUMMARY_EVENT: 'bpmPlusDiagnostics.importSummary';

/** Fires after the canvas markers were shown or hidden. `./canvas` fires it. */
export const MARKERS_TOGGLED_EVENT: 'bpmPlusDiagnostics.markers.toggled';

export const EVENTS: Readonly<{
  CHANGED: 'bpmPlusDiagnostics.changed';
  NOTIFY: 'bpmPlusDiagnostics.notify';
  IMPORT_SUMMARY: 'bpmPlusDiagnostics.importSummary';
  MARKERS_TOGGLED: 'bpmPlusDiagnostics.markers.toggled';
}>;

/** The names of all services. Each one is registered by the module that implements it. */
export const SERVICES: Readonly<{
  CORE: 'bpmPlusDiagnostics';
  PANEL_ADAPTER: 'bpmPlusDiagnosticsPanelAdapter';
  MARKERS: 'bpmPlusDiagnosticsMarkers';
  COUNTER: 'bpmPlusDiagnosticsCounter';
  FINDINGS_LIST: 'bpmPlusDiagnosticsFindingsList';
  BPMNLINT_SOURCE: 'bpmPlusDiagnosticsBpmnlintSource';
  DMNLINT_SOURCE: 'bpmPlusDiagnosticsDmnlintSource';
  IMPORT_SOURCE: 'bpmPlusDiagnosticsImportSource';
}>;

/** The source names that are reserved for this library. */
export const SOURCES: Readonly<{
  BPMNLINT: 'bpmnlint';
  DMNLINT: 'dmnlint';
  IMPORT: 'import';
  EXTERNAL: 'external';
}>;

export const CSS_PREFIX: 'bpd-';
export const MARKER_OVERLAY_TYPE: 'bpd-marker';
export const TOGGLE_MARKERS_ACTION: 'toggleBpmPlusDiagnosticsMarkers';
export const PANEL_EVENT_MARKER: 'bpmPlusDiagnostics';

/** The core diagram-js module. It registers the service `bpmPlusDiagnostics`. */
declare const BpmPlusDiagnosticsModule: {
  __init__: string[];
  bpmPlusDiagnostics: [ 'type', typeof BpmPlusDiagnostics ];
};

export default BpmPlusDiagnosticsModule;
