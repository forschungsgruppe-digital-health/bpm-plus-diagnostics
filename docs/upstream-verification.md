# Upstream verification

This page records the upstream facts that the library relies on, and the lowest
supported version of each peer. The facts were read in the published packages
on 2026-12-21. A later check names its date.

The section numbers have gaps. The sections 2, 3, 8 and 9 were removed. The
other numbers are kept, because other pages name them.

- Related: [`collision-scan.md`](collision-scan.md) for the names of the library.

## 1. Summary

- All nine peers start at the one-year baseline. That is the newest stable
  version of each peer published on or before 2025-12-21. For `dmnlint` this is
  version 0.2.0 from 2020. Every range is open at the top. See
  [section 6](#6-lowest-supported-peer-versions).
- The statements of the sections 4 and 5 come from static reading of the
  packages. A path such as `dist/index.esm.js:1501` names a file and a line of
  the published package.
- The test matrix runs both ends of every range. `test/matrix.json` holds the
  versions. See [`testing.md`](testing.md).
- [Section 7](#7-deviations) lists the facts that need care.
- [Section 10](#10-cmmn-linters) records that no CMMN linter exists.

## 4. API reference notes

### 4.1 Lint reports (`@bpmn-io/lint-core` 0.1.1, used by bpmnlint 12 and dmnlint 2)

`Linter#lint(moddleRoot, config?)` returns `Promise<Record<ruleName, AnnotatedReport[]>>`. Rules with zero reports are omitted (`lib/linter.js:353`).

```js
// AnnotatedReport, lib/linter.js:152-158 and lib/types.d.ts:95-100
{
  id?: string,          // moddle element id passed to reporter.report
  message: string,
  path?: (string|number)[],
  ...extraFields,       // anything in the 3rd argument object, unchanged
  meta: rule.meta,      // may be undefined; bpmn-js-bpmnlint reads meta.documentation.url
  category: 'warn' | 'error' | 'info' | 'rule-error'
}
```

A rule that throws yields exactly one report `{ message: e.message, category: 'rule-error' }`. It has **no `id`** and no `meta` (`lib/linter.js:159-167`). The error is also logged with `console.error`.

The rule name is the key of the result map. It is not a field of the report.

Rules run synchronously. Only the resolution of rules and configuration is asynchronous, so `Linter#lint` returns a Promise (`lib/test-rule.js:87-107`, `lib/linter.js:345-356`).

bpmnlint 12.0.0 and 12.1.0 declare Node `>= 24`. 12.1.1 and 12.2.0 declare `>= 20` again. dmnlint 1.0.0 and 2.0.0 declare Node `>= 24`.

Both linters are CommonJS (`"main": "lib/index.js"`, `require(...)`). Both export `{ Linter }`. Constructor options: `{ config?, resolver, transformRule? }`. A missing `resolver` throws.

### 4.2 `propertiesPanel.setDiagnostics` and `propertiesPanel.setErrors` (`@bpmn-io/properties-panel` 3.56.0 to 3.62.0)

Panels older than 3.56.0 are covered in section 5.1.

A diagnostic is `{ severity, message?, action? }`. The severity is `info`, `warning` or `error`. An action is `{ label, ariaLabel?, tooltip?, onClick }` (3.62.0 `dist/index.esm.js:629-643`).

Event payloads:

```js
// new
eventBus.fire('propertiesPanel.setDiagnostics', {
  diagnostics: {
    [entryId]: Array<string | Diagnostic> | string | Diagnostic
  }
});

// deprecated
eventBus.fire('propertiesPanel.setErrors', {
  errors: { [entryId]: string }   // an object with a `message` field is also accepted
});
```

Facts that follow from the source:

- The map is keyed by **entry id only**. There is no element id in the payload. The sender must recompute the map for the selected element.
- Both events write the **same** state. Each event replaces the whole map. A `setErrors` event therefore wipes everything a previous `setDiagnostics` event set, and the reverse holds too.
- The panel does not clear the state on selection change. The state lives in the `PropertiesPanel` component. Stale entries stay until the next event. This is an inference from the code, not a documented guarantee.
- The panel subscribes with `eventBus.on(event, callback)` and no priority (`useEvent`, `:952-964`). That is the diagram-js default priority 1000.
- Normalization (`toDiagnostic`, `:683-700`): a plain string becomes `{ severity: 'error', message }`. An unknown severity becomes `error`. Falsy entries are dropped. A single value is wrapped into an array.
- Several diagnostics per entry are allowed. The panel **renders only the most severe one** (`useDisplayedDiagnostic` → `getMostSevere`, `:710-727` and `:839-841`). Ties go to the first one. An entry's own local validation result competes in the same ranking, and external diagnostics win ties.
- Rendering (`DiagnosticMessage`, `:2083-2111`): wrapper class `bio-properties-panel-error`, `bio-properties-panel-warning` or `bio-properties-panel-info`. Entry state classes are `has-error` and `has-warning`. Info does not mark the entry. The action is a `<button type="button">` with `onClick: action.onClick`, `aria-label: action.ariaLabel` and text `action.label`.
- Icon and text: only an info has an icon, `<svg class="bio-properties-panel-diagnostic-icon">` inside the text element (`:2071-2110`). The wrapper is a direct child of `bio-properties-panel-entry` in all entry types of the package. No other element of the package has one of the three wrapper classes. The FEEL popup and the tooltips render outside of the entry or with other classes. Issue #73 checked it.
- The entry kind `ToggleSwitchEntry` renders no message. The kind `FeelToggleSwitchEntry` does. The stylesheet of the panel pulls a checkbox entry up to the checkbox entry before it with `margin-top: -8px`. Issue #85 checked both in 3.62.0 and in 3.35.1.
- Version differences: 3.56.0 has `DiagnosticAction = { label, tooltip?, onClick }` and a required `message`. `ariaLabel` and the optional `message` exist in 3.60.2 and 3.62.0. The exact introducing version between 3.56.1 and 3.60.2 was not bisected.

### 4.3 `propertiesPanel.showEntry`

It is an event consumed inside `@bpmn-io/properties-panel` (`useShowEntryEvent`, 3.62.0 `:1055-1087`). `bpmn-js-properties-panel` and `dmn-js-properties-panel` never fire it. Hosts fire it.

```js
eventBus.fire('propertiesPanel.showEntry', { id: entryId });
```

The handler compares `event.id === id`, calls `onShow()` (opens the group) and then focuses and selects the input. The JSDoc mentions `context.focus`, but the handler does not read it.

Only a component that calls `useShowEntryEvent(id)` reacts. The input entries of the package do. A component of an extension has to call it itself.

Every entry type of the package puts its id into the attribute `data-entry-id` of its element. The package looks entries up by it in the whole document, for example in `Group` and in `ListItem` (3.62.0 `:1237` and `:1896`, 3.35.1 `:797` and `:1392`). A closed group or a closed list item keeps its entries in the DOM. A stylesheet rule hides the element around them: `bio-properties-panel-group-entries`, `bio-properties-panel-list` or `bio-properties-panel-collapsible-entry-entries`. Issue #84 checked both versions.

### 4.4 `getEntryId` (`bpmn-js-properties-panel` ≥ 5.63.0)

A properties provider may have the method `getEntryId(element, path)`. It returns an entry id or `null`. The service `propertiesPanel` has a method of the same name. It asks the providers from the last to the first and returns the first id (5.65.4 `dist/index.esm.js:1579-1584` and `:1786-1798`).

- Call it as `injector.get('propertiesPanel', false)?.getEntryId(element, path)`. It is not an event.
- `path` is a moddle property path relative to the element's business object. It has the same shape lint rules report.
- The standard BPMN provider resolves **only** `documentation` (`getBpmnEntryId`, `:2014-2028`): `if (property === 'documentation') return 'documentation'; return null;`. The Zeebe and Camunda Platform providers have their own resolvers (`:11051`, `:19843`). They were not inspected in detail.
- Feature-detect the method. `@camunda/linting` does exactly that (`lib/modeler/Linting.js:110-116`).

### 4.5 dmn-js-properties-panel 3.13.1

- No `getEntryId`. No direct use of the diagnostics events.
- It passes its viewer's `eventBus` to `PropertiesPanel` (`dist/index.esm.js:350`). The diagnostics events therefore work when fired on the **DRD viewer's EventBus** and when the host has `@bpmn-io/properties-panel >= 3.56.0`.
- Its stylesheet `dist/assets/properties-panel.css` is an older copy. It colours an error and a warning. It has no rule for the info message and its icon.
- The renderer injects `dmnjs` (the Manager) and listens to `detach` on it.
- Known entry ids in the bundle: `id`, `name`, `documentation`, `description`, `question`, `allowedAnswers`, `typeRef`, `versionTag`, `historyTimeToLive`.

### 4.6 dmn-js 18.2.0 (Manager)

```js
dmnModeler.on('import.done', ({ error, warnings }) => { ... });   // Manager EventBus
dmnModeler.on('views.changed', ({ views, activeView }) => { ... }); // debounced with 0 ms
dmnModeler.on('viewer.created', ({ type, viewer }) => { ... });     // once per view type
dmnModeler.on('import.render.start', ({ view, element }) => { ... });
dmnModeler.on('import.render.complete', ({ view, error, warnings }) => { ... });
```

- A view is `{ element, id, name, type }` with `type` one of `drd`, `decisionTable`, `literalExpression`, `boxedExpression` (`Manager.js:428-433`).
- Switch views with `dmnModeler.open(view)`. It returns a Promise and resolves with `{ warnings }` (`:386-388`, `:484-530`).
- One viewer instance exists per view **type**, created lazily and cached in `_viewers[type]` (`:536-548`). All decision tables share one viewer. Each viewer has its own injector and EventBus.
- Get services with `dmnModeler.getActiveViewer().get('eventBus')`. Both the DRD viewer and the table viewers expose `get` and `on`.
- Every viewer gets the Manager injected as `_parent` and the moddle as `moddle` (`:561-564`). A view module can reach the Manager with `injector.get('_parent')`.
- Per-view modules are configured with `new DmnModeler({ drd: { additionalModules }, decisionTable: { ... }, common: { ... } })` (`:557-560`).
- The DRD viewer includes `diagram-js/lib/features/overlays` and `selection` by default (`dmn-js-drd/lib/Viewer.js:316-317`).
- `import.done` warnings are `[].concat(parseWarnings, result.warnings)`. On a parse error the payload is `{ error: parseError, warnings: parseWarnings }`. DRD importer warnings have the shape `{ message, context }` (`dmn-js-drd/lib/import/Importer.js:27-28`).
- Switching the view calls `clear` and `detach` on the old viewer. Overlays in the DRD are lost on a switch and must be re-created after `import.render.complete` or `views.changed`.

### 4.7 bpmn-js 18.33.1 import

```js
eventBus.on('import.done', ({ error, warnings }) => { ... });
```

- Success: `{ error: null, warnings: aggregatedWarnings }`. Failure: `{ error, warnings: error.warnings }` (`lib/BaseViewer.js:287,297`).
- The typedef says `warnings: string[]`. The real items are **objects**:
  - Lax parse problem: `{ message, error }`. The message has the form `unparsable content <tag> detected\n\tline: N\n\tcolumn: N\n\tnested error: ...` (`moddle-xml@13.0.0` `dist/index.js:714-724`).
  - Unresolved reference: `{ message: 'unresolved reference <id>', element, property, value }` (`moddle-xml` `:754-759`).
  - Importer warning: `{ message, context }` where context is for example `{ element, error }` (`bpmn-js` `lib/import/Importer.js:63`, `lib/import/BpmnTreeWalker.js:100`).
- bpmn-moddle reads with `lax: true` (`bpmn-moddle@10.4.0` `dist/index.js:55`). Content that it cannot parse becomes a warning and no error.

### 4.8 bpmn-js-bpmnlint 0.25.0

Module (`dist/index.esm.js`, end of file):

```js
{ __init__: ['linting', 'lintingEditorActions'], linting: ['type', Linting], lintingEditorActions: ['type', EditorActions] }
```

- Service API: `toggle(newActive?) → boolean`, `isActive()`, `setLinterConfig(cfg)`, `getLinterConfig()`, `lint() → Promise<LintResults>`, `update()`.
- Events it fires:
  - `linting.toggle` with `{ active: boolean }`
  - `linting.configChanged` with no payload
  - `linting.completed` with `{ issues }`
- `issues` is **not** the raw lint result. It is grouped by canvas element id (`_formatIssues`):
  ```js
  {
    [elementId]: Array<AnnotatedReport & {
      rule: string,              // rule name, added by the plugin
      isChildIssue?: true,       // set when report.id has no shape
      actualElementId?: string   // original report.id in that case
    }>
  }
  ```
  For an invisible element `report.id` is **rewritten** to the participant that references the process, or to the root element id. The report objects are mutated in place.
- It lints on `import.done`, `elements.changed`, `linting.configChanged` and `linting.toggle`, each at priority 500. It lints **even when inactive**. `linting.completed` fires in both states. Overlays are created only when active. Nothing happens when `bpmnjs.getDefinitions()` is empty.
- A `rule-error` report has no `id`. It lands under the root element id as a child issue with category `rule-error`. The plugin renders nothing for it and does not count it.
- Overlay type: `'linting'` (`overlays.add(element, 'linting', { position, html, scale: { min: .7 } })`). It is removed with `overlays.remove({ type: 'linting' })`.
- Editor action: `toggleLinting`. It is registered only if the `editorActions` service exists.
- No `aria-*` and no `role` attribute anywhere in the bundle. The overlay icon is a `<div>`.

### 4.8.1 dmn-js-dmnlint 0.2.0

Read in `dist/index.esm.js` of the published package for issue #45. The file
of 0.1.1 was compared.

Module `DrdLinting`, for the DRD view of dmn-js:

```js
{ __init__: ['linting', 'drdLinting', 'drdLintingEditorActions'], linting: ['type', Linting], drdLinting: ['type', DrdLinting], drdLintingEditorActions: ['type', EditorActions] }
```

- Dependencies: `diagram-js ^15.28.1`. Peer: `dmnlint ^2.0.0`. It imports
  `Linter` from dmnlint.
- Config of the view: `linting: { config, resolver }`. The service `linting`
  reads it on `diagram.init`.
- Service `linting`: `setConfig({ config, resolver })`, `getConfig()`,
  `lint(moddleRoot) → Promise<LintResults>`. It fires `linting.configChanged`.
  It has **no** `isActive` and no `toggle`.
- Service `drdLinting`: `isActive()`, `toggle(newActive?) → boolean`,
  `update()`, `lint()`. It injects `_parent`, the dmn-js instance, and lints
  `_parent.getDefinitions()`.
- Events on the event bus of the DRD:
  - `linting.toggle` with `{ active: boolean }`
  - `linting.configChanged` with no payload
  - `linting.completed` with `{ issues }`
- `issues` is grouped by `report.id`. The plugin adds `rule` to every report
  in place. A report with the category `rule-error` gets the id of the root
  element. It sets no `isChildIssue` and no `actualElementId`.
- It listens to `import.done`, `elements.changed`, `linting.configChanged` and
  `linting.toggle`, each at priority 500. It lints **only while active**. This
  differs from bpmn-js-bpmnlint.
- It starts inactive. The initial state is `linting.getConfig().active`. The
  view configuration is read later, on `diagram.init`.
- `toggle(false)` clears the issues and the overlays. It fires no
  `linting.completed`. `diagram.clear` clears them too. dmn-js clears the DRD
  when another view opens.
- A result of a run that a newer run overtook is dropped.
- Overlay type: `'linting'`. CSS prefix `djsl-`.
- Editor action: `toggleLinting`.
- 0.1.1 from 2020-04-09 has the same services and events. It depends on
  `diagram-js ^5.1.1` and peers on `dmnlint ^0.2.0`. The dmn-js baseline needs
  diagram-js 15 (5.6), so the old plugin is no supported partner.

### 4.9 `@camunda/linting` 4.4.0 modeler module

- Registers services `linting` and `lintingAnnotations`. It uses overlay type `'linting'` too.
- Service API: `setErrors(reports)`, `showError(report)`, `activate()`, `deactivate()`, `isActive()`. It has **no** `toggle`, no `lint` and no `linting.completed` event. Reports are a flat array, set by the host.
- Events: listens to `selection.changed` and `lintingAnnotations.click` (`{ report }`). Fires `propertiesPanel.setDiagnostics` and `propertiesPanel.showEntry`.
- It fires `setDiagnostics` with a full map for the selected element on every selection change, also with an empty map. This replaces whatever another sender set before.
- Diagnostic items are `{ severity, message }` only. It sets no action. Category mapping: `error → error`, `warn → warning`, `info → info`. `rule-error` is skipped (`lib/utils/properties-panel.js:20-28`).
- Entry resolution order (`getReportEntryIds`): first `report.paths` or `report.path` through `propertiesPanel.getEntryId`, all-or-nothing. On any miss it falls back to `getEntryIds(report)`. That function returns `report.propertiesPanel.entryIds` when present, else a static Camunda-specific mapping.
- Its own linter returns nothing for a diagram without `modeler:executionPlatform` and `modeler:executionPlatformVersion` (`lib/Linter.js:66-71`). The peers of 4.4.0 are `bpmn-js-properties-panel >= 2.0.0` and `@bpmn-io/properties-panel >= 3.56.0`.
- A report targets an element when `businessObject.id === report.id`, or when the element is a participant whose `processRef.id === report.id`.

### 4.10 `@bpmn-io/theme` 0.3.0

All tokens are declared on `.bio-theme-parent` in `assets/theme.css`. There is one value set. The package has no dark theme and no `prefers-color-scheme` block. Only three versions exist.

The names and values that the library reads are the fallbacks in its stylesheets. `npm run styles` compares them with the installed theme. See [theming.md](theming.md).

Glyph rule, `assets/theme.css:81-83`: "severity markers — a filled shape that stands on its own, so it has to be identifiable by color alone (3:1) and carry a light glyph".

Usage contract from the README: a library does not load the theme at runtime. It copies the tokens it reads into a `.bio-theme-parent { ... }` block of its own stylesheet and puts the class `bio-theme-parent` on every root it renders. Names and values must match the theme exactly.

`bpmn-io-theme-validate <stylesheet...>` (`lib/validate.js`) reads the `--bio-*` declarations of every such block. It reports an unknown name, a value that differs from the theme and a stylesheet without a block. It does not inspect `var(--bio-x, fallback)` outside a block. Deviation D12 says what this library does instead.

### 4.11 diagram-js 15.30.1

Overlays (`lib/features/overlays/Overlays.js`):

```js
const id = overlays.add(elementOrId, type, {
  html: HTMLElement | string,
  position: { top?, right?, bottom?, left? },
  show?: { minZoom?, maxZoom? },
  scale?: { min?, max? } | boolean
});
overlays.get({ element?, type?, id? } | id);
overlays.remove({ element?, type?, id? } | id);
overlays.show(); overlays.hide(); overlays.isShown(); overlays.clear();
```

- `show()` and `hide()` toggle the **whole overlay root**. They affect overlays of every plugin. A counter that hides only its own markers must remove them or hide them by its own CSS class.
- Overlays are removed on `shape.remove`, `connection.remove` and `diagram.clear`.
- `hoverTooltip` service: `add({ container, selector, getContent(target) → VNode|null, getPosition(target) → {x, y, placement?}, showDelay? })`. It binds `mouseover` and `mouseout` only. It has **no focus handling**. The baseline 15.4.0 does not ship this feature at all.
- EventBus: default priority 1000. A listener that returns a value other than `undefined` stops propagation. Returning `false` also prevents the default. `event.stopPropagation()` is available (`lib/core/EventBus.js:457-468`).
- `lib/features/` has no notification or toast service. The banner and the toast of `./host` are therefore renderers of this library.

### 4.12 The hook `usePropertiesPanelErrors` of the FGDH extensions

Read in `bpmn-extension-medical-terminology` 1.0.0-rc.2. `bpmn-extension-fhir-mapping` has a copy of the hook.

- The hook reads the map of the panel with `useErrors()`, merges its own entry ids into it and fires `propertiesPanel.setErrors` with the complete map. It never fires `setDiagnostics`.
- It therefore sends entries again that it only read back from the panel. The mode `owner` subtracts what the adapter sent itself before it stores the rest as the source `external`.
- It listens to `propertiesPanel.setErrors` at the default priority. An interceptor that stops the event hides it from the hook too.
- The extension also fires `medicalTerminology.error` on the event bus when a terminology request fails. The payload carries the element, the error, the operation and the provider id.

See [properties-panel-adapter.md](properties-panel-adapter.md) and [producer-api.md](producer-api.md).

## 5. One-year baseline

The maintainers asked on 2026-12-21 for support of bpmn.io versions that are
one year old, where possible. This section checks the APIs that the library
needs against the newest stable version of each peer on or before 2025-12-21.

### 5.1 `@bpmn-io/properties-panel` 3.35.1

- There is no `propertiesPanel.setDiagnostics`. `grep -c setDiagnostics
  dist/index.esm.js` returns 0.
- The panel consumes `propertiesPanel.setErrors` at `dist/index.esm.js:1071-1078`.
  The handler stores the payload's `errors` object as component state. The
  state feeds `ErrorsContext`.
- Each event replaces the whole map. There is no merge. This matches the newer
  panels.
- The payload is `{ errors: { [entryId]: string } }`. The value is rendered as
  the error text of the entry.
- Entries read their value with `useError(id)` (`:508-513`). An entry with a
  value gets the class `has-error` and a child with the class
  `bio-properties-panel-error`. The child holds the plain text. It has no inner
  element and no icon. The colour comes from the rule
  `.bio-properties-panel-entry .bio-properties-panel-error`.
- The panel subscribes without a priority (`useEvent`, `:536-552`). That is the
  diagram-js default priority 1000. An interceptor with a higher priority runs
  first. This is the same as in 3.62.0.
- `propertiesPanel.showEntry` exists (`useShowEntryEvent`, `:636-662`). The
  payload is `{ id }`.

Consequences for the panel adapter:

- The adapter does not detect the version. `@bpmn-io/properties-panel` exports
  `useDiagnostics` from 3.56.0 on, but the panel is an optional peer that the
  adapter must not import. In the channel `auto` it sends
  `propertiesPanel.setErrors` first and `propertiesPanel.setDiagnostics`
  second. 3.35.1 has no listener for the second event and keeps the errors. A
  panel from 3.56.0 on writes both events into the same state and ends with the
  full map. See [ADR-0003](adr/0003-panel-ownership-and-compatibility-modes.md)
  and [`properties-panel-adapter.md`](properties-panel-adapter.md).
- On a panel without `setDiagnostics` only errors appear, as one text per
  entry without an action. Warnings and infos stay visible in the canvas, the
  findings list and the host channels.

### 5.2 `bpmn-js-properties-panel` 5.45.0

- There is no `getEntryId`. `grep -c 'getEntryId\|setErrors\|setDiagnostics'
  dist/index.esm.js` returns 0.
- The resolution of an entry through `getEntryId` is skipped on this version.
  The fallback ID applies.
- The versions 6.0.0 and 6.0.1 exist on npm. Both are deprecated with the text
  "Do not use, use 5.x instead". The dist-tag `latest` points to 5.65.4. The
  dist-tag `next` points to 6.0.0. The open range `>=5.45.0` admits them. The
  maintainers decided on 2026-12-22 to keep the range open, see
  [section 6](#6-lowest-supported-peer-versions).

### 5.3 `dmn-js-properties-panel` 3.9.0

- No `getEntryId`, no reference to `setErrors`, `setDiagnostics` or
  `showEntry`. This matches 3.13.1.
- It passes its viewer's EventBus to the panel, as 3.13.1 does.

### 5.4 `diagram-js` 15.4.0

- `Overlays` has `add`, `get`, `remove`, `show`, `hide`, `isShown` and `clear`
  (`lib/features/overlays/Overlays.js:226-368`). The options `position`, `show`
  and `scale` exist.
- EventBus default priority is 1000 (`lib/core/EventBus.js:11`).
  `stopPropagation` and the `false` return value behave as in 15.30.1
  (`:462-466`).
- `lib/features/hover-tooltip` and `lib/features/keep-selection-visible` do not
  exist. The marker module must not import `hover-tooltip`. Deviation D14
  already rules it out for accessibility reasons.
- `lib/features/tooltips` and `lib/features/editor-actions` exist.

### 5.5 `bpmn-js` 18.9.1

- `import.done` fires with `{ error: null, warnings }` on success and with
  `{ error, warnings: error.warnings }` on failure (`lib/BaseViewer.js:269,279`).
- It depends on `diagram-js ^15.4.0` and `bpmn-moddle ^9.0.4`.
- bpmn-moddle 9.0.4 reads with `lax: true` (`dist/index.js:55`). It depends on
  `moddle-xml ^11.0.0`. moddle-xml 11.0.0 builds both parser warnings exactly as
  moddle-xml 13.0.0 does (`dist/index.js:714-724` and `:754-759` in both
  versions). The shapes in section 4.7 hold for the baseline.

### 5.6 `dmn-js` 17.5.0

- The Manager creates a private EventBus (`dmn-js-shared/lib/base/Manager.js:35`)
  and emits `import.done` on it (`:120-176`).
- `getDefinitions`, `getActiveView`, `getActiveViewer`, `getView`, `getViews`,
  `on` and `open` exist (`:202-383`). `views.changed` (`:391`) and
  `viewer.created` (`:539`) are emitted.
- Each viewer gets the Manager as `_parent` (`:560`).
- The view ids are `drd`, `decisionTable`, `literalExpression` and
  `boxedExpression` (`dmn-js/lib/Modeler.js`).
- The DRD viewer includes the `selection` and `overlays` modules
  (`dmn-js-drd/lib/Viewer.js:277-278`).
- It depends on `diagram-js ^15.2.0`. dmn-js 18.2.0 depends on
  `diagram-js ^15.28.0`.
- dmn-js is a thin wrapper. It requires its view packages `dmn-js-drd`,
  `dmn-js-shared`, `dmn-js-decision-table`, `dmn-js-literal-expression` and
  `dmn-js-boxed-expression` with a caret range. A plain install of dmn-js
  17.5.0 resolves them to the newest 17.x versions. Those nest a second, newer
  copy of diagram-js below the DRD. The `lowest` set of the test matrix pins
  the view packages to 17.5.0 as companions for that reason.
- **The `ids` companion.** `dmn-js-drd` 17.5.0 imports `ids` but does not
  declare it as a dependency. It needs the default export of `ids` 1.x at the
  top level of `node_modules`. Newer `dmn-js-drd` versions declare `ids`. The
  `lowest` set pins `ids` 1.0.5 as a companion. A host that installs dmn-js
  17.5.0 next to a package that hoists `ids` 3.x cannot bundle the DRD. This
  is an upstream packaging defect. It is independent of this library. [`testing.md`](testing.md) keeps
  the matrix mechanics.

### 5.7 `bpmn-js-bpmnlint` 0.23.0

- `dist/index.esm.js` is byte-identical to the file in 0.25.0. Service
  `linting`, event `linting.completed`, overlay type `linting` and editor action
  `toggleLinting` are the same.
- Peers: `bpmn-js: *`, `diagram-js: *`, `bpmnlint >= 3.2`.

### 5.8 `bpmnlint` 11.7.2

- The linter lives in the package itself (`lib/linter.js`,
  `lib/test-rule.js`). `@bpmn-io/lint-core` did not exist yet. Its first
  version dates from 2026-10-15.
- The categories are the same: `off`, `warn`, `error`, `info` and `rule-error`
  (`lib/linter.js:52-62`).
- `reporter.report(id, message, path)` has the same behaviour
  (`lib/test-rule.js:54-75`). An array becomes `path`. An object is spread into
  the report.
- `engines.node` is `>= 20`. The package depends on `bpmn-moddle ^9.0.1`.
- A lint source can accept results of bpmnlint 11 and 12 alike.

### 5.9 `dmnlint`

- The only stable versions on or before the cut-off are 0.1.0, 0.1.1 and 0.2.0.
  The newest is 0.2.0 from 2020-03-30.
- dmnlint 0.2.0 knows only the categories `off`, `warn` and `error`
  (`lib/linter.js:3-7`). It declares Node `>= 8`.
- dmnlint 1.0.0 (2026-05-20) still knows only `off`, `warn` and `error` (`lib/linter.js:3-7`).
  It has no `info` and no `rule-error` category. A rule that throws yields a
  report with the category `error` and the message prefix `Rule error: `
  (`lib/linter.js:68-77`). Its reports carry no `meta`.
- dmnlint 2.0.0 is the only version built on `@bpmn-io/lint-core`.
- Issue #17 read `lib/linter.js` and `lib/test-rule.js` of 0.2.0 and 1.0.0.
  Both are the same code. `Linter#lint(moddleRoot)` resolves with
  `{ [ruleName]: Array<{ id, message, category }> }`. That is the shape of
  dmnlint 2.0.0 without `path`, `meta` and further fields.
  `reporter.report(id, message)` drops a third argument.
- The category of a report is `categoryMap[value] || value`
  (`lib/linter.js`, `parseRuleValue`). A rule that is configured as `info`
  therefore yields the category `info` in 0.2.0 as well.
- `lib/index.js` of 0.2.0 requires the linter only. The command line
  dependencies `chalk`, `meow` and `cli-table` are not loaded in a browser
  bundle.

### 5.10 `@camunda/linting` 3.45.0 (test only)

- The baseline version fires `propertiesPanel.setErrors` on
  `selection.changed` (`lib/modeler/Linting.js:16,79`). It does not fire
  `setDiagnostics`.
- 4.4.0 fires `setDiagnostics` and peers on `@bpmn-io/properties-panel >= 3.56.0`.
- Matrix case d therefore runs 3.45.0 with `setErrors` in the `lowest` set and
  4.4.0 with `setDiagnostics` in the `latest` set. `test/matrix.json` pins both
  as a companion. Each one shares the bpmnlint of its set.
- Both versions resolve a report through `propertiesPanel.entryIds` without
  Camunda specific data.

### 5.11 Packages without a baseline version

- `@bpmn-io/theme` first appeared on 2026-09-10. This is not a peer. The
  library copies the token values as fallbacks (K8). Version 0.3.0 is a
  devDependency since issue #16. `npm run styles` compares every fallback with
  it. See [theming.md](theming.md).

## 6. Lowest supported peer versions

Every peer range starts at its baseline. "Baseline" is the newest stable version
published on or before 2025-12-21, taken from the npm `time` field. Section 5
shows for each peer why the baseline works.

`@camunda/linting` is not a peer. It is a test fixture. The baseline set uses
3.45.0 and the current set uses 4.4.0.

### The `dmnlint` floor

- The `lowest` set runs the tests of the dmnlint source against dmnlint 0.2.0
  (5.9).
- A rule that throws is a `rule-error` in 2.0.0 only. Older versions report an
  error without an element. [dmn.md](dmn.md) describes the difference.
- The editor plugin `dmn-js-dmnlint` is no peer of this library. The dmnlint
  source adopts its results by feature detection. Version 0.2.0 runs with the
  `latest` set only. See section 4.8.1.
- dmnlint 1.0.0 and 2.0.0 declare Node `>= 24`. The checks of this repository
  pass on Node 22 too, with the engine warning of npm for dmnlint 2.0.0.

### Features that need a newer peer

| Feature | Needs | Behaviour below that version |
|---|---|---|
| Warnings and infos in the panel | `@bpmn-io/properties-panel >= 3.56.0` | Only errors reach the panel, through `setErrors`. |
| Action button on a diagnostic | `@bpmn-io/properties-panel >= 3.56.0` | No action in the panel. The findings list shows the action of an application finding only. |
| Entry resolution through `propertiesPanel.getEntryId` | `bpmn-js-properties-panel >= 5.63.0` | The step is skipped. The fallback ID applies. |

### State of `package.json` and the tested baseline

Issue #4 moved the peer ranges to the floors above. `test/matrix.json` is the
single source for the tested versions. Its `lowest` set is the one-year
baseline. `test/unit/peer-matrix.test.js` fails when a `peerDependencies` range
does not start at the `lowest` version.

| Peer | `peerDependencies` range | `lowest` set | `latest` set |
|---|---|---|---|
| diagram-js | `>=15.4.0` | 15.4.0 | 15.30.1 |
| bpmn-js | `>=18.9.1` | 18.9.1 | 18.33.1 |
| dmn-js | `>=17.5.0` | 17.5.0 | 18.2.0 |
| @bpmn-io/properties-panel | `>=3.35.1` | 3.35.1 | 3.62.0 |
| bpmn-js-properties-panel | `>=5.45.0` | 5.45.0 | 5.65.4 |
| dmn-js-properties-panel | `>=3.9.0` | 3.9.0 | 3.13.1 |
| bpmn-js-bpmnlint | `>=0.23.0` | 0.23.0 | 0.25.0 |
| bpmnlint | `>=11.7.2` | 11.7.2 | 12.2.0 |
| dmnlint | `>=0.2.0` | 0.2.0 | 2.0.0 |

- CI runs the unit and the browser tests against both sets. No floor had to be
  raised above the baseline.
- The `lowest` set needs companions next to the peers. They are the dmn-js view
  packages at 17.5.0 and `ids` 1.0.5. Section 5.6 gives the reasons.
- Every range is open at the top. The maintainers decided this on 2026-12-22,
  see [the decisions](open-questions.md).
- A floor that fails later is raised to the first working version. The reason
  is added to this section.

## 7. Deviations

These facts differ from what the documentation of upstream or a first reading
suggests. Each one shaped the code. The ids are kept, because other pages name
them. A missing id belonged to a statement that this page no longer makes or
that section 4 or 5 holds.

| ID | Topic | Finding |
|---|---|---|
| D4 | Service name `linting` | The name does not identify bpmn-js-bpmnlint. `@camunda/linting/modeler` and dmn-js-dmnlint register the same service name and the same overlay type. The lint sources find a plugin by its behaviour. |
| D10 | Shared state | `setErrors` and `setDiagnostics` write the same state from 3.56.0 on. Each event erases the data of the other. The mode `owner` intercepts both. |
| D12 | Theme usage contract | Upstream copies tokens into a `.bio-theme-parent` block, and `bpmn-io-theme-validate` fails a stylesheet without one. The stylesheets of this library keep inline fallbacks, ship no block and set no `bio-theme-parent` class. `npm run styles` compares the fallbacks with the installed theme and runs the validator on a generated block. See [ADR-0006](adr/0006-theme-tokens-through-fallbacks.md) and [theming.md](theming.md). |
| D14 | `hoverTooltip` is mouse-only | The service of diagram-js binds `mouseover` and `mouseout` only and is absent in 15.4.0. The markers have their own hover and focus handling. |
| D19 | Undeclared `ids` dependency | `dmn-js-drd` 17.5.0 imports `ids` without declaring it. The `lowest` set pins `ids` 1.0.5 as a companion. See section 5.6. |

## 10. CMMN linters

Issue #57 asked for a CMMN lint source next to the BPMN and the DMN lint source,
if a CMMN linter exists. **None was found.** A linter means here what bpmnlint
and dmnlint are: a package that runs configurable rules on a model and returns
reports.

- Date of the check: 2026-12-22.
- npm, `npm view`. 17 names answer with `E404 Not Found`, among them
  `cmmnlint`, `cmmn-lint`, `cmmn-linter`, `cmmn-js-cmmnlint`, `cmmn-js-lint`,
  `@bpmn-io/cmmnlint` and `@camunda/cmmnlint`.
- npm, `npm search` for `cmmnlint`, `cmmn lint`, `cmmn linter`,
  `cmmn validation` and `cmmn`. The results hold no linter.
- GitHub, search for repositories and code with `cmmnlint` and `cmmn-lint`. The
  only results are two scripts of one repository. They call a command
  `camunda-cmmn-lint`, for which npm has no package.
- The organisation bpmn-io has the repositories `bpmnlint`, `dmnlint`,
  `feel-lint` and `lint-core`. It has none for CMMN.

The CMMN repositories of bpmn-io are archived: `cmmn-js`, `cmmn-moddle`,
`cmmn-js-properties-panel`, `cmmn-js-examples` and `cmmn-font`. The last push to
one of them dates from 2022-09-04. The last release of `cmmn-js` is 0.20.0 from
2020-05-26. It depends on `diagram-js ^4.0.1`.

Three packages of other authors come close. None is a linter in the sense above.
Their published descriptions and public sources were read. Nothing was
installed or executed.

| Package | What it does | Why it is no linter |
|---|---|---|
| `@jylups/cmmn-js` 0.26.1 (2026-11-27) | A fork of cmmn-js with diagram-js 15. Its service `problems` explains the import warnings and fires `problems.changed`. A host can register functions with `addCheck`. | It ships no rules, no rule configuration and no reports. |
| `@jylups/cmmn-lens-server` 0.5.0 (2026-12-01) | A server for a viewer of local files. Its tool `validate` finds XML errors, duplicate ids and unresolved references. | It is a command with fixed checks and no library entry. |
| `@bladelabs/cmmn-zod` 0.5.1 (2026-04-27) | Generates Zod schemas from the CMMN 1.1 metamodel. | A schema checks the shape of data. |

The library therefore has no adapter for CMMN.
[ADR-0004](adr/0004-name-scope-and-naming-conventions.md) keeps CMMN out of
scope until a maintained CMMN editor for bpmn.io exists. Whether the fork
`@jylups/cmmn-js` is one is an open point for the maintainers. It has one npm
maintainer and a release history of two weeks.
