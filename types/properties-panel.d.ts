/**
 * Type declarations for the `./properties-panel` export.
 * Properties panel adapter for BPMN and DMN (ADR-0003).
 *
 * The stylesheet is `./properties-panel/properties-panel.css`.
 */
import type { BpmPlusDiagnostics, DisplaysConfig, EventBusLike } from './core.js';
import type { Finding, Severity, Translate } from './index.js';

/** The action of a panel diagnostic. */
export interface DiagnosticAction {

  /** Label of the action button. */
  label: string;

  /** Called when the user triggers the action. */
  onClick: () => void;

  /** Accessible name of the button. Newer panels read it. */
  ariaLabel?: string;

  /** Tooltip of the button. Newer panels read it. */
  tooltip?: unknown;
}

/** What `propertiesPanel.setDiagnostics` carries for one entry. */
export interface Diagnostic {
  severity: Severity;
  message?: string;
  action?: DiagnosticAction;
}

/** One diagnostic per entry id. */
export type DiagnosticsMap = Record<string, Diagnostic>;

/** One error text per entry id. The payload of `propertiesPanel.setErrors`. */
export type ErrorsMap = Record<string, string>;

/** The part of a lint report that the entry resolution reads. */
export interface FindingReport {

  /** The moddle path of the report. `propertiesPanel.getEntryId` maps it. */
  path?: Array<string | number>;

  propertiesPanel?: {

    /** The entries that the rule names. */
    entryIds?: string[];
  };
}

/**
 * A finding with the lint data that the entry resolution reads. `report` is
 * not part of the finding contract.
 */
export type PanelFinding = Finding & { report?: FindingReport };

/** The fallback entry, or a function that picks one per finding. */
export type FallbackEntryId =
  | string
  | ((finding: Readonly<PanelFinding>, element: object | undefined) => string | null | undefined);

export interface EntryResolutionContext {

  /** The diagram element that the panel shows. */
  element?: object;

  /** `propertiesPanel.getEntryId` of bpmn-js-properties-panel 5.63.0 and later. */
  getEntryId?: (element: any, path: Array<string | number>) => string | null | undefined;

  fallbackEntryId?: FallbackEntryId;
}

/**
 * Resolve the entries of a finding. The order is `scope.entryId`,
 * `report.propertiesPanel.entryIds`, `getEntryId(element, report.path)`, the
 * fallback entry. An empty list means canvas and list only.
 */
export function resolveEntryIds(finding: Readonly<PanelFinding>, context?: EntryResolutionContext): string[];

/** The options of `toDiagnostic`. */
export interface ToDiagnosticOptions {

  /** Yields the message of the diagnostic. The default is `finding.message`. */
  describe?: (finding: Readonly<Finding>) => string;
}

/** Convert a finding to a diagnostic. `finding.action` becomes `Diagnostic.action`. */
export function toDiagnostic(finding: Readonly<Finding>, options?: ToDiagnosticOptions): Diagnostic;

/** The entries of a mirror rule, or a function that picks them per finding and element. */
export type MirrorEntryIds =
  | string
  | string[]
  | ((finding: Readonly<Finding>, element: object | undefined) => string | string[] | null | undefined);

/**
 * A mirror rule. It names the entries that show a finding with the scope
 * `application` as a hint. A rule needs `source` or `key`. With both, both
 * must match.
 */
export interface MirrorRule {

  /** The sources that the rule covers. The default is every source. */
  source?: string | string[];

  /** A text must equal the key of the finding. A pattern must match it. */
  key?: string | RegExp;

  /** The entries that show the hint. */
  entryIds: MirrorEntryIds;

  /**
   * The text of the hint, a non-empty string. It names the effect at the
   * entry. The default is the message of the finding. The finding keeps its
   * message everywhere else. The host translates the text itself.
   */
  message?: string;
}

/** A checked mirror rule. The result of `normalizeMirrorRules`. */
export interface NormalizedMirrorRule {
  sources: string[] | null;
  key: string | RegExp | null;
  entryIds: MirrorEntryIds;

  /** Missing if the rule has no text of its own. */
  message?: string;
}

/** The severity of every mirrored hint. */
export const MIRROR_SEVERITY: 'info';

/** Check the option `mirror`. Throws a `TypeError` for an invalid rule. */
export function normalizeMirrorRules(
  mirror: MirrorRule | MirrorRule[] | null | undefined,
  path?: string
): NormalizedMirrorRule[];

/**
 * The entries at which a finding is mirrored. Only a finding with the scope
 * `application` is mirrored.
 */
