# 6. Runtime view

Each scenario is a few steps. The linked guide holds the details.

## 6.1 A source reports findings

1. The source calls `set(source, findings)` with its complete list.
2. The store validates and freezes the findings and compares them with the old
   list of this source. An identical list ends here.
3. The service fires `bpmPlusDiagnostics.changed` once.
4. Every display reads the event and renders anew.

See [diagnostics-service.md](../diagnostics-service.md#events).

## 6.2 The selection changes

1. The panel adapter learns which element the panel shows.
2. It resolves the entry of each finding of that element and builds the map.
3. The channel sends the map, unless it is unchanged.

See [properties-panel-adapter.md](../properties-panel-adapter.md#what-the-adapter-sends).

## 6.3 A foreign sender fires a panel event

1. A foreign sender fires `propertiesPanel.setErrors` or
   `propertiesPanel.setDiagnostics`.
2. In the mode `owner` the adapter stops the event and keeps its map as a
   snapshot.
3. It reports the messages as findings of the source `external`.
4. It sends one merged map to the panel.

See [ADR-0003](../adr/0003-panel-ownership-and-compatibility-modes.md) and
[properties-panel-adapter.md](../properties-panel-adapter.md#mode-owner).

## 6.4 A diagram is imported with warnings

1. bpmn-js fires `import.done` on the event bus. dmn-js fires it on the
   manager.
2. The import source turns each warning into a finding and reports the list.
3. The findings list shows the rows. The toast shows the summary, if the host
   turns it on.

See [import-source.md](../import-source.md).

## 6.5 An extension reports an unreachable service

1. The extension reports a finding with the scope `application`.
2. The service fires the change event and then `bpmPlusDiagnostics.notify`,
   once per new key.
3. The findings list shows the row with its action. The banner shows it, if the
   host turns it on.
4. The extension withdraws the finding when the service answers again.

See [producer-api.md](../producer-api.md) and
[host-renderers.md](../host-renderers.md).

## 6.6 The user clicks a finding in the list

1. The list scrolls the canvas to the element.
2. It selects the element.
3. It fires `propertiesPanel.showEntry` with the resolved entry in the next
   task.

See [findings-list.md](../findings-list.md#navigation).

## 6.7 A DMN view is opened

1. dmn-js creates one injector for the view. Its core service takes the shared
   store.
2. The sources are bound to the manager, so they report once for all views.
3. The DRD draws its markers again from the store.

See [ADR-0007](../adr/0007-dmn-coordinator-on-manager-level.md) and
[dmn.md](../dmn.md).

## 6.8 The user clicks a finding of another DMN view

1. The coordinator finds the view of the finding and opens it.
2. In the DRD the findings list of that view selects the element. In a decision
   table or an expression nothing is selected.

See [dmn.md](../dmn.md#navigation).
