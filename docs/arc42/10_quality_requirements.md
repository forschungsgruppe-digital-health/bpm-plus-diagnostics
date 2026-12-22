# 10. Quality requirements

This section is a skeleton. It will refine the quality goals of section 1.3
into measurable scenarios.

| Quality | Scenario to write | Proven by | Issue |
|---|---|---|---|
| Compatibility | A foreign `setErrors` event and a foreign `setDiagnostics` event stay visible next to our findings (K2). | integration test | #7, #18 |
| Compatibility | No second marker appears next to bpmn-js-bpmnlint (K3). | integration test | #11, #18 |
| Compatibility | Every subpath imports in a project without optional peers (K4, K9). | `test/exports.test.mjs` | #1 |
| Compatibility | The lowest and the latest version of each peer pass the matrix (K5). | peer matrix | #4, #18 |
| Accessibility | Every display works with the keyboard and announces status changes without a focus change. | browser test and manual check | #11, #13, #14 |
| Consistency | Colours come from `--bio-*` tokens with fallbacks (K8). | style check | #16 |
| Modularity | No global side effects (K7). | unit test | #6 |
