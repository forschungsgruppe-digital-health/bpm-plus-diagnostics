# Concepts

This page explains what `bpm-plus-diagnostics` is and how its parts fit
together. Every subpath export is implemented. Each building block has its own
guide. The [README](../README.md#documentation) lists the guides. The binding
decisions are recorded as ADRs under [`adr/`](adr/).

## 1. The problem

A bpmn.io editor gets messages from many places. A linter reports rule
violations. The importer reports warnings. Extensions report failed requests or
invalid field values. Each producer tends to render its own messages in its own
way.

This causes three problems.

- Messages overwrite each other. The properties panel events replace the whole
  map of diagnostics, so the last sender wins.
- Messages are duplicated. Two producers put two markers on the same element.
- Messages are inconsistent. The same severity looks different in each place.

## 2. The idea

`bpm-plus-diagnostics` puts one layer between the producers and the displays.

```mermaid
flowchart LR
  subgraph SOURCES["Sources"]
    L["bpmnlint / dmnlint"]
    I["import warnings"]
    X["other extensions"]
  end

  CORE["Core service<br/>findings per source"]

  subgraph DISPLAYS["Displays"]
    C["canvas markers and counter"]
    P["properties panel"]
    F["findings list"]
    H["host banner and toast"]
  end

  L --> CORE
  I --> CORE
  X --> CORE
  CORE --> C
  CORE --> P
  CORE --> F
  CORE --> H
```

- A **source** produces findings. It only replaces its own findings.
- The **core service** stores the findings per source and announces changes.
- A **display** renders findings. It never produces any.

A producer does not need to know which displays exist. A display does not need
to know which producers exist.

## 3. The finding

A finding is one message for the user. It has these parts.

| Part | Meaning |
|---|---|
| `key` | Stable key for de-duplication |
| `source` | The producer, for example `bpmnlint`, `import` or an extension name |
| `severity` | `error`, `warning` or `info` |
| `scope` | What the finding refers to |
| `message` | Translated text for the user |
| `detail` | Optional technical detail |
| `action` | Optional. At most one action with a label and a handler. |
| `checkedAt` | Optional time of the check |

The scope has four levels.

| Scope | Refers to | Typical display |
|---|---|---|
| `entry` | One properties panel entry of one element | Field in the panel |
| `element` | One diagram element | Marker in the canvas |
| `diagram` | The whole diagram | Findings list |
| `application` | The host application, for example a failed service | Findings list, and the banner if the host turns it on |

The contract is specified in [ADR-0002](adr/0002-finding-contract.md).
Changes to the contract need an ADR. [finding-contract.md](finding-contract.md)
describes the implementation.

## 4. The parts of the library

Each part is its own subpath export. A host only imports what it needs.

| Export | Role |
|---|---|
| `.` | The contract, helpers and the core service |
| `./bpmnlint`, `./dmnlint` | Sources that take over lint results or lint on their own |
| `./import` | Source for import warnings of bpmn-js and dmn-js |
| `./dmn` | Coordinator for dmn-js. It connects the DMN sources and the findings list to all views. |
| `./properties-panel` | Adapter that sends the merged diagnostics to the properties panel |
| `./canvas` | Markers with a hover list and a counter |
| `./findings-list` | The accessible list of all findings |
| `./host` | Optional default renderers for banner and toast. They are never registered automatically. |
| `./types` | TypeScript declarations |

The editor mockup in [`mockups/editor-mockup.html`](mockups/editor-mockup.html)
shows where each display sits. The spots are numbered 1 to 9. The mockup shows all
of them at once. By default the markers, the properties panel and the findings list
are on. The banner, the toast and the counter are off. A host turns them on with one
word each. See [Display switches](displays.md).

## 5. Scope of notations

The library supports BPMN and DMN.

- **BPMN.** bpmn-js with optional properties panel and optional bpmnlint.
- **DMN.** dmn-js. The DRD gets markers. Decision tables and expressions get the
  findings list and the panel.
- **CMMN** is out of scope. cmmn-js has been dormant since 2020. There is no
  cmmnlint.

## 6. Compatibility rules

The library must work next to other extensions. These rules are binding.

| ID | Rule |
|---|---|
| K1 | No name collisions for services, events, overlay types, CSS classes and editor actions |
| K2 | Diagnostics of other senders are never lost |
| K3 | No duplicate markers next to bpmn-js-bpmnlint |
| K4 | Works with and without the properties panel, with and without lint. Only `diagram-js` is a required peer. |
| K5 | Peer ranges only reach as far as the tests cover them |
| K6 | Integration tests with the extensions of the research group |
| K7 | No global side effects and no monkey-patching |
| K8 | CSS only through `--bio-*` tokens with fallbacks. No global selectors. Class prefix `bpd-`. [ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md) holds the one exception. |
| K9 | Every subpath is importable on its own |

The smoke test in `test/exports.test.mjs` enforces K4 and K9 for the entry
modules. It imports each subpath in a project that holds no optional peer.

## 7. Accessibility and language

- The target is WCAG 2.2 AA.
- A message uses an icon and text. It never relies on colour alone.
- A status message never moves the focus.
- Every display can be used with the keyboard.
- A message has at most one action.
- Critical messages do not disappear on their own.
- All texts go through the diagram-js `translate` service. English is the default.

## 8. Glossary

| Term | Meaning |
|---|---|
| Finding | One message for the user with severity and scope |
| Source | A producer of findings |
| Display | A place that renders findings |
| Scope | What a finding refers to: entry, element, diagram or application |
| Owner mode | The panel adapter is the only sender of panel diagnostics and merges foreign ones |
| Consumer mode | Another part of the host owns the panel diagnostics. The adapter sends nothing. |
| Host | The application that embeds the editor |

## 9. Further reading

- [Research: bpmn.io building blocks for lint, diagnostics and import warnings](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/concepts/validation-ui/README.md)
- [Presentation and embedding: guidelines L1 to L11 and the display matrix](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/concepts/validation-ui/presentation-and-extension.md)
- [ADR-0005 (proposed) of bpmn-extension-medical-terminology: finding contract and aggregator](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/adr/0005-finding-contract-and-diagnostics-aggregator.md)
- [diagram-js](https://github.com/bpmn-io/diagram-js), [bpmn-js](https://github.com/bpmn-io/bpmn-js), [dmn-js](https://github.com/bpmn-io/dmn-js)
- [@bpmn-io/properties-panel](https://github.com/bpmn-io/properties-panel)
- [bpmnlint](https://github.com/bpmn-io/bpmnlint), [dmnlint](https://github.com/bpmn-io/dmnlint)
