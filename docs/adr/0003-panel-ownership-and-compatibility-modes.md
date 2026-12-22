# ADR-0003: Panel ownership and the compatibility modes `owner` and `consumer`

- **Status:** accepted
- **Date:** 2026-12-22, proposed 2026-12-21
- **Deciders:** the maintainer

## Context

The properties panel shows messages at its entries. A sender fires an event on
the event bus. The panel knows two such events.

| Event | Payload | Exists in |
|---|---|---|
| `propertiesPanel.setErrors` | `{ errors: { [entryId]: string } }` | all supported versions of `@bpmn-io/properties-panel`. Deprecated since 3.56.0. |
| `propertiesPanel.setDiagnostics` | `{ diagnostics: { [entryId]: Diagnostic \| Diagnostic[] } }` | 3.56.0 and later |

Facts verified in the source of `@bpmn-io/properties-panel`:

- From 3.56.0 on both events write the same state. Each event replaces the
  whole map. A `setErrors` event erases what a `setDiagnostics` event set, and
  the reverse.
- In 3.35.1 only `setErrors` exists. It replaces the whole error map as well.
  The map holds one string per entry. It cannot carry a warning, a hint or an
  action.
- The panel subscribes without a priority. That is the diagram-js default
  priority 1000.
- The map is keyed by entry id only. It holds no element id. A sender must
  recompute the map for the selected element.
- The panel renders only the most severe diagnostic of an entry.
- On the diagram-js event bus a listener with a higher priority runs first. It
  can stop the propagation of an event.

Several senders therefore overwrite each other. Known senders next to this
library:

| Sender | Event | When |
|---|---|---|
| `bpmn-extension-medical-terminology` (`usePropertiesPanelErrors`) | `propertiesPanel.setErrors` with the complete error map it read from the panel | when its own errors change and when its entry unmounts |
| `@camunda/linting/modeler` | `propertiesPanel.setDiagnostics` with a full map for the selected element | on every `selection.changed`, also with an empty map |
| Any host code | either event | at any time |

The compatibility rule K2 says that diagnostics of other senders are never
lost. The rule K7 forbids global side effects and monkey-patching. The
maintainer requires support for panel versions that are one year old. The
baseline is `@bpmn-io/properties-panel` 3.35.1, which has no `setDiagnostics`.

This ADR covers the sketch numbers 4 to 7 of the
[editor mockup](../mockups/editor-mockup.html) and section 4 of the project
specification.

## Decision

We will give the panel map exactly one sender per editor. The panel adapter of
`./properties-panel` has two modes. The host selects the mode in the
configuration. The default is `owner`.

### 1. Mode `owner`

- The adapter is the only sender that reaches the panel.
- It recomputes the map on `selection.changed` and on every change event of the
  core service.
- The map holds the findings with scope `entry` for the selected element, plus
  the findings that the entry resolution maps to an entry.
- Several findings on one entry collapse to the most severe one. This matches
  what the panel renders. Section 7 decides an entry that a foreign sender
  claims as well.

### 2. Handling of foreign events in the mode `owner`

A foreign event is a `propertiesPanel.setErrors` or
`propertiesPanel.setDiagnostics` event that does not carry the marker of this
library.

1. The adapter listens to both events with a priority above the default
   priority 1000. It runs before the panel.
2. For a foreign event the adapter reads the payload. An entry of `setErrors`
   becomes a finding with severity `error`. An entry of `setDiagnostics` keeps
   its severity, its message and its action.
3. The adapter removes the echo. Some senders send back the complete map that
   they read from the panel. An entry is an echo when both conditions hold.
   - It equals what the adapter sent last under the same entry id. For
     `setErrors` the comparison uses the message of the sent error.
   - The sent entry did not come from the snapshot of this event name.

   An entry that came from the snapshot of the same event name is not an echo.
   Its sender repeats it to keep it and omits it to remove it. Without this
   exception a sender that reports a second error would lose its first one.
4. The adapter stores the rest in the core service under the reserved source
   `external`. The scope is `entry` with the element that the panel shows at
   that moment. The adapter keeps one snapshot per foreign event name. A foreign
   `setErrors` event replaces only the `setErrors` snapshot. A foreign
   `setDiagnostics` event replaces only the `setDiagnostics` snapshot.

   Added with issue #84: a sender can report the same severity and the same text for
   several entries of the element. The adapter stores one finding for them. The panel
   still gets the message at every entry.
5. The adapter stops the propagation of the foreign event. The panel never
   renders the partial foreign map.
6. The adapter sends the merged map as its own event.

