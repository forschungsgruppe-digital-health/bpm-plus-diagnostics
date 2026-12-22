# Host renderers

`./host` holds two optional default renderers. Both are plain DOM.

| Sketch number | Display | Function |
|---|---|---|
| 1 | Banner for the system status | `createBanner` |
| 9 | Toast after the import | `createImportToast` |

diagram-js has no notification service. Banners and toasts belong to the host.
A host that already has its own channel does not need this module. It listens
to `bpmPlusDiagnostics.notify` and `bpmPlusDiagnostics.importSummary` instead.

## Nothing registers by itself

Importing `./host` has no effect. The module exports no diagram-js module. It
touches no document and no global. The host calls a function, passes its own
container and owns the result.

The stylesheet is a separate export. The host imports it itself.

```js
import { createBanner, createImportToast }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host/host.css';
```

`./host` needs no bpmn.io package. It works with every editor and without one.

## Banner (sketch number 1)

The [hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=1) shows a warning banner above the canvas.

The banner shows the findings with the scope `application`.

```js
const banner = createBanner({
  container: document.querySelector('#banner'),
  diagnostics: modeler.get('bpmPlusDiagnostics'),
  translate: modeler.get('translate')
});
```

| Option | Meaning |
|---|---|
| `container` | The element that receives the banner. Required. |
| `diagnostics` | The service `bpmPlusDiagnostics` or a findings store. The banner follows it. |
| `eventBus` | An event bus that fires `bpmPlusDiagnostics.changed`. Only used without `diagnostics`. |
| `translate` | The diagram-js `translate` service. Without it the texts stay English. |
| `onClose` | Called with the finding after the user closed the banner. |

`diagnostics` is the better choice. The banner then also shows what the service
already holds. With `eventBus` it starts empty and waits for the next change.
Use a shared store for dmn-js. Every view of dmn-js has its own event bus.

A host without the service passes the findings by hand.

```js
const banner = createBanner({ container });

banner.set([ {
  key: 'network:tx.example.test',
  severity: 'warning',
  message: 'Terminology server tx.example.test is unreachable.'
} ]);
```

| Member | Meaning |
|---|---|
| `element` | The live region. It is empty while no banner shows. |
| `getFinding()` | The finding that the banner shows, or `null`. |
| `set(findings)` | Replaces the findings that the banner chooses from. |
| `close()` | Closes the banner, like the close button. |
| `destroy()` | Removes the banner and its listeners. |

### Rules

- **At most one banner.** The most severe finding wins. The newest wins among
  findings of the same severity. A less severe finding never replaces the banner.
- **De-duplication by `key`.** Two findings with the same key are one banner.
  A second producer of the same key does not render the banner again. A screen
  reader announces it once.
- **Closing.** The close button closes the banner as a whole. A less severe
  finding does not move up. The banner stays closed until a finding with a new
  key arrives.
- **Resolved findings.** The banner goes away when its finding goes away. A key
  that was resolved and comes back counts as new.
- **No retry.** The banner shows an action only if the finding has one. It shows
  `finding.action` and nothing else.
- **Roles.** `role="alert"` for the severity `error`. `role="status"` for
  `warning` and `info`.
- **Texts.** `message` and `detail` arrive translated. They are written as text,
  never as markup.

## Import toast (sketch number 9)

The [hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=9) shows the toast in the lower right corner
of the canvas.

The toast shows the summary of one import. The summary comes from the
[import source](import-source.md).

```js
import BpmPlusDiagnosticsImportModule
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ BpmPlusDiagnosticsImportModule ]
});

const toast = createImportToast({
  container: document.querySelector('#canvas'),
  eventBus: modeler.get('eventBus'),
  translate: modeler.get('translate')
});
```

dmn-js fires no summary on an event bus that outlives a view. The binding
hands the summary over.

```js
const toast = createImportToast({ container });

bindDmnImport(dmnModeler, { store, onSummary: toast.show });
```

| Option | Meaning |
|---|---|
| `container` | The element that receives the toast. Required. It needs a CSS position. |
| `eventBus` | An event bus that fires `bpmPlusDiagnostics.importSummary`. |
| `translate` | The diagram-js `translate` service. |
| `action` | `{ label, onClick(summary) }` replaces "Show details". `false` shows no action. |
| `showFailed` | Also show a toast for a failed import. The default is `false`. |
| `maxDetails` | The most warnings that "Show details" lists. The default is `5`. |
| `hideAfter` | Milliseconds until a toast without an action hides. The default is `0`, never. |
| `onClose` | Called with the summary after the user closed the toast. |

