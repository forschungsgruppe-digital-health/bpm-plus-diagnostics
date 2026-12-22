// Type test of the panel adapter (issue #7). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import PanelAdapterModule, {
  INTERCEPT_PRIORITY,
  PANEL_CHANNELS,
  PANEL_MODES,
  PanelAdapter,
  SET_DIAGNOSTICS_EVENT,
  resolveEntryIds,
  toDiagnostic,
  toErrorsMap
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import type {
  Diagnostic,
  DiagnosticsMap,
  PanelAdapterConfig,
  PanelFinding
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

assertType<Equal<typeof SET_DIAGNOSTICS_EVENT, 'propertiesPanel.setDiagnostics'>>();
assertType<Equal<typeof PANEL_MODES.OWNER, 'owner'>>();
assertType<Equal<typeof PANEL_CHANNELS.AUTO, 'auto'>>();
assertType<Equal<typeof INTERCEPT_PRIORITY, 5000>>();

const init: string[] = PanelAdapterModule.__init__;
const Service: typeof PanelAdapter = PanelAdapterModule.bpmPlusDiagnosticsPanelAdapter[1];

const config: PanelAdapterConfig = {
  mode: 'consumer',
  channel: 'errors',
  fallbackEntryId: (finding) => (finding.source === 'bpmnlint' ? 'id' : null)
};

// @ts-expect-error unknown mode
const wrongMode: PanelAdapterConfig = { mode: 'boss' };

const finding: PanelFinding = {
  key: 'synthetic:Task_1',
  source: 'bpmnlint',
  severity: 'warning',
  scope: { type: 'element', elementId: 'Task_1' },
  message: 'Synthetic finding.',
  report: { path: [ 'documentation', 0 ], propertiesPanel: { entryIds: [ 'documentation' ] } }
};

const entryIds: string[] = resolveEntryIds(finding, { fallbackEntryId: 'id' });
const diagnostic: Diagnostic = toDiagnostic(finding);
const errors: Record<string, string> = toErrorsMap({ id: diagnostic });

declare const adapter: PanelAdapter;

const map: DiagnosticsMap = adapter.getDiagnostics();
const active: boolean = adapter.isActive();

adapter.refresh();

export { Service, active, config, entryIds, errors, init, map, wrongMode };