A foreign event with an empty map clears the snapshot of its event name. A map
that holds only echoes does the same. This is how a foreign sender removes its
messages.

The interception is the only exception to K7. It uses the public event bus API.
It patches no object and no prototype.

### 3. Loop prevention

- Every event that the adapter sends carries the property
  `bpmPlusDiagnostics: true` in its payload. The adapter ignores events with
  this marker. It does not read them, does not store them and does not stop
  them.
- The marker is a plain property with a string key. It is not a `Symbol`. Two
  copies of the library in one bundle therefore recognise each other's events.
- The adapter sends at most one event per recomputation. Storing the `external`
  findings fires the change event of the core service. A re-entrancy guard
  makes sure that this change does not start a second send inside the running
  one.
- The core service fires no change event when a source sets an identical list.
  An echo of the own map therefore ends after one round.
- The adapter does not send when the new map equals the map it sent last.
- A test in issue #7 proves that no event loop occurs. The test includes a
  foreign sender that echoes every event it sees.

### 4. Mode `consumer`

- Another part of the host owns the panel map.
- The adapter sends no `propertiesPanel.setDiagnostics` and no
  `propertiesPanel.setErrors` event.
- The adapter registers no listener for these events. It intercepts nothing.
- The findings are available through the change event and the read methods of
  the core service. The owner merges them into its own map.
- The adapter offers the merge as two methods. `mergeDiagnostics` takes the
  map of the owner and returns the merged map. `mergeErrors` does the same
  for the legacy error map. Both apply the precedence of section 7. They
  store nothing and send nothing.
- The entry resolution stays available as a function. The owner can use it.

### 5. Panels without `setDiagnostics`

- The adapter never compares version strings. It needs no detection either.
  The event bus has no public way to ask whether the panel listens to an
  event. The panel package is an optional peer and cannot be imported.
- The option `channel` selects the events that carry the map. Its values are
  `auto`, `diagnostics` and `errors`. The default is `auto`.
- In the channel `auto` the adapter sends two events for every map. This is the
  legacy `setErrors` fallback.
  1. It sends `propertiesPanel.setErrors` first. The map holds the error
     findings only. Each value is the message string.
  2. It sends `propertiesPanel.setDiagnostics` second, with the full map.
- A panel with `setDiagnostics` handles both events in the same tick. Both
  write the same state. It ends with the full map.
- A panel without `setDiagnostics` has no listener for the second event. It
  keeps the error map of the first event.
- The host can override the channel. `diagnostics` sends
  `propertiesPanel.setDiagnostics` only. `errors` sends
  `propertiesPanel.setErrors` only.
- Warnings and hints do not appear in such a panel. Actions do not appear
  either. They stay visible in the canvas, in the findings list and in the host
  channels.
- The handling of foreign events and the loop prevention apply in the same way.
  Both own events carry the same marker.
- A foreign `setDiagnostics` event gains something on an old panel. The adapter
  takes it over and its errors reach the panel through `setErrors`.
- `propertiesPanel.getEntryId` is optional as well. Without it the entry
  resolution continues with the configured fallback entry.

### 6. Without a properties panel

The adapter is inert when the service `propertiesPanel` is missing. It registers
no listener and sends no event (K4).

### 7. Precedence between own findings and foreign messages

Added with issue #45. It replaces the fixed tie rule of issue #7.

The panel renders one message per entry. A foreign sender and this library can
claim the same entry. The option `precedence` decides what the entry shows.
It lives under the same configuration key as the mode.

| Value | The entry shows |
|---|---|
| `foreign-first` | the foreign message, whatever the severities |
| `own-first` | the finding of this library, whatever the severities |
| `most-severe` | the more severe one. A tie goes to the foreign message. |
| `merge` | both as one message, the foreign one first |
| a function | the strategy or the findings that the function returns for the entry |

- The default is `foreign-first`. Foreign results are adopted.
- The precedence decides the panel entry only. Both messages stay findings in
  every case. The foreign one has the source `external`. The canvas and the
  findings list show both.
- A side that claims an entry alone needs no rule. Its most severe message
  shows.
- A mirrored hint stays the weakest candidate in every strategy.
- The legacy error map is decided separately, among the errors of an entry.
  An own error therefore still shows on a panel without `setDiagnostics`,
  when the winner of the full map is a foreign warning.
- A merged message is sent like every other message. An echo of it is
  resolved to the parts that came from the echoing event. It never becomes a
  finding.
- The option works in the mode `owner` and through the merge methods of the
  mode `consumer`. It works on both panel events.
- `most-severe` is the rule that issue #7 had fixed.

## Consequences

