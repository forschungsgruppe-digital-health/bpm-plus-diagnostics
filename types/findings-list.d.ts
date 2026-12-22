/**
 * Type declarations for the `./findings-list` export.
 * Accessible findings list with filters and navigation (sketch number 8).
 */
import type { BpmPlusDiagnostics, EventBusLike } from './core.js';
import type { Finding, Severity, SeverityCounts, Translate } from './index.js';

export type { Translate };

/** The filter of a findings list. The two fields combine with AND. */
export interface FindingsFilter {

  /** The severities to show. An empty list shows all. */
  severities: Severity[];

  /** The source to show. `null` shows all. */
  source: string | null;
}

/**
 * What the list reads its findings from: the service, a findings store or an
 * object of the host.
 *
 * The list follows its changes through `subscribe`, as a store has it, or
 * through `getStore().subscribe`, as the service has it. A provider with
 * neither of them is a snapshot. The list reads it again on `update()`.
 */
export interface FindingsProvider {
  getAll(): ReadonlyArray<Readonly<Finding>>;

  /** Returns the function that removes the listener. */
  subscribe?(listener: () => void): () => void;

  getStore?(): { subscribe(listener: () => void): () => void };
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

/** The state that `onToggle` gets. */
export interface FindingsListToggleState {
  collapsed: boolean;
}

export interface FindingsListOptions extends FindingsListCollapseOptions {

  /**
   * The service `bpmPlusDiagnostics` or a findings store. The list follows
   * its changes. An object with `getAll` only is a snapshot, see
   * {@link FindingsProvider}.
   */
  diagnostics?: FindingsProvider | null;

  /** A fixed list. It is used without `diagnostics`. */
  findings?: Iterable<Readonly<Finding>>;

  /** The list is appended to it. */
  container?: HTMLElement;

  /** The default is the document of the container. */
  document?: Document;

  /** The `translate` service of diagram-js. */
  translate?: Translate;

  /** The initial filter. */
  filter?: Partial<FindingsFilter>;

  /** Called when the user activates a row. It does not run for the action of a finding. */
  onActivate?: (finding: Readonly<Finding>, event: Event) => void;

  /** Tells whether a row can be activated. The default is every row, if `onActivate` is set. */
  canActivate?: (finding: Readonly<Finding>) => boolean;

  /** The label of an element. The default is its id. */
  describeElement?: (elementId: string, finding: Readonly<Finding>) => string | null | undefined;

  /** The label of a source. The default is its name. */
  describeSource?: (source: string) => string | null | undefined;

  /** Formats `finding.checkedAt`. The default is the local time with hours and minutes. */
  formatTime?: (checkedAt: number) => string;

  /** Called after the list was collapsed or expanded, by the user or by code. */
  onToggle?: (state: FindingsListToggleState) => void;
}

/** A findings list in the document. */
export interface FindingsList {

  /** The root node. It has `role="region"` and the class `bpd-list`. */
  readonly element: HTMLElement;

  /** Read the findings again and render. Labels are computed again too. */
  update(): void;

  /** Replace the fixed list. It has no effect on a list with `diagnostics`. */
  setFindings(findings: Iterable<Readonly<Finding>> | null): void;

  getFilter(): FindingsFilter;

  /** Change the filter. A field that is left out keeps its value. */
  setFilter(filter: Partial<FindingsFilter> | null): void;

  /** The findings that pass the filter, in the order of the rows. */
  getVisibleFindings(): Readonly<Finding>[];

  /** Mark the rows of one element with `aria-current`. */
  setCurrentElement(elementId: string | null): void;

  /** Tell whether only the header is shown. */
  isCollapsed(): boolean;

  /**
   * Collapse or expand the list. Returns the new state. It does nothing on a
   * list without `collapsible`. A value that is not a boolean throws a
   * `TypeError`.
   */
  setCollapsed(collapsed: boolean): boolean;

  /** Switch between collapsed and expanded. Returns the new state. */
  toggle(): boolean;

