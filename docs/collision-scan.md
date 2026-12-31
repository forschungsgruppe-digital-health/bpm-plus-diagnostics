# Name-collision scan

The names of the library must collide with nothing in the bpmn.io ecosystem
(K1). This page records the scan that was done before
[ADR-0004](adr/0004-name-scope-and-naming-conventions.md) fixed the names.

- Date of the scan: 2026-12-21.
- Related: [`upstream-verification.md`](upstream-verification.md).

## Result

No collision was found. A case-insensitive search for `bpmPlusDiagnostics`,
`bpm-plus-diagnostics`, `bpmplus`, `toggleBpmPlus`, `bpd-`, `bpd_` and the word
`bpd` had no hit in any scanned source. Every final name starts with one of
these strings.

## Method

- Each package was fetched with `npm pack --ignore-scripts` and only read.
  Nothing was installed or executed.
- The search for the names above ran on the latest version and on the one-year
  baseline of the peers.
- An inventory of the latest versions listed the names that are taken already:
  services, events, overlay types, editor actions, config keys and CSS class
  prefixes.

The scan covered diagram-js, bpmn-js, the dmn-js family with table-js, both
properties panels and `@bpmn-io/properties-panel`, bpmn-js-bpmnlint,
dmn-js-dmnlint, `@camunda/linting`, bpmnlint, dmnlint, bpmn-js-element-templates,
bpmn-js-token-simulation, bpmn-js-color-picker, diagram-js-minimap,
bpmn-js-create-append-anything, `@bpmn-io/element-template-chooser`,
camunda-bpmn-js and the FGDH extensions with their host.

Limits:

- The scan is static. The inventory can miss a name that is registered in an
  unusual way. The search for the names themselves has no such limit.
- Other plugins and host applications were not scanned.
- The registries were not queried for the package name.

## Names that are taken

The library has to live next to these names. It uses none of them.

- Three packages register the service `linting`, the overlay type `linting`
  and the config key `linting`: bpmn-js-bpmnlint, `@camunda/linting` and
  dmn-js-dmnlint. Each of them removes every overlay of that type.
- bpmn-js-bpmnlint and dmn-js-dmnlint register the editor action
  `toggleLinting`. `editorActions.register` throws on a name that exists.
- `@bpmn-io/properties-panel` owns `propertiesPanel.setDiagnostics`. The FEEL
  editors bring the classes `cm-diagnostic*`. The bare name `diagnostics` was
  rejected for that reason, although it is free.
- CSS prefixes in use: `djs-`, `bjs-`, `bpmn-`, `bio-`, `cm-`, `bjsl-`, `djsl-`,
  `cl-`, `bts-`, `dmn-`, `dms-`, `tjs-`, and `mt-`, `fm-` and `fhir-` in the
  FGDH extensions.

## Final names

| Category | Name |
|---|---|
| Core service and config key | `bpmPlusDiagnostics` |
| Further services | `bpmPlusDiagnosticsPanelAdapter`, `bpmPlusDiagnosticsMarkers`, `bpmPlusDiagnosticsCounter`, `bpmPlusDiagnosticsFindingsList`, `bpmPlusDiagnosticsBpmnlintSource`, `bpmPlusDiagnosticsDmnlintSource`, `bpmPlusDiagnosticsImportSource` |
| Events | the prefix `bpmPlusDiagnostics.` |
| Overlay type | `bpd-marker` |
| CSS class prefix | `bpd-` |
| Editor action | `toggleBpmPlusDiagnosticsMarkers` |

`src/core/names.js` holds every name. dmn-js runs one injector per view, so the
prefix on every service lets a host add the same module to each view.
