# Diagnostics service

The core service collects findings per source and announces changes. It renders
nothing. Sources write to it. Displays read from it.

[ADR-0002](adr/0002-finding-contract.md) describes the service.
[ADR-0004](adr/0004-name-scope-and-naming-conventions.md) fixes its names.
The finding contract is described in [finding-contract.md](finding-contract.md).

## Setup

The default export of the package is a diagram-js module. It registers the
service `bpmPlusDiagnostics`.

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import BpmPlusDiagnosticsModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ BpmPlusDiagnosticsModule ]
});

const diagnostics = modeler.get('bpmPlusDiagnostics');
```

The module needs diagram-js only. It works in bpmn-js and in every dmn-js view.
It needs no properties panel and no linter.

## Reporting findings

```js
diagnostics.set('sample-source', [
  {
    key: 'network:tx.example.org',
    severity: 'warning',
    scope: { type: 'application' },
    message: 'The sample server is not reachable.'
  }
]);

diagnostics.clear('sample-source');
```

`set(source, findings)` replaces the findings of this source. It never changes
the findings of another source. A source reports its complete list with every
call.

- A finding may omit `source`. The service fills it in. A different `source`
  is rejected.
- Every finding is validated and frozen. One invalid finding rejects the whole
  call with an `InvalidFindingError`. The findings stay as they were.
- A key occurs once inside a source. Duplicates are merged with the rules of
  `preferFinding`.
- An empty list removes the source. `clear(source)` does the same.
- `set` and `clear` return `true` if the findings changed.

`set`, `clear` and `clearAll` pass on the error of a listener. The findings are
changed then. Do not report them again. On the event bus of this diagram the
listeners behind the failing one do not run, and `bpmPlusDiagnostics.notify`
does not fire for this change. Catch errors inside your listener.

## Reading findings

| Method | Returns |
|---|---|
| `getAll()` | All findings, de-duplicated by key |
| `getByElement(elementId)` | The findings with the scope `element` or `entry` of this element, de-duplicated |
| `getBySource(source)` | The findings of one source as reported, not de-duplicated against other sources |
| `getSources()` | The names of the sources that hold findings, ordered by name |
| `getCounts()` | `{ error, warning, info }` for the de-duplicated findings |
| `getStore()` | The store behind the service |

Every method returns a new list. The findings in it are frozen.

### Order

The order of `getAll()` is stable.

1. Sources are ordered by name in code unit order.
2. Inside a source the findings keep the order of the report.
3. A key that several sources report takes the place of its first occurrence.
   `preferFinding` picks the finding that is shown.

The order does not depend on the order in which the sources reported.

## Events

Both events fire on the event bus of the diagram.

| Event | Fires | Payload |
|---|---|---|
| `bpmPlusDiagnostics.changed` | Once per effective change | `{ sources, findings, added, removed }` |
| `bpmPlusDiagnostics.notify` | Once per new key of a finding with the scope `application` | `{ finding }` |

```js
import { CHANGED_EVENT, NOTIFY_EVENT } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

eventBus.on(CHANGED_EVENT, ({ findings, added, removed }) => {
  render(findings);
});

