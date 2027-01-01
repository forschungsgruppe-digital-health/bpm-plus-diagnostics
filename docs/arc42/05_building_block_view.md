# 5. Building block view

## 5.1 Level 1: the library and its building blocks

Each building block is one subpath export. A part marked as internal is the
exception. No export names it. The arrows show who uses whom.

```mermaid
flowchart TB
  subgraph COMPOSITION["Composition"]
    DM["./dmn<br/>DMN coordinator"]
  end

  subgraph SOURCES["Sources"]
    BL["./bpmnlint"]
    DL["./dmnlint"]
    IM["./import"]
    LI["src/lint<br/>(internal)"]
  end

  CORE[". (core)<br/>contract, helpers, service"]

  subgraph DISPLAYS["Displays"]
    PA["./properties-panel"]
    CA["./canvas"]
    FL["./findings-list"]
    HO["./host"]
    SH["src/shared<br/>(internal)"]
  end

  TY["./types"]

  BL --> CORE
  DL --> CORE
  IM --> CORE
  PA --> CORE
  CA --> CORE
  FL --> CORE
  HO --> CORE
  SH --> CORE
  LI --> CORE
  TY -.-> CORE

  BL --> LI
  DL --> LI
  PA --> SH
  CA --> SH
  FL --> SH
  HO --> SH

  DM --> DL
  DM --> IM
  DM --> FL
  DM --> CORE
```

`./dmn` is the one building block that composes others. It connects two sources
and a display for dmn-js. No other building block uses it.

| Building block | Responsibility | Optional peers it talks to | Issue |
|---|---|---|---|
| `.` (core) | The finding contract, pure helpers and the service `bpmPlusDiagnostics`. Stores findings per source. Fires the change and notify events. | none | #5, #6 |
| `./bpmnlint` | Source. Takes over the results of bpmn-js-bpmnlint or lints on its own. | bpmn-js-bpmnlint, bpmnlint | #8 |
| `./dmnlint` | Source. Takes over the results of dmn-js-dmnlint or lints on its own. It binds to the manager of dmn-js. | dmnlint, dmn-js. It detects the plugin dmn-js-dmnlint by its service. | #17, #45 |
| `./dmn` | Composition. The DMN coordinator. Shares one store between the views of dmn-js, binds the import source and the dmnlint source, mounts a findings list and navigates across the views. See [ADR-0007](../adr/0007-dmn-coordinator-on-manager-level.md). | dmn-js | #17, #57 |
| `./import` | Source. Turns import warnings of bpmn-js and dmn-js into findings. | bpmn-js, dmn-js | #9 |
| `./properties-panel` | Display adapter. Resolves entries and sends the merged map to the panel. Implements the modes `owner` and `consumer`. Its stylesheet draws a box and one icon per severity at every message in the panel. See [ADR-0009](../adr/0009-stylesheet-for-the-properties-panel.md). | `@bpmn-io/properties-panel`, bpmn-js-properties-panel, dmn-js-properties-panel | #7, #15, #73, #85 |
| `./canvas` | Display. Markers with a hover list and a counter with a toggle. The counter is off by default. Leaves out the markers of an active lint plugin. | none beyond diagram-js. It detects the lint plugins bpmn-js-bpmnlint and dmn-js-dmnlint by their services. | #11, #12, #72 |
| `./findings-list` | Display. The accessible list of all findings with filters and navigation. It can collapse to its header. It shows the action of an application finding and puts it first within its severity. | properties panel, for `showEntry`. It uses the panel adapter and the toast of `./host`, if they are there. | #13, #62, #64, #76 |
| `./host` | Optional default renderers for banner and toast. Never registered automatically. Both switches are off by default. A host adjusts, replaces or suppresses a notice through the render hook. See [ADR-0008](../adr/0008-own-package-and-host-render-hook.md). | none | #14, #46, #72 |
| `./types` | TypeScript declarations for the contract and the public API. | none | #5 |
| `src/lint` (internal) | What both lint sources need. The conversion of lint reports to findings, the creation of the linter, the lint runner and the texts. It loads the optional peer on demand. | bpmnlint, dmnlint | #49 |
| `src/shared` (internal) | What several displays need and no source needs. The geometry of the severity icons, the texts that name and count severities, the check of an action, the format of a check time, and the entry resolution of the panel. | none | #49, #64 |

## 5.2 Dependency rules

- A source and a display depend on the core. The core depends on nothing but
  diagram-js.
- Sources and displays do not import each other. They meet through the core
  service and its events. A source imports no other source. A display imports
  no other display. Two dependencies exist at runtime only. The findings list
  asks the injector for the panel adapter and uses its `resolveEntryIds`, so
  the configured fallback entry applies. It also looks for the class
  `bpd-toast` of `./host`, so that a toast does not cover the selected element.
  Both are optional.
- Code that both lint sources need lives in `src/lint`. Code that several
  displays need lives in `src/shared`. Both folders depend on the core only.
  Of the sources only the lint sources import `src/lint`. No source imports
  `src/shared` and no display imports `src/lint`. No subpath export names the
  two folders, so they are no public API.
- `./dmn` is the composition block. It is the only one that may depend on
  sources and on a display. It imports `./dmnlint`, `./import`,
  `./findings-list` and the core. It may also use the internal folders. No
  building block imports `./dmn`. So `./dmnlint` stays a source that loads no
  display and no other source
  ([ADR-0007](../adr/0007-dmn-coordinator-on-manager-level.md)).
