/**
 * Type declarations for the `./canvas` export.
 * Canvas markers with a findings list (sketch number 2).
 *
 * The counter of issue #12 follows.
 */
import type { Finding, Severity } from './index.js';

/** The `translate` service of diagram-js, or a stand-in for it. */
export type Translate = (template: string, replacements?: Record<string, unknown>) => string;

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
}

/** The key of the marker options below `config.bpmPlusDiagnostics`. */
export const MARKERS_CONFIG_KEY: 'markers';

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
    eventBus: { on(events: string | string[], ...rest: any[]): void },
    injector: { get(name: string, strict?: boolean): any },
    bpmPlusDiagnostics: MarkerFindingsProvider,
    config?: { bpmPlusDiagnostics?: { markers?: MarkersConfig } } | null
  );

  /** The sources that get no marker right now. */
  getSkippedSources(): string[];

  /** The root of the marker of an element. `null` if the element has none. */
  getMarker(elementId: string): HTMLElement | null;

  /** Redraw the markers from the findings of the core service. */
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

/** The module of the `./canvas` export. It bundles every canvas display. */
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

/** Create the decorative icon of a severity. */
export function createSeverityIcon(document: Document, severity: Severity): SVGSVGElement;

/** The templates that count findings. Index 0 is the singular form. */
export const COUNT_TEMPLATES: Readonly<Record<Severity, readonly [ string, string ]>>;

/** The names of the severities. */
export const SEVERITY_NAMES: Readonly<Record<Severity, string>>;

/** Describe findings by their counts, such as "2 errors, 1 warning". */
export function describeCounts(findings: Iterable<{ severity: Severity }>, translate?: Translate): string;

/** The name of a severity, such as "Warning". */
export function severityName(severity: Severity, translate?: Translate): string;

/** Replace `{name}` placeholders without a translation. */
export const fallbackTranslate: Translate;

/** Wrap a `translate` service so that it never throws. Without a service it falls back. */
export function safeTranslate(translate?: unknown): Translate;