eventBus.on(NOTIFY_EVENT, ({ finding }) => {
  showBanner(finding);
});
```

A diagram-js listener that returns a value stops the event. Write the listener
with a block body, as above.

### The change event

- `findings` holds all findings after the change, like `getAll()`.
- `added` and `removed` hold the difference per source. They are not
  de-duplicated against other sources.
- A finding that changed under its key appears in `removed` with its old
  content and in `added` with its new content.
- A changed order alone is an effective change. `added` and `removed` are empty
  then.
- `sources` names the sources whose findings changed.
- A listener may report findings. The event for that change fires after the
  running event reached all listeners. Every listener sees the changes in
  order. `event.findings` is the state of its change. `getAll()` is the latest
  state.

Setting an identical list fires no event. Two lists are identical if they hold
the same findings in the same order. Findings are compared by content. Plain
objects and arrays are compared in depth. Everything else is compared by
identity. This covers the handler of an action. A producer that creates a new
`onClick` function for every report causes a change event for every report.
Keep the handler in a constant to avoid this.

### The notify event

The event fires for an added `application` finding whose key no source held
before the change. It fires after the change event.

- It does not fire if the same key is reported again.
- It does not fire if the finding changes under its key, for example its
  severity.
- It does not fire while another source still holds the key.
- It fires again after the key was gone from all sources.

## Lifecycle

- The findings are cleared on `diagram.destroy`. No event fires for this.
- The service of a destroyed diagram changes nothing. `set`, `clear` and
  `clearAll` return `false` then. `isDestroyed()` tells the state. Reading
  still works.
- The literal expression and the boxed expression view of dmn-js fire
  `viewer.destroy` instead. The service treats it like `diagram.destroy`.
- The service closes after the listeners of these two events with the default
  priority. A producer or a display can still withdraw findings in its own
  destroy listener. The service listens with the priority 250. diagram-js uses
  1000 by default. Every later write is ignored.
- A listener that returns a value or throws ends an event of diagram-js. The
  listeners behind it do not run. The service still closes. It does so in a
  microtask right after the event.
- The service does not react to an import or to `diagram.clear`. Each source
  decides what an import means for its findings.

## Sharing findings between diagrams

dmn-js runs one diagram per view. Each view gets its own service. A shared store
lets all views work on the same findings.

```js
import BpmPlusDiagnosticsModule, { createDiagnosticsStore }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

const store = createDiagnosticsStore();

const view = {
  additionalModules: [ BpmPlusDiagnosticsModule ],
  bpmPlusDiagnostics: { store }
};

const modeler = new DmnModeler({
  container: '#canvas',
  drd: view,
  decisionTable: view,
  literalExpression: view
});
```

- The option is `config.bpmPlusDiagnostics.store`.
- Every diagram that uses the store fires both events on its own event bus.
- A shared store outlives a diagram. Destroying a diagram only detaches it
  from the store. The host clears the store with `store.clearAll()`.
- A destroyed diagram cannot write to the shared store any more. A late
  producer that still holds its service changes nothing.
- `withDmnDiagnostics` of `./dmn` writes this configuration for every view
  type of dmn-js. See [dmn.md](dmn.md).
- The store has the same methods as the service, plus `subscribe(listener)`.
  It knows no editor and can be used without one.

## Display switches

The service reads `config.bpmPlusDiagnostics.displays` once, when the editor
starts. It shows nothing itself. It only checks the names and the values. So a
wrong name is reported in every editor that has a module of this library.

`readDisplays(config)` returns the switches to the host. By default the markers, the
properties panel and the findings list are on. The banner, the toast and the counter
are off. See [Display switches](displays.md).

## Names

All public names live in `src/core/names.js`. The `.` export re-exports them.

| Constant | Value |
|---|---|
| `SERVICE_NAME` | `bpmPlusDiagnostics` |
| `CONFIG_KEY` | `bpmPlusDiagnostics` |
| `CHANGED_EVENT` | `bpmPlusDiagnostics.changed` |
| `NOTIFY_EVENT` | `bpmPlusDiagnostics.notify` |
| `IMPORT_SUMMARY_EVENT` | `bpmPlusDiagnostics.importSummary`. `./import` fires it. |
| `MARKERS_TOGGLED_EVENT` | `bpmPlusDiagnostics.markers.toggled`. `./canvas` fires it. |
| `EVENTS` | All four event names |
| `SOURCES` | `bpmnlint`, `dmnlint`, `import`, `external` |
| `SERVICES` | The service names that ADR-0004 reserves |
| `CSS_PREFIX` | `bpd-` |
| `MARKER_OVERLAY_TYPE` | `bpd-marker` |
| `TOGGLE_MARKERS_ACTION` | `toggleBpmPlusDiagnosticsMarkers` |
| `PANEL_EVENT_MARKER` | `bpmPlusDiagnostics` |

## No side effects

Loading the module changes nothing outside the diagram. It adds no DOM node, no
stylesheet and no global. It patches no upstream service. It listens to
`diagram.destroy` and `viewer.destroy` and to nothing else.
