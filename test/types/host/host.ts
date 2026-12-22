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
  ImportToast,
  Translate
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';

import { BpmPlusDiagnostics, createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import { bindDmnImport, createImportSummary } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import type { DmnModelerLike } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import type { Finding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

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

const close: 'Close' = HOST_TEXTS.CLOSE;

export { close, region, shown, warningCount };
