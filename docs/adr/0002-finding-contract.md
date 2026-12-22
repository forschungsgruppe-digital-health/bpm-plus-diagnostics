# ADR-0002: Finding contract and aggregator service

- **Status:** accepted
- **Date:** 2026-12-22, proposed 2026-12-21
- **Deciders:** the maintainer

## Context

A bpmn.io editor gets messages from several producers. Linters report rule
violations. The importer reports warnings. Extensions report invalid field
values and failed requests. Without a shared contract each producer renders its
own messages, and the producers overwrite each other in the properties panel.

[ADR-0005](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/adr/0005-finding-contract-and-diagnostics-aggregator.md)
of `bpmn-extension-medical-terminology` proposed a finding contract and an
aggregator service. This ADR calls it the terminology ADR-0005. It is not
[ADR-0005](0005-lint-report-on-findings.md) of this repository. Its status is still `proposed`. It was never accepted and
never implemented there. This ADR takes the contract over and makes this
repository its home.

The guidelines L1 to L11 of the concept note
[Presentation and embedding](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/concepts/validation-ui/presentation-and-extension.md)
shape the contract.

- L1 asks for three severities: `error`, `warning` and `info`.
- L3 and L4 ask for a place close to the cause. This leads to four scopes.
- L6 asks for at most one action per message.
- L8 separates the user-facing text from the technical detail.
- L10 asks to show the same cause only once. This leads to a stable key.

The contract also follows sections 4 and 8 of the project specification. The
displays are the spots 1 to 9 of the
[editor mockup](../mockups/editor-mockup.html).

Upstream facts, verified in the package source:

- `@bpmn-io/properties-panel` 3.56.0 introduced `propertiesPanel.setDiagnostics`
  with the severities `error`, `warning` and `info` and one optional action per
  diagnostic.
- bpmnlint and dmnlint report the categories `error`, `warn`, `info` and
  `rule-error`.
- diagram-js has no service for notifications or a status display.

The terminology ADR-0005 differs from this ADR in four points.

| Topic | Terminology ADR-0005 | This ADR |
|---|---|---|
| Home | An internal module of the terminology extension. A separate package was rejected "for now". | A separate package, built now at the maintainer's request. [ADR-0008](0008-own-package-and-host-render-hook.md) records that decision. |
| Names | Service `diagnostics`, events `diagnostics.changed` and `diagnostics.notify` (provisional) | Fixed in [ADR-0004](0004-name-scope-and-naming-conventions.md) |
| Host channels | The extension renders no toast and no banner. | Unchanged in principle. `./host` adds optional renderers that the host must register itself. |
| Peer ranges | Requires the panel versions with `setDiagnostics` and `getEntryId`. | All peers except diagram-js are optional. Older panels get a fallback. See [ADR-0003](0003-panel-ownership-and-compatibility-modes.md). |

The terminology ADR-0005 named three criteria for a separate package. Their state is as follows.

| Criterion | State |
|---|---|
| A second real consumer exists. | Partly met. `bpmn-extension-fhir-mapping` and `bpmn-extension-synthea-module` are named consumers. The FHIR mapping extension has no error display yet. |
| The upstream diagnostics API is stable across several minor releases. | Partly met. The API exists since 3.56.0 and the relevant code is unchanged up to 3.62.0. |
| The contract has worked inside the terminology extension without breaking changes. | Not met. The internal module was never built. |

## Decision

We will use one finding contract for all sources and all displays. We will
collect findings in one diagram-js service.

### 1. The contract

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

The TypeScript declarations in `./types` mirror these typedefs.

### 2. Rules for the fields

| Field | Rule |
|---|---|
| `key` | Stable across repeated checks. The same cause yields the same key. A good key names the kind and the subject, for example `network:tx.example.org`. |
| `source` | The name of the producer. A producer uses one name for all its findings. The names `bpmnlint`, `dmnlint`, `import` and `external` are reserved for this library. |
| `severity` | One of the three values. There is no `success`. A confirmation is not a finding. |
| `scope` | A discriminated union on `type`. No other type is valid. |
| `message` | Already translated by the producer. It says what happened and what to do. Technical data belongs in `detail`. |
| `detail` | Technical data such as a host name or an HTTP status. Displays show it as secondary text. |
| `action` | At most one. The label is already translated. The producer owns the handler. |
| `checkedAt` | Set by producers of asynchronous checks. Displays may show the time of the check. |

- A finding is plain data plus one optional handler. Displays treat it as
  read-only.
- A finding with an unknown severity, an unknown scope type or more than one
  action is invalid. The library rejects it with a clear error.

### 3. Scopes and displays

