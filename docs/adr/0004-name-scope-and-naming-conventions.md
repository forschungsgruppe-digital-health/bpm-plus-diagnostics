# ADR-0004: Name, scope and naming conventions

- **Status:** accepted
- **Date:** 2026-12-22, proposed 2026-12-21
- **Deciders:** the maintainer

## Context

The library needs a package name and a set of public names inside the editor:
services, events, an overlay type, CSS classes, editor actions and a config
key. The compatibility rule K1 forbids collisions with other bpmn.io packages
and with the extensions of the research group.

Three forces shape the decision.

- **Scope.** The library serves BPMN and DMN editors. cmmn-js had its last
  release in 2020. There is no cmmnlint.
- **Package convention.** The repository came from `bpmn-extension-template`.
  Its check `tools/check-package-conventions.mjs` requires a name that starts
  with `bpmn-js-` or `bpmnlint-plugin-`. A library for BPMN and DMN does not fit
  the prefix `bpmn-js-`.
- **Provisional names.** ADR-0005 of `bpmn-extension-medical-terminology` used
  the service name `diagnostics` and the events `diagnostics.changed` and
  `diagnostics.notify`. It left the name open and asked for a check against
  `linting`.

A collision scan was run on 2026-12-21 for issue #3. It read the published
sources of diagram-js 15.30.1, bpmn-js 18.33.1, the dmn-js 18.2.0 family,
table-js 9.4.0, bpmn-js-properties-panel 5.65.4, dmn-js-properties-panel 3.13.1,
`@bpmn-io/properties-panel` 3.62.0, bpmn-js-bpmnlint 0.25.0, dmn-js-dmnlint
0.2.0, `@camunda/linting` 4.4.0, bpmn-js-element-templates 2.44.0,
bpmn-js-token-simulation 1.1.0 and the local FGDH repositories. The report
belongs to issue #3.

Results of the scan:

- No scanned source uses `bpmPlusDiagnostics`, `bpm-plus-diagnostics` or the
  prefix `bpd-`.
- The word `diagnostics` is free as a service name. It is used heavily nearby:
  `propertiesPanel.setDiagnostics`, the hooks `useDiagnostics` and
  `useAllDiagnostics`, and the CodeMirror classes `cm-diagnostic*`.
- The service name `linting` is registered by bpmn-js-bpmnlint, by
  `@camunda/linting` and by dmn-js-dmnlint. All three also use the overlay type
  `linting` and remove overlays of that type.
- bpmn-js-bpmnlint and dmn-js-dmnlint register the editor action
  `toggleLinting`. `editorActions.register` throws when a name is registered
  twice.
- All existing editor actions use plain camelCase names without a dot.
- dmn-js runs one injector per view.

The scan is static. It covers the latest published versions and the listed
sources only.

## Decision

### 1. Package name and scope

- The package is `@forschungsgruppe-digital-health/bpm-plus-diagnostics`.
- "BPM+" names the family of the OMG standards BPMN, CMMN and DMN. This library
  covers BPMN and DMN. CMMN is out of scope.
- The first line of the README states this scope.
- CMMN support needs a new ADR. A maintained CMMN editor for bpmn.io is the
  precondition.

### 2. Package naming convention

- The bpmn.io convention stays the default: `bpmn-js-*` for modules and
  `bpmnlint-plugin-*` for lint plugins.
- This package is an explicit exception, because it is not specific to bpmn-js.
- The exception is an entry in the allow-list `ALLOWED_NAMES` of
  `tools/check-package-conventions.mjs`. Every entry of that list needs an ADR.
  This ADR is the one for this package.
- The package stays in the scope `@forschungsgruppe-digital-health` and is
  published to GitHub Packages.
  [ADR-0008](0008-own-package-and-host-render-hook.md) adds npmjs.com as a
  second registry.
- Further packages of this repository, if any, use the name
  `bpm-plus-diagnostics-<part>` in the same scope.

### 3. Names inside the editor

| Kind | Name |
|---|---|
| Core service | `bpmPlusDiagnostics` |
| Change event | `bpmPlusDiagnostics.changed` |
| Notify event | `bpmPlusDiagnostics.notify` |
| Import summary event | `bpmPlusDiagnostics.importSummary` (fired by `./import`) |
| Markers toggled event | `bpmPlusDiagnostics.markers.toggled` (fired by `./canvas`) |
| Event prefix | `bpmPlusDiagnostics.` |
| Overlay type | `bpd-marker` |
| CSS class prefix | `bpd-` |
| Editor action | `toggleBpmPlusDiagnosticsMarkers` |
| Config key | `bpmPlusDiagnostics` (injected as `config.bpmPlusDiagnostics`) |
| Marker on own panel events | payload property `bpmPlusDiagnostics: true` (see [ADR-0003](0003-panel-ownership-and-compatibility-modes.md)) |
| Reserved source names | `bpmnlint`, `dmnlint`, `import`, `external` |

