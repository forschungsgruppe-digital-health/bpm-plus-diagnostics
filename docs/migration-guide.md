# Migration guide for extensions with their own panel errors

This guide is for the author of a bpmn.io extension that shows errors with a
hook such as `usePropertiesPanelErrors` or with the event
`propertiesPanel.setErrors`. It shows how such an extension moves from its own
panel errors to findings.

- From: the hook `usePropertiesPanelErrors` or a direct
  `propertiesPanel.setErrors` event.
- To: `bpmPlusDiagnostics.set(source, findings)`.

The author of a host reads the [integration guide](integration-guide.md). The
author of a new extension starts with the [producer API](producer-api.md). It
describes the contract of a source in full.

Every code sample on this page is a file under
[`examples/migration/`](../examples/migration/). The tests run these files and
compare every code block of this page with its file. The hook that the samples
import stands for the hook file of the extension.

## Nothing breaks without a migration

An extension that was not migrated keeps working next to this library.

- The panel adapter runs in the mode `owner` by default. It catches the
  `propertiesPanel.setErrors` event of the extension and keeps the messages as
  findings of the source `external`. It then sends one merged map.
- The error of the extension still shows at its entry (K2). Case c of the
  integration matrix proves that with a test double of an extension that uses
  the hook. See [testing.md](testing.md#integration-matrix-a-to-e).
- The migration can therefore happen one extension at a time.

## Why migrate

| | Hook and `setErrors` | Findings |
|---|---|---|
| Sender of the panel map | Every extension sends the whole map. Two senders must read each other's entries back. | One sender, the panel adapter. |
| Severity | Errors only | `error`, `warning` and `info` |
| Action | None | At most one per finding |
| Canvas marker, findings list and, if the host turns it on, banner | No | Yes, without code in the extension |
| Message while another element is selected | Gone with the entry | Stays as long as the source keeps the finding |
| Upstream status | `setErrors`, `useError` and `useErrors` are deprecated since `@bpmn-io/properties-panel` 3.56.0. | `setDiagnostics` is the current API. The adapter speaks both. |

## Step 1: entry errors become findings

### Before

The entry keeps its error in its own state. The hook publishes it. The sample
is a small entry that checks a code against a lookup service of the extension.

The panel keeps the component of an entry when the selection changes. The state
of the component then belongs to the element before. The sample therefore
stores the element next to the message.

<!-- sample: examples/migration/before/CodeEntry.js#before -->
```js
import { TextFieldEntry } from '@bpmn-io/properties-panel';
import { h } from '@bpmn-io/properties-panel/preact';
import { useState } from '@bpmn-io/properties-panel/preact/hooks';
import { useService } from 'bpmn-js-properties-panel';

import { usePropertiesPanelErrors } from '../usePropertiesPanelError.js';

export function CodeEntry({ element, id }) {
  const eventBus = useService('eventBus');
  const modeling = useService('modeling');
  const translate = useService('translate');
  const debounce = useService('debounceInput');
  const codeLookup = useService('sampleCodeLookup');

  const [ failure, setFailure ] = useState(null);

  const setValue = (value) => {
    modeling.updateProperties(element, { name: value });

    codeLookup.find(value).then(
      () => setFailure(null),
      () => setFailure({ element, message: translate('The code could not be checked.') })
    );
  };

  // The panel keeps this component when the selection changes. A failure of
  // another element is no error of this one.
  const error = failure && failure.element === element ? failure.message : null;

  // The hook reads the complete error map of the panel, adds the own error
  // and fires `propertiesPanel.setErrors` with the result.
  usePropertiesPanelErrors({ [id]: error }, eventBus);

  return h(TextFieldEntry, {
    element,
    id,
    label: translate('Code'),
    getValue: () => element.businessObject.name || '',
    setValue,
    debounce
  });
}
```

### After

The entry reports the same error as a finding with the scope `entry`. A small
helper builds the finding.

<!-- sample: examples/migration/after/findings.js#findings -->
```js
/** One stable source name per extension. */
export const SOURCE = 'sample-extension';

/**
 * Report or withdraw the error of one panel entry.
 *
 * `set(source, findings)` replaces every finding of the source. The function
 * therefore reads the current list back and replaces one key in it.
 *
 * @param {Object} diagnostics   the service `bpmPlusDiagnostics`
 * @param {{ id: string }} element
 * @param {string} entryId
 * @param {string | null} message   translated. A falsy value withdraws the finding.
 *
 * @return {boolean} whether the findings changed
 */
export function reportEntryError(diagnostics, element, entryId, message) {
  const key = `${SOURCE}:${element.id}:${entryId}`;

  const others = diagnostics.getBySource(SOURCE).filter((finding) => finding.key !== key);

  const own = message
    ? [ {
      key,
      severity: 'error',
      scope: { type: 'entry', elementId: element.id, entryId },
      message
    } ]
    : [];

  return diagnostics.set(SOURCE, [ ...others, ...own ]);
}
```

The entry calls the helper. The hook stays for hosts without the library.

<!-- sample: examples/migration/after/CodeEntry.js#after -->
```js
import { TextFieldEntry } from '@bpmn-io/properties-panel';
import { h } from '@bpmn-io/properties-panel/preact';
import { useEffect, useState } from '@bpmn-io/properties-panel/preact/hooks';
import { useService } from 'bpmn-js-properties-panel';

import { usePropertiesPanelErrors } from '../usePropertiesPanelError.js';

import { reportEntryError } from './findings.js';

export function CodeEntry({ element, id }) {
  const eventBus = useService('eventBus');
  const injector = useService('injector');
  const modeling = useService('modeling');
  const translate = useService('translate');
  const debounce = useService('debounceInput');
  const codeLookup = useService('sampleCodeLookup');

  const [ failure, setFailure ] = useState(null);

  const setValue = (value) => {
    modeling.updateProperties(element, { name: value });

    codeLookup.find(value).then(
      () => setFailure(null),
      () => setFailure({ element, message: translate('The code could not be checked.') })
    );
  };

  // The panel keeps this component when the selection changes. A failure of
  // another element is no error of this one.
  const error = failure && failure.element === element ? failure.message : null;

  // No import of the library and no `$inject`. The lookup returns a falsy
  // value in a host without the diagnostics service.
  const diagnostics = injector.get('bpmPlusDiagnostics', false);

  // With the service: report the finding. The panel adapter sends the map.
  useEffect(() => {
    if (diagnostics) {
      reportEntryError(diagnostics, element, id, error);
    }
  }, [ diagnostics, element, id, error ]);

  // The error lives in this component. Withdraw the finding with it.
  useEffect(() => () => {
    if (diagnostics) {
      reportEntryError(diagnostics, element, id, null);
    }
  }, [ diagnostics, element, id ]);

  // Without the service: the hook sends the error as before.
  usePropertiesPanelErrors(diagnostics ? {} : { [id]: error }, eventBus);

  return h(TextFieldEntry, {
    element,
    id,
    label: translate('Code'),
    getValue: () => element.businessObject.name || '',
    setValue,
    debounce
  });
}
```

What changed:

- The entry looks the service up with `injector.get('bpmPlusDiagnostics', false)`.
- With the service it reports a finding. The hook receives an empty map and
  sends nothing. The panel adapter is the only sender.
- Without the service the hook sends the error as before.
- The entry still renders through `TextFieldEntry`. The panel shows the message
  of its entry id by itself, on old and on new panels.

### Rules for the finding

| Field | Rule |
|---|---|
| `source` | One stable name per extension, for example `medical-terminology` or `fhir-mapping`. Never `bpmnlint`, `dmnlint`, `import` or `external`. |
| `key` | Starts with the source name and names the element and the entry. Keys are compared across sources. |
| `scope` | `{ type: 'entry', elementId, entryId }`. The entry id is the `id` of the panel entry. |
| `severity` | `error` for a message that must show at the field on every supported panel. See below. |
| `message` | Translated by the extension through the `translate` service. |

- `set(source, findings)` replaces every finding of the source. An extension
  with several entries reads its list back with `getBySource(source)` and
  replaces one key. The helper above does that.
- The panel of the compatibility baseline, `@bpmn-io/properties-panel` 3.35.1,
  renders errors only. A `warning` or an `info` at an entry does not show in
  that panel. It still shows in the canvas and in the findings list. The
  [integration guide](integration-guide.md#what-degrades-on-old-peers) lists
  what degrades.
- A finding may carry one `action` and a `checkedAt` time. Both need a panel
  with `setDiagnostics`.

### Lifetime of the finding

The hook withdraws its error when the entry leaves the panel. A finding stays
until its source withdraws it.

- The sample keeps the error in the state of the entry. That state is lost when
  the entry leaves the panel. The entry therefore withdraws its finding in the
  cleanup of an effect. The behaviour equals the hook.
- The same cleanup runs when the panel shows the entry for another element.
  The finding of the element before goes away. The other element gets no
  finding, because the stored failure names its element.
- An extension that wants the marker to stay while another element is selected
  moves the error out of the component. A service of the extension keeps the
  errors and reports them. It withdraws a finding when the problem is solved or
  when the element is removed.
- The core service drops every finding on `diagram.destroy`. It does not react
  to an import. The extension decides whether an import clears its findings.

## Step 2: staying functional when the service is absent

The library is optional for an extension. Three rules keep the extension
working in a host without it.

1. Do not import this package in the extension. Use the service name
   `bpmPlusDiagnostics` as a literal.
   [ADR-0004](adr/0004-name-scope-and-naming-conventions.md) fixes the name.
2. Do not list the service in `$inject`. A missing service would stop the
   editor from starting. Look it up with `injector.get(name, false)`.
3. Keep the old display as the fallback. In the sample that is the hook.

The extension declares the package as an optional peer if it names it at all.

```json
{
  "peerDependencies": {
    "@forschungsgruppe-digital-health/bpm-plus-diagnostics": ">=0.1.0-rc.5"
  },
  "peerDependenciesMeta": {
    "@forschungsgruppe-digital-health/bpm-plus-diagnostics": { "optional": true }
  }
}
```

npm ignores `peerDependenciesMeta` for a package that `peerDependencies` does not
list. Name the lowest version that you tested. npm does not install an optional
peer by itself, but it reports a version that does not fit.

A test of the sample starts the migrated entry in a host without the library.
The error still shows at the entry.

## Step 3: error events become application findings

An extension often fires an event when a request fails. Such a failure
concerns the whole application. It becomes a finding with the scope
`application`. The findings list shows it with its action (sketch number 8). A
host that turns the banner on shows it there too (sketch number 1).

The [producer API](producer-api.md) holds the worked example with its rules
for the key, the severity and the clear signal. Its code is
[`examples/producers/service-error.js`](../examples/producers/service-error.js).
Report the finding in the extension itself. A host then needs no module of its
own for the event.

A host can show such a finding as a hint at the entries that depend on the
cause (sketch number 7). The option `mirror` of the panel adapter does that.
See [properties panel adapter](properties-panel-adapter.md#mirrored-hints-number-7).

## Step 4: lint rules name their property

A lint rule reports an element. The finding then shows at the element in the
canvas and in the list. It shows at a panel entry only if the report names the
property or the entry.

<!-- sample: examples/migration/lint-rule.js#rule -->
```js
/**
 * A bpmnlint rule. Its report names the property and the panel entry.
 */
export function taskRequiresName() {
  return {
    check(node, reporter) {
      if (node.$type === 'bpmn:Task' && !node.name) {
        reporter.report(node.id, 'A task requires a name', {

          // The path from the reported element to the property.
          path: [ 'name' ],

          // The entry of the property. This works with every panel version.
          propertiesPanel: { entryIds: [ 'name' ] }
        });
      }
    }
  };
}
```

- `path` is the path from the reported element to the property. It is a fact of
  the model.
- `propertiesPanel.entryIds` names the panel entries directly. It needs no
  support of the panel. It works on the compatibility baseline.
- The third argument of `reporter.report` exists in bpmnlint 11.7.2 and later.
  An array is taken as the path.

A report with a path alone looks like this.

<!-- sample: examples/migration/lint-rule.js#path-only -->
```js
/**
 * The same rule with a path only. The provider below resolves the entry.
 */
export function taskRequiresNamePathOnly() {
  return {
    check(node, reporter) {
      if (node.$type === 'bpmn:Task' && !node.name) {
        reporter.report(node.id, 'A task requires a name', [ 'name' ]);
      }
    }
  };
}
```

The panel resolves a path through the properties providers.
bpmn-js-properties-panel 5.63.0 or later asks every provider. The extension
adds `getEntryId` to its provider.

<!-- sample: examples/migration/lint-rule.js#provider -->
```js
/**
 * A properties provider of the extension. bpmn-js-properties-panel 5.63.0 or
 * later asks every provider for the entry of a path.
 */
export class SamplePropertiesProvider {

  constructor(propertiesPanel) {
    propertiesPanel.registerProvider(500, this);
  }

  getGroups() {
    return (groups) => groups;
  }

  getEntryId(element, path) {
    return path.length === 1 && path[0] === 'name' ? 'name' : null;
  }
}

SamplePropertiesProvider.$inject = [ 'propertiesPanel' ];
```

| The report has | bpmn-js-properties-panel before 5.63.0 | 5.63.0 or later |
|---|---|---|
| `propertiesPanel.entryIds` | resolves | resolves |
| `path` and a provider with `getEntryId` | no entry | resolves |
| `path` only | no entry | no entry, except for `documentation` |
| neither | no entry | no entry |

- A finding without an entry is not lost. It shows at the element in the canvas
  and in the findings list. A host can send it to one entry with the option
  `fallbackEntryId`.
- dmn-js-properties-panel has no `getEntryId` in any version. dmnlint before
  2.0.0 passes no third argument on.
- The rules need no change to run in the editor. The host adds a lint source.
  See [bpmnlint source](bpmnlint-source.md).
- Report both `path` and `propertiesPanel.entryIds` while the baseline panel is
  supported.

## Step 5: other warnings become a source of their own

Some operations return warnings next to their result. An export is one example.
Each kind of warning gets its own source name. A new run replaces the warnings
of the run before.

<!-- sample: examples/migration/export-warnings.js#export-warnings -->
```js
export const EXPORT_SOURCE = 'sample-export';

/**
 * Report the warnings of one export run. An empty list removes the source.
 *
 * @param {Object} injector   the injector of the diagram
 * @param {Array<{ code: string, message: string, elementId?: string }>} warnings
 *
 * @return {boolean} whether a diagnostics service took the warnings
 */
export function reportExportWarnings(injector, warnings) {
  const diagnostics = injector.get('bpmPlusDiagnostics', false);

  if (!diagnostics) {

    // No diagnostics layer in this host. The caller keeps its own display.
    return false;
  }

  diagnostics.set(EXPORT_SOURCE, warnings.map((warning) => ({
    key: `export:${warning.code}:${warning.elementId || ''}`,
    severity: 'warning',
    scope: warning.elementId
      ? { type: 'element', elementId: warning.elementId }
      : { type: 'diagram' },
    message: warning.message
  })));

  return true;
}
```

## The sibling extensions

The three sibling extensions `bpmn-extension-medical-terminology`,
`bpmn-extension-fhir-mapping` and `bpmn-extension-synthea-module` are public
and report problems.
[Next to other extensions](integration-guide.md#next-to-other-extensions) in
the integration guide lists how each of them reports and since which version.
The steps of this page apply to them as follows.

| The extension | Step |
|---|---|
| sends its entry errors with the hook and `propertiesPanel.setErrors` | Step 1 |
| fires an error event and reports no finding for it | Step 3 |
| has lint rules that report no `path` | Step 4 |
| sends messages with `propertiesPanel.setDiagnostics` | Step 1. The event carries a severity, the rest is the same. |

## Checklist for the extension

- The source name is stable and not reserved.
- Every key starts with the source name.
- Every message passes through `translate`.
- The service is looked up with `injector.get('bpmPlusDiagnostics', false)`.
- The extension imports nothing from this package.
- A test runs the extension without the library.
- Every finding has a moment at which it is withdrawn.
- Lint rules report `path` and `propertiesPanel.entryIds`.

## References

- Concept note "Presentation and embedding", section "who renders what"
- Sketch numbers 1 and 4 to 7 of the [editor mockup](mockups/editor-mockup.html)
- [ADR-0002](adr/0002-finding-contract.md),
  [ADR-0003](adr/0003-panel-ownership-and-compatibility-modes.md) and
  [ADR-0005](adr/0005-lint-report-on-findings.md)