| Scope | Refers to | Primary display |
|---|---|---|
| `entry` | One properties panel entry of one element | Properties panel |
| `element` | One diagram element | Canvas marker |
| `diagram` | The whole diagram | Findings list |
| `application` | The host application | Host channel, for example a banner |

A finding may appear in more displays than its primary one. The findings list
shows all scopes. An `entry` finding also counts for its element in the canvas.

### 4. Severity mapping

| Lint category | Severity |
|---|---|
| `error` | `error` |
| `rule-error` | `error` |
| `warn` | `warning` |
| `info` | `info` |

The order is `error` over `warning` over `info`.

### 5. De-duplication

- The key identifies a cause. Findings with the same key describe the same
  cause.
- Inside one source a key occurs once.
- When several sources report the same key, displays show one finding. The most
  severe one wins. On a tie the most recent `checkedAt` wins.
- A producer that wants no merge across sources puts its source name into the
  key, for example `medical-terminology:network:tx.example.org`.

### 6. The aggregator service

One diagram-js service stores the findings per source. Its name and its event
names are fixed in [ADR-0004](0004-name-scope-and-naming-conventions.md).

| Member | Behaviour |
|---|---|
| `set(source, findings)` | Replaces the findings of this source. It never changes the findings of another source. |
| `clear(source)` | Removes the findings of this source. |
| `getAll()` | Returns all findings, de-duplicated. |
| `getByElement(id)` | Returns the findings whose scope names this element. |
| Change event | Fires after an effective change. The payload carries all findings as `{ findings }`. |
| Notify event | Fires for a new finding with scope `application`. The payload carries it as `{ finding }`. |

- The service renders nothing.
- Further read methods and further payload fields are additive. They need no
  ADR as long as the contract typedefs stay unchanged.

### 7. Change control

An extension of the contract requires an ADR. This covers a new field of
`Finding`, a new scope type, a new severity and a changed meaning of an existing
field.

### 8. Boundaries

- The core imports no code of any FGDH extension.
- The library renders application findings only through the optional renderers
  in `./host`. The host registers them itself. They are never registered
  automatically.
- A host changes what these renderers show through their render hook. See
  [ADR-0008](0008-own-package-and-host-render-hook.md).

## Consequences

- Producers no longer overwrite each other. A producer needs one call.
- Displays can be added or removed without a change to any producer.
- Warnings and hints get the same path as errors.
- Findings without an element get a defined path to the host.
- The contract is small. Lint results carry more data than it holds: `path`,
  `propertiesPanel.entryIds`, the rule name and a documentation link. The entry
  resolution of the panel adapter needs `path` and `entryIds`. This ADR does not
  add fields for them. Issues #7 and #8 must either resolve the entry when the
  lint result is taken over or propose a contract extension by ADR.
  [ADR-0005](0005-lint-report-on-findings.md) settles this point. A lint
  finding carries its report in the property `report`, outside the contract.
- The identifiers in a scope are plain strings. dmn-js runs one injector per
  view. [ADR-0007](0007-dmn-coordinator-on-manager-level.md) defines which
  identifier a finding in a decision table uses. It is the id of the decision.
- A `rule-error` report of a linter has no element id. The bpmnlint source maps
  it to the scope `diagram`.
- The separate package deviates from the decision of the terminology
  ADR-0005. [ADR-0008](0008-own-package-and-host-render-hook.md) records the
  decision of the maintainer for it. The contract is
  not yet proven in a consumer. The integration tests with
  `bpmn-extension-medical-terminology` (issue #18) and the migration guide
  (issue #20) carry that proof. Until release 1.0.0 a breaking contract change
  is still possible through an ADR.
- The maintainers of `bpmn-extension-medical-terminology` should close or
  supersede the terminology ADR-0005 there. That is a change in another repository and is not
  part of this ADR.

## Alternatives considered

- **Keep the contract inside the terminology extension (the terminology ADR-0005
  as written).**
  Rejected. Three FGDH extensions need the same layer. A copy per extension
  would bring back the overwrite problem between them.
- **Let each producer call `propertiesPanel.setDiagnostics` directly.**
  Rejected. The event replaces the whole map. Producers would overwrite each
  other.
- **Adopt `@camunda/linting/modeler`.** Rejected. It registers the service
  `linting`, tailors messages to Camunda fields and brings Camunda-specific
  dependencies. This library stays vendor-neutral.
- **Use the bpmnlint report shape as the contract.** Rejected. A report has no
  scope for the diagram or the application, no action and no stable key.
- **Add a severity `success`.** Rejected. L1 reserves `success` for
  confirmations. A confirmation is not a finding and needs no aggregation.
- **Allow several actions per finding.** Rejected. L6 and the panel's
  `Diagnostic.action` allow one.
