# Finding contract and helpers

All sources and all displays talk through one contract.
[ADR-0002](adr/0002-finding-contract.md) defines it.
This page describes the contract as it is implemented and the pure helpers of
the `.` export.

The helpers import no bpmn.io package. They work without an editor.

## The contract

```js
/**
 * @typedef {'error' | 'warning' | 'info'} Severity
 *
 * @typedef {{ type: 'entry', elementId: string, entryId: string }
 *   | { type: 'element', elementId: string }
 *   | { type: 'diagram' }
 *   | { type: 'application' }} Scope
 *
 * @typedef {Object} Finding
 * @property {string} key        stable de-duplication key
 * @property {string} source     e.g. 'bpmnlint', 'dmnlint', 'import', 'medical-terminology'
 * @property {Severity} severity
 * @property {Scope} scope
 * @property {string} message    translated, user-facing
 * @property {string} [detail]   technical detail such as host or HTTP status
 * @property {{ label: string, onClick: () => void }} [action]   at most one
 * @property {number} [checkedAt]   time of the check in milliseconds since the epoch
 */
```

The JSDoc typedefs live in `src/core/contract.js` and `src/core/severity.js`.
The TypeScript declarations live in `types/index.d.ts`. A type test keeps both
in step.

## TypeScript

```ts
import type { Finding, Scope, Severity } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/types';
```

The `.` export re-exports the same types next to the helpers.

`BpmPlusDiagnosticsConfig` is the type of the options under
`bpmPlusDiagnostics`. It covers `store`, `displays`, `markers`,
`propertiesPanel`, `bpmnlint` and `findingsList`.

```ts
import type { BpmPlusDiagnosticsConfig } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

const config: BpmPlusDiagnosticsConfig = {
  displays: { banner: false, toast: false, counter: false },
  propertiesPanel: { mode: 'owner' },
  findingsList: { collapsible: true, collapsed: false }
};
```

Pass the object as the editor option `bpmPlusDiagnostics` and to
`readDisplays`. An imported JSON file has wider types. A mode or a corner is a
`string` there. `readDisplays` takes such a file as it is.

## Validation and normalisation

```js
import { normalizeFinding, InvalidFindingError } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

const finding = normalizeFinding({
  key: 'network:tx.example.org',
  source: 'sample-source',
  severity: 'warning',
  scope: { type: 'application' },
  message: 'The sample server is not reachable.'
});
```

`normalizeFinding(finding, options?)` returns a frozen copy. The input stays
unchanged. An invalid finding throws an `InvalidFindingError`. The error is a
`TypeError`. It carries the `reason` and the rejected `finding`.

A finding is rejected in these cases.

| Case | Example |
|---|---|
| It is not an object. | `null`, an array |
| `key`, `source` or `message` is missing or empty. | `key: ''` |
| The severity is unknown. | `severity: 'warn'` |
| The scope is missing or its type is unknown. | `scope: { type: 'group' }` |
| A scope lacks an identifier of its type. | `{ type: 'element' }` |
| It has more than one action. | `action: [ a, b ]`, any `actions` property |
| The action is no object with `label` and `onClick`. | `action: { label: 'Retry' }` |
| `detail` is not a string. | `detail: 503` |
| `checkedAt` is not a finite number. | `checkedAt: '2026-12-21'` |

The normalisation follows these rules.

- The scope keeps the fields of its type only.
- The action is copied to `{ label, onClick }`.
- An optional field with the value `undefined` is dropped.
- A contract field that the finding inherits or computes with a getter becomes
  an own property of the copy.
- A property that the contract does not know is copied as it is. It is not part
  of the contract. No display reads it.
- The option `source` names the reporting source. It fills in a missing
  `finding.source`. A different `finding.source` is rejected.

A lint category is not a severity. `normalizeFinding` rejects `warn`. Map the
category first.

## Severity helpers

| Helper | Behaviour |
|---|---|
| `SEVERITIES` | `[ 'error', 'warning', 'info' ]`, most severe first |
| `isSeverity(value)` | Tells whether a value is a severity. |
| `compareSeverity(a, b)` | A sort comparator. The more severe one sorts first. |
| `maxSeverity(severities)` | The most severe one. `null` for an empty list. |
| `severityFromLintCategory(category)` | Maps a category of bpmnlint or dmnlint. `null` for an unknown category. |
| `countBySeverity(findings)` | Returns `{ error, warning, info }`. |

`compareSeverity`, `maxSeverity` and `countBySeverity` throw a `TypeError` for
an unknown severity.

| Lint category | Severity |
|---|---|
| `error` | `error` |
| `rule-error` | `error` |
| `warn` | `warning` |
| `info` | `info` |

## De-duplication

`dedupeFindings(findings, options?)` keeps one finding per key. The result
keeps the order in which the keys first occur. The input stays unchanged.

`preferFinding(a, b)` decides between two findings with the same key. The rules
apply in this order.

1. The more severe finding wins.
2. The more recent `checkedAt` wins. A finding without `checkedAt` loses against
   one that has it.
3. The `source` that sorts first wins. The comparison uses code unit order.
4. The first one wins.

Rules 1 and 2 come from ADR-0002. Rules 3 and 4 make the result deterministic.
With rule 3 the winner does not depend on the order in which sources report.

The identity of a finding is its `key` by default. The option `keyOf` changes
it. This call keeps the same key of two sources apart.

```js
dedupeFindings(findings, { keyOf: (finding) => `${finding.source}\n${finding.key}` });
```

## Scope helpers

| Helper | Behaviour |
|---|---|
| `SCOPE_TYPES` | `[ 'entry', 'element', 'diagram', 'application' ]` |
| `isScopeType(value)` | Tells whether a value is a scope type. |
