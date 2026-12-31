/**
 * Type declarations for the `./bpmnlint` export.
 * Source for bpmnlint results.
 */
import type { BpmPlusDiagnostics, EventBusLike } from './core.js';
import type { Finding, LintCategory, Translate } from './index.js';

export type { Translate };

/** One report of a lint rule, with the name of the rule. */
export interface LintReport {

  /** The name of the rule. */
  rule: string;

  category: LintCategory;

  /** The message as the rule reported it. It is not translated. */
  message: string;

  /** The element that the rule reported. A `rule-error` has none. */
  id?: string;

  /** The path from the element to the property. */
  path?: Array<string | number>;

  /** Entries of the properties panel that the rule names. */
  propertiesPanel?: { entryIds?: string[] };

  /** The meta data of the rule. */
  meta?: { documentation?: { url?: string } };

  /** Everything else that the rule passed to `reporter.report`. */
  [key: string]: unknown;
}

/**
 * A finding of the source `bpmnlint`.
 *
 * `report` is not part of the finding contract. The panel adapter reads
 * `report.path` and `report.propertiesPanel.entryIds` to resolve the entry.
 */
export interface LintFinding extends Finding {
  source: 'bpmnlint';

  /** A frozen copy of the lint report. */
  report: Readonly<LintReport>;
}

/** The lint results per rule name, as `Linter#lint` returns them. */
export type LintResults = Record<string, object[]>;

/** The part of a bpmnlint `Linter` that the source needs. */
export interface LinterLike {
  lint(moddleRoot: any, config?: any): Promise<LintResults>;
}

/** The `Linter` class of bpmnlint. */
export type LinterConstructor = new (options: { config: any; resolver: any }) => LinterLike;

/** How the standalone mode gets its linter. */
export interface LinterOptions {

  /**
   * A ready linter. The source uses it for every run. A bpmnlint `Linter` keeps
   * its rules, and some rules keep a state. Pass `Linter` with `config` and
   * `resolver` instead, so that every run gets a new linter.
   */
  linter?: LinterLike;

  /** The `Linter` class of bpmnlint. Every run creates one with `config` and `resolver`. */
  Linter?: LinterConstructor;

  /** A bpmnlint configuration. */
  config?: object;

  /** Resolves rules and configurations, for example a packed bpmnlint config. */
  resolver?: object;
}

/** A mode that the source runs in. */
export type BpmnlintSourceMode = 'adopt' | 'standalone';

/** The options under `config.bpmPlusDiagnostics.bpmnlint`. */
export interface BpmnlintSourceConfig extends LinterOptions {

  /**
   * `adopt` takes over the results of bpmn-js-bpmnlint. `standalone` runs the
   * linter of the host. `auto` adopts if bpmn-js-bpmnlint is present, runs the
   * linter of the host if one is configured and stays idle otherwise.
   * Options that describe half a linter, for example `config` without
   * `resolver`, throw a `TypeError`.
   * The default is `auto`.
   */
  mode?: BpmnlintSourceMode | 'auto';

  /** The delay between a change and the lint run in milliseconds. The default is 300. */
  debounce?: number;
}

export const BPMNLINT_CONFIG_KEY: 'bpmnlint';
export const BPMNLINT_SOURCE_MODES: ReadonlyArray<'auto' | 'adopt' | 'standalone'>;
export const DEFAULT_DEBOUNCE: 300;

/** The key of the finding that says that the linter itself failed. */
export const LINT_FAILED_KEY: 'bpmnlint:failed';

/** Build the stable key of a lint finding from rule, element and message. */
export function lintKey(rule: string, elementId: string | null | undefined, message: string): string;

/** Flatten the result of `Linter#lint`. Every report gets the name of its rule. */
export function reportsFromLintResults(results: LintResults | null | undefined): LintReport[];

/**
 * Flatten the `issues` of the event `linting.completed` of bpmn-js-bpmnlint.
 * Every report gets back the `id` that the rule reported. `elementId` is the
 * element that shows the report. It is `null` for a report without an element.
 * Reports under the root of an empty canvas are left out.
 */
export function reportsFromLintingIssues(
  issues: Record<string, object[]> | null | undefined
): Array<{ report: LintReport; elementId: string | null }>;

export interface FindingFromReportOptions {

  /** The element that shows the finding. Without it the scope is `diagram`. */
  elementId?: string | null;

  translate?: Translate;
}

/** Convert one lint report to a finding. Returns `null` for an unknown category. */
export function findingFromReport(report: LintReport, options?: FindingFromReportOptions): LintFinding | null;

/**
 * Convert lint reports to findings. Reports with an unknown category and reports at the
 * root of an empty canvas are left out.
 */
export function findingsFromReports(
  entries: Iterable<{ report: LintReport; elementId?: string | null }>,
  options?: { translate?: Translate }
): LintFinding[];

/** The finding that says that the linter itself could not run. */
export function lintFailedFinding(error: unknown, options?: { translate?: Translate }): Finding;

/**
 * Create the linter that the options describe. bpmnlint is loaded only if the
 * options hold neither `linter` nor `Linter`.
 */
export function createLinter(options: LinterOptions): Promise<LinterLike>;

/** The part of the diagram-js injector that the source needs. */
export interface InjectorLike {
  get(name: string, strict?: boolean): any;
}

/** The service `bpmPlusDiagnosticsBpmnlintSource`. */
export class BpmnlintSource {
  static $inject: string[];

  constructor(
    injector: InjectorLike,
    eventBus: EventBusLike,
    bpmPlusDiagnostics: BpmPlusDiagnostics,
    config?: { bpmPlusDiagnostics?: { bpmnlint?: BpmnlintSourceConfig } } | null
  );

  /** The mode in use. `null` if the source is idle. */
  getMode(): BpmnlintSourceMode | null;

  /**
   * The findings that the source holds right now. A finding with the key
   * `bpmnlint:failed` has no `report`.
   */
  getFindings(): Array<Readonly<LintFinding | Finding>>;

  /**
   * Lint the diagram now. Only the mode `standalone` lints. Rejects if the
   * linter fails.
   */
  lint(): Promise<Array<Readonly<LintFinding | Finding>>>;
}

/** The diagram-js module of the bpmnlint source. It brings the core module along. */
declare const BpmnlintSourceModule: {
  __depends__: object[];
  __init__: string[];
  bpmPlusDiagnosticsBpmnlintSource: [ 'type', typeof BpmnlintSource ];
};

export default BpmnlintSourceModule;

/** Every template of the bpmnlint source. A translation needs these keys. */
export const BPMNLINT_TEXTS: Readonly<{
  RULE_FAILED: string,
  RULE_PROBLEM: string,
  LINT_FAILED: string
}>;
