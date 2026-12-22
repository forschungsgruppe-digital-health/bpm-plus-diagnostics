/**
 * Type declarations for the `./host` export.
 * Optional default renderers for the system status banner and the import toast.
 *
 * Importing `./host` registers nothing. The host mounts the renderers itself.
 * The stylesheet is `./host/host.css`.
 */
import type { BpmPlusDiagnostics, DiagnosticsStore } from './core.js';
import type { ImportSummary } from './import.js';
import type { FindingAction, Severity } from './index.js';

/** The signature of the diagram-js `translate` service. */
export type Translate = (template: string, replacements?: Record<string, string>) => string;

/** The part of an event bus that the renderers need. */
export interface HostEventBus {
  on(event: string, ...args: any[]): void;
  off(event: string, ...args: any[]): void;
}

/**
 * What a render hook returns.
 *
 * - An element is shown in place of the default notice.
 * - `false` shows nothing. The finding or the summary is suppressed.
 * - No value shows the default notice, with every change the hook made to it.
 */
export type RenderResult = HTMLElement | false | null | undefined | void;

/** What every render hook receives, next to its finding or summary. */
export interface RenderContext {

  /**
   * The severity of the notice. The renderer derives the role of the live
   * region from it: `alert` for `error`, `status` for everything else.
   */
  readonly severity: Severity;

  /**
   * The default notice, with its action and its close button. It is built on
   * the first call. Every later call returns the same element.
   */
  createDefault(): HTMLElement;

  /** The `translate` of the renderer. It never returns an empty text. */
  readonly translate: Translate;

  /**
   * Closes the notice, like the close button. A replacement needs a control
   * that calls it. It does nothing before the notice is shown and after
   * another notice took its place.
   */
  close(): void;
}

/**
 * What the banner shows. Every finding of the contract fits.
 * A finding that the host passes to `set()` needs no scope and no source.
 */
export interface BannerFinding {

  /** Stable de-duplication key. */
  key: string;

  severity: Severity;

  /** Translated, user-facing. */
  message: string;

  /** Technical detail such as host or HTTP status. */
  detail?: string;

  /** At most one. The banner offers no retry without it. */
  action?: FindingAction;
}

/** What the render hook of the banner receives. */
export interface BannerRenderContext extends RenderContext {

  /** The finding that the banner is about to show. */
  readonly finding: Readonly<BannerFinding>;
}

/**
 * The render hook of the banner.
 * It runs once per finding and look, before the notice appears.
 * A hook that throws is reported with `console.error`. The default notice is shown then.
 */
export type BannerRenderHook = (context: BannerRenderContext) => RenderResult;

export interface BannerOptions {

  /** The element that receives the banner. The host owns it. */
  container: HTMLElement;

  /**
   * The service `bpmPlusDiagnostics` or a findings store.
   * The banner then follows its findings with the scope `application`.
   */
  diagnostics?: Pick<BpmPlusDiagnostics, 'getStore'> | DiagnosticsStore | null;

  /**
   * An event bus that fires `bpmPlusDiagnostics.changed`.
   * It is only used without `diagnostics`.
   */
  eventBus?: HostEventBus | null;

  /** The diagram-js `translate` service. Without it the texts stay English. */
  translate?: Translate;

  /** Called after the user closed the banner. */
  onClose?: ((finding: Readonly<BannerFinding>) => void) | null;

  /**
   * The render hook. It adjusts, replaces or suppresses the notice of a
   * finding. A suppressed finding makes room for the next one.
   * Without it the banner shows the default notice.
   */
  render?: BannerRenderHook | null;
}

export interface Banner {

  /** The live region. It is empty while no banner shows. */
  readonly element: HTMLElement;

  /**
   * The finding that the banner shows. `null` if it shows none.
   * A finding that the render hook suppressed is never returned.
   */
  getFinding(): Readonly<BannerFinding> | null;

  /**
   * Replace the findings that the banner chooses from.
   * For hosts that use neither `diagnostics` nor `eventBus`.
   *
   * @throws {TypeError} if a finding has no key, no message or an unknown severity
   */
  set(findings: Iterable<BannerFinding>): void;

  /** Close the banner. It stays closed until a finding with a new key arrives. */
  close(): void;

  /** Remove the banner and its listeners. */
  destroy(): void;
}

/**
 * Create the system status banner (sketch number 1) and mount it.
 * At most one banner shows. The most severe finding wins.
 *
 * @throws {TypeError} if an option is invalid
 */
export function createBanner(options: BannerOptions): Banner;

/** The single action of the import toast. */
export interface ImportToastAction {

  /** Translated by the host. */
  label: string;

  onClick(summary: Readonly<ImportSummary>): void;
}

/** What the render hook of the import toast receives. */
export interface ImportToastRenderContext extends RenderContext {

  /** The summary that the toast is about to show. */
  readonly summary: Readonly<ImportSummary>;

  /** `error` for a failed import, else `warning`. */
  readonly severity: 'error' | 'warning';
}

/**
 * The render hook of the import toast.
 * It runs once per summary that the toast would show.
 * A hook that throws is reported with `console.error`. The default notice is shown then.
 */
export type ImportToastRenderHook = (context: ImportToastRenderContext) => RenderResult;

export interface ImportToastOptions {

  /** The element that receives the toast. It needs a CSS position. */
  container: HTMLElement;

  /** An event bus that fires `bpmPlusDiagnostics.importSummary`. */
  eventBus?: HostEventBus | null;

  /** The diagram-js `translate` service. Without it the texts stay English. */
  translate?: Translate;

  /**
   * Replaces the default action "Show details". `false` shows no action.
   * The toast never has more than one action.
   */
  action?: ImportToastAction | false | null;

  /** Also show a toast for a failed import. The default is `false`. */
  showFailed?: boolean;

  /** The most warnings that "Show details" lists. The default is `5`. */
  maxDetails?: number;

  /**
   * Milliseconds until the toast hides by itself. The default is `0`, never.
   * A toast with an action and the toast of a failed import never hide.
   */
  hideAfter?: number;

  /** Called after the user closed the toast. */
  onClose?: ((summary: Readonly<ImportSummary>) => void) | null;

  /**
   * The render hook. It adjusts, replaces or suppresses the notice of a
   * summary. Without it the toast shows the default notice.
   */
  render?: ImportToastRenderHook | null;
}

export interface ImportToast {

  /** The live region. It is empty while no toast shows. */
  readonly element: HTMLElement;

  /**
   * The summary that the toast shows. `null` if it shows none.
   * A summary that the render hook suppressed is never returned.
   */
  getSummary(): Readonly<ImportSummary> | null;

  /**
   * Show the summary of an import. It replaces the toast of the import before.
   * A summary without warnings only removes the toast.
   */
  show(summary: Readonly<ImportSummary>): void;

  /** Close the toast. */
  close(): void;

  /** Remove the toast and its listeners. */
  destroy(): void;
}

/**
 * Create the import toast (sketch number 9) and mount it.
 *
 * @throws {TypeError} if an option is invalid
 */
export function createImportToast(options: ImportToastOptions): ImportToast;

/** The texts that the renderers add. A host translation covers these keys. */
export const HOST_TEXTS: Readonly<{
  CLOSE: 'Close';
  SHOW_DETAILS: 'Show details';
  MORE: 'and {count} more';
  ERROR_PREFIX: 'Error:';
  WARNING_PREFIX: 'Warning:';
  INFO_PREFIX: 'Information:';
}>;