| Member | Meaning |
|---|---|
| `element` | The live region. It is empty while no toast shows. |
| `getSummary()` | The summary that the toast shows, or `null`. |
| `show(summary)` | Shows a summary. It replaces the toast before. |
| `close()` | Closes the toast, like the close button. |
| `destroy()` | Removes the toast and its listeners. |

### Rules

- **Text.** "Import finished with N warning(s)" and below it the first warning.
- **Only with warnings.** An import without warnings shows no toast.
- **The next import replaces the toast.** This also holds for an import without
  warnings. It removes the toast.
- **Exactly one action.** The default is "Show details". It opens and closes the
  list of the warnings inside the toast. The button carries `aria-expanded`.
  A host with a findings list passes its own action instead.
- **No automatic hiding with an action.** `hideAfter` only applies to a toast
  without an action. The timer waits while the pointer or the focus is on the
  toast. The toast of a failed import never hides by itself.
- **Role.** `role="status"`. With `showFailed` a failed import has `role="alert"`.
- **Placement.** The lower right corner of the container. The offset keeps the
  bpmn.io logo free. Pass the canvas container, so the toast never covers the
  properties panel.

A host action that opens a findings list:

```js
createImportToast({
  container,
  eventBus,
  action: {
    label: translate('Show in findings list'),
    onClick: (summary) => findingsList.open({ source: summary.source })
  }
});
```

`findingsList` stands for the list of the host. The library does not provide
it yet.

## Accessibility

- The severity is an icon with its own shape and a text for screen readers
  ("Error:", "Warning:", "Information:"). Colour is never the only signal.
- The live region is in the document before a message appears. This makes the
  announcement reliable.
- The renderers never move the focus.
- Every control is a `<button>`. Tab reaches the action and then the close
  button. Enter and Space activate them.
- Pointer targets are at least 24 by 24 CSS pixels.
- Text has a contrast of at least 4.5 to 1. Icons and control borders have at
  least 3 to 1. The browser tests measure this with the fallback values.
- The toast fades in. The animation only exists inside
  `prefers-reduced-motion: no-preference`. With `reduce` nothing moves.

## Styling

- Every class starts with `bpd-`. The stylesheet has no global selector.
- Colours come from the `--bio-*` tokens of `@bpmn-io/theme`. Each token falls
  back to its value in `@bpmn-io/theme` 0.3.0. The file works without the theme.
- The font family is inherited from the host.

## Translation

The renderers translate their own texts through `translate`. The English text
is the key. `HOST_TEXTS` lists the keys.

| Key | Use |
|---|---|
| `Close` | Name of the close button |
| `Show details` | Default action of the toast |
| `and {count} more` | Last line of a shortened details list |
| `Error:` | Severity in front of a message |
| `Warning:` | Severity in front of a message |
| `Information:` | Severity in front of a message |

The message of a finding and the text of the summary arrive translated. The
label of a host action is translated by the host.

[i18n.md](i18n.md) lists every key of the library and describes the German
example. [theming.md](theming.md) lists the tokens and the measured contrast.
It also shows how a theme for `@bpmn-io/theme` reaches the banner and the
toast.

## Comparison with the sketch

| Sketch | This module |
|---|---|
| Number 1 shows a "Retry" button. | No retry by default. A producer has no success signal that a retry could check. A finding with an `action` shows it. |
| Number 1 has a close cross. | Same. The cross is a button with the name "Close". |
| Number 9 has a "Show" link. | The action "Show details". A host action can replace it. |
| Number 9 has no close control. | A close button was added. A toast with an action never hides by itself. |
| Number 9 floats in the middle of the canvas. | Lower right corner of the canvas, above the bpmn.io logo. |

The sketch is
[sketch-editor.png](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/concepts/validation-ui/sketch-editor.png).
The mockup is [`docs/mockups/editor-mockup.html`](mockups/editor-mockup.html).

## Tests

| File | Covers |
|---|---|
| `test/unit/host/banner.test.js` | Rules of the banner, roles, data sources |
| `test/unit/host/toast.test.js` | Rules of the toast, roles, replacement, hiding |
| `test/browser/host-renderers.test.js` | Layout, keyboard, contrast, reduced motion, bpmn-js and dmn-js |
| `test/host.test.mjs` | No effect on import, stylesheet conventions, types |

The browser test also writes two screenshots, one with a warning banner and
one with an error banner and the open details of the toast. This command
writes them to the git-ignored folder `docs/screenshots/`. CI uploads them as
an artifact. The repository holds no screenshots. See [testing.md](testing.md#screenshots).

```sh
VITE_BPD_SCREENSHOTS=1 npm run test:browser -- host-renderers
```
