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
  DmnDiagnostics,
  bindDmnlint,
  createDmnDiagnostics,
  createLinter,
  findNavigationTarget,
  indexDmnElements,
  isDrdElement,
  reportsFromDmnLintingIssues,
  sameView,
  shownElementId,
  withDmnDiagnostics
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';

import type {
  DmnLintFinding,
  DmnManagerLike,
  DmnNavigationResult,
  DmnNavigationTarget,
  DmnView,
  DmnlintBinding,
  DmnlintSourceMode,
  LintReport,
  LinterLike
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';

import { BpmPlusDiagnostics, createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import type { FindingsList } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import type { DmnImportBinding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';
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

declare const dmnModeler: DmnManagerLike;
declare const container: HTMLElement;
declare const finding: Finding;
declare const service: BpmPlusDiagnostics;

const store = createDiagnosticsStore();

const linter: LinterLike = {
  async lint() {
    return {};
  }
};

// The options of dmn-js, before the instance exists.
const config = withDmnDiagnostics({ container: '#canvas', drd: { additionalModules: [] } }, { store });
const perView = withDmnDiagnostics(null, { store, modules: { drd: [ {} ] } });
const everyView = withDmnDiagnostics(undefined, { store, modules: [ {} ] });

const drdModules: object[] = config.drd.additionalModules;

// @ts-expect-error the store is required
withDmnDiagnostics({}, {});

// @ts-expect-error the options are required
withDmnDiagnostics({});

// The coordinator.
const diagnostics: DmnDiagnostics = createDmnDiagnostics(dmnModeler, {
  store,
  dmnlint: { linter, debounce: 100 },
  import: { onSummary: (summary) => summary.message },
  translate: (template) => template
});

createDmnDiagnostics(dmnModeler, { store, import: false });
createDmnDiagnostics(dmnModeler, { store, dmnlint: { config: {}, resolver: {} } });

// @ts-expect-error the store is required
createDmnDiagnostics(dmnModeler, {});

// @ts-expect-error the coordinator passes its own store to the sources
createDmnDiagnostics(dmnModeler, { store, dmnlint: { linter, store } });

// @ts-expect-error a view of dmn-js is no dmn-js instance
createDmnDiagnostics({ get: () => null }, { store });

const sameStore: typeof store = diagnostics.store;
const importSource: DmnImportBinding | null = diagnostics.importSource;
const lintSource: DmnlintBinding | null = diagnostics.dmnlint;

const target: DmnNavigationTarget | null = diagnostics.getTarget(finding);
const can: boolean = diagnostics.canNavigate(finding);
const result: Promise<DmnNavigationResult> = diagnostics.navigate(finding);
const label: string | null = diagnostics.describeElement('Decision_1');
const current: string | null = diagnostics.getCurrentElementId();

const list: FindingsList = diagnostics.mountFindingsList(container, {
  filter: { severities: [ 'error' ] },
  onActivate(activated, navigation) {
    const view: DmnView | null = navigation.view;
    const opened: boolean = navigation.opened;
    const key: string = activated.key;
  }
});

const lists: FindingsList[] = diagnostics.getLists();

diagnostics.destroy();

const destroyed: boolean = diagnostics.isDestroyed();

// The dmnlint source alone.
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

createDmnDiagnostics(dmnModeler, { store, dmnlint: { mode: 'standalone', linter } });
createDmnDiagnostics(dmnModeler, { store, dmnlint: false });

// @ts-expect-error unknown mode
bindDmnlint(dmnModeler, { mode: 'takeover' });

// @ts-expect-error `auto` is no mode in use
const neverAuto: 'auto' = adopting.getMode();

const created: Promise<LinterLike> = createLinter({ config: {}, resolver: {} });

// The model lookups.
const index = indexDmnElements({});
const shownAt: string | null = shownElementId(index, {}, 'Rule_1');
const drawn: boolean = isDrdElement({});
const found: DmnNavigationTarget | null = findNavigationTarget(finding, index, dmnModeler.getViews());
const same: boolean = sameView(dmnModeler.getActiveView(), found && found.view);

// A destroyed service says so.
const gone: boolean = service.isDestroyed();

export {
  adoptOnly, can, config, created, current, destroyed, drawn, drdModules, everyView, findings, gone, importSource,
  label, lintSource, list, lists, mode, modes, neverAuto, perView, reports, result, same, sameStore, shownAt, target,
  viewTypes
};
