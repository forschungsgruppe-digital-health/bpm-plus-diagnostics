/**
 * Type declarations for the `./types` export.
 * Shared types of the finding contract (ADR-0002).
 *
 * These declarations mirror the JSDoc typedefs in `src/core`.
 * A change of the contract requires an ADR.
 */

/** The severity of a finding. The order is `error` over `warning` over `info`. */
export type Severity = 'error' | 'warning' | 'info';

/** One properties panel entry of one element. */
export interface EntryScope {
  type: 'entry';
  elementId: string;
  entryId: string;
}

/** One diagram element. */
export interface ElementScope {
  type: 'element';
  elementId: string;
}

/** The whole diagram. */
export interface DiagramScope {
  type: 'diagram';
}

/** The host application. */
export interface ApplicationScope {
  type: 'application';
}

/** What a finding refers to. A discriminated union on `type`. */
export type Scope = EntryScope | ElementScope | DiagramScope | ApplicationScope;

/** The type tag of a scope. */
export type ScopeType = Scope['type'];

/** The one optional action of a finding. */
export interface FindingAction {

  /** Translated label. */
  label: string;

  /** The handler. The producer owns it. */
  onClick: () => void;
}

/** One error, warning or hint of one source. */
export interface Finding {

  /** Stable de-duplication key. The same cause yields the same key. */
  key: string;

  /** The producer, e.g. 'bpmnlint', 'dmnlint', 'import', 'medical-terminology'. */
  source: string;

  severity: Severity;

  scope: Scope;

  /** Translated, user-facing text. */
  message: string;

  /** Technical detail such as host or HTTP status. */
  detail?: string;

  /**
   * At most one action. The panel shows the action of an entry. The banner and
   * the findings list show the action of an `application` finding.
   */
  action?: FindingAction;

  /** Time of the check in milliseconds since the epoch. */
  checkedAt?: number;
}

/** A report category of bpmnlint and dmnlint. */
export type LintCategory = 'error' | 'warn' | 'info' | 'rule-error';

/** The number of findings per severity. */
export interface SeverityCounts {
  error: number;
  warning: number;
  info: number;
}

/**
 * The signature of the diagram-js `translate` service. A host passes such a
 * function to a source or to a display. Every replacement arrives as a string.
 *
 * The library falls back to the English text if the function throws or returns
 * no text.
 */
export type Translate = (template: string, replacements?: Record<string, string>) => string;