export function resolveMirrorEntryIds(
  rules: NormalizedMirrorRule[],
  finding: Readonly<Finding>,
  element?: object
): string[];

/** Formats the check time of a finding. An empty result hides the check time. */
export type CheckedAtFormatter = (checkedAt: number, finding: Readonly<Finding>) => string | null | undefined;

/** The message template of a finding with a check time. It runs through `translate`. */
export const CHECKED_AT_TEMPLATE: '{message} (checked at {time})';

/** Every template of the panel adapter. A translation needs these keys. */
export const PANEL_TEXTS: Readonly<{
  CHECKED_AT: '{message} (checked at {time})',
  NO_MESSAGE: string,

  /** Joins two messages that share one entry. See the precedence `merge`. */
  MERGED: '{first} · {second}'
}>;

/**
 * The default format of a check time. The same day yields the time only.
 * Another day yields the date and the time.
 */
export function formatCheckedAt(checkedAt: number, options?: { now?: number; locale?: string | string[] }): string;

/** Pick the most severe item. Among equals the first one wins. */
export function pickMostSevere<T extends { severity: Severity }>(findings: Iterable<T>): T | null;

/** Reduce a diagnostics map to the errors that `propertiesPanel.setErrors` can carry. */
export function toErrorsMap(diagnostics: DiagnosticsMap): ErrorsMap;

/** Tell whether a finding is a foreign panel message that the adapter took over. */
export function isInterceptedFinding(finding: Readonly<Finding> | undefined): boolean;

export const SET_DIAGNOSTICS_EVENT: 'propertiesPanel.setDiagnostics';
export const SET_ERRORS_EVENT: 'propertiesPanel.setErrors';

/** The config key below `config.bpmPlusDiagnostics`. */
export const PANEL_CONFIG_KEY: 'propertiesPanel';

export const PANEL_MODES: Readonly<{ OWNER: 'owner'; CONSUMER: 'consumer' }>;

export const PANEL_CHANNELS: Readonly<{ AUTO: 'auto'; DIAGNOSTICS: 'diagnostics'; ERRORS: 'errors' }>;

/** The priority of the listeners that intercept foreign panel events. */
export const INTERCEPT_PRIORITY: 5000;

/**
 * `owner`: the adapter is the only sender that reaches the panel.
 * `consumer`: the adapter sends nothing and intercepts nothing.
 */
export type PanelMode = 'owner' | 'consumer';

/**
 * `auto`: `setErrors` first, `setDiagnostics` second. Works on every panel.
 * `diagnostics`: `setDiagnostics` only. `errors`: `setErrors` only.
 */
export type PanelChannel = 'auto' | 'diagnostics' | 'errors';

/**
 * A named rule for an entry that a foreign sender and this library both claim.
 *
 * - `foreign-first`: the foreign message. This is the default.
 * - `own-first`: the finding of this library.
 * - `most-severe`: the more severe one. A tie goes to the foreign message.
 * - `merge`: both as one message. The foreign message comes first.
 */
export type PanelPrecedenceStrategy = 'foreign-first' | 'own-first' | 'most-severe' | 'merge';

/** What a precedence rule decides about. Both lists hold at least one finding. */
export interface PanelPrecedenceContext {

  /** The entry that both sides claim. */
  entryId: string;

  /** The diagram element that the panel shows. `null` without one. */
  element: object | null;

  /** The foreign panel messages at the entry, the most severe one first. Their source is `external`. */
  foreign: ReadonlyArray<Readonly<Finding>>;

  /** The findings of this library at the entry, the most severe one first. */
  own: ReadonlyArray<Readonly<Finding>>;
}

/**
 * A precedence rule of the host. It returns the name of a strategy, one
 * finding of the context, or a list of them. A list shows as one message, in
 * that order. Any other result means the default.
 */
export type PanelPrecedenceRule = (context: Readonly<PanelPrecedenceContext>) =>
  | PanelPrecedenceStrategy
  | Readonly<Finding>
  | ReadonlyArray<Readonly<Finding>>
  | null
  | undefined
  | void;

/** The option `precedence`: a named strategy or a rule of the host. */
export type PanelPrecedence = PanelPrecedenceStrategy | PanelPrecedenceRule;

export const PANEL_PRECEDENCES: Readonly<{
  FOREIGN_FIRST: 'foreign-first';
  OWN_FIRST: 'own-first';
  MOST_SEVERE: 'most-severe';
  MERGE: 'merge';
}>;

/** Foreign results are adopted. A foreign message keeps its entry. */
export const DEFAULT_PANEL_PRECEDENCE: 'foreign-first';

