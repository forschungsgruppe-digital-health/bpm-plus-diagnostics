# 6. Runtime view

This section is a skeleton. It will hold the scenarios below as sequence
diagrams. Each scenario is added by the issue that implements it.

| Scenario | Content | Issue |
|---|---|---|
| A source reports findings | `set(source, findings)`, the change event and the update of every display | #6 |
| The selection changes | The panel adapter recomputes the map for the selected element | #7 |
| A foreign sender fires `propertiesPanel.setErrors` or `propertiesPanel.setDiagnostics` | Interception, take-over as source `external` and the merged event. See [ADR-0003](../adr/0003-panel-ownership-and-compatibility-modes.md). | #7 |
| A diagram is imported with warnings | Import source, findings list and toast | #9, #14 |
| An extension reports an unreachable service | Finding with scope `application`, notify event and banner | #10, #14 |
| The user clicks a finding in the list | Select the element, scroll to it and open the panel entry | #13 |
| A DMN view is opened | One injector per view and the manager-level import event | #17 |
