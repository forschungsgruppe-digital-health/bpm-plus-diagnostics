# Producer API

A producer is any code that reports findings to the diagnostics service. An
extension becomes a source by calling one method. This guide shows the
contract, the keys, the lifecycle and the optional dependency on the service.

The worked example turns the event `medicalTerminology.error` of
`bpmn-extension-medical-terminology` into findings. Its code is
[`examples/producers/medical-terminology.js`](../examples/producers/medical-terminology.js).
Its tests are `test/unit/examples/medical-terminology.test.js`.

Related pages: [finding-contract.md](finding-contract.md) and
[diagnostics-service.md](diagnostics-service.md). An extension that sends
panel errors itself today finds its path in the
[migration guide](migration-guide.md).

## The contract in one call

```js
const diagnostics = injector.get('bpmPlusDiagnostics', false);

if (diagnostics) {
  diagnostics.set('my-extension', [
    {
      key: 'network:tx.example.org',
      severity: 'warning',
      scope: { type: 'application' },
      message: translate('Terminology server {host} could not be reached.', { host: 'tx.example.org' }),
      detail: 'Host tx.example.org',
      checkedAt: Date.now()
    }
  ]);
}
```

- `set(source, findings)` replaces the findings of this source only. Report
  the complete list with every call.
- An empty list removes the source. `clear(source)` does the same.
- The service fills in `source`. A finding may omit it.
- One invalid finding rejects the whole call with an `InvalidFindingError`.
  The findings stay as they were.
- The producer renders nothing. The displays decide where a finding appears.

## Choosing the fields

