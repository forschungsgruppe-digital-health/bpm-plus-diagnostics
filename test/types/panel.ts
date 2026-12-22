// Type test of the panel adapter (issue #7). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. A line marked
// with `@ts-expect-error` must fail to compile.
import PanelAdapterModule, {
  CHECKED_AT_TEMPLATE,
  INTERCEPT_PRIORITY,
  MIRROR_SEVERITY,
  PANEL_CHANNELS,
  PANEL_MODES,
  PanelAdapter,
  SET_DIAGNOSTICS_EVENT,
  formatCheckedAt,
  normalizeMirrorRules,
  resolveEntryIds,
  resolveMirrorEntryIds,
  toDiagnostic,
  toErrorsMap
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import type {
  Diagnostic,
  DiagnosticsMap,
  MirrorRule,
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
assertType<Equal<typeof MIRROR_SEVERITY, 'info'>>();
assertType<Equal<typeof CHECKED_AT_TEMPLATE, '{message} (checked at {time})'>>();

const init: string[] = PanelAdapterModule.__init__;
const Service: typeof PanelAdapter = PanelAdapterModule.bpmPlusDiagnosticsPanelAdapter[1];

const config: PanelAdapterConfig = {
  mode: 'consumer',
  channel: 'errors',
  fallbackEntryId: (finding) => (finding.source === 'bpmnlint' ? 'id' : null)
};

// Issue #15: the mirror rules and the check time.
const mirror: MirrorRule[] = [
  { source: 'synthetic-terminology', key: /^network:/, entryIds: [ 'code' ] },
  { key: 'timeout:example.test', entryIds: (item, element) => (element ? 'code' : null) }
];

const mirrorConfig: PanelAdapterConfig = {
  mirror,
  formatCheckedAt: (checkedAt, item) => `${item.source} ${formatCheckedAt(checkedAt, { locale: 'en-GB' })}`
};

const hiddenCheckTime: PanelAdapterConfig = { mirror: mirror[0], formatCheckedAt: false };

// @ts-expect-error a rule needs entries
const wrongRule: MirrorRule = { source: 'synthetic-terminology' };

// @ts-expect-error the formatter is a function or false
const wrongFormatter: PanelAdapterConfig = { formatCheckedAt: 'short' };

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
const described: Diagnostic = toDiagnostic(finding, { describe: (item) => item.message });
const mirrorEntryIds: string[] = resolveMirrorEntryIds(normalizeMirrorRules(mirror), finding);
const errors: Record<string, string> = toErrorsMap({ id: diagnostic });

declare const adapter: PanelAdapter;

const map: DiagnosticsMap = adapter.getDiagnostics();
const active: boolean = adapter.isActive();
const mirrored: string[] = adapter.getMirrorEntryIds(finding);

adapter.refresh();

export {
  Service,
  active,
  config,
  described,
  entryIds,
  errors,
  hiddenCheckTime,
  init,
  map,
  mirrorConfig,
  mirrorEntryIds,
  mirrored,
  wrongFormatter,
  wrongMode,
  wrongRule
};

// The templates for a translation (issue #16).
import { PANEL_TEXTS } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

const panelTemplate: string = PANEL_TEXTS.NO_MESSAGE;
const checkedAtTemplate: '{message} (checked at {time})' = PANEL_TEXTS.CHECKED_AT;

// @ts-expect-error the catalogue is read-only
PANEL_TEXTS.NO_MESSAGE = 'x';

// @ts-expect-error an unknown template
void PANEL_TEXTS.NO_SUCH_TEXT;

void [ panelTemplate, checkedAtTemplate ];
