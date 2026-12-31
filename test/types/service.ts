// Type test of the core service (issue #6). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import BpmPlusDiagnosticsModule, {
  BpmPlusDiagnostics,
  CHANGED_EVENT,
  DiagnosticsStore,
  EVENTS,
  NOTIFY_EVENT,
  SERVICE_NAME,
  SOURCES,
  createDiagnosticsStore,
  isDiagnosticsStore,
  readDisplays
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import type {
  BpmPlusDiagnosticsConfig,
  ChangedEvent,
  DisplayName,
  Displays,
  DisplaysConfig,
  Finding,
  NotifyEvent,
  SeverityCounts,
  StoreChange
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

assertType<Equal<typeof SERVICE_NAME, 'bpmPlusDiagnostics'>>();
assertType<Equal<typeof CHANGED_EVENT, 'bpmPlusDiagnostics.changed'>>();
assertType<Equal<typeof NOTIFY_EVENT, 'bpmPlusDiagnostics.notify'>>();
assertType<Equal<typeof EVENTS.CHANGED, typeof CHANGED_EVENT>>();
assertType<Equal<typeof EVENTS.IMPORT_SUMMARY, 'bpmPlusDiagnostics.importSummary'>>();
assertType<Equal<typeof EVENTS.MARKERS_TOGGLED, 'bpmPlusDiagnostics.markers.toggled'>>();
assertType<Equal<typeof SOURCES.IMPORT, 'import'>>();

// The module has the shape that diagram-js expects.
const init: string[] = BpmPlusDiagnosticsModule.__init__;
const Service: typeof BpmPlusDiagnostics = BpmPlusDiagnosticsModule.bpmPlusDiagnostics[1];

const eventBus = {
  on(events: string | string[], priority: unknown, callback?: unknown): void {},
  fire(type: string, data?: object): unknown {
    return undefined;
  }
};

const store: DiagnosticsStore = createDiagnosticsStore();
const diagnostics = new BpmPlusDiagnostics(eventBus, { bpmPlusDiagnostics: { store } });
const withoutConfig = new BpmPlusDiagnostics(eventBus);

// A producer may omit the source. The service fills it in.
const changed: boolean = diagnostics.set('sample-source', [ {
  key: 'network:tx.example.org',
  severity: 'warning',
  scope: { type: 'application' },
  message: 'The sample server is not reachable.'
} ]);

diagnostics.set('sample-source');
diagnostics.set('sample-source', new Set<Finding>());

// @ts-expect-error unknown severity
diagnostics.set('sample-source', [ { key: 'k', severity: 'warn', scope: { type: 'diagram' }, message: 'm' } ]);

// @ts-expect-error a source is required
diagnostics.clear();

const all: Readonly<Finding>[] = diagnostics.getAll();
const byElement: Readonly<Finding>[] = diagnostics.getByElement('Task_1');
const bySource: Readonly<Finding>[] = diagnostics.getBySource('sample-source');
const sources: string[] = diagnostics.getSources();
const counts: SeverityCounts = diagnostics.getCounts();
const sameStore: DiagnosticsStore = diagnostics.getStore();

// @ts-expect-error a finding of the service is read-only
all[0].severity = 'info';

const unsubscribe: () => void = store.subscribe((change: StoreChange) => {
  const keys: string[] = change.notify.map((finding) => finding.key);

  void keys;
});

function onChanged(event: ChangedEvent): void {
  const added: ReadonlyArray<Readonly<Finding>> = event.added;
  const removed: ReadonlyArray<Readonly<Finding>> = event.removed;
  const findings: ReadonlyArray<Readonly<Finding>> = event.findings;
  const changedSources: ReadonlyArray<string> = event.sources;

  void [ added, removed, findings, changedSources ];
}

function onNotify(event: NotifyEvent): void {
  const key: string = event.finding.key;

  void key;
}

const value: unknown = store;

if (isDiagnosticsStore(value)) {
  assertType<Equal<typeof value, DiagnosticsStore>>();
}

void [
  init, Service, withoutConfig, changed, byElement, bySource, sources, counts, sameStore,
  unsubscribe, onChanged, onNotify
];

// The display switches (issue #63). The argument is the object under
// `bpmPlusDiagnostics`, the content of the configuration file.
const file = {
  displays: { banner: true, toast: true, propertiesPanel: true, markers: true, findingsList: true, counter: false },
  propertiesPanel: { mirror: [ { source: 'sample-source', entryIds: [ 'name' ] } ] }
};

const displays: Displays = readDisplays(file);
const counterOn: boolean = displays.counter;
const names = Object.keys(displays) as DisplayName[];

readDisplays();
readDisplays(null);
readDisplays({});
readDisplays({ displays: { markers: false } });

// A file without switches and the typed options are fine.
const withoutSwitches = { propertiesPanel: { mode: 'consumer' } };
const options: BpmPlusDiagnosticsConfig = { store, displays: { counter: true } };

readDisplays(withoutSwitches);
readDisplays(options);
new BpmPlusDiagnostics(eventBus, { bpmPlusDiagnostics: options });

const partial: DisplaysConfig = {};

// The configuration file of the integration guide and every other option
// compile as the options of the library.
const recommended: BpmPlusDiagnosticsConfig = {
  displays: {
    banner: false,
    toast: false,
    propertiesPanel: true,
    markers: true,
    findingsList: true,
    counter: false
  },
  findingsList: {
    collapsible: true,
    collapsed: false
  }
};

const complete: BpmPlusDiagnosticsConfig = {
  store,
  displays: { counter: true },
  markers: { skipSources: 'auto', visible: true, corner: 'top-right' },
  propertiesPanel: { mode: 'consumer', mirror: [ { source: 'sample-source', entryIds: [ 'name' ] } ] },
  bpmnlint: { mode: 'adopt', debounce: 300 },
  findingsList: { collapsible: true }
};

readDisplays(recommended);
readDisplays(complete);
readDisplays({ displays: { banner: true }, findingsList: { collapsible: true } });
new BpmPlusDiagnostics(eventBus, { bpmPlusDiagnostics: complete });

// @ts-expect-error unknown option
const unknownOption: BpmPlusDiagnosticsConfig = { findingList: { collapsible: true } };

// @ts-expect-error unknown corner
const wrongCorner: BpmPlusDiagnosticsConfig = { markers: { corner: 'middle' } };

// @ts-expect-error unknown panel mode
const wrongMode: BpmPlusDiagnosticsConfig = { propertiesPanel: { mode: 'reader' } };

// @ts-expect-error unknown display
readDisplays({ displays: { marker: false } });

// @ts-expect-error a switch is a boolean
readDisplays({ displays: { markers: 'off' } });

// @ts-expect-error a text is no configuration. Parse it first.
readDisplays('{ "displays": {} }');

// @ts-expect-error the result is read-only
displays.counter = true;

void [ counterOn, names, partial, recommended, unknownOption, wrongCorner, wrongMode ];
