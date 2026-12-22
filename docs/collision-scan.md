# Name-collision scan

Requirement K1 demands that the library's names collide with nothing in the
bpmn.io ecosystem. This scan covers services, events, overlay types, CSS
classes, editor actions and config keys. It was done before the names are fixed
by ADR.

- Date of the scan: 2026-12-21.
- Related: [`upstream-verification.md`](upstream-verification.md).

## Result

No collision was found. Every proposed name is free in every scanned source.
The verdict per name is in the tables below. The final list is in
[Recommended names](#recommended-names).

## Method

- Each npm package was fetched with `npm pack --ignore-scripts` and extracted
  into its own directory outside the repository.
- The packages were treated as untrusted data. They were only read with grep.
  Nothing was installed or executed.
- Source directories (`lib/`, `src/`) were scanned where present. Otherwise the
  ESM bundle in `dist/` was scanned.
- The FGDH repositories were scanned read-only. `node_modules`, `dist`, `.git`
  and generated doc sites were excluded.

Two searches were run.

1. **Exact-name search.** Case-insensitive, over all files, for
   `bpmPlusDiagnostics`, `bpm-plus-diagnostics`, `bpmplus`, `toggleBpmPlus`,
   `bpd-`, `bpd_`, the word `bpd`, `toggleMarkers` and `toggleDiagnostics`.
   The result is zero hits in every source.
2. **Inventory search.** It lists the names each source already uses.
   - DI keys through the pattern `name: [ 'type' | 'value' | 'factory', … ]`.
   - Events through string literals in `.fire(`, `.on(` and `.once(`, filtered
     for `diagnostic`, `lint`, `finding`, `notify`, `notif`, `error` and `warn`.
   - Overlay types through `overlays.add(element, '<type>'` and
     `overlays.remove({ type })`.
   - Editor actions through `register('…')`, `_registerAction('…')` and
     `editorActions.register({ … })`.
   - Config keys through `'config.<key>'` injections.
   - CSS class prefixes from all `.css`, `.less` and `.scss` files.

The exact-name search ran on the latest versions and on the one-year baseline
versions. The inventory search ran on the latest versions only.

### Limits

- The scan is static and pattern-based. A service registered through an unusual
  code shape could be missed by the inventory. The exact-name search does not
  have this limit.
- The editor-action inventory is extracted by regex. It may be incomplete for
  less common registration styles. The exact-name search covers the proposed
  names regardless.
- Versions between the baseline and the latest release were not scanned.
- Only the listed sources were scanned. Other third-party bpmn.io plugins and
  host applications were not scanned.
- The npm and GitHub Packages registries were not queried for package-name
  conflicts.

## Versions scanned

"Latest" got both searches. "Baseline" and "Other" got the exact-name search.

| Package | Latest | Baseline (one year old) | Other |
|---|---|---|---|
| diagram-js | 15.30.1 | 15.4.0 | |
| bpmn-js | 18.33.1 | 18.9.1 | |
| bpmn-moddle | 10.4.0 | 9.0.4 | |
| moddle-xml | 13.0.0 | | |
| dmn-js | 18.2.0 | 17.5.0 | |
| dmn-js-shared | 18.2.0 | 17.5.0 | |
| dmn-js-drd | 18.2.0 | 17.5.0 | |
| dmn-js-decision-table | 18.2.0 | | |
| dmn-js-literal-expression | 18.2.0 | | |
| dmn-js-boxed-expression | 18.2.0 | | |
| table-js | 9.4.0 | | |
| bpmn-js-properties-panel | 5.65.4 | 5.45.0 | 5.62.0, 5.63.0 |
| dmn-js-properties-panel | 3.13.1 | 3.9.0 | |
| @bpmn-io/properties-panel | 3.62.0 | 3.35.1 | 3.55.0, 3.56.0, 3.60.2 |
| bpmn-js-bpmnlint | 0.25.0 | 0.23.0 | 0.24.0 |
| @camunda/linting | 4.4.0 | 3.45.0 | |
| bpmn-js-element-templates | 2.44.0 | | |
| bpmnlint | 12.2.0 | 11.7.2 | |
| dmnlint | 2.0.0 | 0.2.0 | |
| @bpmn-io/lint-core | 0.1.1 | | |
| @bpmn-io/theme | 0.3.0 | | |
| dmn-js-dmnlint | 0.2.0 | | |
| bpmn-js-token-simulation | 1.1.0 | | |
| bpmn-js-color-picker | 0.7.2 | | |
| diagram-js-minimap | 5.6.0 | | |
| bpmn-js-create-append-anything | 2.2.0 | | |
| @bpmn-io/element-template-chooser | 3.0.0 | | |
| camunda-bpmn-js | 5.41.0 | | |

The inventory of `dmnlint` was taken from 0.2.0. The packages `bpmn-moddle`,
`moddle-xml`, `@bpmn-io/lint-core`, `@bpmn-io/theme` and `dmnlint` 2.0.0 got the
exact-name search only.

| FGDH source | State | Searches |
|---|---|---|
| bpmn-extension-medical-terminology | 1.0.0-rc.2, commit `9fbeb32` | both |
| bpmn-extension-fhir-mapping (private) | 0.1.0. Inventory at commit `51c7727`. Exact-name search repeated at commit `307fef5` and on the unmerged branches `feat/fhir-xml-export` (`30dbfdd`) and `feat/properties-panel-diagram` (`c489a8a`). The names these branches add are listed below as unmerged. | both |
| bpmn-extension-synthea-module | commit `3422221`. The repository still holds the unmodified extension template. | exact-name |
| bpmn-js-clinical-semantics (packages `terminology`, `fhir-mapping`) | 0.1.0, commit `7a512bf` | both |
| bpmn-modeler (`helict-modeler` frontend) | 18.6.4, commit `5301985` | both |

## Service names (DI keys)

| Name | Collisions found | Verdict |
|---|---|---|
| `bpmPlusDiagnostics` | none | free |
| `bpmPlusDiagnosticsPanelAdapter` | none | free |
| `bpmPlusDiagnosticsMarkers` | none | free |
| `bpmPlusDiagnosticsCounter` | none | free |
| `bpmPlusDiagnosticsFindingsList` | none | free |
| `bpmPlusDiagnosticsBpmnlintSource` | none | free |
| `bpmPlusDiagnosticsDmnlintSource` | none | free |
| `bpmPlusDiagnosticsImportSource` | none | free |
| `diagnostics` (rejected alternative) | No service, event or config key with this name exists. The word is heavily used as a payload key and in identifiers. See below. | free but ambiguous, keep rejected |

Use of the word `diagnostics` in the scanned sources:

- `@bpmn-io/properties-panel` owns the event `propertiesPanel.setDiagnostics` with the payload key `diagnostics`. It also exports the hooks `useDiagnostics` and `useAllDiagnostics`.
- `@camunda/linting` fires `propertiesPanel.setDiagnostics` on `selection.changed` and on lint updates.
- CodeMirror lint is bundled in the FEEL editors. It brings the classes `.cm-diagnostic*` and the strings `Diagnostics` and `No diagnostics`.
- A bare `diagnostics` service would be easy to confuse with these. A future upstream service of that name is also plausible.

Related services that the library must coexist with (no name clash):

- `linting` is registered by bpmn-js-bpmnlint, by `@camunda/linting` and by dmn-js-dmnlint. These three already collide with each other.
- `lintingEditorActions` (bpmn-js-bpmnlint), `lintingAnnotations` (`@camunda/linting`), `drdLinting` and `drdLintingEditorActions` (dmn-js-dmnlint).
- `notifications` and `elementNotifications` (bpmn-js-token-simulation).
- `propertiesPanel` (both properties panels).
- FGDH extensions: `terminologyRegistry`, `terminologyPropertiesConfig`, `terminologyPropertiesProvider`, `terminologyBadgeRenderer`, `terminologyCommentVisibility`, `fhirMappingPropertiesProvider`, `bpmn4cpPropertiesProvider`, `defaultPropertyValuesProvider`. The synthea-module template registers `myExtPropertiesProvider`.
- fhir-mapping, unmerged branch `feat/properties-panel-diagram`: `fhirMappingBadgeRenderer` and `fhirMappingCommentVisibility`.
- No scanned service name starts with `bpmPlus` or `bpm`.

## Events

| Name | Collisions found | Verdict |
|---|---|---|
| prefix `bpmPlusDiagnostics.` | none | free |
| `bpmPlusDiagnostics.changed` | none | free |
| `bpmPlusDiagnostics.notify` | none | free |
| prefix `diagnostics.` (rejected alternative) | none | free but ambiguous, keep rejected |

Existing events that contain `diagnostic`, `lint`, `finding`, `notify`, `error` or `warn`:

| Source | Events |
|---|---|
| @bpmn-io/properties-panel | `propertiesPanel.setDiagnostics`, `propertiesPanel.setErrors` |
| bpmn-js-properties-panel, dmn-js-properties-panel | none with these words. Other events use the prefix `propertiesPanel.` |
| bpmn-js-bpmnlint | `linting.toggle`, `linting.completed`, `linting.configChanged` |
| dmn-js-dmnlint | `linting.toggle`, `linting.completed`, `linting.configChanged` |
| @camunda/linting | `lintingAnnotations.click`, fires `propertiesPanel.setDiagnostics` and `propertiesPanel.showEntry` |
| bpmn-js-element-templates | none with a dotted name. It uses plain `error` and `warn` listeners. Other events use the prefix `elementTemplates.` (`changed`, `engines.changed`, `reviewChanges`, `select`). |
| diagram-js | `error` |
| bpmn-js | none with these words. Import warnings travel in `import.parse.complete`, `import.render.complete` and `import.done` |
| dmn-js family | none with these words. Import events are `import.parse.complete`, `import.render.start`, `import.render.complete`, `import.start`, `import.done`, `import` |
| bpmn-js-token-simulation | none with these words |
| bpmn-extension-medical-terminology | `medicalTerminology.error`, fires `propertiesPanel.setErrors`, also `terminology.badges.changed` and `terminology.comments.changed` |
| bpmn-extension-fhir-mapping, bpmn-js-clinical-semantics | `error` only |
| bpmn-extension-fhir-mapping, unmerged branch `feat/properties-panel-diagram` | `fhirMapping.error`, fires `propertiesPanel.setErrors`, also `fhirMapping.badges.changed`, `fhirMapping.comments.changed` and `fhirMapping.packages.changed` |
| bpmn-modeler | none with these words |

No source uses an event with `finding` or `notify` in its name.

## Overlay type

| Name | Collisions found | Verdict |
|---|---|---|
| `bpd-marker` | none | free |

Existing overlay types:

| Type | Source |
|---|---|
| `linting` | bpmn-js-bpmnlint, `@camunda/linting`, dmn-js-dmnlint |
| `drilldown` | bpmn-js |
| `type-ref-dropdown` | dmn-js-drd |
| `bts-context-menu`, `bts-element-notification`, `bts-token-count` | bpmn-js-token-simulation |
| `badge` | diagram-js, documentation example only |

- The three lint plugins remove overlays with `overlays.remove({ type: 'linting' })`. Our overlays must never use the type `linting`. Otherwise those plugins would delete our markers.
- The FGDH extensions register no overlays. medical-terminology renders its badges in the renderer with the class `mt-badge`. The unmerged fhir-mapping branch draws its badges through `render.shape` and `render.connection` listeners. It adds no overlay.

## CSS class prefix

| Name | Collisions found | Verdict |
|---|---|---|
| prefix `bpd-` | none in any CSS, JS or markup of any source | free |

Existing prefixes:

| Prefix | Source |
|---|---|
| `djs-` | diagram-js and most plugins |
| `bjs-`, `bpmn-` (icon font) | bpmn-js |
| `bio-` | @bpmn-io/properties-panel, both panels, element templates |
| `cm-` | CodeMirror in the FEEL editors |
| `bjsl-` | bpmn-js-bpmnlint |
| `djsl-` | dmn-js-dmnlint |
| `cl-` | @camunda/linting |
| `bts-` | bpmn-js-token-simulation |
| `dmn-`, `dms-`, `tjs-` | dmn-js family, table-js |
| `mt-`, `coding-`, `search-`, `fhir-`, `app-`, `demo-` | FGDH extensions and their demos |
| `fm-`, `fhir-mapping-` | bpmn-extension-fhir-mapping, unmerged branch `feat/properties-panel-diagram` |

## Editor actions

| Name | Collisions found | Verdict |
|---|---|---|
| `toggleBpmPlusDiagnostics` | none | free, recommended |
| `bpmPlusDiagnostics.toggleMarkers` | none | free, not recommended. No existing action uses a dotted name. All are plain camelCase. |

Existing editor actions found:

| Source | Actions |
|---|---|
| diagram-js | `undo`, `redo`, `copy`, `cut`, `paste`, `duplicate`, `stepZoom`, `zoom`, `removeSelection`, `moveCanvas`, `moveSelection` |
| bpmn-js | `selectElements`, `spaceTool`, `lassoTool`, `handTool`, `globalConnectTool`, `distributeElements`, `alignElements`, `setColor`, `directEditing`, `find`, `moveToOrigin`, `replaceElement` |
| dmn-js-drd | `selectElements`, `lassoTool`, `handTool`, `distributeElements`, `alignElements`, `directEditing`, `find` |
| dmn-js-decision-table | `addRule`, `addRuleAbove`, `addRuleBelow`, `removeRule`, `addInput`, `addInputLeft`, `addInputRight`, `removeInput`, `addOutput`, `addOutputLeft`, `addOutputRight`, `removeOutput`, `addClause`, `addClauseLeft`, `addClauseRight`, `removeClause`, `copy`, `cut`, `pasteBefore`, `pasteAfter`, `selectCellAbove`, `selectCellBelow` |
| dmn-js-literal-expression, dmn-js-boxed-expression | `undo`, `redo` |
| table-js | `undo`, `redo`, `select`, `deselect`, `addRow`, `removeRow`, `moveRow`, `addCol`, `removeCol`, `moveCol` |
| bpmn-js-bpmnlint | `toggleLinting` |
| dmn-js-dmnlint | `toggleLinting` |
| bpmn-js-token-simulation | `toggleTokenSimulation`, `togglePauseTokenSimulation`, `resetTokenSimulation`, `toggleTokenSimulationLog` |
| bpmn-js-create-append-anything | `appendElement`, `createElement` |
| @camunda/linting, properties panels, element templates, color picker, FGDH extensions | none |

`editorActions.register` throws when an action name is registered twice. Never register `toggleLinting`.

## Config key

| Name | Collisions found | Verdict |
|---|---|---|
| `bpmPlusDiagnostics` (`config.bpmPlusDiagnostics`) | none | free |
| `diagnostics` (rejected alternative) | none | free but ambiguous, keep rejected |

Existing config keys:

- diagram-js: `canvas`, `keyboard`, `keyboardMove`, `keyboardMoveSelection`, `moveCanvas`, `zoomScroll`, `autoScroll`, `gridSnapping`, `overlays`, `popupMenu`.
- bpmn-js: `bpmnRenderer`, `textRenderer`, `contextPad`.
- dmn-js family and table-js: `renderer`, `drdRenderer`, `textRenderer`, `contextPad`, `drillDown`, `keyboard`, `dataTypes`, `debounceInput`, `expressionLanguages`, `defaultInputExpressionLanguage`, `defaultOutputExpressionLanguage`, `feelLanguageContext`, `throttle`.
- Panels: `propertiesPanel`, `debounceInput`, `elementTemplateIconRenderer`, `dataTypes`.
- Lint: `linting` (all three lint plugins).
- Others: `elementTemplates`, `colorPicker`, `animation`, `minimap`, `resources`, `connectorsExtension`.

## Recommended names

| Category | Final name |
|---|---|
| Core service | `bpmPlusDiagnostics` |
| Panel adapter | `bpmPlusDiagnosticsPanelAdapter` |
| Canvas markers | `bpmPlusDiagnosticsMarkers` |
| Counter | `bpmPlusDiagnosticsCounter` |
| Findings list | `bpmPlusDiagnosticsFindingsList` |
| bpmnlint source | `bpmPlusDiagnosticsBpmnlintSource` |
| dmnlint source | `bpmPlusDiagnosticsDmnlintSource` |
| Import source | `bpmPlusDiagnosticsImportSource` |
| Event prefix | `bpmPlusDiagnostics.` with `bpmPlusDiagnostics.changed` and `bpmPlusDiagnostics.notify` |
| Overlay type | `bpd-marker` |
| CSS class prefix | `bpd-` |
| Editor action | `toggleBpmPlusDiagnostics` |
| Config key | `bpmPlusDiagnostics` |

Notes for [ADR-0004](adr/0004-name-scope-and-naming-conventions.md):

- Keep `diagnostics` rejected. It is technically free. It is too close to `propertiesPanel.setDiagnostics` and to the CodeMirror lint vocabulary.
- Give every sub-service the `bpmPlusDiagnostics` prefix. dmn-js runs one injector per view. The same module can then be added to each view without clashes.
- If more overlay types are needed later, keep the `bpd-` prefix, for example `bpd-counter` and `bpd-hover-list`.
- If a second editor action is needed later, stay camelCase, for example `toggleBpmPlusDiagnosticsMarkers`.
- Repeat the exact-name search before the first release and when a peer range is widened.
- Repeat it for `bpmn-extension-synthea-module` and `bpmn-extension-fhir-mapping` once they register services of their own.
