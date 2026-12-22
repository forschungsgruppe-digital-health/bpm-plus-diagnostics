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
  isDiagnosticsStore
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import type {
  ChangedEvent,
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
