/**
 * Type declarations for the `./canvas` export.
 * Canvas markers with a findings list (sketch number 2) and the counter that
 * toggles them (sketch number 3).
 */
import type { DisplaysConfig } from './core.js';
import type { Finding, Severity, SeverityCounts, Translate } from './index.js';

export type { Translate };

/** A corner of a shape. */
export type MarkerCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

/** The options under `config.bpmPlusDiagnostics.markers`. */
export interface MarkersConfig {

  /**
   * The sources that get no marker (K3).
   *
   * `'auto'` is the default. It skips the lint sources while a lint plugin
   * shows its own markers. `false` skips nothing. A list of source names is
   * always skipped.
   */
  skipSources?: 'auto' | false | string[];

  /** Whether the markers are shown at the start. The default is `true`. */
  visible?: boolean;

  /**
   * The corner of a shape that carries the marker. The default is `'top-right'`.
   * A connection has no corner. It carries the marker on the middle of its path.
   */
  corner?: MarkerCorner;
}

/** The key of the marker options below `config.bpmPlusDiagnostics`. */
export const MARKERS_CONFIG_KEY: 'markers';

/** Fires after the markers were shown or hidden. */
export const MARKERS_TOGGLED_EVENT: 'bpmPlusDiagnostics.markers.toggled';

/** The payload of `bpmPlusDiagnostics.markers.toggled`. */
export interface MarkersToggledEvent {
  visible: boolean;
}

/** The sources whose findings a lint plugin draws itself. */
export const LINT_SOURCES: readonly [ 'bpmnlint', 'dmnlint' ];

/** The edge length of a marker in pixels. */
export const MARKER_SIZE: 24;

/** The part of the core service that the markers read. */
export interface MarkerFindingsProvider {
  getSources(): string[];
  getBySource(source: string): Readonly<Finding>[];
}

/** The service `bpmPlusDiagnosticsMarkers`. */
export class BpmPlusDiagnosticsMarkers {
  static $inject: string[];

  constructor(
    eventBus: { on(events: string | string[], ...rest: any[]): void, fire(event: string, payload?: object): unknown },
    injector: { get(name: string, strict?: boolean): any },
    bpmPlusDiagnostics: MarkerFindingsProvider,
    config?: { bpmPlusDiagnostics?: { markers?: MarkersConfig; displays?: DisplaysConfig } } | null
  );

  /**
   * The sources that get no marker right now. With `skipSources: 'auto'` the
   * list is empty while `displays.markers` is off.
   */
  getSkippedSources(): string[];

  /** The root of the marker of an element. `null` if the element has none. */
  getMarker(elementId: string): HTMLElement | null;

  /** Redraw the markers from the findings of the core service. */
  refresh(): void;

  /** Tell whether the markers are shown. Always `false` while `displays.markers` is off. */
  isVisible(): boolean;

  /**
   * Show or hide the markers. Fires `bpmPlusDiagnostics.markers.toggled` after
   * an effective change. Returns the new state. Changes nothing and returns
   * `false` while `displays.markers` is off.
   */
  setVisible(visible: boolean): boolean;

  /** Switch between shown and hidden markers. Returns the new state. */
  toggle(): boolean;
}

/** The part of the markers service that the counter uses. */
export interface MarkerVisibility {
  isVisible(): boolean;
  toggle(): boolean;
}

/** The service `bpmPlusDiagnosticsCounter`. It draws a button while `displays.counter` is on. The default is off. */
export class BpmPlusDiagnosticsCounter {
  static $inject: string[];

  constructor(
    eventBus: { on(events: string | string[], ...rest: any[]): void },
    injector: { get(name: string, strict?: boolean): any },
    bpmPlusDiagnostics: { getCounts(): SeverityCounts },
    bpmPlusDiagnosticsMarkers: MarkerVisibility,
    config?: { bpmPlusDiagnostics?: { displays?: DisplaysConfig } } | null
  );

  /**
   * The root element of the counter. `null` without a canvas, after destroy and
   * while `displays.counter` or `displays.markers` is off. The counter is off by
   * default.
   */
  getElement(): HTMLElement | null;

