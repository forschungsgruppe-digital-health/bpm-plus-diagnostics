# Properties panel adapter

The panel adapter shows findings at the entries of the properties panel. It
covers the sketch numbers 4, 5 and 6 of the
[editor mockup](mockups/editor-mockup.html). The panel renders the messages
itself. The adapter only tells it which message belongs to which entry.

ADR-0003 describes the decision. This page describes the implementation and
the points that ADR-0003 left to issue #7.

## Setup

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#panel' },
  additionalModules: [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    PanelAdapterModule
  ]
});

modeler.get('bpmPlusDiagnostics').set('sample-source', [
  {
    key: 'sample:Task_1:name',
    severity: 'error',
    scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
    message: 'The name is missing.'
  }
]);
```

The module registers the service `bpmPlusDiagnosticsPanelAdapter`. It brings
the core module along. It imports no properties panel package. The panel stays
an optional peer.

## Options

All options live under `config.bpmPlusDiagnostics.propertiesPanel`.

| Option | Values | Default | Meaning |
|---|---|---|---|
| `mode` | `owner`, `consumer` | `owner` | Who sends the panel map. |
| `channel` | `auto`, `diagnostics`, `errors` | `auto` | Which panel event carries the map. |
| `fallbackEntryId` | an entry id or `(finding, element) => entryId` | none | The entry of findings that resolve to no entry. |

An unknown value throws a `TypeError` when the editor starts.

## What the adapter sends

The panel map is keyed by entry id. It holds no element id. The adapter
therefore computes the map for the element that the panel shows.

- One selected element: this element. A label stands for its target.
- No selection: the root element.
- Several selected elements: an empty map.

The adapter computes the map again on `selection.changed`, on `root.set`, on
`import.done` and on every `bpmPlusDiagnostics.changed` event. It sends the map
only if it differs from the map that the panel holds.

The panel subscribes to its events when it renders. It misses every earlier
event. The adapter therefore sends the map again on `propertiesPanel.attach`
and on `propertiesPanel.rendered`.

## Entry resolution

A finding with the scope `entry` or `element` can appear in the panel. The
first step that yields an entry wins.

| Step | Source of the entry |
|---|---|
| 1 | `finding.scope.entryId` |
| 2 | `finding.report.propertiesPanel.entryIds` |
| 3 | `propertiesPanel.getEntryId(element, finding.report.path)` |
| 4 | The option `fallbackEntryId` |
| 5 | No entry. The finding shows in the canvas and in the list only. |

- Step 2 can name several entries. The finding then appears at each of them.
- Step 3 needs bpmn-js-properties-panel 5.63.0 or later. The adapter checks
  whether the method exists. Without it the order continues with step 4.
- The standard BPMN provider of 5.65.4 maps a path that ends in `documentation` only. Step 3 pays
  off with providers that implement `getEntryId`.
- `report` is not part of the finding contract. The contract keeps unknown
  properties, so a lint source can attach the report to its findings. The
  adapter reads `report.path` and `report.propertiesPanel.entryIds` only.
- Findings with the scope `diagram` or `application` have no entry.

`resolveEntryIds(finding, context)` is exported as a pure function. The service
method `resolveEntryIds(finding, element)` adds `getEntryId` and the fallback.

## Severity, action and the rule for several findings

| Finding | Diagnostic |
|---|---|
| `severity` `error`, `warning`, `info` | the same `severity` |
| `message` | `message` |
| `action` | `action` with `label` and `onClick` |

The panel renders one message per entry. **Several findings on one entry
collapse to the most severe one. Among findings of the same severity a foreign
panel message wins. After that the first one in the order of the core service
wins.** That order sorts the sources by name and keeps the order inside a
source. The other findings stay in the core service. They show in the canvas
and in the findings list.

A foreign panel message wins a tie for a reason. Its sender then sees its own
message in the panel. `usePropertiesPanelErrors` withdraws an error only while
the panel still shows it. If a finding of this library covered the error, the
hook would never withdraw it. The stored copy would outlive the error.

## Mode `owner`

The panel events `propertiesPanel.setDiagnostics` and
`propertiesPanel.setErrors` replace the whole map. Several senders overwrite
each other. In the mode `owner` the adapter is the only sender that reaches the
panel.

### Interception, the only exception to K7

K7 forbids global side effects and monkey-patching. The mode `owner` is the
one documented exception.

- The adapter listens to both panel events with the priority 5000. The panel
  listens with the default priority 1000.
- An event without the marker `bpmPlusDiagnostics: true` is a foreign event.
- The adapter stops the propagation of a foreign event. The panel never
  renders the partial foreign map.
- The adapter stores the foreign messages as findings of the source
  `external`. Their scope is `entry` with the element that the panel shows.
- The adapter then sends the merged map as its own event.

The interception uses the public event bus API. It patches no object and no
prototype. No other part of the library changes what other modules observe.

A foreign listener with a priority below 5000 does not see the foreign event.
It sees the merged event of the adapter instead. The hook
`usePropertiesPanelErrors` of bpmn-extension-medical-terminology listens to
`propertiesPanel.setErrors` with the default priority. With the channel `auto`
or `errors` it receives the merged error map with every send.

### Foreign messages

- The adapter keeps one snapshot per foreign event name. A foreign `setErrors`
  event replaces the `setErrors` snapshot only. The same holds for
  `setDiagnostics`.
- An empty foreign map removes the snapshot of its event.
- A `setErrors` value becomes an `error`. A `setDiagnostics` value keeps its
  severity, its message and its action. The adapter sends the original
  diagnostic back unchanged, including `ariaLabel` and `tooltip` of the action.
- A diagnostic without a message gets the label of its action as the message
  of the finding. Without an action it gets a translated placeholder.
- A snapshot belongs to the element that the panel showed when the event
  arrived. It is dropped when the panel shows another element. Senders that
  track the selection send again.
- While several elements are selected, the panel shows no entries. A foreign
  event then passes untouched. The next own event replaces it.

### Echoes

Some senders read the complete map from the panel and send it back with their
own changes. `usePropertiesPanelErrors` does that. The adapter removes the echo
before it stores the rest. An entry is an echo when both conditions hold.

- It equals a diagnostic that the adapter sent under the same entry id since
  the panel shows the element. For `setErrors` the comparison uses the message
  of a sent error.
- The sent diagnostic did not come from the snapshot of this event name.

An entry from the snapshot of the same event is no echo. Its sender repeats it
to keep it and omits it to remove it.

The adapter remembers the sent diagnostics per entry, not only the last map.
The hook keeps the message that it displaced at an entry. It restores that
message when its own error goes away. The finding behind the message can be
gone by then. The memory holds up to eight diagnostics per entry. It is
cleared when the panel shows another element.

### Loop prevention

- Every own event carries `bpmPlusDiagnostics: true` in its payload. The
  adapter ignores marked events. Two copies of the library recognise each
  other, because the marker is a plain string key.
- The adapter does not send a map that equals the map the panel holds.
- Storing the `external` findings fires the change event of the core service.
  A guard keeps this change from starting a second send.
- The core service fires no change event for an identical list.

A unit test runs a sender that echoes every event it sees. The exchange ends
after one round in every channel.

## Mode `consumer`

Another part of the host owns the panel map, for example
`@camunda/linting/modeler`.

- The adapter sends no `propertiesPanel.setDiagnostics` and no
  `propertiesPanel.setErrors` event.
- It registers no listener for these events. It intercepts nothing.
- `getDiagnostics(element?)` returns the map of an element. The owner merges
  it into its own map.
- `resolveEntryIds(finding, element)` stays available.

```js
const adapter = modeler.get('bpmPlusDiagnosticsPanelAdapter');

