# 9. Architecture decisions

Binding decisions are recorded as Architecture Decision Records under
[`../adr/`](../adr/). Each ADR follows [`../adr/TEMPLATE.md`](../adr/TEMPLATE.md).

## 9.1 Index

| ADR | Title | Status | Decides |
|---|---|---|---|
| [0001](../adr/0001-versioning-and-release-please.md) | Release Please owns the single package version | accepted | Versioning and release flow |
| [0002](../adr/0002-finding-contract.md) | Finding contract and aggregator service | accepted | The typedefs `Finding`, `Scope` and `Severity`. The service API. The rule that contract extensions need an ADR. |
| [0003](../adr/0003-panel-ownership-and-compatibility-modes.md) | Panel ownership and the compatibility modes `owner` and `consumer` | accepted | Who sends panel diagnostics. How foreign `setErrors` and `setDiagnostics` events are handled. Loop prevention. The fallback for older panels. |
| [0004](../adr/0004-name-scope-and-naming-conventions.md) | Name, scope and naming conventions | accepted | The package name. BPM+ without CMMN. Service, event, overlay, CSS, editor action and config names. |
| [0005](../adr/0005-lint-report-on-findings.md) | Lint findings carry their lint report | accepted | The property `report` on findings of the lint sources. It stays outside the contract. The key of a lint finding. |
| [0006](../adr/0006-theme-tokens-through-fallbacks.md) | Theme tokens through fallbacks, without a `.bio-theme-parent` block | accepted | How the stylesheets read `--bio-*` tokens. No `bio-theme-parent` class on the roots. No dark values. The own style check. |
| [0007](../adr/0007-dmn-coordinator-on-manager-level.md) | DMN coordinator on manager level | accepted | One store for all views of dmn-js. Sources on the manager. Which element a DMN finding names. Navigation across views. Owners of foreign panel snapshots. No write through a destroyed service. |
| [0008](../adr/0008-own-package-and-host-render-hook.md) | A package of its own, two registries and a hook into the host renderers | accepted | The package boundary against `bpmn-extension-medical-terminology`. GitHub Packages and npmjs.com. The option `render` of `createBanner` and `createImportToast`. |
| [0009](../adr/0009-stylesheet-for-the-properties-panel.md) | A stylesheet with selectors of the properties panel | accepted | The export `./properties-panel/properties-panel.css`. The one exception to the prefix `bpd-`. How the panel gets a box and one icon per severity. |

The maintainer accepted ADR-0002 to ADR-0007 on 2026-12-22. ADR-0008 and
ADR-0009 record decisions of the same day. No ADR has the status `proposed`.
[`../open-questions.md`](../open-questions.md) lists the questions that the
implementation left to the maintainer.

## 9.2 Origin

ADR-0002 takes over
[ADR-0005 (proposed)](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/adr/0005-finding-contract-and-diagnostics-aggregator.md)
of `bpmn-extension-medical-terminology`. That ADR was never accepted there. This
repository is now the home of these decisions.

That ADR kept the findings layer inside the terminology extension and rejected
a separate package for now. ADR-0008 records the decision of the maintainer
against it: the library is a package of its own. It is published to GitHub
Packages and to npmjs.com.

That ADR shares its number with ADR-0005 of this repository by coincidence.
The two are unrelated. The documents of this repository name the repository
whenever they mean the ADR of `bpmn-extension-medical-terminology`.

## 9.3 Rules

- An architecture change needs an ADR.
- An extension of the finding contract needs an ADR.
- An exception to the package naming convention needs an ADR.
- A published ADR is never renumbered. A later ADR supersedes it.

## 9.4 Open decisions

| Topic | Needed before | Remark |
|---|---|---|
| How `@camunda/linting` is told apart from bpmn-js-bpmnlint | #8, #11 | Both register the service `linting`. |
