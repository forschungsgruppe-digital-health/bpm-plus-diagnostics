// Type test of the `./canvas` export (issues #11 and #12). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import CanvasModule, {
  BpmPlusDiagnosticsCounter,
  BpmPlusDiagnosticsMarkers,
  COUNTER_TEXTS,
  CounterModule,
  LINT_SOURCES,
  MARKERS_CONFIG_KEY,
  MARKERS_TOGGLED_EVENT,
  MARKER_SIZE,
  MarkersModule,
  createCounter,
  createMarker,
  describeCounts,
  describeSeverityCounts,
  fallbackTranslate,
  safeTranslate,
  severityName,
  sortFindings
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

import type {
  Counter,
  Marker,
  MarkerCorner,
  MarkersConfig,
  MarkersToggledEvent,
  Translate
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

import type { Finding, SeverityCounts } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

assertType<Equal<typeof MARKERS_CONFIG_KEY, 'markers'>>();
assertType<Equal<typeof MARKER_SIZE, 24>>();
assertType<Equal<typeof LINT_SOURCES[0], 'bpmnlint'>>();

// The modules have the shape that diagram-js expects.
const depends: object[] = CanvasModule.__depends__;
const init: string[] = MarkersModule.__init__;
const Service: typeof BpmPlusDiagnosticsMarkers = MarkersModule.bpmPlusDiagnosticsMarkers[1];

// The options of the markers.
const auto: MarkersConfig = { skipSources: 'auto' };
const never: MarkersConfig = { skipSources: false };
const some: MarkersConfig = { skipSources: [ 'bpmnlint' ] };
const none: MarkersConfig = {};

// The constructors take the display switches (issue #63).
declare const eventBus: { on(events: string | string[], ...rest: any[]): void, fire(event: string): unknown };
declare const injector: { get(name: string, strict?: boolean): any };
declare const core: { getSources(): string[], getBySource(source: string): Finding[], getCounts(): SeverityCounts };

const switchedOff = new BpmPlusDiagnosticsMarkers(eventBus, injector, core, {
  bpmPlusDiagnostics: { markers: auto, displays: { markers: false } }
});

new BpmPlusDiagnosticsCounter(eventBus, injector, core, switchedOff);
new BpmPlusDiagnosticsCounter(eventBus, injector, core, switchedOff, {
  bpmPlusDiagnostics: { displays: { counter: true } }
});

// @ts-expect-error `true` is not an option
const wrong: MarkersConfig = { skipSources: true };

// @ts-expect-error a single source name is not an option
const single: MarkersConfig = { skipSources: 'bpmnlint' };

declare const markers: BpmPlusDiagnosticsMarkers;

const skipped: string[] = markers.getSkippedSources();
const root: HTMLElement | null = markers.getMarker('Task_1');
const nothing: void = markers.refresh();

// @ts-expect-error the element ID is a string
markers.getMarker(1);

declare const findings: Finding[];
declare const document: Document;

const translate: Translate = safeTranslate(undefined);
const label: string = describeCounts(findings, translate);
const name: string = severityName('warning', fallbackTranslate);

// The wrapped function and the fallback take a number too. A host receives strings.
const wrappedCount: string = safeTranslate((template: string) => template)('{count} errors', { count: 2 });
const fallbackCount: string = fallbackTranslate('{count} errors', { count: 2 });
const sorted: Finding[] = sortFindings(findings);

// @ts-expect-error `warn` is a lint category, not a severity
severityName('warn');

const marker: Marker = createMarker({ document });

marker.update(findings);

const open: boolean = marker.isOpen();
const button: HTMLButtonElement = marker.button;

// @ts-expect-error a marker needs a document
createMarker({});

// The counter and the toggle (issue #12).
assertType<Equal<typeof MARKERS_TOGGLED_EVENT, 'bpmPlusDiagnostics.markers.toggled'>>();

const hiddenAtStart: MarkersConfig = { visible: false };

// @ts-expect-error `visible` is a boolean
const wrongVisible: MarkersConfig = { visible: 'no' };

// The corner of a shape (issue #83).
assertType<Equal<MarkerCorner, 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'>>();

const atCorner: MarkersConfig = { corner: 'bottom-left' };

// @ts-expect-error the middle of an edge is no corner
const wrongCorner: MarkersConfig = { corner: 'top' };

createMarker({ document, listSide: 'below' });

// @ts-expect-error the list opens above or below
createMarker({ document, listSide: 'left' });

const visible: boolean = markers.isVisible();
const afterSet: boolean = markers.setVisible(false);
const afterToggle: boolean = markers.toggle();

// @ts-expect-error `setVisible` needs a boolean
markers.setVisible();

const toggled: MarkersToggledEvent = { visible };

const counterInit: string[] = CounterModule.__init__;
const CounterService: typeof BpmPlusDiagnosticsCounter = CounterModule.bpmPlusDiagnosticsCounter[1];

declare const counterService: BpmPlusDiagnosticsCounter;

const counterRoot: HTMLElement | null = counterService.getElement();
const counterNothing: void = counterService.refresh();

const counter: Counter = createCounter({ document, translate, onToggle: () => {} });

counter.update({ counts: { error: 1, warning: 2, info: 2 }, pressed: true });
counter.update({ counts: {}, pressed: false });

// @ts-expect-error the state needs `pressed`
counter.update({ counts: {} });

const counterButton: HTMLButtonElement = counter.button;
const counts: string = describeSeverityCounts({ error: 1 }, translate);
const empty: string = COUNTER_TEXTS.empty;

// @ts-expect-error `warn` is a lint category, not a severity
describeSeverityCounts({ warn: 1 });

export {
  CounterService, afterSet, afterToggle, atCorner, counterButton, counterInit, counterNothing, counterRoot, counts, empty,
  hiddenAtStart, toggled, wrongCorner, wrongVisible
};

export {
  Service, auto, button, depends, init, label, name, never, none, nothing, open, root, single, skipped, some,
  sorted, wrong
};