  /** Remove the list from the document and stop following changes. */
  destroy(): void;
}

/** Create a findings list that needs no editor. */
export function createFindingsList(options?: FindingsListOptions): FindingsList;

/** Return a complete filter. Unknown severities are dropped. */
export function normalizeFilter(
  filter?: Partial<FindingsFilter> | null,
  base?: FindingsFilter
): FindingsFilter;

/** Tell whether a finding passes the filter. */
export function matchesFilter(finding: Readonly<Finding>, filter: FindingsFilter): boolean;

/**
 * Order findings for the list. The most severe comes first. Inside a severity,
 * findings with the scope `application` come before all others. Otherwise
 * findings keep their order. A finding without a scope counts as one of the
 * others.
 */
export function sortFindings<T extends { severity: Severity }>(findings: Iterable<T>): T[];

/** Apply a filter and compute what the filter controls show. */
export function applyFilter<T extends Finding>(findings: Iterable<T>, filter: FindingsFilter): {

  /** The number of all findings. */
  total: number;

  /** The findings that pass the filter, in the order of `sortFindings`. */
  visible: T[];

  /** Every source, and the selected one. */
  sources: string[];

  /** The findings of the selected source per severity. */
  counts: SeverityCounts;
};

/** The text of the element column: a label, "Diagram" or "Application". */
export function describeScope(
  finding: Readonly<Finding>,
  options?: {
    describeElement?: FindingsListOptions['describeElement'];
    translate?: Translate;
  }
): string;

/** Every template of the findings list. A translation needs these keys. */
export const TEXTS: Readonly<{
  TITLE: 'Findings';
  COLUMN_MESSAGE: 'Message';
  COLUMN_ELEMENT: 'Element';
  COLUMN_SOURCE: 'Source';
  SCOPE_DIAGRAM: 'Diagram';
  SCOPE_APPLICATION: 'Application';
  FILTER_SEVERITY: 'Filter by severity';
  FILTER_SOURCE: 'Filter by source';
  ALL_SEVERITIES: 'All';
  ALL_SOURCES: 'All sources';
  COUNT_NONE: 'No findings';
  COUNT_ONE: '{count} finding';
  COUNT_MANY: '{count} findings';
  COUNT_FILTERED_ONE: '{shown} of {total} finding';
  COUNT_FILTERED_MANY: '{shown} of {total} findings';
  EMPTY: 'There are no findings.';
  EMPTY_FILTERED: 'No finding matches the filters.';
  CHECKED_AT: 'checked at {time}';
}>;

/** The templates that count findings per severity. Index 0 is the singular form. */
export const COUNT_TEMPLATES: Readonly<Record<Severity, ReadonlyArray<string>>>;

/** The names of the severities. */
export const SEVERITY_NAMES: Readonly<Record<Severity, string>>;

/** Replace `{name}` placeholders, like `translate` without a translation. */
export function fallbackTranslate(template: string, replacements?: Record<string, unknown> | null): string;

/**
 * Wrap a `translate` service so that it never throws and always returns a text.
 *
 * The English text stands in if the service is missing, throws, or returns no
 * string or only blanks. Every replacement is passed to the service as a string.
 */
export function safeTranslate(translate?: unknown): typeof fallbackTranslate;

/** Count findings of one severity, such as "2 warnings". */
export function describeSeverityCount(severity: Severity, count: number, translate?: Translate): string;

/** The text of the status region, such as "2 of 5 findings". */
export function describeStatus(shown: number, total: number, translate?: Translate): string;

/** The name of a severity, such as "Warning". */
export function severityName(severity: Severity, translate?: Translate): string;

/** The panel event that opens and focuses an entry. */
export const SHOW_ENTRY_EVENT: 'propertiesPanel.showEntry';

/** What `navigate` did. */
export interface NavigationResult {
  finding: Readonly<Finding>;

  /** The diagram element of the finding. */
  element: { id: string } | null;

  /** The selection shows the element. */
  selected: boolean;

  /** The canvas was asked to bring the element into view. */
  scrolled: boolean;

  /** The entry that `propertiesPanel.showEntry` opens. */
  entryId: string | null;
}

/**
 * The options of `mount`. `collapsible` and `collapsed` fall back to
 * `config.bpmPlusDiagnostics.findingsList`.
 */
export interface MountOptions extends FindingsListCollapseOptions {

  /** The initial filter. */
  filter?: Partial<FindingsFilter>;

  /** Called after the navigation. It does not run for the action of a finding. */
  onActivate?: (finding: Readonly<Finding>, result: NavigationResult) => void;

  describeSource?: FindingsListOptions['describeSource'];

  formatTime?: FindingsListOptions['formatTime'];

  /**
   * Called after the list was collapsed or expanded, by the user or by code.
   * The service calls `canvas.resized()` after it.
   */
  onToggle?: FindingsListOptions['onToggle'];
}

/** The service `bpmPlusDiagnosticsFindingsList`. */
export class BpmPlusDiagnosticsFindingsList {
  static $inject: string[];

  constructor(
    eventBus: EventBusLike,
    injector: { get(name: string, strict?: boolean): any },
    bpmPlusDiagnostics: Pick<BpmPlusDiagnostics, 'getAll' | 'getStore'>,
    config?: { bpmPlusDiagnostics?: { findingsList?: FindingsListCollapseOptions } } | null
  );

  /** Create a findings list and append it to a container. */
  mount(container: HTMLElement, options?: MountOptions): FindingsList;

  /** Remove every list that the service mounted. */
  unmount(): void;

  /** The lists that are mounted. */
  getLists(): FindingsList[];

  /** The name of an element. `null` for an unknown element and for one without a name. */
  describeElement(elementId: string): string | null;

  /** Tell whether `navigate` can do something for a finding. */
  canNavigate(finding: Readonly<Finding>): boolean;

  /**
   * Select the element, scroll the canvas to it and open the entry in the
   * properties panel. `propertiesPanel.showEntry` fires in the next task.
   */
  navigate(finding: Readonly<Finding>): NavigationResult;
}

/** The findings list module. It depends on the core module. */
declare const FindingsListModule: {
  __depends__: object[];
  __init__: string[];
  bpmPlusDiagnosticsFindingsList: [ 'type', typeof BpmPlusDiagnosticsFindingsList ];
};

export default FindingsListModule;
