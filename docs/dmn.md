# DMN: coordinator and dmnlint source

This page describes the findings layer in dmn-js. It covers issue #17. Issue
#45 added the adoption of the editor plugin dmn-js-dmnlint. Issue #57 gave the
coordinator the subpath `./dmn`.

| Subpath | Content | Use it for |
|---|---|---|
| `./dmn` | The coordinator. It shares one store between the views, binds the sources, mounts a findings list and navigates across the views. | A complete DMN host. |
| `./dmnlint` | The dmnlint source alone. It loads no display, no import source and no coordinator. | A host that wants the lint results only. |

- The DRD shows markers at the elements with findings (sketch number 2).
- Findings survive a view switch.
- dmnlint results become findings of the source `dmnlint`. They come from the
  linter of the host or from the editor plugin dmn-js-dmnlint.
- The findings list opens the view of a finding (sketch number 8).
- The properties panel of the DRD shows the findings (sketch numbers 4 to 7).

Decision tables and expressions get the list and the panel only. Nothing is
highlighted in a table cell. That is not part of v0.1.

[ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md) records the decisions.

## Why dmn-js needs a coordinator

dmn-js is a manager. It creates one editor per view type, on demand. The view
types are `drd`, `decisionTable`, `literalExpression` and `boxedExpression`.

- Each editor has its own injector and its own event bus. So each editor has
  its own service `bpmPlusDiagnostics`.
- `import.done` fires on the manager. No view sees it.
- The DRD is cleared when another view opens. Its overlays are lost.
- Only the DRD knows the decisions as diagram elements. No editor knows the
  rules of a decision table while another view is open.

Two functions of `./dmn` bridge this. `withDmnDiagnostics` prepares the
options of dmn-js. `createDmnDiagnostics` binds to the manager.

