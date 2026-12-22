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

// Issue #65: a rule can bring the text of the hint.
const ownText: MirrorRule = { source: 'synthetic-terminology', entryIds: 'code', message: 'Bundled code systems only.' };
const ownTextOfRule: string | undefined = normalizeMirrorRules(ownText)[0].message;

// @ts-expect-error the text is a string
const wrongText: MirrorRule = { source: 'synthetic-terminology', entryIds: 'code', message: () => 'Bundled.' };

// @ts-expect-error a rule without a text leaves it out
const noText: MirrorRule = { source: 'synthetic-terminology', entryIds: 'code', message: null };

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

// The constructor takes the display switches (issue #63).
type AdapterConfig = ConstructorParameters<typeof PanelAdapter>[3];

const switchedOff: AdapterConfig = { bpmPlusDiagnostics: { propertiesPanel: config, displays: { propertiesPanel: false } } };

// @ts-expect-error unknown display
const wrongSwitch: AdapterConfig = { bpmPlusDiagnostics: { displays: { panel: false } } };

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
  noText,
  ownText,
  ownTextOfRule,
  switchedOff,
  wrongFormatter,
  wrongMode,
  wrongRule,
  wrongSwitch,
  wrongText
};

// Issue #45: the precedence between own findings and foreign panel messages.
import {
  DEFAULT_PANEL_PRECEDENCE,
  PANEL_PRECEDENCES,
  applyPrecedence,
  joinDiagnostics,
  normalizePrecedence
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import type {
  ErrorsMap,
  PanelPrecedence,
  PanelPrecedenceContext,
  PanelPrecedenceRule,
  PanelPrecedenceStrategy
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

assertType<Equal<typeof DEFAULT_PANEL_PRECEDENCE, 'foreign-first'>>();
assertType<Equal<typeof PANEL_PRECEDENCES.MERGE, 'merge'>>();
assertType<Equal<
  (typeof PANEL_PRECEDENCES)[keyof typeof PANEL_PRECEDENCES],
  PanelPrecedenceStrategy
>>();

const named: PanelAdapterConfig = { precedence: 'own-first' };
const byDefault: PanelAdapterConfig = { precedence: null };

const rule: PanelPrecedenceRule = ({ entryId, element, foreign, own }: PanelPrecedenceContext) => {
  if (entryId === 'name') {
    return 'merge';
  }

  if (!element) {
    return own[0];
  }

  return foreign[0].severity === 'error' ? [ foreign[0], own[0] ] : undefined;
};

const ruled: PanelAdapterConfig = { precedence: rule };

// Without an element the context holds `null`, as the rule receives it.
assertType<Equal<PanelPrecedenceContext['element'], object | null>>();
applyPrecedence(rule, { entryId: 'name', element: null, foreign: [ finding ], own: [ finding ] });

// A rule may return nothing at all. The default decides then.
const silent: PanelAdapterConfig = { precedence: () => {} };

// @ts-expect-error unknown strategy
const wrongPrecedence: PanelAdapterConfig = { precedence: 'severity' };

// @ts-expect-error a rule returns a strategy or findings
const wrongRuleResult: PanelAdapterConfig = { precedence: () => 7 };

const inUse: PanelPrecedence = adapter.getPrecedence();
const checked: PanelPrecedence = normalizePrecedence(undefined);
const winners: ReadonlyArray<Readonly<PanelFinding>> = applyPrecedence('merge', {
  entryId: 'name',
  foreign: [ finding ],
  own: [ finding ]
});
const joined: Diagnostic | null = joinDiagnostics([ diagnostic, diagnostic ], { translate: (template) => template });
const mergedTemplate: '{first} · {second}' = PANEL_TEXTS.MERGED;

// The mode `consumer`: the owner of the panel map merges.
const mergedMap: DiagnosticsMap = adapter.mergeDiagnostics({ name: diagnostic, id: [ diagnostic ], code: 'An error.' });
const mergedErrors: ErrorsMap = adapter.mergeErrors({ name: 'An error.' }, { id: 'Task_1' });

adapter.mergeDiagnostics(null);
adapter.mergeErrors(undefined, null);

// @ts-expect-error the error map holds texts
adapter.mergeErrors({ name: diagnostic });

void [
  byDefault, checked, inUse, joined, mergedErrors, mergedMap, mergedTemplate, named, ruled, silent, winners,
  wrongPrecedence, wrongRuleResult
];

// The templates for a translation (issue #16).
import { PANEL_TEXTS } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

const panelTemplate: string = PANEL_TEXTS.NO_MESSAGE;
const checkedAtTemplate: '{message} (checked at {time})' = PANEL_TEXTS.CHECKED_AT;

// @ts-expect-error the catalogue is read-only
PANEL_TEXTS.NO_MESSAGE = 'x';

// @ts-expect-error an unknown template
void PANEL_TEXTS.NO_SUCH_TEXT;

void [ panelTemplate, checkedAtTemplate ];