/** Check the option `precedence`. Throws a `TypeError` for an invalid value. */
export function normalizePrecedence(precedence: PanelPrecedence | null | undefined, path?: string): PanelPrecedence;

/**
 * Decide what one entry shows. The result holds the findings to show, in
 * display order. Without a conflict it is the most severe finding of the
 * only side, and a rule function is not called.
 */
export function applyPrecedence(
  precedence: PanelPrecedence,
  context: {
    entryId: string;
    element?: object | null;
    foreign: ReadonlyArray<Readonly<Finding>>;
    own: ReadonlyArray<Readonly<Finding>>;
  }
): Array<Readonly<Finding>>;

/**
 * Join the diagnostics of one entry to the one that the panel can show. The
 * result has the highest severity, the messages in the given order and the
 * first action. `null` for an empty list.
 */
export function joinDiagnostics(
  diagnostics: ReadonlyArray<Diagnostic>,
  options?: { translate?: Translate }
): Diagnostic | null;

/** The options under `config.bpmPlusDiagnostics.propertiesPanel`. */
export interface PanelAdapterConfig {

  /** The default is `owner`. */
  mode?: PanelMode;

  /** The default is `auto`. */
  channel?: PanelChannel;

  /**
   * What an entry shows that a foreign sender and this library both claim.
   * The default is `foreign-first`. Both stay findings in every case.
   */
  precedence?: PanelPrecedence | null;

  /** The entry of findings that resolve to no entry. */
  fallbackEntryId?: FallbackEntryId | null;

  /** The entries that show application findings as hints. The default is none. */
  mirror?: MirrorRule | MirrorRule[] | null;

  /** Formats the check time that the message ends with. `false` hides it. */
  formatCheckedAt?: CheckedAtFormatter | false | null;
}

/** The part of the diagram-js injector that the adapter needs. */
export interface InjectorLike {
  get(name: string, strict?: boolean): any;
}

/** The service `bpmPlusDiagnosticsPanelAdapter`. */
export class PanelAdapter {
  static $inject: string[];

  constructor(
    eventBus: EventBusLike,
    injector: InjectorLike,
    bpmPlusDiagnostics: Pick<BpmPlusDiagnostics, 'getAll' | 'getByElement' | 'getBySource' | 'set'>,
    config?: { bpmPlusDiagnostics?: { propertiesPanel?: PanelAdapterConfig; displays?: DisplaysConfig } } | null
  );

  getMode(): PanelMode;

  getChannel(): PanelChannel;

  /** The precedence in use: the name of a strategy or the rule of the host. */
  getPrecedence(): PanelPrecedence;

  /** Whether the adapter sends to the panel. `false` while `displays.propertiesPanel` is off. */
  isActive(): boolean;

  /** The element that the panel shows. `null` for several selected elements. */
  getPanelElement(): { id: string } | null;

  /**
   * Resolve the entries at which a finding appears. A foreign message can appear
   * at several entries of its element. The entry that the panel shows comes first.
   */
  resolveEntryIds(finding: Readonly<PanelFinding>, element?: object): string[];

  /** The entries at which an application finding is mirrored as a hint. */
  getMirrorEntryIds(finding: Readonly<Finding>, element?: object): string[];

  /**
   * The diagnostics map of an element. The default is the element that the
   * panel shows. The map is empty while `displays.propertiesPanel` is off.
   */
  getDiagnostics(element?: { id: string } | null): DiagnosticsMap;

  /**
   * Merge a foreign diagnostics map with the findings of an element. The
   * option `precedence` decides the entries that both sides claim. For the
   * mode `consumer`: the owner of the panel map sends the result. The call
   * stores nothing and sends nothing. The result holds the foreign map only
   * while `displays.propertiesPanel` is off.
   */
  mergeDiagnostics(
    foreign: Record<string, Diagnostic | Diagnostic[] | string | null | undefined> | null | undefined,
    element?: { id: string } | null
  ): DiagnosticsMap;

  /**
   * `mergeDiagnostics` for the legacy event `propertiesPanel.setErrors`. The
   * event carries errors only. The precedence is decided among the errors.
   */
  mergeErrors(
    foreign: Record<string, string | null | undefined> | null | undefined,
    element?: { id: string } | null
  ): ErrorsMap;

  /** Compute the map again and send it. Does nothing unless the adapter is active. */
  refresh(): void;
}

/** The adapter module. It depends on the core module. */
declare const PanelAdapterModule: {
  __depends__: object[];
  __init__: string[];
  bpmPlusDiagnosticsPanelAdapter: [ 'type', typeof PanelAdapter ];
};

export default PanelAdapterModule;