### 4. Rules for further names

- **Services.** Every further service starts with `bpmPlusDiagnostics`. The
  names below are reserved. A service gets its name when its issue implements
  it.

  | Service | Building block |
  |---|---|
  | `bpmPlusDiagnosticsPanelAdapter` | `./properties-panel` |
  | `bpmPlusDiagnosticsMarkers` | `./canvas` |
  | `bpmPlusDiagnosticsCounter` | `./canvas` |
  | `bpmPlusDiagnosticsFindingsList` | `./findings-list` |
  | `bpmPlusDiagnosticsBpmnlintSource` | `./bpmnlint` |
  | `bpmPlusDiagnosticsDmnlintSource` | `./dmnlint` |
  | `bpmPlusDiagnosticsImportSource` | `./import` |

- **Events.** Every event of the library starts with `bpmPlusDiagnostics.`.
  Every event name is defined in `src/core/names.js` and listed in `EVENTS`.
  A test guards this rule. The library fires no event under a foreign prefix,
  with two exceptions. The panel adapter fires the two panel events that
  ADR-0003 describes. The findings list fires `propertiesPanel.showEntry` to
  open an entry. These three names belong to `@bpmn-io/properties-panel`. The
  modules that fire them hold them as constants.
- **Overlay types.** Every overlay type starts with `bpd-`. The library never
  uses the type `linting`.
- **CSS classes.** Every class starts with `bpd-`. The stylesheets contain no
  selector without such a class. The stylesheet for the properties panel is the one
  exception. [ADR-0009](0009-stylesheet-for-the-properties-panel.md) lists its
  selectors and the reason.
- **Editor actions.** Names are camelCase without a dot and contain
  `BpmPlusDiagnostics`. The library never registers `toggleLinting`. An action
  is registered only when the service `editorActions` exists.
- **Configuration.** All options live under the one key `bpmPlusDiagnostics`.
- **Translations.** Texts go through `translate` with the English text as the
  key. This is the bpmn.io convention.

### 5. Change control

- A change of a name in section 3 is a breaking change after the first release.
  It needs an ADR.
- The exact-name search of the collision scan is repeated before the first
  release and whenever a peer range is widened.

## Consequences

- The names are long. They are unlikely to collide with a future upstream
  service.
- The same modules can be added to bpmn-js and to each dmn-js view without a
  clash, because every service carries the prefix.
- The package name does not start with `bpmn-js-`. People who search npm for
  that prefix do not find it. The keywords in `package.json` and the README
  have to carry the discoverability.
- The name says "BPM+" although CMMN is missing. The README and this ADR state
  the limit. The name leaves room for CMMN later.
- The convention check accepts this one name through the allow-list. A typo in
  the package name still fails the check.
- The scan did not query the npm registry or GitHub Packages for a package of
  the same name. Issue #21 must do so before the first release.
- Older versions inside the peer ranges were not scanned. The repetition of the
  search covers them when the ranges are fixed.

## Alternatives considered

- **Service `diagnostics` with events `diagnostics.*`.** Rejected. The name is
  free today. It is too close to `propertiesPanel.setDiagnostics` and to the
  CodeMirror lint vocabulary. A future upstream service of that name is
  plausible.
- **Package name `bpmn-js-diagnostics`.** Rejected. It passes the convention
  check. It hides the DMN support and suggests an official bpmn.io package.
- **Two packages, `bpmn-js-…` and `dmn-js-…`.** Rejected. The core, the contract
  and most displays are the same for both notations.
- **Remove the naming rule from the convention check.** Rejected. The
  allow-list keeps the rule for future packages and makes the exception visible.
- **Editor action `toggleBpmPlusDiagnostics`.** Not chosen. The collision scan
  recommended it and it is free. The action toggles only the canvas markers.
  The longer name `toggleBpmPlusDiagnosticsMarkers` says so and leaves room for
  further actions.
- **Editor action `bpmPlusDiagnostics.toggleMarkers`.** Rejected. No existing
  editor action uses a dotted name.
- **CSS prefix `bpmpd-` or `bio-`.** Rejected. `bio-` belongs to the properties
  panel and the theme. `bpd-` is short and free.
- **Include CMMN.** Rejected. There is no maintained editor and no linter to
  test against.