- No building block imports an optional peer at module load. It asks the
  injector for the service with `injector.get(name, false)` and stays inert when
  the service is missing.
- No building block imports code of an FGDH extension.
- The repository folder `demo/` and the tests may depend on everything.

`test/layering.test.mjs` enforces these rules. It reads the imports of every
file under `src/`. A new edge between two building blocks fails the test. Its
allow-list for single files is empty. The test reads imports. It does not see
the two runtime dependencies. The test also walks the imports of
`./dmnlint` and compares the walk with the files that Node loads. The
[SOLID review](../solid-review.md) explains how the rules came about.

## 5.3 Level 2: the core

The folder is `src/core`.

| Part | File | Responsibility |
|---|---|---|
| Contract | `contract.js` | The typedefs `Finding`, `Scope` and `Severity` ([ADR-0002](../adr/0002-finding-contract.md)). Validation and normalisation. |
| Helpers | `severity.js`, `dedupe.js` | Severity order, mapping of lint categories, counting, de-duplication by `key`. Pure functions without bpmn.io imports. |
| Findings store | `store.js` | Holds the findings of every source. Removes duplicates inside a source, compares old and new findings and calls its listeners in order. It knows no editor. Several services can share one store, see [ADR-0007](../adr/0007-dmn-coordinator-on-manager-level.md). |
| Service `bpmPlusDiagnostics` | `BpmPlusDiagnostics.js` | The diagram-js service around one store. It fires `bpmPlusDiagnostics.changed` for each change and `bpmPlusDiagnostics.notify` for each new application finding. It closes when the editor is destroyed. See [the guide](../diagnostics-service.md). |
| Module | `module.js` | The diagram-js module that registers the service. It works in bpmn-js and in each dmn-js view. |
| Names | `names.js` | The names of the services, events, sources, the overlay type and the editor action ([ADR-0004](../adr/0004-name-scope-and-naming-conventions.md)). |
| Display switches | `displays.js` | Knows the six names and their defaults, checks the option `displays` and returns the state. It is the only place of the defaults. The markers, the properties panel and the findings list are on. The banner, the toast and the counter are off. The core service checks it when the editor starts. The markers, the counter and the panel adapter ask it for their own switch. A host asks `readDisplays`. `withDmnDiagnostics` checks the option of `common` and of every DMN view. See [Display switches](../displays.md). |
| Internal parts | `safe-translate.js`, `lifecycle.js` | `safe-translate.js` wraps the `translate` of a host for every building block. `lifecycle.js` names the events of a destroyed editor. No export names them. |

## 5.4 Level 2: the panel adapter

The folder is `src/properties-panel`. Each part is one file.

| Part | File | Responsibility |
|---|---|---|
| Adapter | `PanelAdapter.js` | Listens to the diagram and to the panel events. It knows the element that the panel shows. It connects the other parts and stops foreign events in the mode `owner`. |
| Entry resolution | `src/shared/entries.js` | Finds the panel entry of a finding. The order is fixed in the spec and implemented in issue #7. The function lives in `src/shared`, because the findings list needs it too. |
| Map builder | `map.js` | Builds the diagnostics map for the selected element. Several findings on one entry collapse to the most severe one. The option `precedence` decides an entry that a foreign sender claims as well. |
| Channel | `channel.js` | Sends the map with `propertiesPanel.setDiagnostics`, or with `propertiesPanel.setErrors` on older panels. It remembers the last map. It skips an unchanged map unless the panel renders anew. |
| Interception | `interception.js` | Takes over foreign set events in the mode `owner` ([ADR-0003](../adr/0003-panel-ownership-and-compatibility-modes.md)). It holds one snapshot per foreign event. In a shared store it touches the snapshots of its own panel only ([ADR-0007](../adr/0007-dmn-coordinator-on-manager-level.md)). |
| Duplicates | `duplicates.js` | Merges a foreign message that its sender reports for several entries of one element into one finding. Gives the panel the message of every entry back. Finds the entry that a row leads to. Issue #84. |
| Stylesheet | `properties-panel.css` | Draws the box and the severity icon at a message that the panel renders. No other part loads it. The host imports it. |
| Echo memory | `echo.js` | Remembers the last maps that the adapter sent. A foreign sender can merge such a map into its own. The memory tells the own messages from the foreign ones. |

The map builder, the channel, the interception, the duplicates and the echo memory know no
editor. They get what they need as arguments. Each one has its own tests.
`adapter.test.js` checks them together. The other files of the folder hold pure
functions for one topic each: the payloads of the panel events, the precedence,
the mirrored hints, the check time and the texts.

## 5.5 Level 2: the DMN coordinator

The folder is `src/dmn`. The parts that the dmnlint source needs too stay in
`src/dmnlint`.

| Part | File | Responsibility |
|---|---|---|
| Coordinator | `src/dmn/DmnDiagnostics.js` | Prepares the options of dmn-js. Binds the sources to the manager. Mounts the findings list. Opens the view of a finding. |
| Navigation | `src/dmn/navigation.js` | Finds the view and the element that show a finding. Pure functions. |
| Model index | `src/dmnlint/model.js` | Finds an element of the DMN model and the element that the DRD draws for it. Pure functions. |
| Listeners | `src/dmnlint/watch.js` | Binds the same listeners to the editor of every view, now and later. |
