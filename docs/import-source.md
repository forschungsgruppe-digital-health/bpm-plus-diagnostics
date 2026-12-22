# Import source

The import source turns the warnings of an import into findings of the source
`import`. bpmn-js and dmn-js parse leniently. They report what they could not
read through `import.done`. Most hosts drop these warnings.

The source belongs to sketch number 9, the toast after the import. It delivers
the findings and a summary. It renders nothing. The findings list shows the findings.
The toast is off by default. The toast renderer is
`createImportToast` of `./host`. See [host renderers](host-renderers.md).

## bpmn-js

bpmn-js fires `import.done` with `{ error, warnings }` on its event bus. The
default export of `./import` is a diagram-js module that listens to it.

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import BpmPlusDiagnosticsImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ BpmPlusDiagnosticsImportModule ]
});

await modeler.importXML(xml);

modeler.get('bpmPlusDiagnostics').getBySource('import');
```

- The module registers the service `bpmPlusDiagnosticsImportSource`.
- It brings the core module along. Adding the core module too does no harm.
- It needs diagram-js only. It adds no DOM node and patches nothing.

## dmn-js

dmn-js fires `import.done` on its manager. The event bus of a view never sees
it. `bindDmnImport` binds the source to the manager through `on` and `off`.

```js
import DmnModeler from 'dmn-js/lib/Modeler';
import BpmPlusDiagnosticsModule, { createDiagnosticsStore }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import { bindDmnImport } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

const store = createDiagnosticsStore();

const view = {
  additionalModules: [ BpmPlusDiagnosticsModule ],
  bpmPlusDiagnostics: { store }
};

const dmnModeler = new DmnModeler({
  container: '#canvas',
  drd: view,
  decisionTable: view,
  literalExpression: view
});

const binding = bindDmnImport(dmnModeler, {
  store,
  onSummary(summary) {
    showToast(summary);
  }
});
```

| Option | Meaning |
|---|---|
| `store` | The store that the views share. The findings go there. |
| `translate` | Translates the texts. The default is the `translate` service of the active view. |
| `onSummary` | Called once per import with the summary. |

`createDmnDiagnostics` of `./dmn` calls `bindDmnImport` with the shared
store. A host that uses the coordinator needs no call of its own. See
[dmn.md](dmn.md).

Without `store` the findings go to the service `bpmPlusDiagnostics` of the
active view. dmn-js has one service per view type. The binding hands the
findings to every view that becomes active later. It does so on `views.changed`.

A failed import leaves no view open. Without `store` the findings then stay in
the binding. Use a shared store if the host shows the findings of a failed
import.

| Method of the binding | Returns |
|---|---|
| `getSummary()` | The summary of the last import. `null` before the first import. |
| `getFindings()` | The findings of the last import. Empty while an import runs. |
| `unbind()` | Nothing. It removes the listeners. The findings stay. |

## Findings

Each import replaces the findings of the import before. The findings of other
sources stay as they are. A clean import removes the source.

| Cause | Severity | Scope | Key |
|---|---|---|---|
| The import failed | `error` | `diagram` | `import:error` |
| A warning that names an element | `warning` | `element` | `import:warning:<element id>:<warning text>` |
| Any other warning | `warning` | `diagram` | `import:warning::<warning text>` |

- `message` is the first line of the warning. The other lines move to `detail`.
- The message of a failed import is "Import failed: " and the first line of the
  error.
- A repeated warning gets a counter at the end of its key, for example `#2`.
- No finding has `checkedAt`. The findings hold until the next import.

### Which element a warning names

A warning names an element through `warning.element` or
`warning.context.element`. Both are model elements.

- **bpmn-js.** The scope takes the element if the element registry knows its
  ID. The nearest ancestor that the registry knows is taken otherwise.
- **dmn-js.** The scope takes the nearest decision, input data, business
  knowledge model or knowledge source. The DRD shows these elements. The views
  of dmn-js open them. The result does not depend on the active view.
- The scope is `diagram` if no such element exists. `detail` then holds a line
  `element: <id>`. The same line appears if an ancestor was taken.
- After a failed import every warning has the scope `diagram`. The editor may
  still show the diagram before, with elements of the same ID.

Typical warnings:

| Warning | Shape | Scope |
|---|---|---|
| `unparsable content <syn:unknown> detected` | `{ message, error }` | `diagram` |
| `unresolved reference <Flow_Missing>` | `{ message, element, property, value }` | `element` |
| Importer problem | `{ message, context: { element, error } }` | `element` |

