// Type test of the host renderers (issue #14). It never runs.
//
// `test/host.test.mjs` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import {
  HOST_TEXTS,
  createBanner,
  createImportToast
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';

import type {
  Banner,
  BannerFinding,
  BannerRenderContext,
  BannerRenderHook,
  ImportToast,
  ImportToastRenderContext,
  ImportToastRenderHook,
  RenderContext,
  RenderResult,
  Translate
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';

import { BpmPlusDiagnostics, createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import { bindDmnImport, createImportSummary } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import type { DmnModelerLike } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import type { Finding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

import type { Translate as SharedTranslate } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';
import type { Translate as BpmnlintTranslate } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import type { Translate as CanvasTranslate } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import type { Translate as FindingsListTranslate } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import type { Translate as ImportTranslate } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

declare const container: HTMLElement;
declare const service: BpmPlusDiagnostics;
declare const eventBus: { on(event: string, callback: Function): void, off(event: string, callback: Function): void };
declare const translate: Translate;
declare const dmnModeler: DmnModelerLike;
declare const finding: Finding;

const store = createDiagnosticsStore();

// The banner follows the service, a store or an event bus.
const banner: Banner = createBanner({ container, diagnostics: service, translate });

createBanner({ container, diagnostics: store });
createBanner({ container, eventBus });
createBanner({ container, onClose: (closed) => closed.key.toUpperCase() });

const shown: Readonly<BannerFinding> | null = banner.getFinding();
const region: HTMLElement = banner.element;

// A finding of the contract fits. A hand-made one needs no scope.
banner.set([ finding ]);
banner.set([ { key: 'network:tx.example.test', severity: 'warning', message: 'Synthetic' } ]);
banner.close();
banner.destroy();

// @ts-expect-error the container is required
createBanner({ diagnostics: service });

// @ts-expect-error a banner finding needs a key
banner.set([ { severity: 'warning', message: 'Synthetic' } ]);

// @ts-expect-error `fatal` is no severity
banner.set([ { key: 'a', severity: 'fatal', message: 'Synthetic' } ]);

// The toast follows an event bus or takes summaries by hand.
const toast: ImportToast = createImportToast({ container, eventBus, translate });

toast.show(createImportSummary({ warnings: [ { message: 'Synthetic' } ] }));

createImportToast({
  container,
  action: { label: 'Show in findings list', onClick: (summary) => summary.warningCount.toFixed() },
  showFailed: true,
  maxDetails: 3
});

createImportToast({ container, action: false, hideAfter: 8000 });

// dmn-js hands the summary to the toast.
bindDmnImport(dmnModeler, { store, onSummary: toast.show });

const warningCount: number | undefined = toast.getSummary()?.warningCount;

toast.close();
toast.destroy();

// @ts-expect-error the toast has exactly one action
createImportToast({ container, action: [ { label: 'a', onClick() {} }, { label: 'b', onClick() {} } ] });

// @ts-expect-error an action needs a handler
createImportToast({ container, action: { label: 'Show' } });

// The render hook (issue #46). It adjusts, replaces or suppresses a notice.
const bannerHook: BannerRenderHook = ({ finding: shown, severity, createDefault, translate: t, close: closeBanner }) => {
  const key: string = shown.key;
  const level: 'error' | 'warning' | 'info' = severity;

  // Suppress.
  if (key.startsWith('session:')) {
    return false;
  }

  // Replace.
  if (level === 'info') {
    const notice = document.createElement('div');

    notice.textContent = t('Synthetic {key}', { key });
    notice.addEventListener('click', closeBanner);

    return notice;
  }

  // Adjust.
  const notice: HTMLElement = createDefault();

  notice.classList.add('host-notice');

  return notice;
};

createBanner({ container, render: bannerHook });
createBanner({ container, render: null });

// A hook without a return value shows the default notice.
createBanner({ container, render: ({ createDefault }) => { createDefault().dataset.host = 'yes'; } });
createBanner({ container, render: () => undefined });
createBanner({ container, render: () => null });

const toastHook: ImportToastRenderHook = ({ summary, severity, createDefault, close: closeToast }) => {
  const level: 'error' | 'warning' = severity;

  if (summary.failed || level === 'error') {
    return false;
  }

  const notice = createDefault();

  notice.dataset.warnings = summary.warningCount.toFixed();
  notice.addEventListener('dblclick', closeToast);

  return notice;
};

createImportToast({ container, render: toastHook });
createImportToast({ container, render: null });

// One function can serve both renderers through the shared context.
const shared = (context: RenderContext): RenderResult => context.createDefault();

createBanner({ container, render: shared });
createImportToast({ container, render: shared });

declare const bannerContext: BannerRenderContext;
declare const toastContext: ImportToastRenderContext;

const shared1: RenderContext = bannerContext;
const shared2: RenderContext = toastContext;

// @ts-expect-error the hook returns an element, false or no value
createBanner({ container, render: () => 'Synthetic' });

// @ts-expect-error `true` is no result of a hook
createImportToast({ container, render: () => true });

// @ts-expect-error the banner hands over a finding, not a summary
createBanner({ container, render: ({ summary }) => summary });

// @ts-expect-error the toast hands over a summary, not a finding
createImportToast({ container, render: ({ finding }) => finding });

// @ts-expect-error the context is read-only
bannerContext.severity = 'info';

// @ts-expect-error the finding of the context is read-only
bannerContext.finding.key = 'other';

// @ts-expect-error the severity of a toast is never `info`
const info: 'info' = toastContext.severity;

// @ts-expect-error the hook is a function
createBanner({ container, render: 'default' });

const close: 'Close' = HOST_TEXTS.CLOSE;

export { close, info, region, shared1, shared2, shown, warningCount };

// Every building block names the same type for the `translate` of a host.
type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

const oneTranslate: [
  Same<Translate, SharedTranslate>,
  Same<Translate, BpmnlintTranslate>,
  Same<Translate, CanvasTranslate>,
  Same<Translate, FindingsListTranslate>,
  Same<Translate, ImportTranslate>
] = [ true, true, true, true, true ];

// The service of diagram-js and a function with a wider parameter both fit.
const wide: Translate = (template: string, replacements?: Record<string, unknown>) => template;

void [ oneTranslate, wide ];
