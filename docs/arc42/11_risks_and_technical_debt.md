# 11. Risks and technical debt

| ID | Risk | Source |
|---|---|---|
| R-1 | The upstream diagnostics API is young. It arrived in `@bpmn-io/properties-panel` 3.56.0. Its shape may still change. | [ADR-0003](../adr/0003-panel-ownership-and-compatibility-modes.md) |
| R-2 | The interception in the mode `owner` hides foreign set events from listeners with a lower priority. A foreign extension may rely on them. The real `bpmn-extension-medical-terminology` 1.0.0-rc.2 passed matrix case c with the interception. | [ADR-0003](../adr/0003-panel-ownership-and-compatibility-modes.md) |
| R-3 | On panels without `setDiagnostics` the panel shows errors only. Warnings and hints appear in the canvas, the list and the host channels only. | [properties-panel-adapter.md](../properties-panel-adapter.md#panels-without-setdiagnostics) |
| R-4 | A peer version between the sets `lowest` and `latest`, or a mix of both sets, may behave differently. CI tests only these two sets. | [section 2.2](02_architecture_constraints.md#22-compatibility-baseline) |
| R-5 | `@camunda/linting` draws markers of its own. The markers of this library do not recognise it, so a finding can have two markers. The host sets `skipSources` then. | [canvas-markers.md](../canvas-markers.md#limits) |

Technical debt: the [SOLID review](../solid-review.md) lists every finding with
its outcome. No confirmed finding is left open.
