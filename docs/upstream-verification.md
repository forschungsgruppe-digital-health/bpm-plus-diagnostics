# Upstream verification

This report records every upstream fact the library builds on. Each fact has a
status and the evidence for it. The report also derives the lowest supported
version of each peer.

- Date of the check: 2026-12-21.
- Covers: specification section 3 ("Geprüfte Fakten") and the maintainer
  requirement of 2026-12-21 in issue #3.
- Related: [`collision-scan.md`](collision-scan.md) for requirement K1.

## 1. Summary

- 48 facts were checked. 45 are confirmed. 3 deviate. None is unverifiable.
- The deviations are listed in [section 7](#7-deviations).
- The library targets bpmn.io versions that are one year old. The baseline is
  the newest stable version of each peer published on or before 2025-12-21.
- All nine peers start at the baseline. For `dmnlint` this is version 0.2.0
  from 2020. Issue #17 proved it with the dmnlint source.
  `bpmn-js-properties-panel` starts at the baseline and needs an upper bound
  below 6. See
  [section 6](#6-lowest-supported-peer-versions).
- The statements of sections 3 to 5 come from static reading of published
  packages. No upstream code was executed for them.
- The test matrix of issue #4 has since run the floors (K5). The peer ranges in
  `package.json` start at the `lowest` set of `test/matrix.json`. See
  [section 6](#6-lowest-supported-peer-versions) and
  [`testing.md`](testing.md).

## 2. Method

- Versions, publish dates, engines and dependency ranges come from `npm view`
  against the public npm registry.
- Sources were fetched with `npm pack --ignore-scripts` and extracted into a
  scratch directory outside the repository. Nothing was installed into the
  repository. Nothing from the tarballs was executed.
- File paths in the evidence columns are relative to the extracted package
  directory. A notation like `:1501` is a line number in that file.
- The baseline was computed from the `time` field of each package. Only stable
  versions of the form `x.y.z` count.
- The bpmnlint CHANGELOG is not part of the tarball. It was read from the
  public GitHub repository.

The status values have a fixed meaning.

| Status | Meaning |
|---|---|
| confirmed | The fact holds as stated. |
| deviates | The fact does not hold, or holds only in part. The deviation is described in section 7. |
| unverifiable | The fact could not be checked with the available sources. |

## 3. Claim table

### 3.1 Facts from specification section 3

| # | Claim (spec section 3) | Status | Evidence |
|---|---|---|---|
| 1a | bpmnlint latest is 12.2.0 | confirmed | `npm view bpmnlint version` → `12.2.0` (published 2026-11-20). |
| 1b | bpmnlint requires Node 24 | deviates | `package.json:64-66` of 12.2.0: `"engines": { "node": ">= 20" }`. Registry history: 12.0.0 and 12.1.0 declared `>= 24`. 12.1.1 and 12.2.0 declare `>= 20`. 11.15.0 declares `>= 20`. The public CHANGELOG states for 12.1.1 that it restores the Node 20 support removed in 12.0.0. See deviation D1. |
| 1c | bpmnlint builds on `@bpmn-io/lint-core` 0.1.x | confirmed | Dependency `"@bpmn-io/lint-core": "^0.1.1"`. `lib/linter.js`: `const { createLinter } = require('@bpmn-io/lint-core/lib/linter'); module.exports = createLinter(require('./product'));`. `lib/test-rule.js` re-exports `@bpmn-io/lint-core/lib/test-rule`. |
| 2 | dmnlint is 2.0.0 and depends on `@bpmn-io/lint-core ^0.1.0` | confirmed | `npm view dmnlint` → 2.0.0 (2026-10-16), dependency `"@bpmn-io/lint-core": "^0.1.0"`. Note: `engines.node` is `>= 24` (`package.json:47-49`). The same holds for dmnlint 1.0.0. |
| 3a | Lint rules run synchronously | confirmed | `@bpmn-io/lint-core@0.1.1` `lib/test-rule.js:87-107`: `testRule` calls the synchronous `traverse(...)` and returns `reporter.messages` directly. `lib/linter.js:345-356` collects reports in a plain `forEach`. Only rule and config resolution is asynchronous. `Linter#lint` returns a Promise. |
| 3b | `reporter.report(id, message, pathOrData)` passes extra fields through | confirmed | `lib/test-rule.js:54-75`. An array becomes `{ id, message, path }`. An object is spread: `report = { ...report, ...path }`. |
| 3c | Categories `error`, `warn`, `info`, `rule-error` | confirmed | `lib/linter.js:54-64`: `categoryMap = { 0: 'off', 1: 'warn', 2: 'error', 3: 'info' }` and `ruleErrorCategory = 'rule-error'`. |
| 4a | `@bpmn-io/properties-panel` ≥ 3.56.0 has `propertiesPanel.setDiagnostics` | confirmed | 3.55.0 `dist/index.esm.js` has zero matches for `setDiagnostics`. 3.56.0 `dist/index.esm.js:1501`: `useEvent('propertiesPanel.setDiagnostics', onSetDiagnostics, eventBus);`. Latest is 3.62.0 (2026-12-11) and has the same code at `:1530`. |
| 4b | Diagnostics carry `error`, `warning`, `info` and exactly one optional `action` | confirmed | 3.62.0 `dist/index.esm.js:629-643`: `Severity = 'info'|'warning'|'error'`, `Diagnostic = { severity, message?, action? }`. `action` is a single object, not a list. Shape details are in section 4.2. |
| 4c | `setErrors`, `useError`, `useErrors` are deprecated | confirmed | 3.62.0 `:916` `@deprecated use useDiagnostics instead` (useError). `:935` `@deprecated use useAllDiagnostics instead` (useErrors). `:1532` comment: `deprecated: setErrors is a shorthand for setDiagnostics`. |
| 4d | Both events replace the whole map | confirmed | 3.62.0 `:1526-1537`. Both handlers call the same `setDiagnostics(...)` state setter with a fresh map. There is no merge. |
| 5 | `bpmn-js-properties-panel` ≥ 5.63.0 has `PropertiesProvider#getEntryId(element, path)` and `propertiesPanel.getEntryId` | confirmed | 5.62.0 `dist/index.esm.js` has zero matches for `getEntryId`. 5.63.0 has it at `:1846` (renderer) and `:4385` (BPMN provider). Latest is 5.65.4 (2026-11-20). `propertiesPanel.getEntryId` is a method of the `propertiesPanel` service, not an event. |
| 6 | `dmn-js-properties-panel` 3.13.1: no `getEntryId`, no `setDiagnostics`/`setErrors`, peer `@bpmn-io/properties-panel >=3.7` | confirmed | Latest is 3.13.1 (2026-12-01). `grep -c 'getEntryId\|setDiagnostics\|setErrors\|useError\|showEntry' dist/index.esm.js` → 0. Peers: `dmn-js >=13`, `diagram-js >= 14.3.1`, `@bpmn-io/properties-panel >=3.7`. |
| 7a | dmn-js 18.2.0 views: DRD, decision table, boxed and literal expression | confirmed | `dmn-js@18.2.0` (2026-12-17) `lib/Modeler.js` `_getViewProviders()` returns ids `drd`, `decisionTable`, `literalExpression`, `boxedExpression`. DRD viewer imports `Diagram from 'diagram-js'`. Decision table viewer `extends Table` from `table-js`. `table-js@9.4.0` peer: `diagram-js ^11.3.0 \|\| ^12 \|\| ^13 \|\| ^14 \|\| ^15`. |
| 7b | `import.done` is fired by the Manager, not by a view's EventBus | confirmed | `dmn-js-shared@18.2.0` `lib/base/Manager.js:120,134,148,168,176`: `self._emit('import.done', { error, warnings })`. `_emit` fires on `this._eventBus`, a private `new EventBus()` created in the Manager constructor (`:35`). |
| 8a | bpmn-js: `import.done` on the EventBus with `{ error, warnings }` | confirmed | `bpmn-js@18.33.1` `lib/BaseViewer.js:287`: `this._emit('import.done', { error: null, warnings: aggregatedWarnings });`. Failure path `:297`: `this._emit('import.done', { error, warnings: error.warnings });`. |
| 8b | bpmn-moddle reads with `lax: true` | confirmed | `bpmn-moddle@10.4.0` `dist/index.js:55`: `var reader = new Reader(assign({ model: this, lax: true }, options));`. |
| 9a | bpmn-js-bpmnlint is 0.25.0 | confirmed | `npm view` → 0.25.0 (2026-10-14). |
| 9b | Code identical with 0.24.0 | deviates | `diff -rq` of both tarballs: only `package.json` and `dist/assets/css/bpmn-js-bpmnlint.css` differ. `dist/index.esm.js` and `dist/index.js` are identical. The 0.25.0 stylesheet adopts `--bio-*` tokens. `dist/index.esm.js` of 0.23.0 is byte-identical to 0.25.0 as well. See deviation D3. |
| 9c | Peers bpmn-js ≥ 18.30, diagram-js ≥ 15.27 | confirmed | 0.25.0 peers: `bpmn-js >= 18.30`, `bpmnlint >= 3.2`, `diagram-js >= 15.27`. 0.24.0 had `bpmn-js: *`, `diagram-js: *`. |
| 9d | Service `linting`, event `linting.completed`, overlays without ARIA | confirmed | `dist/index.esm.js`: module `{ __init__: ['linting', 'lintingEditorActions'], linting: ['type', Linting], ... }`. `this._eventBus.fire('linting.completed', { issues: issues })`. `grep 'aria\|role='` → no match. |
| 10a | `@camunda/linting` is 4.4.0 | confirmed | `npm view` → 4.4.0 (2026-10-27). |
| 10b | Modeler module registers `linting` | confirmed | `lib/modeler/index.js`: `__init__: ['linting', 'lintingAnnotations']`. It also uses overlay type `'linting'` (`lib/modeler/LintingAnnotations.js:54`). |
| 10c | Fires `setDiagnostics` on `selection.changed` | confirmed | `lib/modeler/Linting.js:19`: `eventBus.on('selection.changed', () => this._update());`. `:89-91` fires `propertiesPanel.setDiagnostics`. It also fires on `setErrors(reports)`, `activate()` and `deactivate()`. |
| 10d | Resolves entries via `propertiesPanel.entryIds` or `path`/`getEntryId` | confirmed | `lib/utils/properties-panel.js:131-152` (`getReportEntryIds`) and `:176-185` (`getEntryIds`). The order is described in section 4.9. |
| 10e | Its linter only works with Camunda diagrams | confirmed | `lib/Linter.js:66-71`: returns `[]` when `modeler:executionPlatform` or `modeler:executionPlatformVersion` is missing. |
| 10f | Reference only, no dependency | confirmed | This is a design decision, not an upstream fact. The checkable part holds: `@camunda/linting` is neither a dependency nor a peer of this repository. Since issue #18 it is a devDependency for the test of matrix case d. The peers of 4.4.0 are `bpmn-js-properties-panel >= 2.0.0` and `@bpmn-io/properties-panel >= 3.56.0`. |
| 11a | `@bpmn-io/theme` is 0.3.0 | confirmed | `npm view` → 0.3.0 (2026-09-24). Only three versions exist. |
| 11b | Tokens `--bio-danger*`, `--bio-warning*`, `--bio-info*`, `--bio-success`, marker tokens with glyph rule | confirmed | `assets/theme.css:59-87`. The full list with values is in section 4.10. There is no dark variant in the package. |
| 11c | Tool `bpmn-io-theme-validate` | confirmed | `package.json`: `"bin": { "bpmn-io-theme-validate": "bin/validate.js" }`. Logic in `lib/validate.js`. |
| 12a | diagram-js is 15.30.1 | confirmed | `npm view` → 15.30.1 (2026-11-18). |
| 12b | Overlays, tooltips, hover tooltip | confirmed | `lib/features/overlays/`, `lib/features/tooltips/`, `lib/features/hover-tooltip/` in 15.30.1. The baseline 15.4.0 has no `hover-tooltip` directory. See section 5. |
| 12c | No notification service | confirmed | `lib/features/` has no notification or toast directory. `grep -rli 'notification\|toast' lib` → no match. |
| 13a | cmmn-js 0.20.0 from 2020-05-26 | confirmed | `npm view cmmn-js time` → `0.20.0 2020-05-26`. It depends on `diagram-js ^4.0.1`. |
| 13b | No cmmnlint on npm | confirmed | `npm view cmmnlint` → `E404 Not Found`. [Section 10](#10-cmmn-linters) holds the wider check of 2026-12-22. |
| 14a | Template checker requires `^(@[^/]+\/)?(bpmn-js-\|bpmnlint-plugin-)` | confirmed | Template state, commit `6da89a8`: `tools/check-package-conventions.mjs:11` holds `const NAME_RE = /^(@[^/]+\/)?(bpmn-js-\|bpmnlint-plugin-)/;`. The target name does not match. Issue #1 resolves this with an allow-list. |
| 14b | CI and `engines` are on Node 22 | confirmed | Template state, commit `6da89a8`: `package.json:7-9` `"node": ">=22"`. `.github/workflows/validate.yml:16`, `pages.yml:32`, `release-please.yml:40` use `node-version: '22'`. The devcontainer image is `javascript-node:22`. Issue #1 moves all of them to Node 24. |

### 3.2 Facts from the maintainer requirement in issue #3

The cut-off date is 2025-12-21. Evidence is the `time` field of `npm view <package> time`.

| # | Claim (issue #3) | Status | Evidence |
|---|---|---|---|
| B1 | diagram-js baseline is 15.4.0 | confirmed | 15.4.0 was published on 2025-09-23. The next stable version is newer than the cut-off. |
| B2 | bpmn-js baseline is 18.9.1 | confirmed | Published on 2025-11-21. |
| B3 | dmn-js baseline is 17.5.0 | confirmed | Published on 2025-12-18. |
| B4 | `@bpmn-io/properties-panel` baseline is 3.35.1 | confirmed | Published on 2025-12-19. 3.36.0 followed on 2026-01-14. |
| B5 | bpmn-js-properties-panel baseline is 5.45.0 | confirmed | Published on 2025-12-18. 5.46.0 followed on 2026-01-08. |
| B6 | dmn-js-properties-panel baseline is 3.9.0 | confirmed | Published on 2025-12-18. 3.10.0 followed on 2026-02-05. |
| B7 | bpmn-js-bpmnlint baseline is 0.23.0 | confirmed | Published on 2025-02-19. 0.24.0 followed on 2026-02-02. |
| B8 | bpmnlint baseline is 11.7.2 | confirmed | Published on 2025-12-12. |
| B9 | `propertiesPanel.setDiagnostics` arrived in 3.56.0 on 2026-09-29 | confirmed | 3.56.0 was published on 2026-09-29. 3.55.0 (2026-09-11) has zero matches for `setDiagnostics`. |
| B10 | `getEntryId` arrived in 5.63.0 on 2026-07-29 | confirmed | 5.63.0 was published on 2026-07-29. 5.62.0 (2026-07-24) has zero matches for `getEntryId`. |
| B11 | bpmnlint 12 requires Node 24 | deviates | Only 12.0.0 and 12.1.0 declare `engines.node >= 24`. 12.1.1 and 12.2.0 declare `>= 20`. See deviation D2. |

### 3.3 Test tooling

The spec table does not list these facts. They were checked in addition.

| Package | Latest | Node requirement (`engines.node`) | Note |
|---|---|---|---|
| vitest | 5.1.2 | `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0` | Peer `vite ^6.4.0 \|\| ^7.0.0 \|\| ^8.0.0`. Optional peers include `jsdom *` and `@vitest/browser-playwright 5.1.2`. |
| @vitest/browser | 5.1.2 | none declared | Peer `vitest 5.1.2` (exact). |
| @vitest/browser-playwright | 5.1.2 | none declared | This is the Playwright provider package in the current major. Peers `vitest 5.1.2` and `playwright *`. It depends on `@vitest/browser 5.1.2`. The package exists since `4.0.0-beta.14`. |
| jsdom | 31.3.0 | `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0` | The same range applies to jsdom 30.0.0 and 31.0.0. |
| playwright | 1.66.1 | `>=20` | |

The binding minimum Node for the test stack is therefore 22.22.2 (jsdom), or 24.15.0 on the Node 24 line.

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

Both linters are CommonJS (`"main": "lib/index.js"`, `require(...)`). Both export `{ Linter }`. Constructor options: `{ config?, resolver, transformRule? }`. A missing `resolver` throws.

### 4.2 `propertiesPanel.setDiagnostics` and `propertiesPanel.setErrors` (`@bpmn-io/properties-panel` 3.56.0 to 3.62.0)

Panels older than 3.56.0 are covered in section 5.1.

Typedef, 3.62.0 `dist/index.esm.js:629-643`:

```js
/**
 * @typedef { 'info'|'warning'|'error' } Severity
 *
 * @typedef {Object} DiagnosticAction
 * @property {String} label - label of the action button
 * @property {String} [ariaLabel] - accessible name of the action button, to tell apart multiple actions with the same label
 * @property {String|import('preact').ComponentChildren} [tooltip] - tooltip shown on hover/focus of the action button
 * @property {Function} onClick - callback invoked when the action is triggered
 *
 * @typedef {Object} Diagnostic
 * @property {Severity} severity
 * @property {String} [message]
 * @property {DiagnosticAction} [action]
 */
```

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
- Consumption, 3.62.0 `:1526-1537`:
  ```js
  const [diagnostics, setDiagnostics] = useState({});
  const onSetDiagnostics = ({ diagnostics }) => setDiagnostics(normalizeDiagnostics(diagnostics));
  useEvent('propertiesPanel.setDiagnostics', onSetDiagnostics, eventBus);
  const onSetErrors = ({ errors }) => setDiagnostics(toDiagnosticsMap(errors));
  useEvent('propertiesPanel.setErrors', onSetErrors, eventBus);
  ```
- Both events write the **same** state. Each event replaces the whole map. A `setErrors` event therefore wipes everything a previous `setDiagnostics` event set, and the reverse holds too.
- The panel does not clear the state on selection change. The state lives in the `PropertiesPanel` component. Stale entries stay until the next event. This is an inference from the code, not a documented guarantee.
- The panel subscribes with `eventBus.on(event, callback)` and no priority (`useEvent`, `:952-964`). That is the diagram-js default priority 1000.
- Normalization (`toDiagnostic`, `:683-700`): a plain string becomes `{ severity: 'error', message }`. An unknown severity becomes `error`. Falsy entries are dropped. A single value is wrapped into an array.
- Several diagnostics per entry are allowed. The panel **renders only the most severe one** (`useDisplayedDiagnostic` → `getMostSevere`, `:710-727` and `:839-841`). Ties go to the first one. An entry's own local validation result competes in the same ranking, and external diagnostics win ties.
- Rendering (`DiagnosticMessage`, `:2083-2111`): wrapper class `bio-properties-panel-error`, `bio-properties-panel-warning` or `bio-properties-panel-info`. Entry state classes are `has-error` and `has-warning`. Info does not mark the entry. The action is a `<button type="button">` with `onClick: action.onClick`, `aria-label: action.ariaLabel` and text `action.label`.
- Icon and text: only an info has an icon, `<svg class="bio-properties-panel-diagnostic-icon">` inside the text element (`:2071-2110`). The wrapper is a direct child of `bio-properties-panel-entry` in all entry types of the package. No other element of the package has one of the three wrapper classes. The FEEL popup and the tooltips render outside of the entry or with other classes. Issue #73 checked it.
- The entry kind `ToggleSwitchEntry` renders no message. The kind `FeelToggleSwitchEntry` does. The stylesheet of the panel pulls a checkbox entry up to the checkbox entry before it with `margin-top: -8px`. Issue #85 checked both in 3.62.0 and in 3.35.1.
- Group badge: `useGroupDiagnostic(entries)` picks the most severe diagnostic over the group's entry ids (`:1250`). Dot classes are `bio-properties-panel-dot--error` and `bio-properties-panel-dot--warning` (`:1316-1328`). List groups use `bio-properties-panel-list-badge--error|--warning` (`:1920-1921`).
- Legacy bridge: `errorsContext` is derived from the diagnostics (`createErrors`, `:1651-1663`). It contains only severity `error` and only the message string. Old consumers of `useError`/`useErrors` keep working.
- Version differences: 3.56.0 has `DiagnosticAction = { label, tooltip?, onClick }` and a required `message`. `ariaLabel` and the optional `message` exist in 3.60.2 and 3.62.0. The exact introducing version between 3.56.1 and 3.60.2 was not bisected.
- Exports in 3.62.0 include `DiagnosticMessage`, `DiagnosticsContext`, `ErrorsContext`, `useDiagnostics`, `useAllDiagnostics`, `useDisplayedDiagnostic`, `useDiagnosticClass`, `useError`, `useErrors`, `useShowEntryEvent`.

### 4.3 `propertiesPanel.showEntry`

It is an event consumed inside `@bpmn-io/properties-panel` (`useShowEntryEvent`, 3.62.0 `:1055-1087`). `bpmn-js-properties-panel` and `dmn-js-properties-panel` never fire it. Hosts fire it.

```js
eventBus.fire('propertiesPanel.showEntry', { id: entryId });
```

The handler compares `event.id === id`, calls `onShow()` (opens the group) and then focuses and selects the input. The JSDoc mentions `context.focus`, but the handler does not read it. `@camunda/linting` fires it inside a `setTimeout` after changing the selection (`lib/modeler/Linting.js:52-56`), with a TODO that names a panel timing issue.

Only a component that calls `useShowEntryEvent(id)` reacts. The input entries of the package do. A component of an extension has to call it itself.

Every entry type of the package puts its id into the attribute `data-entry-id` of its element. The package looks entries up by it in the whole document, for example in `Group` and in `ListItem` (3.62.0 `:1237` and `:1896`, 3.35.1 `:797` and `:1392`). A closed group or a closed list item keeps its entries in the DOM. A stylesheet rule hides the element around them: `bio-properties-panel-group-entries`, `bio-properties-panel-list` or `bio-properties-panel-collapsible-entry-entries`. Issue #84 checked both versions.

### 4.4 `getEntryId` (`bpmn-js-properties-panel` ≥ 5.63.0)

Provider contract, 5.65.4 `dist/index.esm.js:1579-1584`:

```js
/**
 * @typedef { {
 *   getGroups: (element: djs.model.Base) => (groups: Group[]) => Group[],
 *   getEntryId?: (element: djs.model.Base, path: (string|number)[]) => string|null
 * } } PropertiesProvider
 */
```

Service method on `BpmnPropertiesPanelRenderer`, registered as `propertiesPanel` (`:1786-1798`):

```js
getEntryId(element, path) {
  const providers = this._getProviders().slice().reverse();
  for (const provider of providers) {
    if (typeof provider.getEntryId !== 'function') { continue; }
    const entryId = provider.getEntryId(element, path);
    if (entryId) { return entryId; }
  }
  return null;
}
```

- Call it as `injector.get('propertiesPanel', false)?.getEntryId(element, path)`. It is not an event. A comment in `@camunda/linting` calls it an event, which is wrong.
- `path` is a moddle property path relative to the element's business object. It has the same shape lint rules report.
- The standard BPMN provider resolves **only** `documentation` (`getBpmnEntryId`, `:2014-2028`): `if (property === 'documentation') return 'documentation'; return null;`. The Zeebe and Camunda Platform providers have their own resolvers (`:11051`, `:19843`). They were not inspected in detail.
- Feature-detect the method. `@camunda/linting` does exactly that (`lib/modeler/Linting.js:110-116`).
- The peers of 5.65.4 are `bpmn-js >= 11.5`, `diagram-js >= 11.9`, `@bpmn-io/properties-panel >= 3.42.0`, `camunda-bpmn-js-behaviors >= 0.4`. The panel package itself contains no reference to `setDiagnostics` or `setErrors`. Those come from the host's `@bpmn-io/properties-panel` version.

### 4.5 dmn-js-properties-panel 3.13.1

- No `getEntryId`. No direct use of the diagnostics events.
- It passes its viewer's `eventBus` to `PropertiesPanel` (`dist/index.esm.js:350`). The diagnostics events therefore work when fired on the **DRD viewer's EventBus** and when the host has `@bpmn-io/properties-panel >= 3.56.0`.
- Its stylesheet `dist/assets/properties-panel.css` is an older copy. It colours an error and a warning. It has no rule for the info message and its icon.
- The README documents the module only under `drd.additionalModules`.
- The renderer injects `dmnjs` (the Manager) and listens to `detach` on it.
- Known entry ids in the bundle: `id`, `name`, `documentation`, `description`, `question`, `allowedAnswers`, `typeRef`, `versionTag`, `historyTimeToLive`. Group ids include `general`, `documentation`, `variable`.

### 4.6 dmn-js 18.2.0 (Manager)

```js
dmnModeler.on('import.done', ({ error, warnings }) => { ... });   // Manager EventBus
dmnModeler.on('views.changed', ({ views, activeView }) => { ... }); // debounced with 0 ms
dmnModeler.on('viewer.created', ({ type, viewer }) => { ... });     // once per view type
dmnModeler.on('import.render.start', ({ view, element }) => { ... });
dmnModeler.on('import.render.complete', ({ view, error, warnings }) => { ... });
```

- A view is `{ element, id, name, type }` with `type` one of `drd`, `decisionTable`, `literalExpression`, `boxedExpression` (`Manager.js:428-433`).
- `getViews()`, `getActiveView()`, `getView(element)`, `getActiveViewer()`, `getDefinitions()` are public.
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
- `import.parse.complete` fires before rendering with `{ error, definitions, elementsById, references, warnings }`.
- bpmn-js 18.33.1 depends on `diagram-js ^15.30.0` and `bpmn-moddle ^10.3.1`. bpmn-moddle 10.4.0 depends on `moddle-xml ^13.0.0`.

### 4.8 bpmn-js-bpmnlint 0.25.0

Module (`dist/index.esm.js`, end of file):

```js
{ __init__: ['linting', 'lintingEditorActions'], linting: ['type', Linting], lintingEditorActions: ['type', EditorActions] }
```

- Peer imports: `bpmnlint` (`Linter`), `min-dash`, `min-dom`, `diagram-js/lib/util/EscapeUtil`, `bpmn-js/lib/util/ModelUtil`.
- Config: `linting: { active?: boolean, bpmnlint?: { config, resolver } }`. `setLinterConfig` throws unless both `config` and `resolver` are present.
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
- Toggle button: `<button class="bjsl-button bjsl-button-inactive" title="Toggle linting overlays">` appended to `canvas.getContainer()`. State classes `bjsl-button-error|warning|success|inactive`. Label `{errors} Errors, {warnings} Warnings` or `No Issues`.
- CSS classes: `bjsl-overlay`, `bjsl-issues-top-right`, `bjsl-issues-bottom-right`, `bjsl-icon`, `bjsl-icon-error|warning|info`, `bjsl-dropdown`, `bjsl-dropdown-content`, `bjsl-issues`, `bjsl-current-element-issues`, `bjsl-child-issues`, `bjsl-issue-heading`, `bjsl-id-hint`, `bjsl-button*`. List items use the unprefixed classes `error`, `warning`, `info`, `icon`, `message`, `rule`.
- CSS variables: `--bjsl-color-error|warning|success|info`, `--bjsl-font-color`, `--bjsl-font-family`, `--bjsl-font-size`. The 0.25.0 stylesheet reads `--bio-danger`, `--bio-danger-marker`, `--bio-warning-marker`, `--bio-success-marker`, `--bio-info`, `--bio-info-marker` and others on `.bio-theme-parent`.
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
- 0.1.1 has the same services and events. It depends on `diagram-js ^5.1.1`
  and peers on `dmnlint ^0.2.0`.

### 4.9 `@camunda/linting` 4.4.0 modeler module

- Registers services `linting` and `lintingAnnotations`. It uses overlay type `'linting'` too.
- Service API: `setErrors(reports)`, `showError(report)`, `activate()`, `deactivate()`, `isActive()`. It has **no** `toggle`, no `lint` and no `linting.completed` event. Reports are a flat array, set by the host.
- Events: listens to `selection.changed` and `lintingAnnotations.click` (`{ report }`). Fires `propertiesPanel.setDiagnostics` and `propertiesPanel.showEntry`.
- It fires `setDiagnostics` with a full map for the selected element on every selection change, also with an empty map. This replaces whatever another sender set before.
- Diagnostic items are `{ severity, message }` only. It sets no action. Category mapping: `error → error`, `warn → warning`, `info → info`. `rule-error` is skipped (`lib/utils/properties-panel.js:20-28`).
- Entry resolution order (`getReportEntryIds`): first `report.paths` or `report.path` through `propertiesPanel.getEntryId`, all-or-nothing. On any miss it falls back to `getEntryIds(report)`. That function returns `report.propertiesPanel.entryIds` when present, else a static Camunda-specific mapping.
- A report targets an element when `businessObject.id === report.id`, or when the element is a participant whose `processRef.id === report.id`.
- CSS classes use the prefix `cl-` (`cl-overlay-root`, `cl-icon`, `cl-icon-<category>`).

### 4.10 `@bpmn-io/theme` 0.3.0

All tokens are declared on `.bio-theme-parent` in `assets/theme.css`. There is one value set. The package has no dark theme and no `prefers-color-scheme` block.

| Token | Default value |
|---|---|
| `--bio-danger` | `hsl(360, 100%, 45%)` |
| `--bio-danger-hover` | `hsl(360, 100%, 40%)` |
| `--bio-danger-text` | `hsl(360, 100%, 35%)` |
| `--bio-danger-surface` | `hsl(360, 100%, 92%)` |
| `--bio-danger-surface-subtle` | `hsl(360, 100%, 97%)` |
| `--bio-warning` | `hsl(35, 84%, 62%)` |
| `--bio-warning-hover` | `hsl(35, 84%, 57%)` |
| `--bio-warning-text` | `hsl(39, 100%, 33%)` |
| `--bio-warning-surface` | `hsl(38, 100%, 96%)` |
| `--bio-success` | `hsl(150, 86%, 44%)` |
| `--bio-info` | `hsl(205, 100%, 40%)` |
| `--bio-info-hover` | `hsl(205, 100%, 35%)` |
| `--bio-info-text` | `hsl(205, 100%, 35%)` |
| `--bio-info-surface` | `hsl(205, 100%, 95%)` |
| `--bio-info-on-inverted` | `hsl(218, 100%, 74%)` |
| `--bio-danger-marker` | `var(--bio-danger)` |
| `--bio-warning-marker` | `hsl(28, 100%, 45%)` |
| `--bio-success-marker` | `hsl(150, 86%, 30%)` |
| `--bio-info-marker` | `var(--bio-info)` |
| `--bio-focus-ring-danger` | `hsla(360, 100%, 45%, 0.35)` |
| `--bio-focus-ring-warning` | `hsla(35, 84%, 62%, 0.35)` |

Other tokens a findings UI will likely read: `--bio-surface` `hsl(0, 0%, 100%)`, `--bio-surface-overlay` `hsl(0, 0%, 100%)`, `--bio-surface-subtle` `hsl(225, 10%, 97%)`, `--bio-text` `hsl(225, 10%, 15%)`, `--bio-text-subtle` `hsl(225, 10%, 35%)`, `--bio-text-on-primary` `hsl(0, 0%, 100%)`, `--bio-border` `hsl(225, 10%, 75%)`, `--bio-border-subtle` `hsl(225, 10%, 85%)`, `--bio-focus` `hsl(205, 100%, 40%)`, `--bio-focus-ring` `hsla(205, 100%, 40%, 0.35)`, `--bio-shadow` `hsla(0, 0%, 0%, 30%)`, `--bio-radius-sm|md|lg` `2px|3px|4px`.

Glyph rule, `assets/theme.css:81-83`: "severity markers — a filled shape that stands on its own, so it has to be identifiable by color alone (3:1) and carry a light glyph".

Usage contract from the README:

- A library does not load the theme at runtime. It copies the tokens it reads into its own stylesheet inside a `.bio-theme-parent { ... }` block.
- The library puts the class `bio-theme-parent` on every root it renders, including popups attached to `document.body`.
- Names and values must match the theme exactly.

`bpmn-io-theme-validate <stylesheet...>` (`lib/validate.js`):

- It reads every `.bio-theme-parent { ... }` block of the stylesheet and every `--bio-*` declaration in it.
- It reports a name that the theme does not define.
- It reports a value that differs from the theme after whitespace normalization.
- It reports a stylesheet with **no** `.bio-theme-parent` block.
- Exit code 1 on problems, 2 on missing arguments. It does not inspect `var(--bio-x, fallback)` usages outside that block.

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
- `tooltips` service: `add({ position: {x, y}, html, type?, timeout?, show? })`, `remove(id)`, `show()`, `hide()`. It is canvas-positioned and reacts to mouse events only.
- `hoverTooltip` service: `add({ container, selector, getContent(target) → VNode|null, getPosition(target) → {x, y, placement?}, showDelay? })`. It binds `mouseover` and `mouseout` only. It has **no focus handling**. The baseline 15.4.0 does not ship this feature at all.
- EventBus: default priority 1000. A listener that returns a value other than `undefined` stops propagation. Returning `false` also prevents the default. `event.stopPropagation()` is available (`lib/core/EventBus.js:457-468`).

## 5. One-year baseline

The maintainer requirement of 2026-12-21 asks for support of bpmn.io versions
that are one year old, where possible. This section checks the APIs the library
needs against the baseline versions.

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
- Groups read the whole map with `useErrors()` (`:810-811`). A group with at
  least one affected entry shows `bio-properties-panel-dot--error` (`:876`).
  List groups use `bio-properties-panel-list-badge--error` (`:1507`).
- The panel subscribes without a priority (`useEvent`, `:536-552`). That is the
  diagram-js default priority 1000. An interceptor with a higher priority runs
  first. This is the same as in 3.62.0.
- `propertiesPanel.showEntry` exists (`useShowEntryEvent`, `:636-662`). The
  payload is `{ id }`.
- `useError` and `useErrors` carry no deprecation note in this version.

Consequences for the panel adapter:

- Do not parse a version string. `@bpmn-io/properties-panel` exports
  `useDiagnostics` from 3.56.0 on. The export is absent in 3.35.1. The adapter
  cannot use it, because the panel is an optional peer that it must not
  import.
- Issue #7 therefore needs no detection. In the default channel `auto` the
  adapter sends `propertiesPanel.setErrors` first and
  `propertiesPanel.setDiagnostics` second. 3.35.1 has no listener for the
  second event and keeps the errors. A panel from 3.56.0 on writes both events
  into the same state and ends with the full map. The host can force one event
  with the option `channel`. The browser tests prove both paths on the `lowest`
  and the `latest` set. See
  [ADR-0003](adr/0003-panel-ownership-and-compatibility-modes.md) and
  [`properties-panel-adapter.md`](properties-panel-adapter.md).
- On a panel without `setDiagnostics` only the `setErrors` event has an effect.
  That channel carries one error text per entry. It carries no severity and
  no action.
- Warnings and infos do not appear in such a panel. They stay visible in the
  canvas, the findings list and the host channels.
- Sketch items 4 and 5 work on the baseline for errors. Sketch item 6 (warning
  with action) and item 7 (hint at an entry) need 3.56.0 or newer.
- Several error findings on one entry must be reduced to one string.

### 5.2 `bpmn-js-properties-panel` 5.45.0

- There is no `getEntryId`. `grep -c 'getEntryId\|setErrors\|setDiagnostics'
  dist/index.esm.js` returns 0.
- Peers: `@bpmn-io/properties-panel >= 3.7`, `bpmn-js >= 11.5`,
  `diagram-js >= 11.9`, `camunda-bpmn-js-behaviors >= 0.4`.
- Entry resolution step 3 is skipped on this version. The order continues with
  the fallback ID.
- The versions 6.0.0 and 6.0.1 exist on npm. Both are deprecated with the text
  "Do not use, use 5.x instead". The dist-tag `latest` points to 5.65.4. The
  dist-tag `next` points to 6.0.0. A range like `>=5.45.0` would admit the
  deprecated line.

### 5.3 `dmn-js-properties-panel` 3.9.0

- No `getEntryId`, no reference to `setErrors`, `setDiagnostics` or
  `showEntry`. This matches 3.13.1.
- Peers: `@bpmn-io/properties-panel >=3.7`, `diagram-js >= 14.3.1`,
  `dmn-js >=13`.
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
  is an upstream packaging defect. It is independent of this library. This
  note was first recorded in [`testing.md`](testing.md), which keeps the
  matrix mechanics.

### 5.7 `bpmn-js-bpmnlint` 0.23.0

- `dist/index.esm.js` is byte-identical to the file in 0.25.0. Service
  `linting`, event `linting.completed`, overlay type `linting` and editor action
  `toggleLinting` are the same.
- Peers: `bpmn-js: *`, `diagram-js: *`, `bpmnlint >= 3.2`.
- 0.23.0 was published on 2025-02-19. No other version falls between it and
  the cut-off date.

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
- dmnlint 1.0.0 was published on 2026-05-20. It declares Node `>= 24`. It does
  not depend on `@bpmn-io/lint-core`.
- dmnlint 1.0.0 still knows only `off`, `warn` and `error` (`lib/linter.js:3-7`).
  It has no `info` and no `rule-error` category. A rule that throws yields a
  report with the category `error` and the message prefix `Rule error: `
  (`lib/linter.js:68-77`). Its reports carry no `meta`.
- dmnlint 2.0.0 is the only version built on `@bpmn-io/lint-core`.
- `dmn-js-dmnlint` 0.2.0 (2026-10-22), the editor plugin, peers on
  `dmnlint ^2.0.0`.
- The baseline of the plugin is `dmn-js-dmnlint` 0.1.1 from 2020-04-09. It peers
  on `dmnlint ^0.2.0` and depends on `diagram-js ^5.1.1`. The dmn-js baseline
  depends on `diagram-js ^15.2.0` (5.6). The old plugin is therefore no
  supported partner.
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
- Test case d therefore needs two setups. The baseline set uses 3.45.0 with
  `setErrors`. The current set uses 4.4.0 with `setDiagnostics`.
- Issue #18 runs both. `test/matrix.json` pins the two versions as a
  companion. 3.45.0 depends on bpmnlint `^11.7.1` and 4.4.0 on bpmnlint
  `^12.0.0`. Each one shares the bpmnlint of its set.
- Both versions resolve a report through `propertiesPanel.entryIds` without
  Camunda specific data. 4.4.0 sends a list of diagnostics per entry. The
  panel adapter keeps each of them.

### 5.11 Packages without a baseline version

- `@bpmn-io/theme` first appeared on 2026-09-10. This is not a peer. The
  library copies the token values as fallbacks (K8). Version 0.3.0 is a
  devDependency since issue #16. `npm run styles` compares every fallback with
  it. See [theming.md](theming.md).
- `@bpmn-io/lint-core` first appeared on 2026-10-15. It is reached only through
  bpmnlint 12 and dmnlint 2.

## 6. Lowest supported peer versions

The table derives one floor per peer. "Baseline" is the newest stable version
published on or before 2025-12-21, taken from the npm `time` field.

| Peer | Baseline | Published | Derived floor | Justification |
|---|---|---|---|---|
| diagram-js | 15.4.0 | 2025-09-23 | `>=15.4.0` | The Overlays API and the EventBus semantics used by the library are present (5.4). bpmn-js 18.9.1 depends on `^15.4.0`. The library must not import `hover-tooltip`. |
| bpmn-js | 18.9.1 | 2025-11-21 | `>=18.9.1` | `import.done` has the same payload (5.5). No other bpmn-js API is version-sensitive for the library. |
| dmn-js | 17.5.0 | 2025-12-18 | `>=17.5.0` | The Manager events and methods used by the library are present (5.6). |
| @bpmn-io/properties-panel | 3.35.1 | 2025-12-19 | `>=3.35.1` | `setErrors` and `showEntry` work (5.1). `setDiagnostics` is feature-detected. Warnings, infos and actions in the panel need 3.56.0. |
| bpmn-js-properties-panel | 5.45.0 | 2025-12-18 | `>=5.45.0 <6` | The panel works without `getEntryId` (5.2). `getEntryId` is feature-detected and available from 5.63.0. The 6.x line is deprecated upstream and must stay excluded. |
| dmn-js-properties-panel | 3.9.0 | 2025-12-18 | `>=3.9.0` | The package has no diagnostics API of its own in any version (5.3). It only passes the EventBus to the panel. |
| bpmn-js-bpmnlint | 0.23.0 | 2025-02-19 | `>=0.23.0` | The JavaScript is byte-identical to 0.25.0 (5.7). |
| bpmnlint | 11.7.2 | 2025-12-12 | `>=11.7.2` | Report shape and categories equal bpmnlint 12 (5.8). |
| dmnlint | 0.2.0 | 2020-03-30 | `>=0.2.0` | The report shape fits the dmnlint source (5.9). Issue #17 tests it in the `lowest` set. `info` and `rule-error` are full features of 2.0.0 only. |

`@camunda/linting` is not a peer. It is a test fixture. The baseline set uses
3.45.0 and the current set uses 4.4.0.

### The `dmnlint` floor

Issue #4 raised the floor to 2.0.0, because the dmnlint source did not exist
yet. Issue #17 built the source and lowered the floor to the baseline.

- The source takes the linter from the host. It reads `id`, `message` and
  `category` of a report. Every dmnlint version delivers them (5.9).
- The `lowest` set runs the unit and the browser tests of the source against
  dmnlint 0.2.0.
- dmnlint 1.0.0 has the linter code of 0.2.0. It is inside the range and not
  part of the matrix.
- A rule that throws is a `rule-error` in 2.0.0 only. Older versions report an
  error without an element. [dmn.md](dmn.md) describes the difference.
- The editor plugin `dmn-js-dmnlint` is no peer of this library. Its version
  constraints do not bind the range. Since issue #45 the dmnlint source
  adopts its results by feature detection. Version 0.2.0 runs with the
  `latest` set only. See section 4.8.1.
- dmnlint 1.0.0 and 2.0.0 declare Node `>= 24`. dmnlint 0.2.0 declares
  Node `>= 8`. The development of this repository uses Node 24. Its checks
  pass on Node 22 too, with the engine warning of npm for dmnlint 2.0.0.

### Why `bpmn-js-properties-panel` gets an upper bound

- The versions 6.0.0 and 6.0.1 are newer by semver than 5.65.4. They are older
  by date (February 2026) and deprecated by the maintainers.
- An open range would let a package manager resolve the deprecated line.
- The bound can be lifted when a supported 6.x line is released and tested.

### Features that need a newer peer

| Feature | Needs | Behaviour below that version |
|---|---|---|
| Warnings and infos in the panel (sketch items 6 and 7) | `@bpmn-io/properties-panel >= 3.56.0` | Only errors reach the panel, through `setErrors`. |
| Action button on a diagnostic (sketch item 6) | `@bpmn-io/properties-panel >= 3.56.0` | No action in the panel. The findings list shows the action of an application finding only. |
| `action.ariaLabel` and optional `message` | later than 3.56.0, present in 3.60.2 | The fields are ignored by older panels. |
| Entry resolution through `propertiesPanel.getEntryId` | `bpmn-js-properties-panel >= 5.63.0` | The step is skipped. The fallback ID applies. |
| Theme tokens in the bpmn-js-bpmnlint overlays | `bpmn-js-bpmnlint >= 0.25.0` | Older stylesheets use their own colours. |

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
- The upper bound `<6` for `bpmn-js-properties-panel` is proposed above but not
  applied. The range in `package.json` is open. The maintainers decide. See
  [`open-questions.md`](open-questions.md).
- A floor that fails later is raised to the first working version. The reason
  is added to this section.

## 7. Deviations

### 7.1 Facts that deviate

| ID | Claim | What was found | Impact |
|---|---|---|---|
| D1 | bpmnlint 12.2.0 requires Node 24 (claim 1b). | bpmnlint 12.2.0 declares `engines.node >= 20`. Only 12.0.0 and 12.1.0 declare `>= 24`. The CHANGELOG entry for 12.1.1 says it restores Node 20 support. | None for this repository, which runs on Node 24. Consumers on Node 20 or 22 can use bpmnlint 12.1.1 or newer. |
| D2 | bpmnlint 12 requires Node 24 (claim B11). | Same finding as D1. The statement holds for 12.0.0 and 12.1.0 only. | The Node requirement is no reason to prefer bpmnlint 11 over 12. |
| D3 | bpmn-js-bpmnlint 0.25.0 is identical with 0.24.0 (claim 9b). | The JavaScript is identical. The stylesheet differs because 0.25.0 adopts `--bio-*` tokens. The peer ranges differ too. | None for the adapter logic. Visual tests must not assume equal colours across both versions. |

### 7.2 Facts that hold but need care

These points do not contradict the spec table. They refine it. Each one changes
how a later issue must be implemented.

| ID | Topic | Finding | Affects |
|---|---|---|---|
| D4 | Service name `linting` | The name does not identify bpmn-js-bpmnlint. `@camunda/linting/modeler` and dmn-js-dmnlint register the same service name and the same overlay type. Detection needs a feature check, for example `typeof linting.toggle === 'function'` together with a registered `lintingEditorActions` service. | K3, issues #8 and #11 |
| D5 | Linting while inactive | bpmn-js-bpmnlint lints even when its overlays are off. `linting.completed` fires in both states. Marker suppression must check `linting.isActive()` and listen to `linting.toggle`. | K3, issue #11 |
| D6 | Rewritten ids | `linting.completed` carries reports whose `id` was replaced by a participant or root id. The original id is in `actualElementId`. A source must use `actualElementId ?? id`. | issue #8 |
| D7 | Reach of `getEntryId` | The standard BPMN provider resolves only a path that ends in `documentation`. Step 3 of the resolution order helps mainly with Zeebe, Camunda or custom providers. The fallback ID carries most of the load. | issue #7 |
| D8 | Resolution order | `@camunda/linting` tries `path` with `getEntryId` first and `propertiesPanel.entryIds` second. The spec puts `entryIds` first. Mixed setups can resolve one report to different entries. | issue #7, ADR-0003 |
| D9 | Shape of the diagnostics map | The payload is `{ diagnostics: { [entryId]: Diagnostic[] } }` with `Diagnostic = { severity, message?, action? }`. The panel shows only the most severe diagnostic per entry. | issues #7 and #15 |
| D10 | Shared state | `setErrors` and `setDiagnostics` write the same state from 3.56.0 on. Each event erases the data of the other. Owner mode has to intercept both. | K2, issue #7 |
| D11 | Latest panel version | `@bpmn-io/properties-panel` latest is 3.62.0. The spec cites 3.60.2 as the inspected file. The relevant code is unchanged. | none |
| D12 | Theme usage contract | `@bpmn-io/theme` has one value set and no dark variant. Upstream copies tokens into a `.bio-theme-parent` block. `bpmn-io-theme-validate` fails a stylesheet without such a block. K8 asks for `var(--bio-x, fallback)` and no global selectors. Resolved in issue #16: the stylesheets keep inline fallbacks and ship no block. The library sets no `bio-theme-parent` class. `npm run styles` compares the fallbacks with the installed theme and runs `bpmn-io-theme-validate` on a generated block. See [ADR-0006](adr/0006-theme-tokens-through-fallbacks.md) and [theming.md](theming.md). | K8, issue #16 |
| D13 | Import warnings are objects | The bpmn-js typedef says `string[]`. Real items are objects with a `message` field. The toast must read `warning.message`. | issues #9 and #14 |
| D14 | `hoverTooltip` is mouse-only | The diagram-js service binds `mouseover` and `mouseout` only. It is also absent in 15.4.0. The marker module needs its own hover and focus handling. | issue #11 |
| D15 | Node floor of the test stack | vitest 5.1.2 needs Node `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0`. jsdom 31.3.0 needs `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0`. On the Node 24 line the floor is 24.15.0. | issue #4 |
| D16 | Deprecated 6.x line | `bpmn-js-properties-panel` 6.0.0 and 6.0.1 are deprecated. An open peer range admits them. | section 6 |
| D17 | `@camunda/linting` at the baseline | 3.45.0 fires `setErrors`, not `setDiagnostics`. | test case d, issue #18 |
| D18 | Node requirement of dmnlint | dmnlint 1.0.0 and 2.0.0 declare `engines.node >= 24`. The spec table does not mention this. Consumers that install one of these versions need Node 24 for their tooling. The browser bundle is not affected by `engines`. dmnlint 0.2.0 declares Node `>= 8` and is inside the peer range since issue #17. | issue #17 |
| D19 | Undeclared `ids` dependency | `dmn-js-drd` 17.5.0 imports `ids` without declaring it. The `lowest` set pins `ids` 1.0.5 as a companion. See section 5.6. | issue #4, test matrix |

## 8. Not verified

- Runtime behaviour of any package, as far as the tests of this repository do
  not exercise it. The findings of sections 3 to 5 come from static reading.
- The Zeebe and Camunda Platform `getEntryId` resolvers.
- The exact version that introduced `action.ariaLabel` and the optional
  `message`. It lies between 3.56.1 and 3.60.2.
- moddle-xml versions between 11.0.0 and 13.0.0. Only these two were compared.
- Versions between the baseline and the latest release, except where a row
  names them.
- The table and expression viewers of dmn-js 17.5.0.

## 9. Error and warning paths of the FGDH consumers

The library has three named consumers. This section records where each one
produces errors and warnings today. Private source code is described, not
quoted.

### 9.1 `bpmn-extension-fhir-mapping` (private)

State: commit `307fef5` (branch `fix/foundation-review`), package version
0.1.0. The package is not published. The default branch holds only the initial
commit. All work lives on unmerged, stacked branches. Section 9.1.1 covers the
branches that were pushed after this check.

At commit `307fef5` the extension has no user-facing error path in the editor.
A search for
`setErrors`, `useError`, `setDiagnostics`, `eventBus.fire`, `console.warn` and
`import.done` in `extension/src` returns nothing. The properties-panel module
and the diagram module are empty placeholders without services.

| Location | Mechanism | Severity | Suggested finding scope |
|---|---|---|---|
| `extension/lint/bpmnlint-plugin-fhir-mapping/rules/mapping-in-container.js` | bpmnlint rule. One report when a mapping element sits outside its expected container. No `path`. | `error` | `element` through the bpmnlint source |
| `…/rules/mapping-requires-id.js` | bpmnlint rule. Two reports: missing or invalid id, and duplicate id on the same element. No `path`. | `error` | `element`. `entry` once the rule reports `path` or `propertiesPanel.entryIds`. |
| `…/rules/mapping-requires-target.js` | bpmnlint rule. Three reports: no target, unknown kind, profile kind without a profile. No `path`. | `error` | same |
| `…/rules/element-mapping-requires-path.js` | bpmnlint rule. One report for an element mapping without a FHIR path. The report carries no moddle `path`. | `error` | same |
| `…/rules/fhir-extension-requires-url.js` | bpmnlint rule. One report for a FHIR extension without a URL. No `path`. | `error` | same |
| `extension/lint/bpmnlint-plugin-fhir-mapping/index.js` | Plugin configuration `recommended`. All five rules are set to `error`. | – | – |
| `.bpmnlintrc` | Extends `bpmnlint:recommended`, `bpmnlint:correctness` and the plugin configuration. Used by the CLI only. There is no in-editor linting. | – | – |
| `extension/src/services/MappingModeling.js` | The editing helpers throw `TypeError` on invalid input (id, target, kind, arrays) and on a missing modeling context. About 15 throw sites. English, untranslated. No UI catches them today. | exception | `entry` when a future panel catches a validation error at a field. Programming errors stay exceptions and are no findings. |
| `extension/src/services/MappingHelper.js` | One `TypeError` for a wrong element type. | exception | none. Programming error. |
| `extension/src/config/mapping-config.js` | The configuration factory throws `TypeError` on invalid host configuration. About 13 throw sites. Thrown at setup time. | exception | `application`, if a host chooses to catch and report it |
| `demo/src/main.js` | Two `console.error` calls, after a failed import and after a failed export. Import warnings are ignored. | console only | `diagram` through the import source. The demo is the host. |
| bpmn-moddle import of `fm:` content | Generic moddle warnings in `import.done`. The extension adds no handling. | `warning` | `diagram` or `element` through the import source |

Planned error sources, named in its documentation and not implemented at
commit `307fef5`:

- FHIR package loading from a package registry and the catalog search. This
  will produce request errors similar to `medicalTerminology.error`.
- A dangling reference from a mapping to a deleted terminology annotation.
- FHIR export.

#### 9.1.1 Unmerged feature branches (re-checked during review)

Two branches were pushed on 2026-12-21 after the check above. Both stack on
`307fef5`. Neither is merged. Their content can still change.

- `feat/fhir-xml-export`, commit `30dbfdd`.
- `feat/properties-panel-diagram`, commit `c489a8a`. It contains the export
  branch.

These branches add real error and warning paths.

| Location | Mechanism | Severity | Suggested finding scope |
|---|---|---|---|
| `extension/src/properties-panel/usePropertiesPanelError.js` | A hook with the same name and design as the one in medical-terminology. It reads the panel map with `useErrors()`, merges its own entries and fires `propertiesPanel.setErrors` with the complete map. It also listens on `propertiesPanel.setErrors` at default priority. It never fires `setDiagnostics`. | `error` | `entry` |
| Mapping list, catalog search and package list entries | Fire the event `fhirMapping.error` on the EventBus when an operation fails. The payload carries the element, the error and the operation (`search`, `loadPackage`, `add`, `update`, `remove`). The same failure is also shown as an entry error through the hook. The text goes through `translate`. | `error` | `entry`. `application` for a failed package load. |
| `extension/src/properties-panel/error-contract.js` | Declares the stable entry IDs and event names. Hosts may rely on them. | – | – |
| `extension/src/export/index.js` | The FHIR export returns a `warnings` array next to its result. Each warning has a `code`, a `message` and, where known, an `elementId`. Nothing shows them in the editor. | `warning` | `element` when `elementId` is set, else `diagram` |
| `extension/src/diagram/` | The comment visibility service throws `Error` when it is toggled without a modeler or when a generated comment cannot be connected. | exception | none. Programming error. |

Entry IDs used with `setErrors`: `fhir-mapping`, `fhir-mapping-search` and
`fhir-mapping-packages`.

The lint plugin is unchanged on these branches. It still has the five rules
listed above.

Points the panel adapter must handle:

- A host that loads medical-terminology and fhir-mapping has **two**
  independent `setErrors` senders. Each one resends entries it read back from
  the panel. Owner mode must attribute a resent entry to its first sender and
  must not count it twice.
- Both hooks restore errors that another sender displaced. An adapter that
  rewrites the map can trigger a resend. The loop guard of owner mode must
  cover this case, not only the adapter's own event.
- The extension peers on `@bpmn-io/properties-panel >=3.0.0`. It uses the
  deprecated `useError` and `useErrors` hooks. It works on the baseline panel
  3.35.1.

Consequences for K6:

- At commit `307fef5` the extension can join the test matrix only as a passive
  neighbour (moddle descriptor plus empty modules) and through its lint rules.
- Once the branches of 9.1.1 are merged, there is something to migrate. The
  hook maps to `set(source, …)` with scope `entry`, exactly as planned for
  medical-terminology. `fhirMapping.error` maps to a producer like the one for
  `medicalTerminology.error`. The export warnings map to a source of their own.
- The integration guide should cover both extensions with one migration path.
  It can also recommend reporting `path` in the lint rules.
- Test case c (K2 with `setErrors`) should gain a variant with two `setErrors`
  senders once fhir-mapping can be installed.
- The repository is private and the package is unpublished. An automated test
  needs credentials. Until then the extension counts as checked, not automated.

### 9.2 `bpmn-extension-medical-terminology` (public)

State: local checkout, commit `9fbeb32`, package version 1.0.0-rc.2.

| Location | Mechanism | Severity | Suggested finding scope |
|---|---|---|---|
| `extension/src/properties-panel/usePropertiesPanelError.js` | The hook `usePropertiesPanelErrors` fires `propertiesPanel.setErrors` with the complete map. It merges its own entry IDs into the map it read from the panel with `useErrors()`. It never fires `setDiagnostics`. | `error` | `entry` |
| Properties panel entries | Fire `medicalTerminology.error` on the EventBus when a terminology request fails. The payload carries the element, the error, the operation and the provider id. | by `kind` | `application` |
| Providers, adapters and configuration | `console.warn` with the prefix `[terminology]`. Never shown to the user. | console only | none |
| Lint rule `annotation-requires-id` | bpmnlint rule. Reports the element id without a `path`. Runs through the CLI only. | `error` | `element` |

Entry IDs used with `setErrors`: `medical-terminology`, `annotation-id`,
`annotation-search` and `annotation-form`.

Points the panel adapter must handle:

- The hook resends entries it merely read back from the panel. Owner mode must
  subtract what it sent itself before it stores the rest as source `external`.
- fhir-mapping ships a second copy of this hook on an unmerged branch (9.1.1).
- The hook listens on `setErrors` at default priority. An interceptor that
  stops propagation also hides the event from the hook.
- The extension's workspace installs `@bpmn-io/properties-panel` 3.40.6. That
  version predates `setDiagnostics`. This consumer exercises the `setErrors`
  fallback of section 5.1.

### 9.3 `bpmn-extension-synthea-module` (public)

State: default branch, commit `3422221`.

- The repository still holds the unmodified extension template. The package
  name is `bpmn-js-my-extension`.
- It has no error or warning path. It registers one properties provider and one
  template lint rule.
- It will be re-checked when the extension gets its own code.

## 10. CMMN linters

Issue #57 asked for a CMMN lint source next to the BPMN and the DMN lint source,
if a CMMN linter exists. **None was found.** A linter means here what bpmnlint
and dmnlint are: a package that runs configurable rules on a model and returns
reports.

- Date of the check: 2026-12-22.
- npm, `npm view`. These names answer with `E404 Not Found`: `cmmnlint`,
  `cmmn-lint`, `cmmn-linter`, `cmmn-validator`, `cmmn-js-cmmnlint`,
  `cmmn-js-cmmn-lint`, `cmmn-js-lint`, `cmmn-js-linting`, `cmmn-js-validator`,
  `cmmnlint-utils`, `cmmnlint-loader`, `cmmnlint-pack-config`,
  `rollup-plugin-cmmnlint`, `@bpmn-io/cmmnlint`, `@camunda/cmmnlint`,
  `@camunda/cmmn-lint`, `camunda-cmmn-lint`.
- npm, `npm search` for `cmmnlint`, `cmmn lint`, `cmmn linter`,
  `cmmn validation` and `cmmn`. The results hold no linter.
- GitHub, search for repositories with `cmmnlint` and `cmmn-lint`. No result.
- GitHub, search for code. `cmmnlint` has no result. `cmmn-lint` has two results
  in scripts of one repository. They call a command `camunda-cmmn-lint`, for
  which npm has no package.
- The organisation bpmn-io has the repositories `bpmnlint`, `dmnlint`,
  `feel-lint` and `lint-core`. It has none for CMMN.

The CMMN repositories of bpmn-io are archived.

| Repository | Archived | Last push |
|---|---|---|
| `bpmn-io/cmmn-js` | yes | 2020-10-14 |
| `bpmn-io/cmmn-moddle` | yes | 2020-10-15 |
| `bpmn-io/cmmn-js-properties-panel` | yes | 2021-10-19 |
| `bpmn-io/cmmn-js-examples` | yes | 2022-09-04 |
| `bpmn-io/cmmn-font` | yes | 2019-08-29 |

Three packages of other authors come close. None is a linter in the sense above.
Their published descriptions and public sources were read. Nothing was
installed or executed.

| Package | What it does | Why it is no linter |
|---|---|---|
| `@jylups/cmmn-js` 0.26.1 (2026-11-27) | A fork of cmmn-js with diagram-js 15. Its service `problems` explains the import warnings. It fires `problems.changed`. A host can register functions with `addCheck`. | It ships no rules, no rule configuration and no reports of a linter. The checks of a host are plain functions. |
| `@jylups/cmmn-lens-server` 0.5.0 (2026-12-01) | A server for a viewer of local files. Its tool `validate` finds XML errors, duplicate ids and unresolved references. | It has a command and no library entry. The checks are fixed and need no editor. |
| `@bladelabs/cmmn-zod` 0.5.1 (2026-04-27) | Generates Zod schemas from the CMMN 1.1 metamodel. | A schema checks the shape of data. Its description names no lint rules. |

The library therefore has no adapter for CMMN. Question 57-2 in
[open-questions.md](open-questions.md#57-2-a-maintained-fork-of-cmmn-js) asks
the maintainer about the fork.
