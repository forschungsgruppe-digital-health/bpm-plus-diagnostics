// Type test of the import source (issue #9). It never runs.
//
// `test/import-types.test.mjs` compiles this file with `tsc --noEmit`. A line
// marked with `@ts-expect-error` must fail to compile.
import BpmPlusDiagnosticsImportModule, {
  IMPORT_ERROR_KEY,
  IMPORT_SOURCE,
  IMPORT_SOURCE_SERVICE,
  IMPORT_SUMMARY_EVENT,
  IMPORT_SUMMARY_KEY,
  ImportSource,
  bindDmnImport,
  createImportFindings,
  createImportSummary,
  resolveElementId
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import type {
  DmnImportBinding,
  ImportSummary,
  ImportSummaryEvent
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import type { Finding } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

assertType<Equal<typeof IMPORT_SOURCE_SERVICE, 'bpmPlusDiagnosticsImportSource'>>();
assertType<Equal<typeof IMPORT_SOURCE, 'import'>>();
assertType<Equal<typeof IMPORT_SUMMARY_EVENT, 'bpmPlusDiagnostics.importSummary'>>();
assertType<Equal<typeof IMPORT_SUMMARY_KEY, 'import:summary'>>();
assertType<Equal<typeof IMPORT_ERROR_KEY, 'import:error'>>();

const init: string[] = BpmPlusDiagnosticsImportModule.__init__;
const Service: typeof ImportSource = BpmPlusDiagnosticsImportModule.bpmPlusDiagnosticsImportSource[1];

const result = { error: null, warnings: [ { message: 'unresolved reference <Flow_Missing>' } ] };

const findings: Readonly<Finding>[] = createImportFindings(result, {
  translate: (template) => template,
  isKnownElement: (elementId: string) => elementId === 'Task_1'
});

const summary: Readonly<ImportSummary> = createImportSummary(result, { findings });

const count: number = summary.warningCount;
const first: string | null = summary.firstWarning;
const failed: boolean = summary.failed;

// @ts-expect-error the summary is read-only
summary.warningCount = 2;

const elementId: string | null = resolveElementId({ id: 'Task_1' });

const dmnModeler = {
  on(event: string, callback: (...args: any[]) => unknown): void {},
  off(event: string, callback: (...args: any[]) => unknown): void {},
  getActiveViewer() {
    return undefined;
  }
};

const binding: DmnImportBinding = bindDmnImport(dmnModeler, {
  store: createDiagnosticsStore(),
  onSummary(latest) {
    const message: string = latest.message;

    void message;
  }
});

const last: Readonly<ImportSummary> | null = binding.getSummary();
const bound: Readonly<Finding>[] = binding.getFindings();

binding.unbind();

bindDmnImport(dmnModeler);

// @ts-expect-error a dmn-js instance is required
bindDmnImport();

// @ts-expect-error the store must be a findings store
bindDmnImport(dmnModeler, { store: {} });

function onSummaryEvent(event: ImportSummaryEvent): void {
  const severity: 'error' | 'warning' | 'info' = event.summary.severity;

  void severity;
}

void [ init, Service, count, first, failed, elementId, last, bound, onSummaryEvent ];

// The templates for a translation (issue #16).
import { IMPORT_TEXTS } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

const importTemplate: string = IMPORT_TEXTS.FINISHED_MANY;

// @ts-expect-error the catalogue is read-only
IMPORT_TEXTS.FAILED = 'x';

// @ts-expect-error an unknown template
void IMPORT_TEXTS.NO_SUCH_TEXT;

void importTemplate;
