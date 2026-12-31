# 10. Quality requirements

The table refines the quality goals of
[section 1.3](01_introduction_and_goals.md#13-quality-goals). The IDs K1 to K9
are the compatibility rules of [concepts.md](../concepts.md#6-compatibility-rules).
A browser test runs with `npm run test:browser`, once per peer set in CI.

| Quality goal | Scenario | Proven by |
|---|---|---|
| Compatibility | A foreign `setErrors` event and a foreign `setDiagnostics` event stay visible next to the own findings (K2). | `test/browser/matrix/`, cases c and d |
| Compatibility | No second marker appears next to bpmn-js-bpmnlint or dmn-js-dmnlint (K3). | `test/browser/matrix/`, case b, and `test/browser/dmn-lint-plugin.test.js` |
| Compatibility | The host starts with and without the panel and the lint plugin (K4). | `test/browser/matrix/k4-optional-peers.test.js` |
| Compatibility | The lowest and the latest version of each peer pass the same tests (K5). | `npm run matrix:install -- lowest`, then `npm test` and `npm run test:browser` |
| Accessibility | Every display works with the keyboard and announces a status change without moving the focus. | `test/browser/findings-list.test.js`, `canvas-markers.test.js`, `canvas-counter.test.js` and `host-renderers.test.js` |
| Accessibility | Every colour pair meets WCAG 2.2 AA. | `npm run contrast` |
| Modularity | Every subpath imports in a project without optional peers (K4, K9). | `test/exports.test.mjs` |
| Modularity | No building block imports another one against the rules of section 5.2. | `test/layering.test.mjs` |
| Consistency | Colours come from `--bio-*` tokens with fallbacks. Every class has the prefix `bpd-` (K8). | `npm run styles` |
| Consistency | Every user-facing text passes through `translate`. | `npm run lint` with the rule `bpd/translated-text`, and `npm run i18n` |
| Testability | Each case of the integration matrix has its suite. | `test/integration-matrix.test.mjs` |

[testing.md](../testing.md) describes the runners and the matrix.
