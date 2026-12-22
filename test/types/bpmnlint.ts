// Type test of the bpmnlint source (issue #8). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import BpmnlintSourceModule, {
  BPMNLINT_CONFIG_KEY,
  BpmnlintSource,
  DEFAULT_DEBOUNCE,
  LINT_FAILED_KEY,
  createLinter,
  findingFromReport,
  findingsFromReports,
  lintFailedFinding,
  lintKey,
  reportsFromLintResults,
  reportsFromLintingIssues
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';

import type {
  BpmnlintSourceConfig,
  BpmnlintSourceMode,
  LintFinding,
  LintReport,
  LinterLike
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';

import { BpmPlusDiagnostics } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import type { Finding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

assertType<Equal<typeof BPMNLINT_CONFIG_KEY, 'bpmnlint'>>();
assertType<Equal<typeof DEFAULT_DEBOUNCE, 300>>();
assertType<Equal<typeof LINT_FAILED_KEY, 'bpmnlint:failed'>>();

// The module has the shape that diagram-js expects.
const init: string[] = BpmnlintSourceModule.__init__;
const Service: typeof BpmnlintSource = BpmnlintSourceModule.bpmPlusDiagnosticsBpmnlintSource[1];

const linter: LinterLike = {
  async lint() {
    return {};
  }
};

const adopt: BpmnlintSourceConfig = { mode: 'adopt' };
const standalone: BpmnlintSourceConfig = { mode: 'standalone', linter, debounce: 100 };
const packed: BpmnlintSourceConfig = { config: { extends: 'bpmnlint:recommended' }, resolver: {} };

// @ts-expect-error unknown mode
const broken: BpmnlintSourceConfig = { mode: 'sample' };

const eventBus = {
  on(events: string | string[], priority: unknown, callback?: unknown): void {},
  fire(type: string, data?: object): unknown {
    return undefined;
  }
};

const injector = {
  get(name: string, strict?: boolean): any {
    return null;
  }
};

const source = new BpmnlintSource(injector, eventBus, new BpmPlusDiagnostics(eventBus), {
  bpmPlusDiagnostics: { bpmnlint: standalone }
});

const mode: BpmnlintSourceMode | null = source.getMode();
const current: Array<Readonly<LintFinding | Finding>> = source.getFindings();
const next: Promise<Array<Readonly<LintFinding | Finding>>> = source.lint();

const report: LintReport = {
  rule: 'sample-rule',
  id: 'Task_1',
  message: 'Synthetic message',
  category: 'warn',
  path: [ 'extensionElements', 'values', 0 ],
  propertiesPanel: { entryIds: [ 'name' ] }
};

// @ts-expect-error unknown category
const brokenReport: LintReport = { rule: 'sample-rule', message: 'Synthetic message', category: 'warning' };

const finding: LintFinding | null = findingFromReport(report, { elementId: 'Task_1' });

if (finding) {
  assertType<Equal<typeof finding.source, 'bpmnlint'>>();

  const entryIds: string[] | undefined = finding.report.propertiesPanel?.entryIds;
  const path: Array<string | number> | undefined = finding.report.path;

  // A lint finding is a finding of the contract.
  const plain: Finding = finding;

  // @ts-expect-error the report of a finding is read-only
  finding.report.rule = 'other-rule';

  void [ entryIds, path, plain ];
}

const key: string = lintKey('sample-rule', 'Task_1', 'Synthetic message');
const reports: LintReport[] = reportsFromLintResults({ 'sample-rule': [ { id: 'Task_1', message: 'm', category: 'warn' } ] });
const entries = reportsFromLintingIssues({ Task_1: [] });
const shownAt: string | null = entries[0].elementId;
const findings: LintFinding[] = findingsFromReports(entries);
const failed: Finding = lintFailedFinding(new Error('synthetic'));
const created: Promise<LinterLike> = createLinter({ linter });

void [
  init, Service, adopt, packed, broken, mode, current, next, brokenReport, key, reports, shownAt,
  findings, failed, created
];

// The templates for a translation (issue #16).
import { BPMNLINT_TEXTS } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';

const lintTemplate: string = BPMNLINT_TEXTS.RULE_FAILED;

// @ts-expect-error the catalogue is read-only
BPMNLINT_TEXTS.LINT_FAILED = 'x';

// @ts-expect-error an unknown template
void BPMNLINT_TEXTS.NO_SUCH_TEXT;

void lintTemplate;
