/**
 * Type declarations for the `.` export.
 * Finding contract, helpers and the core diagram-js module.
 *
 * The declarations of the core module follow in issue #6.
 */
import type {
  Finding,
  LintCategory,
  ScopeType,
  Severity,
  SeverityCounts
} from './index.js';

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
 * Validate a finding and return a normalised, frozen copy.
 *
 * Properties that the contract does not know are copied as they are.
 *
 * @throws {InvalidFindingError} if the finding breaks the contract
 */
export function normalizeFinding<T extends Finding>(
  finding: T,
  options?: NormalizeFindingOptions
): Readonly<T>;

export function normalizeFinding(
  finding: unknown,
  options?: NormalizeFindingOptions
): Readonly<Finding>;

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
