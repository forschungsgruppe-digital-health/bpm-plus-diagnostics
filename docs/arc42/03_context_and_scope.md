# 3. Context and scope

## 3.1 Business context

```mermaid
flowchart LR
  M["Modeller"]
  HOST["Host application"]
  PROD["Producers<br/>linters, import, extensions"]
  LIB["bpm-plus-diagnostics"]

  PROD -->|findings| LIB
  LIB -->|markers, list, panel diagnostics| M
  LIB -->|application findings| HOST
  HOST -->|banner, toast| M
  M -->|select, fix, dismiss| LIB
```

| Partner | Input to the library | Output of the library |
|---|---|---|
| Modeller | Selects elements. Clicks findings. Toggles markers. | Sees findings in the panel, in the canvas and in the list. |
| Host application | Configures the modules. Decides which displays exist. | Receives application findings as events. May use the default banner and toast. |
| Producers | Report findings for their own source. | Nothing. A producer does not know the displays. |

## 3.2 Technical context

```mermaid
flowchart LR
  subgraph EDITOR["bpmn-js or one dmn-js view (one injector)"]
    EB["eventBus"]
    CORE["bpmPlusDiagnostics"]
    OV["overlays"]
    SEL["selection"]
  end

  LINT["bpmn-js-bpmnlint<br/>linting.completed"]
  IMP["import.done"]
  EXT["FGDH extensions"]
  CAM["@camunda/linting"]
  PP["properties panel"]
  HOST["host application"]

  LINT --> EB
  IMP --> EB
  EXT -->|"set(source, findings)"| CORE
  CAM -->|"propertiesPanel.setDiagnostics"| EB
  EXT -->|"propertiesPanel.setErrors"| EB
  CORE -->|"bpmPlusDiagnostics.changed"| EB
  CORE -->|"bpmPlusDiagnostics.notify"| HOST
  EB -->|"merged map"| PP
  CORE --> OV
  SEL --> EB
```

| Neighbour | Channel | Direction | Remark |
|---|---|---|---|
| diagram-js | `eventBus`, `overlays`, `selection`, `canvas`, `translate`, `editorActions` | both | The only required peer. `editorActions` is used only when present. |
| bpmn-js | `import.done` on the event bus with `{ error, warnings }` | in | Source for import warnings. |
| dmn-js | `import.done` on the manager, not on the event bus of a view | in | Each view has its own injector. The DRD is a diagram-js instance. |
| `@bpmn-io/properties-panel` | `propertiesPanel.setDiagnostics`, `propertiesPanel.setErrors`, `propertiesPanel.showEntry` | out, and in for foreign events | Both set events replace the whole map. See ADR-0003. |
| bpmn-js-properties-panel | `propertiesPanel.getEntryId(element, path)` | out | Optional. Exists from 5.63.0 on. |
| dmn-js-properties-panel | none of its own | out | It has no `getEntryId`. The diagnostics come from `@bpmn-io/properties-panel`. |
| bpmn-js-bpmnlint | service `linting`, event `linting.completed`, overlay type `linting` | in | The library takes over the results. It shows no second marker (K3). |
| bpmnlint, dmnlint | `Linter#lint` | out | Used when the library lints on its own. |
| `@camunda/linting` | fires `propertiesPanel.setDiagnostics` on `selection.changed` | in | A foreign sender. Reference only, never a dependency. |
| bpmn-extension-medical-terminology | `propertiesPanel.setErrors`, `medicalTerminology.error` | in | First consumer. |
| bpmn-extension-fhir-mapping | bpmnlint rules | in | Second consumer. It has no error display yet. |
| bpmn-extension-synthea-module | none yet | in | Future consumer. Its repository still holds the unmodified extension template. |
| Host application | `bpmPlusDiagnostics.notify`, `bpmPlusDiagnostics.changed`, config key `bpmPlusDiagnostics` | both | Owns banner, toast and every other application channel. |

## 3.3 Out of scope

- CMMN. cmmn-js has been dormant since 2020. There is no cmmnlint.
- Lint rules. The library transports findings. It does not define rules.
- A severity `success`. Confirmations are not findings.
- Highlights inside decision table cells. They are not part of version 0.1.
- Application channels of a concrete host, for example the notifications of
  Camunda Modeler. The host maps `bpmPlusDiagnostics.notify` itself.
