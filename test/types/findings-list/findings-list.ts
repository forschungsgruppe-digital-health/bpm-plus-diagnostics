// Type test of the findings list (issue #13). It never runs.
//
// `test/findings-list.test.mjs` compiles this file with `tsc --noEmit`. A line
// marked with `@ts-expect-error` must fail to compile.
import FindingsListModule, {
  BpmPlusDiagnosticsFindingsList,
  SHOW_ENTRY_EVENT,
  TEXTS,
  applyFilter,
  createFindingsList,
  describeScope,
  describeStatus,
  normalizeFilter,
  sortFindings
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';

import type {
  FindingsFilter,
  FindingsList,
  FindingsListCollapseOptions,
  FindingsListToggleState,
  FindingsProvider,
  MountOptions,
  NavigationResult
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';

import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import type { BpmPlusDiagnostics } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import type { Finding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

assertType<Equal<typeof SHOW_ENTRY_EVENT, 'propertiesPanel.showEntry'>>();
assertType<Equal<typeof TEXTS.SCOPE_DIAGRAM, 'Diagram'>>();

const init: string[] = FindingsListModule.__init__;
const Service: typeof BpmPlusDiagnosticsFindingsList = FindingsListModule.bpmPlusDiagnosticsFindingsList[1];

const finding: Finding = {
  key: 'a',
  source: 'synthetic',
  severity: 'warning',
  scope: { type: 'diagram' },
  message: 'Synthetic finding'
};

// A store and the service both serve as `diagnostics`.
const store = createDiagnosticsStore();

declare const service: BpmPlusDiagnostics;
declare const container: HTMLElement;

const list: FindingsList = createFindingsList({
  diagnostics: store,
  container,
  filter: { severities: [ 'error' ] },
  onActivate: (activated: Readonly<Finding>, event: Event) => {},
  describeElement: (elementId: string) => null,
  formatTime: (checkedAt: number) => String(checkedAt)
});

createFindingsList({ diagnostics: service });

// A collapsible list (issue #62).
const collapsible: FindingsList = createFindingsList({
  diagnostics: store,
  collapsible: true,
  collapsed: true,
  onToggle: ({ collapsed }) => {
    const state: boolean = collapsed;
  }
});

const collapsed: boolean = collapsible.isCollapsed();
const expanded: boolean = collapsible.setCollapsed(false);
const toggled: boolean = collapsible.toggle();

assertType<Equal<FindingsListToggleState, { collapsed: boolean }>>();

// The configuration of the service has the same two options.
const collapse: FindingsListCollapseOptions = { collapsible: true, collapsed: false };

new BpmPlusDiagnosticsFindingsList(
  { on() {}, fire() {} },
  { get: () => null },
  service,
  { bpmPlusDiagnostics: { findingsList: collapse } }
);

// @ts-expect-error  a text is no boolean.
createFindingsList({ collapsible: 'true' });

// @ts-expect-error  `setCollapsed` needs a boolean.
collapsible.setCollapsed();

// @ts-expect-error  the configuration has no callback. The host passes it to `mount`.
const withCallback: FindingsListCollapseOptions = { onToggle() {} };

// Another provider names how the list follows it. Without that it is a snapshot.
createFindingsList({ diagnostics: { getAll: () => [ finding ] } });
createFindingsList({ diagnostics: { getAll: () => [ finding ], subscribe: (listener) => () => listener() } });
createFindingsList({
  diagnostics: { getAll: () => [ finding ], getStore: () => ({ subscribe: (listener) => () => listener() }) }
});

// @ts-expect-error  `subscribe` returns the function that removes the listener.
createFindingsList({ diagnostics: { getAll: () => [ finding ], subscribe: (listener: () => void) => true } });

const provider: FindingsProvider = service;

void provider;
createFindingsList({ findings: [ finding ] });
createFindingsList();

const root: HTMLElement = list.element;
const filter: FindingsFilter = list.getFilter();

list.setFilter({ source: 'synthetic' });
list.setFilter(null);
list.setCurrentElement(null);
list.setFindings([ finding ]);

const visible: Readonly<Finding>[] = list.getVisibleFindings();

// @ts-expect-error  `warn` is a lint category, not a severity.
list.setFilter({ severities: [ 'warn' ] });

// @ts-expect-error  the provider must have `getAll`.
createFindingsList({ diagnostics: {} });

const normalized: FindingsFilter = normalizeFilter({ severities: [ 'info' ] });
const applied = applyFilter([ finding ], normalized);

// `sortFindings` reads the scope of a finding that has one (issue #76). It
// keeps the type of the findings and needs the severity only.
const sorted: Finding[] = sortFindings([ finding ]);
const withoutScope: { key: string; severity: 'error' | 'info' }[] = sortFindings(
  new Set<{ key: string; severity: 'error' | 'info' }>([ { key: 'a', severity: 'info' } ])
);

// @ts-expect-error  the order needs a severity.
sortFindings([ { scope: { type: 'application' } } ]);

const total: number = applied.total;
const sources: string[] = applied.sources;
const label: string = describeScope(finding);
const status: string = describeStatus(1, 2);

declare const findingsList: BpmPlusDiagnosticsFindingsList;

const options: MountOptions = {
  filter: { source: null },
  collapsible: true,
  collapsed: false,
  onToggle: (state: FindingsListToggleState) => {},
  onActivate: (activated, result: NavigationResult) => {
    const entryId: string | null = result.entryId;
    const selected: boolean = result.selected;
  }
};

const mounted: FindingsList = findingsList.mount(container, options);
const result: NavigationResult = findingsList.navigate(finding);
const navigable: boolean = findingsList.canNavigate(finding);
const name: string | null = findingsList.describeElement('Task_1');

findingsList.unmount();

// @ts-expect-error  `mount` needs a container.
findingsList.mount();

export {
  Service, collapsed, expanded, filter, init, label, mounted, name, navigable, result, root, sorted, sources, status,
  toggled, total, visible, withCallback, withoutScope
};
