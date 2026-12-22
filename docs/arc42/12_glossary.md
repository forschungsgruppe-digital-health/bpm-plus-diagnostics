# 12. Glossary

This section is a skeleton. The working glossary lives in
[`../concepts.md`](../concepts.md), section 8. It moves here when the terms are
stable.

| Term | Meaning |
|---|---|
| Finding | One message for the user with a severity and a scope. See [ADR-0002](../adr/0002-finding-contract.md). |
| Severity | `error`, `warning` or `info`. |
| Scope | What a finding refers to: `entry`, `element`, `diagram` or `application`. |
| Source | A producer of findings. It has a name and replaces only its own findings. |
| Display | A place that renders findings. It never produces any. |
| Owner mode | The panel adapter is the only sender of panel diagnostics and merges foreign ones. See [ADR-0003](../adr/0003-panel-ownership-and-compatibility-modes.md). |
| Consumer mode | Another part of the host owns the panel diagnostics. The adapter sends nothing. |
| Foreign event | A `propertiesPanel.setErrors` or `propertiesPanel.setDiagnostics` event that this library did not send. |
| Host | The application that embeds the editor. |
| BPM+ | The family of the OMG standards BPMN, CMMN and DMN. This library covers BPMN and DMN only. See [ADR-0004](../adr/0004-name-scope-and-naming-conventions.md). |
| FGDH | Forschungsgruppe Digital Health, the research group that maintains this library. |
