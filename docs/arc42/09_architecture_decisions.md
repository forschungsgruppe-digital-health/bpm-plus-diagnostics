# 9. Architecture decisions

Binding decisions are recorded as Architecture Decision Records under
[`../adr/`](../adr/). Each ADR follows [`../adr/TEMPLATE.md`](../adr/TEMPLATE.md).

## 9.1 Index

| ADR | Title | Status | Decides |
|---|---|---|---|
| [0001](../adr/0001-versioning-and-release-please.md) | Release Please owns the single package version | accepted | Versioning and release flow |
| [0002](../adr/0002-finding-contract.md) | Finding contract and aggregator service | proposed | The typedefs `Finding`, `Scope` and `Severity`. The service API. The rule that contract extensions need an ADR. |
| [0003](../adr/0003-panel-ownership-and-compatibility-modes.md) | Panel ownership and the compatibility modes `owner` and `consumer` | proposed | Who sends panel diagnostics. How foreign `setErrors` and `setDiagnostics` events are handled. Loop prevention. The fallback for older panels. |
| [0004](../adr/0004-name-scope-and-naming-conventions.md) | Name, scope and naming conventions | proposed | The package name. BPM+ without CMMN. Service, event, overlay, CSS, editor action and config names. |

The maintainers accept or reject the proposed ADRs.

## 9.2 Origin

ADR-0002 takes over
[ADR-0005 (proposed)](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/adr/0005-finding-contract-and-diagnostics-aggregator.md)
of `bpmn-extension-medical-terminology`. That ADR was never accepted there. This
repository is now the home of these decisions.

## 9.3 Rules

- An architecture change needs an ADR.
- An extension of the finding contract needs an ADR.
- An exception to the package naming convention needs an ADR.
- A published ADR is never renumbered. A later ADR supersedes it.

## 9.4 Open decisions

| Topic | Needed before | Remark |
|---|---|---|
| Where lint data lives (`path`, `propertiesPanel.entryIds`, rule name, documentation link) | #7, #8 | The contract of ADR-0002 has no field for it. See the consequences of ADR-0002. |
| How the adapter detects the panel capability | #7 | ADR-0003 fixes the rule. Issue #7 fixes the mechanism. |
| How `@camunda/linting` is told apart from bpmn-js-bpmnlint | #8, #11 | Both register the service `linting`. |
| Token placement for `bpmn-io-theme-validate` | #16 | The upstream convention copies tokens into a `.bio-theme-parent` block. K8 asks for no global selectors. |