eventBus.fire('propertiesPanel.setDiagnostics', {
  diagnostics: { ...ownDiagnostics, ...adapter.getDiagnostics() }
});
```

## Panels without `setDiagnostics`

`propertiesPanel.setDiagnostics` exists from `@bpmn-io/properties-panel`
3.56.0 on. The baseline of this library is 3.35.1.

Verified in the source of 3.35.1 (`dist/index.esm.js`):

- The panel subscribes to `propertiesPanel.setErrors` only. The handler is
  `({ errors }) => setErrors(errors)`. Every event replaces the whole map.
- The map holds one text per entry id. An entry reads it with `useError(id)`
  and renders it in `.bio-properties-panel-error`.
- The panel has no listener for `propertiesPanel.setDiagnostics`. Such an
  event has no effect.

Verified in the source of 3.62.0: both events write the same state. A
`setErrors` event becomes a map of errors.

### The channel `auto`

ADR-0003 asks for a capability detection that does not compare version
strings. The event bus has no public way to ask whether the panel listens to
an event. The panel package cannot be imported either, because it is an
optional peer. The adapter therefore needs no detection at all.

- It sends `propertiesPanel.setErrors` first. The map holds the error findings
  only. Each value is the message.
- It sends `propertiesPanel.setDiagnostics` second, with the full map.
- A panel with `setDiagnostics` takes both. It ends with the full map. Both
  events arrive in the same tick.
- A panel without `setDiagnostics` ignores the second event. It shows the
  errors.

On a panel without `setDiagnostics` warnings, hints and actions do not appear
in the panel. They stay in the core service for the canvas, the findings list
and the host channels. Foreign errors survive in the same way as on a newer
panel. A foreign `setDiagnostics` event even gains something. Its errors reach
the old panel through `setErrors`.

The host can override the channel. `diagnostics` sends `setDiagnostics` only.
`errors` sends `setErrors` only.

Browser tests run against both peer sets. The `lowest` set proves the error
path and the survival of foreign errors on 3.35.1.

## Without a properties panel

The adapter looks up the service `propertiesPanel` once. Without it the
adapter registers no listener and sends no event (K4). `isActive()` returns
`false`.

## Known limits

- A sender that echoes a stale map after the selection changed binds the stale
  entries to the new element. They stay until its next event or the next
  selection change. Upstream shows stale entries in the same situation. The
  hook `usePropertiesPanelErrors` does this in the channel `diagnostics`. When
  its entry unmounts, it sends the error map of the previous element back. An
  own error of that element then shows at the new element as a foreign one.
  With the channels `auto` and `errors` the hook sees every merged error map
  and sends nothing stale. A browser test proves that with a copy of the hook.
  Hosts that run such a sender keep the default channel `auto`.
- Two foreign senders on the same event still overwrite each other. This
  matches the upstream behaviour.
- A foreign message counts as an echo if it equals a message that this
  library sent at the same entry since the panel shows the element. This also
  holds after the finding behind that message went away.
- A diagram that shares its store with another diagram also shares the source
  `external`. Issue #17 decides how DMN views handle that.
- The check time `checkedAt` is not shown yet. Issue #15 covers the sketch
  numbers 4 to 7 in detail.

## Tests

| File | Proves |
|---|---|
| `test/unit/properties-panel/entries.test.js` | every step of the entry resolution order |
| `test/unit/properties-panel/diagnostics.test.js` | severity and action mapping, the collapse rule, the legacy error map |
| `test/unit/properties-panel/adapter.test.js` | both modes, the channels, K2, echoes, no event loop, the inert state without a panel |
| `test/browser/panel-adapter.test.js` | rendering in the real panel in both modes, K2 with both foreign events, the legacy path on the `lowest` set, the DRD of dmn-js |
| `test/browser/panel-adapter-echo.test.js` | a copy of the hook `usePropertiesPanelErrors` inside the real panel: its errors survive, no echo of own findings, no event loop, no stale message when the hook and a finding share an entry |
