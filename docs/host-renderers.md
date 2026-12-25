# Host renderers

`./host` holds two optional default renderers. Both are plain DOM.

| Sketch number | Display | Function |
|---|---|---|
| 1 | Banner for the system status | `createBanner` |
| 9 | Toast after the import | `createImportToast` |

diagram-js has no notification service. Banners and toasts belong to the host.
A host that already has its own channel does not need this module. It listens
to `bpmPlusDiagnostics.notify` and `bpmPlusDiagnostics.importSummary` instead.
A host that only wants another look, or its own choice of what appears, keeps
the module and passes a [render hook](#render-hook).

## Nothing registers by itself

Importing `./host` has no effect. The module exports no diagram-js module. It
touches no document and no global. The host calls a function, passes its own
container and owns the result.

A host with a configuration file asks `readDisplays` before it creates the
banner or the toast. Both are off by default. `"banner": true` and `"toast": true`
in the file turn them on. See [Display switches](displays.md) and
[when to turn them on](integration-guide.md#choosing-displays). A host without a
findings list should turn the banner on.

The two functions do not read the switches. A host that calls them without
`readDisplays` gets the display.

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
| `render` | The [render hook](#render-hook). It adjusts, replaces or suppresses the notice of a finding. |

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
  key arrives. The [findings list](findings-list.md#action-of-an-application-finding)
  still shows the finding and its action.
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
| `render` | The [render hook](#render-hook). It adjusts, replaces or suppresses the notice of a summary. |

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
  properties panel. A click on a row of the
  [findings list](findings-list.md#navigation) brings the element out from behind the
  toast.

A host action that leads to the [findings list](findings-list.md). `list` is the
result of `mount`.

```js
const toast = createImportToast({
  container,
  eventBus,
  action: {
    label: translate('Show in findings list'),
    onClick(summary) {
      list.setCollapsed(false);
      list.setFilter({ severities: [], source: summary.source });
      list.element.focus();
      toast.close();
    }
  }
});
```

- The list may be collapsed. `setFilter` does not expand it.
- The focus moves before the toast closes. Otherwise it falls to the page.
- The filter stays after the next import. A clean import then leaves an empty
  list. The sample `import-toast.js` of the
  [integration guide](integration-guide.md#the-button-of-the-toast) takes the
  filter back and keeps a filter of the user. Copy that sample instead of these
  lines.
- A host without a list leaves `action` out. The toast then has its own button
  "Show details".

## Render hook

Both renderers take the option `render`. It is a function of the host. It
decides what one notice shows. The banner calls it for a finding. The toast
calls it for an import summary. The hook can do three things.

- **Adjust.** It changes the default notice and returns it.
- **Replace.** It returns an element of its own.
- **Suppress.** It returns `false`. Nothing is shown.

<!-- sample: examples/host/render-hook.js#wiring -->
```js
import { HOST_TEXTS, createBanner, createImportToast }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';

export function createHostNotices({ bannerSlot, canvas, diagnostics, eventBus, translate, statusUrl }) {
  const banner = createBanner({
    container: bannerSlot,
    diagnostics,
    translate,
    render: bannerHook(statusUrl)
  });

  const toast = createImportToast({
    container: canvas,
    eventBus,
    translate,
    showFailed: true,
    render: toastHook
  });

  return { banner, toast };
}
```

### What the hook receives

The hook receives one object. Both renderers fill it the same way.

| Property | Banner | Toast |
|---|---|---|
| `finding` | The finding that the banner is about to show. | Not set. |
| `summary` | Not set. | The summary that the toast is about to show. |
| `severity` | The severity of the finding. | `error` for a failed import, else `warning`. |
| `createDefault()` | The default notice with its action and its close button. | The same. It includes the details list. |
| `translate` | The `translate` of the renderer. An empty translation falls back to English. | The same. |
| `close()` | Closes the banner, like the close button. It calls `onClose`. | The same for the toast. |

- The object is frozen.
- The first call of `createDefault()` builds the notice. Every later call
  returns the same element. A hook that never calls it costs no DOM work.
- The hook runs before the notice is in the document.
- `close()` belongs to one notice. It does nothing inside the hook. It does
  nothing after another notice took the place of its own.

### What the hook returns

| Return value | Effect |
|---|---|
| An element | The element is shown. It is the default notice after a change, a wrapper around it or an element of the host. |
| `false` | Nothing is shown. The finding or the summary is suppressed. |
| No value, `undefined` or `null` | The default notice is shown, with every change that the hook made to it. |

The hook of a banner. It suppresses one kind of finding, replaces a second
kind and adjusts a third kind. Every other finding gets the default notice.

<!-- sample: examples/host/render-hook.js#banner -->
```js
export function bannerHook(statusUrl) {
  return (context) => {
    const { finding, createDefault, translate } = context;

    // Suppress. The host shows the session state in its own header.
    if (finding.key.startsWith('session:')) {
      return false;
    }

    // Replace. The host has its own look for information.
    if (finding.severity === 'info') {
      return plainNotice(context, finding.message);
    }

    // Adjust. A network finding gets a link to the status page.
    if (finding.key.startsWith('network:')) {
      const notice = createDefault();
      const link = document.createElement('a');

      link.href = statusUrl;
      link.textContent = translate('Status page');

      notice.querySelector('.bpd-notice__body').appendChild(link);

      return notice;
    }

    // No value. The banner shows the default notice.
  };
}
```

The hook of a toast.

<!-- sample: examples/host/render-hook.js#toast -->
```js
export function toastHook(context) {
  const { summary, createDefault } = context;

  // Suppress. The host shows a failed import in its own dialog.
  if (summary.failed) {
    return false;
  }

  // Replace. A single warning needs no details list.
  if (summary.warningCount === 1) {
    return plainNotice(context, summary.detail || summary.message);
  }

  // Adjust. The default notice keeps its action and its close button.
  const notice = createDefault();

  notice.dataset.warnings = String(summary.warningCount);

  return notice;
}
```

The replacement that both hooks use. It works for a finding and for a summary,
because both renderers hand over `severity`, `translate` and `close`.

<!-- sample: examples/host/render-hook.js#replacement -->
```js
const SEVERITY_TEXTS = {
  error: HOST_TEXTS.ERROR_PREFIX,
  warning: HOST_TEXTS.WARNING_PREFIX,
  info: HOST_TEXTS.INFO_PREFIX
};

// A notice of the host. It sets no role. The live region around it has one.
export function plainNotice({ severity, translate, close }, text) {
  const notice = document.createElement('div');

  notice.className = `host-notice host-notice--${severity}`;

  // The severity as text. Colour is never the only signal.
  const prefix = document.createElement('strong');

  prefix.textContent = `${translate(SEVERITY_TEXTS[severity])} `;

  const message = document.createElement('span');

  message.textContent = text;

  // A replacement brings its own close control. It is a button with a name.
  const button = document.createElement('button');

  button.type = 'button';
  button.textContent = translate(HOST_TEXTS.CLOSE);
  button.addEventListener('click', close);

  notice.append(prefix, message, button);

  return notice;
}
```

### Rules of the hook

- **No hook, no change.** Without `render` the renderers show the default
  notice. A test pins its markup.
- **When the banner asks.** Once per finding and look. The look is the key, the
  severity, the message, the detail and the action. A finding that looks the
  same is not asked again and not rendered again.
- **When the toast asks.** Once per summary that would show a toast. An import
  without warnings never reaches the hook. A failed import only reaches it
  with `showFailed`.
- **Suppressing in the banner.** A suppressed finding makes room. The banner
  asks for the next finding in its order. The decision holds while the finding
  looks the same. A key that goes away and comes back is asked again.
  `getFinding()` never returns a suppressed finding. `onClose` is not called
  for it.
- **Suppressing in the toast.** The toast stays empty. The toast of the import
  before is removed all the same. `getSummary()` returns `null`.
- **Hiding.** `hideAfter` follows the options, not the element. A replacement
  hides under the same conditions as the default notice. The timer waits while
  the pointer or the focus is on the replacement.
- **A hook that fails.** A hook that throws does not break the editor, the
  import or the producer of a finding. The renderer shows a new default notice
  and writes the error to `console.error`. The same happens for a return value
  that is neither an element nor `false` nor empty, and for the live region
  itself or an element around it.
- **Calls into the renderer.** A hook may call `set()`, `show()`, `close()` or
  `destroy()` of its renderer. The banner renders such a change after the
  running pass. No toast shows while the hook of the toast runs. `close()` of
  the toast does nothing then and `getSummary()` returns `null`.

### What a replacement must keep

The live region stays with the renderer. It is `banner.element` or
`toast.element`. It is in the document before a notice appears. The renderer
sets its role from `severity` before it inserts the element of the hook:
`role="alert"` for `error` and `role="status"` for everything else. This holds
for the default notice, for an adjusted one and for a replacement. A hook
cannot change it.

The host is responsible for everything inside its own element.

- **No second live region.** Do not set `role="alert"`, `role="status"` or
  `aria-live` on the element or inside it. A screen reader would announce the
  notice twice.
- **Return, do not insert.** Return the element. The renderer inserts it into
  the live region. That insertion is what a screen reader announces.
- **Severity as text.** Name the severity in the text. Colour or an icon alone
  is not enough. `HOST_TEXTS` holds the three texts of the default notice.
- **A close control.** Offer a control that calls `close()`. Make it a
  `<button type="button">` with a visible text or an `aria-label`.
- **Real controls.** Every control is a `<button>` or a link. Its pointer
  target is at least 24 by 24 CSS pixels.
- **No focus change.** Do not move the focus when the notice appears.
- **Text, not markup.** Write `message` and `detail` through `textContent`.
- **Contrast.** Text needs 4.5 to 1. Icons and control borders need 3 to 1.
  The contrast tests of the library only measure the default notice.
- **Motion.** Keep animations inside `prefers-reduced-motion: no-preference`.
- **Look.** `host.css` places the live region of the toast in the corner of
  its container. It does not style an element of the host. The classes
  `bpd-notice`, `bpd-notice--toast` or `bpd-notice--banner` and
  `bpd-notice--error`, `bpd-notice--warning` or `bpd-notice--info` give an
  element the default look.

### The parts of the default notice

A hook that adjusts the default notice relies on its structure. These classes
are stable. A change of one of them is a breaking change.

| Class | Part |
|---|---|
| `bpd-notice` | The element that `createDefault()` returns. |
| `bpd-notice__icon` | The severity icon. It is hidden from screen readers. |
| `bpd-notice__body` | The column with the texts. |
| `bpd-notice__message` | The first line. It holds `bpd-notice__severity` and `bpd-notice__text`. |
| `bpd-notice__detail` | The second line. It only exists with a detail. |
| `bpd-notice__action` | The action button. It only exists with an action. |
| `bpd-notice__close` | The close button. |
| `bpd-notice__list` | The details list of the toast. It only exists with the default action. |

A hook that adjusts the notice keeps the severity text and the close button.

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
- A [render hook](#render-hook) cannot remove the live region or change its
  role. [What a replacement must keep](#what-a-replacement-must-keep) lists
  what the host owns then.

## Styling

- Every class starts with `bpd-`. The stylesheet has no global selector.
- Colours come from the `--bio-*` tokens of `@bpmn-io/theme`. Each token falls
  back to its value in `@bpmn-io/theme` 0.3.0. The file works without the theme.
- The font family is inherited from the host.
- `bpd-notice__message` has a CSS position. It keeps the hidden severity text at its
  message. A banner in a scrolling area of the host then never enlarges the page.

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
| `test/unit/host/render-hook.test.js` | The render hook: adjust, replace, suppress, the unchanged default, a hook that fails |
| `test/browser/host-render-hook.test.js` | The render hook with layout, keyboard and roles, in bpmn-js and dmn-js |
| `test/unit/docs-samples/host-renderers.test.js` | The sample [`examples/host/render-hook.js`](../examples/host/render-hook.js) of this page |
| `test/host.test.mjs` | No effect on import, stylesheet conventions, types |

The browser test also writes two screenshots, one with a warning banner and
one with an error banner and the open details of the toast. This command
writes them to the git-ignored folder `docs/screenshots/`. CI uploads them as
an artifact. The repository holds no screenshots. See [testing.md](testing.md#screenshots).

```sh
VITE_BPD_SCREENSHOTS=1 npm run test:browser -- host-renderers
```