| Field | Rule for a producer |
|---|---|
| `source` | One stable name per extension, for example `medical-terminology`. Do not use `bpmnlint`, `dmnlint`, `import` or `external`. These names are reserved. |
| `key` | Names the cause, not the occurrence. See [Keys](#keys). |
| `severity` | `error`, `warning` or `info`. A temporary failure is a `warning`. A failure that needs a change of the configuration is an `error`. |
| `scope` | The place the finding belongs to. See the table below. |
| `message` | User-facing and translated. Pass it through the `translate` service. Say what happened and what to do. |
| `detail` | Technical detail such as the host or the HTTP status. |
| `action` | At most one, with a translated label. Keep `onClick` in a constant. A new function per report causes a change event per report. |
| `checkedAt` | The time of the check in milliseconds since the epoch. |

| Scope | Use it for |
|---|---|
| `{ type: 'entry', elementId, entryId }` | A value in one properties panel entry |
| `{ type: 'element', elementId }` | An element of the diagram |
| `{ type: 'diagram' }` | The diagram as a whole |
| `{ type: 'application' }` | A state outside the diagram, such as a server that is not reachable |

A finding with the scope `application` fires `bpmPlusDiagnostics.notify` once
per new key. The findings list shows it (sketch no. 8). Its row comes
[first among the findings of its severity](findings-list.md#order-of-the-rows). A host
that turns the banner on shows it there too (sketch no. 1). The banner is off by
default. See [Display switches](displays.md).

The scope also decides where the action shows. The properties panel shows the
action of an entry. The banner and the findings list show the action of an
application finding.

Keep an application finding while its action runs, for example during a retry.
Remove it after the success. A finding that goes away and comes back counts as
new. It opens a banner that the user has closed. The focus of the user also
leaves the button of a finding that goes away.

## Keys

The key is the de-duplication key. Two findings with the same key are the same
cause. The service keeps one of them.

- Build the key from stable parts of the cause. The example uses
  `${kind}:${host}`.
- Never put a timestamp, a counter or an element id of the triggering request
  into the key of an `application` finding. Ten failed searches against one
  server are one cause.
- Give every part a fallback. A key must never read `undefined:undefined`.
- Keys are compared across sources. Two sources that report the same key show
  one finding. Add a prefix if this is not wanted.

## Staying functional without the service

The diagnostics service is optional for a producer. Three rules keep the
producer working when the service is absent.

1. Do not import this package in the producer. Use the service name
   `bpmPlusDiagnostics` as a literal. The name is fixed by
   [ADR-0004](adr/0004-name-scope-and-naming-conventions.md). A change of
   the name is a breaking change.
2. Do not list `bpmPlusDiagnostics` in `$inject`. A missing service would
   break the start of the editor. Look it up with `injector.get(name, false)`.
   The second argument makes the lookup return a falsy value instead of
   throwing.
3. Look the service up per call, not in the constructor. The producer then
   works in any module order.

```js
export default class MyProducer {

  constructor(eventBus, injector) {
    this._injector = injector;
  }

  report(findings) {
    const diagnostics = this._injector.get('bpmPlusDiagnostics', false);

    if (!diagnostics) {

      // No diagnostics layer in this host. Keep the own inline display.
      return;
    }

    diagnostics.set('my-extension', findings);
  }
}

MyProducer.$inject = [ 'eventBus', 'injector' ];
```

Keep the own fallback display. `bpmn-extension-medical-terminology` shows a
failed search at its panel entry in every case. The findings are an addition
to that display, not a replacement.

Declare the package as an optional peer if the extension names it at all.

```json
{
  "peerDependenciesMeta": {
    "@forschungsgruppe-digital-health/bpm-plus-diagnostics": { "optional": true }
  }
}
```

A test of the example loads the producer in a diagram without the service. The
event fires. Nothing throws. Nothing is reported.

## Lifecycle

| Moment | What the producer does |
|---|---|
| A problem appears | Add the finding to the own list. Call `set(source, list)`. |
| The same problem appears again | Report the same key. The service keeps one finding. `notify` does not fire again. |
| The problem is gone | Remove the finding from the own list. Call `set(source, list)` or `clear(source)`. |
| The diagram is destroyed | Nothing. The service drops all findings on `diagram.destroy`. Drop the own list too. A shared store is the exception. There a producer may call `clear(source)` in its own listener for `diagram.destroy`. The service accepts it at the default priority or above and ignores every later write. See the note below. |
| A diagram is imported | The service does not react. The producer decides whether an import clears its findings. |

Report on a change only. Setting an identical list fires no event. A changed
`checkedAt` is a change.

A listener on the event bus must not return a value. diagram-js stops the event
then, and the listeners behind it do not run. `clear` returns a boolean, so put
the call into braces. Without them the canvas of the destroyed diagram stays in
the page.

```js
eventBus.on('diagram.destroy', () => {
  diagnostics.clear('my-extension');
});
```

Several diagrams can share one findings store. See
[diagnostics-service.md](diagnostics-service.md). A shared store outlives a
diagram, and every diagram has its own instance of the producer. An own list
per instance then goes out of step. One instance would overwrite the findings
of the other. Read the current list with `getBySource(source)` instead of
keeping an own list. The example does this.

### Clearing a finding

A finding stays until its source removes it. The service has no timeout. A
producer needs a signal that the problem is gone. Choose one of these.

| Signal | When to use it |
|---|---|
| The next successful request | The best signal. The producer runs the request itself and sees the success. |
| The user closes the banner | The source sends no success signal. The host calls `dismiss(key)` of the producer. The banner returns with the next failure, because the key was gone. |
| A new attempt starts | Clear before the request and report again on failure. This makes the banner flicker and fires `notify` for every failure. Use it only for rare, explicit actions. |

```js
async function search(query) {
  try {
    const result = await provider.search(query);

    // Success is the clear signal.
    diagnostics?.clear('my-extension');

    return result;
  } catch (error) {
    diagnostics?.set('my-extension', [ toFinding(error) ]);

    throw error;
  }
}
```

## Example: `medicalTerminology.error`

`bpmn-extension-medical-terminology` fires `medicalTerminology.error` on the
event bus of bpmn-js when a terminology search fails. The example is a
diagram-js module that listens to the event. It lives in the host, so the
extension needs no change.

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import BpmPlusDiagnosticsModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import MedicalTerminologyDiagnosticsModule from './medical-terminology.js';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [
    BpmPlusDiagnosticsModule,
    MedicalTerminologyDiagnosticsModule
  ]
});
```

The example is not part of the published package. Copy the file. It imports
nothing.

### The payload

| Field | Content |
|---|---|
| `element` | The element whose panel entry ran the search |
| `error` | The thrown value. Usually a `TerminologyRequestError` with `kind`, `host` and `status`. It can be any other `Error`. |
| `operation` | `'search'` |
| `providerId` | The id of the terminology provider |

`TerminologyRequestError` is not exported by the extension. The producer
duck-types. It reads `error.kind`, `error.host` and `error.status` and never
uses `instanceof`.

### The rules

`classifyTerminologyError(payload)` is a pure function. It decides whether a
failure concerns the whole application and how severe it is.

| `kind` | Banner | Severity | Reason |
|---|---|---|---|
| `network` | yes | `warning` | temporary |
| `timeout` | yes | `warning` | temporary |
| `server` with status >= 500 | yes | `warning` | temporary |
| `authorization` | yes | `error` | needs a change of the configuration |
| `redirect` | yes | `error` | needs a change of the configuration |
| `data` | yes | `error` | needs a change of the configuration |
| `aborted` | no | none | concerns the running search only |
| `server` with status below 500 | no | none | concerns the running search only |

"No banner" means that the producer reports no finding. The error stays at the
panel entry of the extension. Every finding of the example has the scope
`application`, so every finding is a candidate for the banner.

### The key and its fallbacks

The key is `${kind}:${host}`, for example `network:tx.example.org`.

| Case | Result |
|---|---|
| `error.kind` is missing or unknown | `network`. This is the default of `TerminologyRequestError` too. |
| `error.host` is missing or blank | `providerId` |
| `providerId` is missing too | `unknown` |
| `kind` is `server` and `status` is missing or no integer | No banner. The producer cannot tell that the server failed. |
| `error` is `null` or `undefined` | No banner. A payload without an error is no failure. |

The worst case is the key `network:unknown`.

### Message and detail

`toFinding(payload, { translate, checkedAt })` builds the finding. The message
names the host and says what to do. The detail carries the host and the HTTP
status, for example `Host tx.example.org, HTTP 503`. Both texts pass through
`translate`. The producer reads the `translate` service of the diagram if
there is one.

### Clearing

The event fires on failure only. The extension sends no success signal. The
example therefore offers two methods on its service
`medicalTerminologyDiagnostics`.

| Method | Effect |
|---|---|
| `dismiss(key)` | Removes one finding. The host calls it when the user closes the banner. |
| `clear()` | Removes all findings of the producer. The host calls it when it knows that the server answers again. |

The example keeps no list of its own. It reads its findings back with
`getBySource('medical-terminology')`. `dismiss(key)` therefore also works for a
finding that another diagram reported into a shared store.

```js
const producer = modeler.get('medicalTerminologyDiagnostics');

closeButton.addEventListener('click', () => {
  producer.dismiss(finding.key);
});
```

A repeated failure updates `checkedAt` under the same key. `notify` does not
fire again. After `dismiss` the next failure fires `notify` again.

## Checklist for a new producer

- The source name is stable and not reserved.
- The key names the cause and has a fallback for every part.
- Every message passes through `translate`.
- The service is looked up with `injector.get('bpmPlusDiagnostics', false)` at
  the time of the call.
- The producer has a clear signal for every finding it reports.
- A test runs the producer without the service.
- A test covers every case of the classification.

## References

- Specification, section 5, producer example
- Sketch no. 1, banner for the system status
- [ADR-0002](adr/0002-finding-contract.md) (finding contract) and
  [ADR-0004](adr/0004-name-scope-and-naming-conventions.md) (names)
- `bpmn-extension-medical-terminology`, README section "Properties-panel and
  host error handling"