- Foreign diagnostics survive. This holds for `setErrors` and for
  `setDiagnostics` (K2).
- Foreign diagnostics also reach the canvas and the findings list, because they
  are findings of the source `external`.
- Two foreign senders no longer overwrite each other when they use different
  events. Two foreign senders on the same event still do. This matches the
  upstream behaviour and is not made worse.
- A foreign listener with a lower priority does not see the foreign event,
  because the adapter stops it. It sees the merged event of the adapter instead,
  if it listens to the event name that the adapter sends. The hook
  `usePropertiesPanelErrors` of `bpmn-extension-medical-terminology` listens to
  `propertiesPanel.setErrors` only. On a panel with `setDiagnostics` it then
  relies on the panel state at its next render. Issue #18 must test this path.
  The fallback is the alternative "observe and resend" below.
- The echo removal compares messages. A foreign sender that rewrites a message
  of this library produces a new `external` finding. The integration test with
  the terminology extension must cover this.
- The hook `usePropertiesPanelErrors` resends the complete panel map with every
  change. That map holds its own earlier errors, which the adapter sent last as
  part of the merged map. The echo rule keeps them, because they come from the
  `setErrors` snapshot. A test in issue #7 must report two errors from one
  foreign sender one after the other and expect both.
- The `external` snapshot is bound to the element that the panel shows. It no
  longer shows after a selection change. Upstream keeps stale entries until the
  next event. Senders that track the selection send again and are not affected.
- On panels before 3.56.0 the panel display is reduced to errors. The README
  and the integration guide must say so.
- Issue #7 implemented the double send of the channel `auto`. The browser
  tests run it against both peer sets. The `lowest` set proves the error path
  and the survival of foreign errors on `@bpmn-io/properties-panel` 3.35.1.
  [`../properties-panel-adapter.md`](../properties-panel-adapter.md) and
  [`../upstream-verification.md`](../upstream-verification.md) record the
  details.
- A foreign listener of `propertiesPanel.setErrors` sees every merged error
  map in the channels `auto` and `errors`. In the channel `diagnostics` it
  sees none. A sender that restores the map it read last then sends stale
  entries. Hosts with such a sender keep the default channel.
- The upstream diagnostics API is young. The adapter stays thin so that an
  upstream change touches one place.
- A host that runs `@camunda/linting/modeler` and wants it to stay the owner
  selects the mode `consumer`.
- With the default precedence a foreign sender always finds its own message
  in the panel. A finding of this library at the same entry is then visible
  in the canvas and in the list only, until the foreign message goes away.
- The hook `usePropertiesPanelErrors` withdraws an error only while the panel
  shows exactly its text. `own-first` and `merge` cover that text at a shared
  entry. The error of the hook then stays a finding until the panel shows
  another element. Hosts with this hook keep `foreign-first` or
  `most-severe`. A browser test proves both sides.
- The severity that the panel shows at an entry can be lower than the highest
  severity of the element. The canvas marker always shows the highest one.

## Alternatives considered

- **Keep the fixed rule "most severe wins, a tie goes to the foreign
  message".** Rejected as the only rule. A package user could not adopt
  foreign results without exception, and could not show both messages. The
  rule stays available as `most-severe`.
- **`most-severe` as the default.** Not chosen. An own error would cover a
  foreign warning. The maintainer asked for a default that adopts foreign
  results.
- **`merge` as the default.** Not chosen. The merged text breaks senders that
  compare the panel text with their own, such as `usePropertiesPanelErrors`.
- **Send without interception.** Rejected. The last sender wins. Either our
  findings or the foreign ones disappear. This violates K2.
- **Observe and resend.** The adapter lets the foreign event pass and sends the
  merged map directly after it. Not chosen. The panel would take the foreign map
  first and the merged map second. Foreign listeners would keep seeing foreign
  events, which is the advantage. This is the fallback if the stopped
  propagation breaks a consumer in the tests of issue #18.
- **Patch `eventBus.fire` or the panel component.** Rejected. This is
  monkey-patching and violates K7.
- **Only the mode `consumer`.** Rejected. Every host would have to write the
  merge itself. The FGDH extensions would not work together out of the box.
- **Require `@bpmn-io/properties-panel` 3.56.0 or later.** Rejected. The
  maintainer requires support for versions that are one year old. ADR-0005
  of `bpmn-extension-medical-terminology` proposed this floor.
- **A `Symbol` as the event marker.** Rejected. Two copies of the library would
  treat each other as foreign and could start a loop.
- **Detect the panel by its version string.** Rejected as the first choice. The
  version of a peer is not reliably readable at runtime in a bundle. A
  capability check does not depend on it.