  /** Write the counts and the state of the markers into the button. */
  refresh(): void;
}

/** A diagram-js module declaration. */
export interface CanvasModuleDeclaration {
  __depends__?: object[];
  __init__?: string[];
  [service: string]: unknown;
}

/** The module of the canvas markers. It brings the core module along. */
export const MarkersModule: CanvasModuleDeclaration & {
  __init__: string[];
  bpmPlusDiagnosticsMarkers: [ 'type', typeof BpmPlusDiagnosticsMarkers ];
};

/** The module of the counter. It brings the markers module along. */
export const CounterModule: CanvasModuleDeclaration & {
  __depends__: object[];
  __init__: string[];
  bpmPlusDiagnosticsCounter: [ 'type', typeof BpmPlusDiagnosticsCounter ];
};

/** The module of the `./canvas` export. It bundles the markers and the counter. The counter is off by default. */
declare const CanvasModule: CanvasModuleDeclaration & { __depends__: object[] };

export default CanvasModule;

/** The box that an open list should stay in, in viewport coordinates. */
export interface MarkerBoundary {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MarkerOptions {
  document: Document;
  translate?: Translate;
  getBoundary?: () => MarkerBoundary | null;

  /** The side on which the list opens if there is room. The default is `'above'`. */
  listSide?: 'above' | 'below';
}

/** One marker with its findings list. */
export interface Marker {

  /** The element to hand to the overlay. */
  readonly root: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly list: HTMLElement;

  /** Show these findings. The DOM of the marker is kept. */
  update(findings: ReadonlyArray<Finding>): void;
  isOpen(): boolean;

  /** Close the list until the pointer and the focus have left. */
  close(): void;
  destroy(): void;
}

/** Create a marker. It shows nothing until `update` is called. */
export function createMarker(options: MarkerOptions): Marker;

/** Order findings for display. The most severe comes first. */
export function sortFindings<T extends { severity: Severity }>(findings: ReadonlyArray<T>): T[];

export interface CounterOptions {
  document: Document;
  translate?: Translate;

  /** Called on a click and on Enter or Space. */
  onToggle?: () => void;
}

export interface CounterState {
  counts: Partial<SeverityCounts>;

  /** Whether the markers are shown. It becomes `aria-pressed`. */
  pressed: boolean;
}

/** The counter button. */
export interface Counter {
  readonly root: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly text: HTMLElement;
  update(state: CounterState): void;
  destroy(): void;
}

/** Create a counter. It shows "No findings" until `update` is called with counts. */
export function createCounter(options: CounterOptions): Counter;

/** Create the decorative icon of a severity. */
export function createSeverityIcon(document: Document, severity: Severity): SVGSVGElement;

/** The templates that count findings. Index 0 is the singular form. */
export const COUNT_TEMPLATES: Readonly<Record<Severity, readonly [ string, string ]>>;

/** The texts of the counter. */
export const COUNTER_TEXTS: Readonly<{ empty: string, toggle: string }>;

/** The names of the severities. */
export const SEVERITY_NAMES: Readonly<Record<Severity, string>>;

/** Describe findings by their counts, such as "2 errors, 1 warning". */
export function describeCounts(findings: Iterable<{ severity: Severity }>, translate?: Translate): string;

/** Describe counts per severity, such as "1 error, 2 warnings, 2 infos". */
export function describeSeverityCounts(counts: Partial<SeverityCounts>, translate?: Translate): string;

/** The name of a severity, such as "Warning". */
export function severityName(severity: Severity, translate?: Translate): string;

/** Replace `{name}` placeholders without a translation. */
export function fallbackTranslate(template: string, replacements?: Record<string, unknown> | null): string;

/**
 * Wrap a `translate` service so that it never throws and always returns a text.
 *
 * The English text stands in if the service is missing, throws, or returns no
 * string or only blanks. Every replacement is passed to the service as a string.
 */
export function safeTranslate(translate?: unknown): typeof fallbackTranslate;
