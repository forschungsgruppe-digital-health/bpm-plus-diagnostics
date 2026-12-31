# 1. Introduction and goals

## 1.1 Task

`@forschungsgruppe-digital-health/bpm-plus-diagnostics` is a findings layer for
bpmn.io editors. It covers BPMN and DMN. It does not cover CMMN.

A finding is one message for the user. It is an error, a warning or a hint.
Findings come from several sources: linters, the diagram import and other
extensions. The library collects them and shows them in four places.

| Place | Scope of the finding | Sketch no. |
|---|---|---|
| Properties panel | one entry of one element | 4, 5, 6, 7 |
| Canvas | one element | 2, 3 |
| Findings list | the whole diagram | 8 |
| Host channels (banner, toast) | the application | 1, 9 |

The sketch numbers refer to
[`../mockups/editor-mockup.html`](../mockups/editor-mockup.html).

## 1.2 Essential features

- One contract for all findings. See [ADR-0002](../adr/0002-finding-contract.md).
- A core service that stores findings per source. A source replaces only its
  own findings.
- Source adapters for bpmnlint, dmnlint and import warnings.
- A panel adapter that merges all findings into one map for the properties
  panel. Messages of other senders survive. See
  [ADR-0003](../adr/0003-panel-ownership-and-compatibility-modes.md).
- Canvas markers with an accessible hover list and a counter.
- A findings list as the accessible alternative to the markers.
- Optional default renderers for a banner and a toast. The host decides whether
  it uses them.
- A small default set of displays: the markers, the properties panel and the
  findings list. The banner, the toast and the counter are switches of the host. See
  [Display switches](../displays.md).

## 1.3 Quality goals

| Priority | Goal | Meaning |
|---|---|---|
| 1 | Compatibility | The library works next to other bpmn.io extensions. It never overwrites or hides their messages. It works with bpmn.io versions that are one year old, where tests prove it. |
| 2 | Accessibility | The target is WCAG 2.2 AA. A message has an icon and a text. Every display works with the keyboard. Status messages do not move the focus. |
| 3 | Modularity | Every subpath export works on its own. Only `diagram-js` is a required peer. |
| 4 | Consistency | One severity vocabulary and one look for all sources. Colours come from the `--bio-*` tokens. |
| 5 | Testability | Every compatibility rule has an automated test. Peer ranges reach only as far as the test matrix. |

[Section 10](10_quality_requirements.md) refines these goals into scenarios.

## 1.4 Stakeholders

| Stakeholder | Expectation |
|---|---|
| Modellers | See every problem once, close to its cause, in a form they can read and reach. |
| Host application developers | Add the library module by module. Keep control over banner, toast and other application channels. |
| Extension authors (producers) | Report findings with one call. Do not care about displays or about other producers. |
| `bpmn-extension-medical-terminology` | First consumer. Reports its findings to this library itself since 1.0.0-rc.5. See [Next to other extensions](../integration-guide.md#next-to-other-extensions). |
| `bpmn-extension-fhir-mapping`, `bpmn-extension-synthea-module` | Further consumers. See [Next to other extensions](../integration-guide.md#next-to-other-extensions). |
| Maintainers of the research group | Review and accept the ADRs. Own releases and merges. |
| bpmn.io community | A vendor-neutral library that follows bpmn.io conventions. |