`./dmn` composes the [import source](import-source.md), the
[dmnlint source](#dmnlint-source) and the [findings list](findings-list.md). It
loads them itself. dmnlint stays optional and is loaded on demand.

## Setup

```js
import DmnModeler from 'dmn-js/lib/Modeler';
import { Linter } from 'dmnlint';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';
import { createDmnDiagnostics, withDmnDiagnostics }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmn';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel/properties-panel.css';

const store = createDiagnosticsStore();

// Step 1: the options of dmn-js.
const dmnModeler = new DmnModeler(withDmnDiagnostics({
  container: '#canvas',
  drd: {
    additionalModules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
    propertiesPanel: { parent: '#panel' },
    bpmPlusDiagnostics: { propertiesPanel: { fallbackEntryId: 'name' } }
  }
}, {
  store,
  modules: { drd: [ CanvasModule, PanelAdapterModule ] }
}));

// Step 2: the manager.
const diagnostics = createDmnDiagnostics(dmnModeler, {
  store,
  dmnlint: { Linter, config, resolver }
});

diagnostics.mountFindingsList(document.querySelector('#findings'));

await dmnModeler.importXML(xml);
```

The two steps exist because dmn-js reads the view options when it creates an
editor. Modules cannot be added to an editor later. The library does not write
to the private options of the manager (K7).

### `withDmnDiagnostics(config, options)`

It returns a copy of the dmn-js options. The options of the host are not
changed.

| Option | Meaning |
|---|---|
| `store` | Required. The store that all views share. |
| `modules` | Further modules of this library. A list goes to every view type. An object names them per view type, for example `{ drd: [ CanvasModule ] }`. |

For each of the four view types it does three things.

- It appends the core module and the findings list module to
  `additionalModules`. A module that is listed already is not added twice.
- It appends the modules of the option `modules`.
- It sets `bpmPlusDiagnostics.store`. The other options under
  `bpmPlusDiagnostics` stay. dmn-js merges `common` and the view options on the
  first level only. The function therefore copies `common.bpmPlusDiagnostics`
  into each view.

It throws if a view already names another store. It also throws for a wrong name
or value under `bpmPlusDiagnostics.displays`, in `common` and in every view. The
defaults are the same as in bpmn-js: markers, properties panel and findings list. See
[Display switches](displays.md#dmn-host).

A host that does not want the helper configures the same by hand. Every view
type needs the core module in `additionalModules` and the same store in
`bpmPlusDiagnostics.store`. The DRD also needs the findings list module. The
coordinator uses its `navigate`.

Which module belongs to which view:

| Module | DRD | Decision table, expressions |
|---|---|---|
| core (`.`) | yes | yes |
| `./findings-list` | yes | harmless. A list of the coordinator needs it in the DRD only. |
| `./canvas` | yes | loads and draws nothing. These views have no overlays. |
| `./properties-panel` | yes, next to dmn-js-properties-panel | loads and stays inert. These views have no panel. |

### `createDmnDiagnostics(dmnModeler, options)`

| Option | Meaning |
|---|---|
| `store` | Required. The same store as in step 1. |
| `dmnlint` | The options of the dmnlint source, see below. Without them the source adopts the results of dmn-js-dmnlint, if a view runs the plugin. Otherwise it is idle. `false` turns the source off. |
| `import` | Options of the [import source](import-source.md): `onSummary`, `translate`. `false` turns the source off. |
| `findingsList` | The defaults of `mountFindingsList` for `collapsible` and `collapsed`. See [below](#findings-list-across-the-views). |
| `translate` | Translates the texts of both sources. The default is the `translate` service of the active view. |

| Member | Meaning |
|---|---|
| `store` | The shared store. |
| `importSource` | The binding of `bindDmnImport`. `null` if turned off. |
| `dmnlint` | The binding of `bindDmnlint`. `null` if turned off. |
| `getTarget(finding)` | The view and the element that show a finding. `null` if no view does. |
| `canNavigate(finding)` | Whether `navigate` can do something. |
| `navigate(finding)` | Opens the view. Returns a promise of the result. It never rejects. |
| `describeElement(elementId)` | The name of an element in the DMN model. |
| `getCurrentElementId()` | The selected element of the DRD or the decision of another view. |
| `mountFindingsList(container, options)` | A findings list for all views. |
| `getLists()` | The mounted lists. |
| `destroy()` | Removes the listeners and the lists. The findings stay. |
| `isDestroyed()` | Whether `destroy` ran. |

The manager of dmn-js has no destroy event. The coordinator listens to
`diagram.destroy` and `viewer.destroy` of the editors. dmn-js destroys its
editors together. The coordinator destroys itself then.

The store belongs to the host. `destroy` leaves it as it is. The host clears it
with `store.clearAll()`.

### Further exports of `./dmn`

| Export | Meaning |
|---|---|
| `DmnDiagnostics` | The class behind `createDmnDiagnostics`. |
| `findNavigationTarget(finding, index, views)` | The view and the element that show a finding. `diagnostics.getTarget` calls it. `indexDmnElements` of `./dmnlint` creates the index. |
| `sameView(a, b)` | Whether two views show the same element in the same editor. |
| `DMN_VIEW_TYPES`, `DRD_VIEW_TYPE` | The view types of dmn-js. `./dmnlint` exports the same constants. |

The view types are defined in `./dmnlint`. A host that binds the lint source
without the coordinator gives the shared store to each view by hand. It needs
the list for that. `./dmnlint` cannot take it from `./dmn`, because a source
never imports the coordinator.

## dmnlint source

dmnlint checks the whole DMN model. The source therefore binds to the manager
and not to one view.

```js
import { bindDmnlint } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmnlint';

const binding = bindDmnlint(dmnModeler, { store, Linter, config, resolver });
```

`createDmnDiagnostics` of `./dmn` calls it with the option `dmnlint`. A host
uses `bindDmnlint` directly if it needs the lint source only. `./dmnlint` then
loads the core and the lint code and nothing else.

| Option | Meaning |
|---|---|
| `mode` | `auto`, `adopt` or `standalone`. The default is `auto`. See [Modes](#modes). |
| `linter` | A ready linter. The source uses it for every run and cannot reset its rules. See [One linter per run](bpmnlint-source.md#one-linter-per-run). |
| `Linter` | The `Linter` class of dmnlint. Every run creates one with `config` and `resolver`. |
| `config`, `resolver` | A dmnlint configuration and its resolver, for example a packed config. |
| `debounce` | The delay between a change and the lint run in milliseconds. The default is 300. |
| `store` | The shared store. Without it the findings go to the service of the active view. |
| `translate` | Translates the messages of the rules. |

- The order is `linter`, then `Linter`, then the optional peer `dmnlint`. The
  peer is loaded with a dynamic import, and only in the last case.
- The points below describe the mode `standalone`.
- The source lints after every successful import.
- It lints again after a change in any view. It listens to
  `commandStack.changed` and `elements.changed` of every editor. Changes within
  the delay cause one run.
- A new import drops the findings of the import before.
- A linter that fails becomes one finding with the key `dmnlint:failed` and
  the scope `diagram`.
- The source ships no rules. It has no user-facing text of its own. It uses the
  three templates of the [bpmnlint source](bpmnlint-source.md).

| Method of the binding | Returns |
|---|---|
| `lint()` | A promise of the findings. It lints now. It rejects if the linter fails. |
| `getFindings()` | The findings of the last run. |
| `getMode()` | `adopt` or `standalone`, the mode in use. `null` while the source is idle. |
| `unbind()` | Nothing. It removes the listeners. The findings stay. |

In the mode `adopt` the method `lint()` starts no run. It resolves with the
findings that the plugin reported last.

The name `bpmPlusDiagnosticsDmnlintSource` stays reserved in
[ADR-0004](adr/0004-name-scope-and-naming-conventions.md). No view registers a
service with that name. The source is no service of a view.

### Modes

The option `mode` selects where the results come from. It mirrors the modes of
the [bpmnlint source](bpmnlint-source.md).

| Mode | Results come from | The source lints itself |
|---|---|---|
| `auto` (default) | dmn-js-dmnlint, as soon as a view runs it. Until then the linter of the host. | only until the plugin shows up |
| `adopt` | every `linting.completed` event of a view | never |
| `standalone` | the linter of the host | always. The plugin is ignored. |

- `auto` finds the plugin by its behaviour: a service `linting` with a
  `lint` method in a view. The library never imports the plugin. It is no
  dependency and no peer.
- dmn-js creates the DRD when it opens it. So `auto` learns about the plugin
  with the first import, not when it is bound. `getMode()` tells the state.
- `auto` changes to `adopt` once and stays there. The findings of the own
  linter are dropped at that moment. The model is never linted twice.
- `auto` without a linter and without the plugin is idle. It writes nothing.
  `getMode()` returns `null`.
- `standalone` needs a linter. Without one it throws a `TypeError`.
- `adopt` needs no linter. It ignores the linter options.
- An unknown mode throws a `TypeError`. So do linter options that describe
  half a linter, for example `config` without `resolver`.

### Next to dmn-js-dmnlint

dmn-js-dmnlint is the editor plugin of bpmn.io for dmnlint. Its module
`DrdLinting` belongs to the DRD. These facts were read in the source of
version 0.2.0. [upstream-verification.md](upstream-verification.md) lists them.

- The service `linting` holds the dmnlint configuration and lints.
- The service `drdLinting` draws the overlays. It has `isActive()` and
  `toggle()`.
- The plugin starts switched off. It lints only while it is switched on and
  the DRD is open.
- It fires `linting.completed` with `{ issues }` on the event bus of the DRD.
- Switched off, it drops its issues and fires no result.

What the source does with that:

- It turns the issues of `linting.completed` into findings of the source
  `dmnlint`. The keys, the severities and the scopes are the ones of the own
  linter. `reportsFromDmnLintingIssues` reads the payload.
- The plugin files a failed rule under the root element. The source removes
  that id. The finding has the scope `diagram`, as with the own linter.
- A result that arrives after the next import started is dropped. It
  describes a model that is gone.
- When the plugin is switched off, the findings are dropped. Findings that
  stay would be stale after the next change.
- The findings stay while another view is open. dmn-js clears the DRD then
  and the plugin drops its issues. The DRD imports the model again when it
  opens. The plugin lints then and the findings are replaced.
- The canvas markers skip the source `dmnlint` while the plugin shows its
  overlays (K3). See [canvas markers](canvas-markers.md). The findings list
  and the panel show the findings.

Limits of the adoption:

- No results exist before the user switches the plugin on. A host can call
  `drdLinting.toggle(true)` after the import.
- A change in a decision table or in an expression is not linted until the
  DRD opens again. The findings can be stale in between.
- A host that wants lint results in every view at any time selects the mode
  `standalone` and passes its linter. The plugin and the library then both
  lint. The markers still skip the source `dmnlint` while the plugin is on.
- dmn-js-dmnlint 0.2.0 needs diagram-js 15.28.1 or later and dmnlint 2. It
  does not run in the `lowest` peer set. The tests of this library run
  against a test double of the plugin on both sets. See
  [testing.md](testing.md#dmn-js-dmnlint).
- dmn-js-dmnlint 0.1.1 needs diagram-js 5. It is no supported partner.

### Findings

| Report | Severity | Scope | Key |
|---|---|---|---|
| category `error` | `error` | see below | `<rule>:<reported id>:<message>` |
| category `warn` | `warning` | see below | the same |
| category `info` | `info` | see below | the same |
| category `rule-error` | `error` | `diagram` | `<rule>::<message>` |

A finding carries its report in `finding.report`, like a finding of bpmnlint
([ADR-0005](adr/0005-lint-report-on-findings.md)).

### Which element a finding names

A scope holds one element id. The DRD is the only view with markers and with a
panel. So `scope.elementId` is the element that the DRD draws.
`finding.report.id` keeps the element that the rule reported.

| Reported element | `scope.elementId` |
|---|---|
| A decision, an input data, a knowledge source, a business knowledge model | the element itself |
| A requirement, a text annotation, an association | the element itself |
| A part of a decision: a rule, an input, an output, an entry, an expression | the decision |
| The definitions and everything else | the definitions |
| No element | none. The scope is `diagram`. |

- A marker of a decision therefore counts the findings of its table too.
- The definitions are the root of the DRD. A root has no marker. The panel
  shows its findings when nothing is selected.

### dmnlint versions

| Version | Works | Remark |
|---|---|---|
| 2.0.0 | yes | Built on `@bpmn-io/lint-core`. Categories `error`, `warn`, `info`, `rule-error`. Needs Node 24 for its own tooling. |
| 1.0.0 | by the report shape | Same linter code as 0.2.0. Not part of the test matrix. |
| 0.2.0 | yes | The one-year baseline. The `lowest` peer set tests it. |

dmnlint 0.2.0 and 1.0.0 differ from 2.0.0 in three points.

- `reporter.report` takes two arguments. A report has no `path` and no
  `propertiesPanel.entryIds`.
- A rule that throws becomes a report with the category `error` and the
  message `Rule error: …`. It has no element. The finding has the scope
  `diagram` and that message. dmnlint 2.0.0 reports `rule-error`. The finding
  then says which rule failed and keeps the error text as `detail`.
- The category map knows `warn` and `error`. A rule that is configured as
  `info` still yields the category `info`, because the linter passes unknown
  category names through.

The editor plugin dmn-js-dmnlint brings its own linter. See
[Next to dmn-js-dmnlint](#next-to-dmn-js-dmnlint).

## Markers in the DRD

The module `./canvas` draws the markers. Nothing is specific to DMN.

- The option `markers.corner` works in the DRD too. dmn-js puts the button that opens
  a decision on the top left corner. See
  [the corner of the marker](canvas-markers.md#which-corner-is-free).
- dmn-js clears the DRD when another view opens. The overlays are lost.
- The DRD imports the model again when it opens. It fires `import.done` on its
  own event bus. The markers are drawn again from the shared store then.
- A finding that arrives while another view is open shows as soon as the DRD
  opens.

## Findings list across the views

A list that a view mounts belongs to that view. It reads the element registry
of that view. `diagnostics.mountFindingsList(container)` mounts a list that
belongs to no view.

- It reads the shared store. It stays when the view changes.
- The element column shows the name from the DMN model.
- A row is a button if a view shows the finding.
- In the DRD the row of the selected element is marked. In another view the
  rows of the decision of that view are marked.

`mountFindingsList` takes the options `filter`, `onActivate`, `describeSource`,
`formatTime`, `collapsible`, `collapsed`, `onToggle` and `translate`. They match
the options of [the findings list](findings-list.md). `onActivate` runs after
the navigation with the result.

The list can [collapse to its header](findings-list.md#collapsing).

```js
const diagnostics = createDmnDiagnostics(dmnModeler, {
  store,
  findingsList: { collapsible: true, collapsed: true }
});

diagnostics.mountFindingsList(document.querySelector('#findings'), {
  onToggle({ collapsed }) {
    // The host changes its layout.
  }
});
```

- The order is the option of `mountFindingsList`, then the option `findingsList`
  of the coordinator, then the default.
- The state survives a change of the view, because the list belongs to no view.
- The coordinator calls `canvas.resized()` of the DRD after `onToggle`. The
  other views have no canvas. The DRD reads its size again when it opens.
- A list that a view mounts itself reads the configuration of that view, such as
  `drd.bpmPlusDiagnostics.findingsList`. It has a state of its own.

### Navigation

`navigate(finding)` looks at `finding.report.id`, if a lint rule reported an
element. Otherwise it looks at the element of the scope.

| The element is | View | Then |
|---|---|---|
| drawn by the DRD | the DRD | The element is scrolled into view and selected. Its entry opens in the panel. |
| a part of a decision | the view of that decision: decision table or expression | Nothing is selected or highlighted. |
| a part of a DRG element without a view of its own | the DRD | The DRG element is selected. |
| the definitions, or the scope is `diagram` | the DRD | The selection is cleared. The panel shows the definitions. |
| unknown, or the scope is `application` | none | The row is plain text. |

- The view is opened with `dmnModeler.open(view)` before anything is selected.
  A view that is open already is not opened again.
- In the DRD the findings list service of that view does the rest. See
  [findings list](findings-list.md).
- The result is `{ finding, view, opened, element, selected, scrolled, entryId }`.
  If dmn-js could not open the view, `error` holds the reason.

## Properties panel

dmn-js-properties-panel belongs to the DRD. The panel adapter works there as
in bpmn-js. See [properties panel adapter](properties-panel-adapter.md).

- No version of dmn-js-properties-panel has `getEntryId`. Step 3 of the entry
  resolution is skipped. The adapter detects that at runtime.
- A lint finding names no entry. The option `fallbackEntryId` gives it one.
  `name` exists for every DRG element. A function can decide per finding.
- A finding with the scope `entry` names its entry itself. The entries of
  dmn-js-properties-panel include `id`, `name`, `documentation`, `description`,
  `question`, `allowedAnswers`, `typeRef`, `versionTag` and
  `historyTimeToLive`.
- A panel without `propertiesPanel.setDiagnostics` gets the errors through
  `propertiesPanel.setErrors`. Warnings and infos then show in the canvas and
  in the list only. `@bpmn-io/properties-panel` 3.35.1 of the `lowest` set is
  such a panel.
- The panel detaches when another view opens. The adapter sends the map again
  when the DRD comes back.

### Foreign panel messages in a shared store

Diagrams that share a store also share the source `external`. Each panel
adapter marks the snapshots that it took from its panel.

- An adapter replaces and drops its own snapshots only.
- An adapter shows its own snapshots only.
- With a shared store the key holds the owner:
  `external:<owner>:<event>:<element>:<entry>`. Two views can show an element
  with the same id. A message at several entries has the key of one of them.
- An adapter withdraws its snapshots on `diagram.clear` and on
  `diagram.destroy`. So a foreign message of the DRD panel leaves when another
  view opens.
- A diagram with a store of its own keeps the plain keys.

## Destroyed editors

A shared store outlives its editors. The service of a destroyed editor changes
nothing. `set`, `clear` and `clearAll` return `false`. `isDestroyed()` tells
the state. Reading still works. See
[diagnostics service](diagnostics-service.md).

## Compatibility

| Peer | `lowest` set | `latest` set |
|---|---|---|
| dmn-js | 17.5.0 | 18.2.0 |
| dmn-js-properties-panel | 3.9.0 | 3.13.1 |
| `@bpmn-io/properties-panel` | 3.35.1 | 3.62.0 |
| dmnlint | 0.2.0 | 2.0.0 |

The coordinator uses this part of the manager: `on`, `off`, `getViews`,
`getActiveView`, `getActiveViewer`, `getDefinitions`, `open`, and the events
`import.parse.start`, `import.done`, `views.changed` and `viewer.created`. Both
dmn-js versions have all of it. Nothing is detected by a version number.

## Limits

- Nothing is highlighted in a decision table or in an expression.
- A view type of a custom view provider gets no modules from
  `withDmnDiagnostics`. The host configures it by hand.
- An editor that was created before `createDmnDiagnostics` ran is found when it
  becomes the active view. Call `createDmnDiagnostics` before the first import.
- Each editor has its own `translate` service. A host registers the same
  translation in every view.
- The list of the coordinator shows the action of an application finding only,
  like every findings list. See
  [findings-list.md](findings-list.md#action-of-an-application-finding).

## Accessibility

The coordinator adds no control of its own.

- The markers of the DRD are the buttons of [canvas markers](canvas-markers.md).
- The list is the table of [findings list](findings-list.md), with the same
  keyboard handling and the same status region.
- A view switch moves no focus by itself. The focus moves only if the panel
  opens an entry after the user activated a row. A browser test activates the
  rows by keyboard.
- No colour is new. The contrast checks of the stylesheets stay valid.

## Tests

| File | Proves |
|---|---|
| `test/unit/dmnlint/model.test.js` | the index of the model, the shown element |
| `test/unit/dmnlint/source.test.js` | lint after import and change, debounce, failure, translate, unbind, destroy |
| `test/unit/dmn/coordinator.test.js` | the dmn-js options, the sources, navigation, the list, destroy |
| `test/unit/dmn/navigation.test.js` | the navigation target, the comparison of two views |
| `test/unit/dmnlint/adopt.test.js` | the modes, the adoption next to a test double of dmn-js-dmnlint, stale results, the same findings as the own linter |
| `test/browser/dmn-lint-plugin.test.js` | the adoption in the real DRD with the real panel: findings, no second marker (K3), the plugin switched off, a view switch. Against the test double, and against the real plugin if it is installed. |
| `test/unit/properties-panel/adapter.test.js` | two adapters on a shared store |
| `test/unit/core/service.test.js` | no write through a destroyed service |
| `test/browser/dmn.test.js` | DRD markers, findings after a view switch, dmnlint findings, list navigation across views, the panel without `getEntryId` and without `setDiagnostics` |
| `test/dmnlint-optional-peer.test.mjs` | `./dmn` and `./dmnlint` load without dmnlint. No source file reads a private field of dmn-js. |
| `test/exports.test.mjs` | the exact names that `./dmn` and `./dmnlint` export |
| `test/layering.test.mjs` | `./dmnlint` reaches no display, no import source and no coordinator |
| `test/types/dmn/dmn.ts`, `test/types/dmnlint/dmnlint.ts` | the declarations of `./dmn` and of `./dmnlint` |

The browser tests run on both peer sets. See [testing.md](testing.md).
