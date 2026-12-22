# 11. Risks and technical debt

This section is a skeleton. The list below holds the risks known today. Each
risk gets an owner issue and a mitigation when work on it starts.

| ID | Risk | Source | Issue |
|---|---|---|---|
| R-1 | The upstream diagnostics API is young. It arrived in `@bpmn-io/properties-panel` 3.56.0. Its shape may still change. | ADR-0003 | #7 |
| R-2 | The interception in the mode `owner` hides foreign set events from listeners with a lower priority. A foreign extension may rely on them. The real `bpmn-extension-medical-terminology` 1.0.0-rc.2 passed matrix case c with the interception. | ADR-0003 | #7, #18 |
| R-3 | On panels without `setDiagnostics` the panel shows errors only. Warnings and hints appear in the canvas, the list and the host channels only. | ADR-0003 | #7 |
| R-4 | The compatibility baseline is a target. Some baseline versions may not work. | section 2.2 | #4 |
| R-5 | The service name `linting` does not identify bpmn-js-bpmnlint. `@camunda/linting` registers the same name. | upstream verification | #8, #11 |
| R-6 | The extraction criteria of ADR-0005 of `bpmn-extension-medical-terminology` are only partly met. Issue #18 ran the library next to the real extension. The contract is not yet used inside a consumer. | ADR-0002 | #18, #20 |
| R-7 | `bpmn-extension-medical-terminology` sends no success signal. A banner for a failed request cannot resolve itself. | analysis of the terminology extension | #10 |

Technical debt: the [SOLID review](../solid-review.md) lists what is left. One
confirmed point is deferred to the maintainer. It is the place of the DMN
coordinator in `./dmnlint`, which is
[question 17-1](../open-questions.md#17-1-subpath-of-the-dmn-coordinator).
