// Type test of the finding contract (issue #5). It never runs.
//
// `npm run test:types` compiles this file with `tsc --noEmit`. It imports the
// package through its name, like a consumer does. A line marked with
// `@ts-expect-error` must fail to compile, otherwise the type test fails.
import type {
  ApplicationScope,
  DiagramScope,
  ElementScope,
  EntryScope,
  Finding,
  FindingAction,
  LintCategory,
  Scope,
  ScopeType,
  Severity,
  SeverityCounts
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';

import {
  InvalidFindingError,
  SCOPE_TYPES,
  SEVERITIES,
  compareSeverity,
  countBySeverity,
  dedupeFindings,
  isScopeType,
  isSeverity,
  maxSeverity,
  normalizeFinding,
  preferFinding,
  severityFromLintCategory
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import type {
  Finding as CoreFinding,
  Scope as CoreScope,
  Severity as CoreSeverity
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

// The JSDoc typedefs of the sources.
import type {
  Finding as JsFinding,
  FindingAction as JsFindingAction,
  Scope as JsScope
} from '../../src/core/contract.js';

import type {
  LintCategory as JsLintCategory,
  Severity as JsSeverity,
  SeverityCounts as JsSeverityCounts
} from '../../src/core/severity.js';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

type Mutual<A, B> = [ A ] extends [ B ] ? ([ B ] extends [ A ] ? true : false) : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

// --- "./types" resolves and has the shape of ADR-0002 ---------------------

assertType<Equal<Severity, 'error' | 'warning' | 'info'>>();
assertType<Equal<ScopeType, 'entry' | 'element' | 'diagram' | 'application'>>();
assertType<Equal<LintCategory, 'error' | 'warn' | 'info' | 'rule-error'>>();
assertType<Equal<Scope, EntryScope | ElementScope | DiagramScope | ApplicationScope>>();

assertType<Equal<keyof Finding,
  'key' | 'source' | 'severity' | 'scope' | 'message' | 'detail' | 'action' | 'checkedAt'>>();

assertType<Equal<Finding['key'], string>>();
assertType<Equal<Finding['source'], string>>();
assertType<Equal<Finding['severity'], Severity>>();
assertType<Equal<Finding['scope'], Scope>>();
assertType<Equal<Finding['message'], string>>();
assertType<Equal<Finding['detail'], string | undefined>>();
assertType<Equal<Finding['action'], FindingAction | undefined>>();
assertType<Equal<Finding['checkedAt'], number | undefined>>();

assertType<Equal<keyof FindingAction, 'label' | 'onClick'>>();
assertType<Equal<FindingAction['onClick'], () => void>>();
assertType<Equal<SeverityCounts, { error: number, warning: number, info: number }>>();

// An unresolved import would be `any`. `any` fails this check.
assertType<Equal<Finding extends never ? true : false, false>>();

// --- The "." export uses the same types ------------------------------------

assertType<Equal<CoreFinding, Finding>>();
assertType<Equal<CoreScope, Scope>>();
assertType<Equal<CoreSeverity, Severity>>();

// --- The JSDoc typedefs match the declarations -----------------------------

assertType<Mutual<JsFinding, Finding>>();
assertType<Mutual<Required<JsFinding>, Required<Finding>>>();
assertType<Equal<keyof JsFinding, keyof Finding>>();
assertType<Mutual<JsScope, Scope>>();
assertType<Equal<JsScope['type'], ScopeType>>();
assertType<Mutual<JsFindingAction, FindingAction>>();
assertType<Equal<JsSeverity, Severity>>();
assertType<Equal<JsLintCategory, LintCategory>>();
assertType<Mutual<JsSeverityCounts, SeverityCounts>>();

// --- Valid findings ---------------------------------------------------------

const minimal: Finding = {
  key: 'network:tx.example.org',
  source: 'sample-source',
  severity: 'warning',
  scope: { type: 'application' },
  message: 'The sample server is not reachable.'
};

const full: Finding = {
  ...minimal,
  severity: 'error',
  scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
  detail: 'tx.example.org, HTTP 503',
  action: { label: 'Retry', onClick: () => {} },
  checkedAt: Date.now()
};

const scopes: Scope[] = [
  { type: 'entry', elementId: 'Task_1', entryId: 'name' },
  { type: 'element', elementId: 'Task_1' },
  { type: 'diagram' },
  { type: 'application' }
];

// The union narrows on `type`.
function elementIdOf(scope: Scope): string | null {
  switch (scope.type) {
  case 'entry':
    return `${scope.elementId}#${scope.entryId}`;
  case 'element':
    return scope.elementId;
  default:
    assertType<Equal<typeof scope, DiagramScope | ApplicationScope>>();

    return null;
  }
}

// --- Invalid findings -------------------------------------------------------

// @ts-expect-error unknown severity
const unknownSeverity: Finding = { ...minimal, severity: 'warn' };

// @ts-expect-error unknown scope type
const unknownScope: Finding = { ...minimal, scope: { type: 'group' } };

// @ts-expect-error an element scope needs an element id
const incompleteScope: Scope = { type: 'element' };

// @ts-expect-error an entry scope needs an entry id
const incompleteEntryScope: Scope = { type: 'entry', elementId: 'Task_1' };

// @ts-expect-error more than one action
const twoActions: Finding = { ...minimal, action: [ { label: 'A', onClick() {} }, { label: 'B', onClick() {} } ] };

// @ts-expect-error "actions" is not part of the contract
const actionList: Finding = { key: 'k', source: 's', severity: 'info', scope: { type: 'diagram' }, message: 'm', actions: [] };

// @ts-expect-error an action needs a handler
const actionWithoutHandler: FindingAction = { label: 'Retry' };

// @ts-expect-error a key is required
const withoutKey: Finding = { source: 's', severity: 'info', scope: { type: 'diagram' }, message: 'm' };

// @ts-expect-error checkedAt is a number
const wrongCheckedAt: Finding = { ...minimal, checkedAt: '2026-12-21' };

// --- Helpers of the "." export ----------------------------------------------

assertType<Equal<typeof SEVERITIES, ReadonlyArray<Severity>>>();
assertType<Equal<typeof SCOPE_TYPES, ReadonlyArray<ScopeType>>>();

assertType<Equal<ReturnType<typeof compareSeverity>, number>>();
assertType<Equal<ReturnType<typeof maxSeverity>, Severity | null>>();
assertType<Equal<ReturnType<typeof countBySeverity>, SeverityCounts>>();

const max: Severity | null = maxSeverity([ 'info', 'error' ]);
const counts: SeverityCounts = countBySeverity([ minimal, full ]);

// @ts-expect-error unknown severity
maxSeverity([ 'warn' ]);

// @ts-expect-error unknown severity
compareSeverity('error', 'fatal');

// A known lint category always maps. Any other value may map to null.
const mapped: Severity = severityFromLintCategory('rule-error');
const category = 'warn' as LintCategory;
const mappedCategory: Severity = severityFromLintCategory(category);
const unknownCategory: string = 'off';
const maybeMapped: Severity | null = severityFromLintCategory(unknownCategory);

// @ts-expect-error an unknown category may map to null
const notNull: Severity = severityFromLintCategory(unknownCategory);

const value: unknown = 'error';

if (isSeverity(value)) {
  assertType<Equal<typeof value, Severity>>();
}

if (isScopeType(value)) {
  assertType<Equal<typeof value, ScopeType>>();
}

const normalized: Readonly<Finding> = normalizeFinding(minimal);
const fromUnknown: Readonly<Finding> = normalizeFinding(value, { source: 'import' });

// @ts-expect-error the result is read-only
normalized.severity = 'info';

// @ts-expect-error unknown option
normalizeFinding(minimal, { origin: 'import' });

// A producer type with more fields keeps them.
interface SampleFinding extends Finding {
  sampleData: { rule: string };
}

const sample: SampleFinding = { ...minimal, sampleData: { rule: 'label-required' } };

const rule: string = normalizeFinding(sample).sampleData.rule;

// A producer type with a required action and a narrow scope stays assignable.
interface NarrowFinding extends Finding {
  scope: ElementScope;
  action: FindingAction;
}

const narrow: NarrowFinding = {
  ...minimal,
  scope: { type: 'element', elementId: 'Task_1' },
  action: { label: 'Open', onClick() {} }
};

const normalizedNarrow: Readonly<NarrowFinding> = normalizeFinding(narrow);
const narrowScope: string = normalizeFinding(narrow).scope.elementId;
const narrowLabel: string = normalizeFinding(narrow).action.label;

// The scope and the action hold the fields of the contract only.
const nested = normalizeFinding({
  ...minimal,
  scope: { type: 'element', elementId: 'Task_1', cellId: 'Cell_1' },
  action: { label: 'Open', onClick() {}, sampleData: true }
});

const nestedElement: string = nested.scope.elementId;

// @ts-expect-error a field of the scope that the contract does not know is gone
void nested.scope.cellId;

// @ts-expect-error a field of the action that the contract does not know is gone
void nested.action.sampleData;

// @ts-expect-error the scope is frozen
nested.scope.elementId = 'Task_2';

// @ts-expect-error the action is frozen
nested.action.label = 'Close';
const preferred: SampleFinding = preferFinding(sample, sample);
const unique: SampleFinding[] = dedupeFindings([ sample, sample ]);
const perSource: Finding[] = dedupeFindings(new Set([ minimal, full ]), {
  keyOf: (finding) => `${finding.source}\n${finding.key}`
});

// @ts-expect-error keyOf returns a string
dedupeFindings([ minimal ], { keyOf: (finding) => finding.checkedAt });

try {
  normalizeFinding({});
} catch (error) {
  if (error instanceof InvalidFindingError) {
    const reason: string = error.reason;
    const rejected: unknown = error.finding;
    const base: TypeError = error;

    void [ reason, rejected, base ];
  }
}

void [
  scopes, elementIdOf, unknownSeverity, unknownScope, incompleteScope, incompleteEntryScope,
  twoActions, actionList, actionWithoutHandler, withoutKey, wrongCheckedAt, max, counts,
  mapped, mappedCategory, maybeMapped, notNull, fromUnknown, rule, normalizedNarrow, narrowScope,
  narrowLabel, nestedElement, preferred, unique, perSource
];