The parser names no element for unparsable content. The position is part of
`detail` as `line` and `column`.

## Summary

Every import yields one summary. It is the input of the import toast (sketch
number 9, issue #14).

```js
{
  key: 'import:summary',
  source: 'import',
  severity: 'warning',
  message: 'Import finished with 2 warnings',
  detail: 'unparsable content <syn:unknown> detected',
  failed: false,
  warningCount: 2,
  firstWarning: 'unparsable content <syn:unknown> detected',
  error: null,
  findings: [ /* the findings of this import */ ]
}
```

| Field | Meaning |
|---|---|
| `key` | Always `import:summary`. A new summary replaces the one before. |
| `severity` | `error` for a failed import. `warning` for an import with warnings. `info` otherwise. |
| `message` | "Import finished with N warning(s)", "Import finished without warnings" or "Import failed" |
| `detail` | The first warning. The error for a failed import. Missing for a clean import. |
| `warningCount` | The number of warnings that the editor reported |
| `firstWarning` | The first line of the first warning, or `null` |
| `failed`, `error` | Whether the import failed, and the first line of its error |
| `findings` | The findings of this import |

`key`, `severity`, `message` and `detail` have the meaning that they have in a
finding. A renderer for findings can show a summary. The summary has no scope
and is not stored in the diagnostics service.

The summary reaches a host on three ways.

| Way | bpmn-js | dmn-js |
|---|---|---|
| Event `bpmPlusDiagnostics.importSummary` with `{ summary }` | On the event bus | On the event bus of the active view, if a view is open |
| Accessor | `modeler.get('bpmPlusDiagnosticsImportSource').getSummary()` | `binding.getSummary()` |
| Callback | – | `options.onSummary(summary)` |

```js
import { IMPORT_SUMMARY_EVENT } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

modeler.on(IMPORT_SUMMARY_EVENT, ({ summary }) => {
  if (summary.severity === 'info') {
    hideToast();
  } else {
    showToast(summary);
  }
});
```

- The event fires once per import, after the findings were replaced.
- It fires for a clean import too. A toast of the import before can be removed
  then.
- The event `bpmPlusDiagnostics.notify` is not used. It is reserved for
  findings with the scope `application`. Import findings have the scope
  `element` or `diagram`.
- In dmn-js use `onSummary`. A failed import leaves no view open, so no event
  bus is there to fire on.

## Translation

All texts go through `translate`. These are the templates.

| Template |
|---|
| `Import finished with {count} warning` |
| `Import finished with {count} warnings` |
| `Import finished without warnings` |
| `Import failed` |
| `Import failed: {message}` |
| `Unknown import warning` |
| `element: {id}` |

`IMPORT_TEXTS` holds the templates. `element: {id}` is a line in the detail of
a warning whose scope does not name the element itself. [i18n.md](i18n.md)
lists every key of the library and describes the German example.

The first line of a warning and of an error is passed to `translate` as it is.
The parser writes these texts in English. A host can translate the ones it
knows.

A `translate` that returns no text does not break the import. The English text
is used then.

## Names

| Constant | Value |
|---|---|
| `IMPORT_SOURCE_SERVICE` | `bpmPlusDiagnosticsImportSource` |
| `IMPORT_SOURCE` | `import` |
| `IMPORT_SUMMARY_EVENT` | `bpmPlusDiagnostics.importSummary` |
| `IMPORT_SUMMARY_KEY` | `import:summary` |
| `IMPORT_ERROR_KEY` | `import:error` |

`./import` also exports the pure helpers `createImportFindings(result, options)`,
`createImportSummary(result, options)` and `resolveElementId(element, isKnownElement)`.
They work without an editor.

## Upstream facts

Checked in the installed packages.

| Fact | Location |
|---|---|
| bpmn-js fires `import.done` with `{ error, warnings }` on success and on failure | `bpmn-js/lib/BaseViewer.js` |
| A failed parse keeps the diagram before on the canvas | `bpmn-js/lib/BaseViewer.js`, the parse runs before `clear()` |
| dmn-js fires `import.done` on the manager. A failed parse leaves no active view. | `dmn-js-shared/lib/base/Manager.js` |
| The warnings are objects, not strings | `moddle-xml/dist/index.js`, `bpmn-js/lib/import/Importer.js`, `dmn-js-drd/lib/import/Importer.js` |
