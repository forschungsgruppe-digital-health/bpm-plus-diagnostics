// Type test of the `./dmnlint` export (issue #17). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import {
  DEFAULT_DEBOUNCE,
  DMNLINT_FAILED_KEY,
  DMNLINT_SOURCE,
  DMNLINT_SOURCE_MODES,
  DMN_VIEW_TYPES,
  DRD_VIEW_TYPE,
  bindDmnlint,
  createLinter,
  indexDmnElements,
  isDrdElement,
  reportsFromDmnLintingIssues,
  shownElementId
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';

import type {
  DmnLintFinding,
  DmnModelerLike,
  DmnlintBinding,
  DmnlintSourceMode,
  LintReport,
  LinterLike
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';

// Issue #57 moved the coordinator to `./dmn`. No alias is left here.
// @ts-expect-error the coordinator is no export of `./dmnlint`
import { createDmnDiagnostics } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';

import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import type { Finding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

assertType<Equal<typeof DMNLINT_SOURCE, 'dmnlint'>>();
assertType<Equal<typeof DMNLINT_FAILED_KEY, 'dmnlint:failed'>>();
assertType<Equal<typeof DRD_VIEW_TYPE, 'drd'>>();
assertType<Equal<typeof DEFAULT_DEBOUNCE, 300>>();

const viewTypes: ReadonlyArray<string> = DMN_VIEW_TYPES;

// The source needs no more of dmn-js than this. The coordinator needs more.
declare const dmnModeler: DmnModelerLike;

const store = createDiagnosticsStore();

const linter: LinterLike = {
  async lint() {
    return {};
  }
};

const binding: DmnlintBinding = bindDmnlint(dmnModeler, { linter, store });

const findings: Promise<Array<Readonly<DmnLintFinding | Finding>>> = binding.lint();

binding.unbind();

// Issue #45: the modes. Without options the source adopts the results of
// dmn-js-dmnlint, or it is idle.
const modes: ReadonlyArray<DmnlintSourceMode> = DMNLINT_SOURCE_MODES;
const adopting: DmnlintBinding = bindDmnlint(dmnModeler);
const adoptOnly: DmnlintBinding = bindDmnlint(dmnModeler, { mode: 'adopt', store });
const mode: 'adopt' | 'standalone' | null = adopting.getMode();
const reports: LintReport[] = reportsFromDmnLintingIssues({
  Decision_1: [ { id: 'Decision_1', message: 'A report.', category: 'error', rule: 'a-rule' } ]
});

// @ts-expect-error unknown mode
bindDmnlint(dmnModeler, { mode: 'takeover' });

// @ts-expect-error `auto` is no mode in use
const neverAuto: 'auto' = adopting.getMode();

const created: Promise<LinterLike> = createLinter({ config: {}, resolver: {} });

// The model lookups.
const index = indexDmnElements({});
const shownAt: string | null = shownElementId(index, {}, 'Rule_1');
const drawn: boolean = isDrdElement({});

export {
  adoptOnly, createDmnDiagnostics, created, drawn, findings, mode, modes, neverAuto, reports, shownAt, viewTypes
};
