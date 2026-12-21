// Type test of the `./canvas` export (issue #11). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import CanvasModule, {
  BpmPlusDiagnosticsMarkers,
  LINT_SOURCES,
  MARKERS_CONFIG_KEY,
  MARKER_SIZE,
  MarkersModule,
  createMarker,
  describeCounts,
  fallbackTranslate,
  safeTranslate,
  severityName,
  sortFindings
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

import type {
  Marker,
  MarkersConfig,
  Translate
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

import type { Finding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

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
const sorted: Finding[] = sortFindings(findings);

// @ts-expect-error `warn` is a lint category, not a severity
severityName('warn');

const marker: Marker = createMarker({ document });

marker.update(findings);

const open: boolean = marker.isOpen();
const button: HTMLButtonElement = marker.button;

// @ts-expect-error a marker needs a document
createMarker({});

export {
  Service, auto, button, depends, init, label, name, never, none, nothing, open, root, single, skipped, some,
  sorted, wrong
};
