// Type test of the `./dmn` export (issues #17 and #57). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import {
  DMN_VIEW_TYPES,
  DRD_VIEW_TYPE,
  DmnDiagnostics,
  createDmnDiagnostics,
  findNavigationTarget,
  sameView,
  withDmnDiagnostics
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmn';

import type {
  DmnManagerLike,
  DmnNavigationResult,
  DmnNavigationTarget,
  DmnView
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmn';

import { BpmPlusDiagnostics, createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import { indexDmnElements } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';

import type { DmnlintBinding, LinterLike } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';
import type { FindingsList } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import type { DmnImportBinding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';
import type { Finding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

assertType<Equal<typeof DRD_VIEW_TYPE, 'drd'>>();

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
createDmnDiagnostics(dmnModeler, { store, dmnlint: { mode: 'standalone', linter } });
createDmnDiagnostics(dmnModeler, { store, dmnlint: false });
createDmnDiagnostics(dmnModeler, { store, findingsList: { collapsible: true, collapsed: true } });
createDmnDiagnostics(dmnModeler, { store, findingsList: null });

// @ts-expect-error a text is no boolean
createDmnDiagnostics(dmnModeler, { store, findingsList: { collapsible: 'true' } });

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
  collapsible: true,
  collapsed: false,
  onToggle(state) {
    const collapsed: boolean = state.collapsed;
  },
  onActivate(activated, navigation) {
    const view: DmnView | null = navigation.view;
    const opened: boolean = navigation.opened;
    const key: string = activated.key;
  }
});

const lists: FindingsList[] = diagnostics.getLists();

diagnostics.destroy();

const destroyed: boolean = diagnostics.isDestroyed();

// The way to a view. The index of the model comes from `./dmnlint`.
const index = indexDmnElements({});
const found: DmnNavigationTarget | null = findNavigationTarget(finding, index, dmnModeler.getViews());
const same: boolean = sameView(dmnModeler.getActiveView(), found && found.view);

// A destroyed service says so.
const gone: boolean = service.isDestroyed();

export {
  can, config, current, destroyed, drdModules, everyView, gone, importSource, label, lintSource, list, lists, perView,
  result, same, sameStore, target, viewTypes
};
