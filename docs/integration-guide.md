# Integration guide

This guide is for the author of a host application. A host is the page that
creates the bpmn-js or dmn-js editor. The guide shows how the host adds the
library, one subpath export at a time.

An author of an extension reads the [migration guide](migration-guide.md) and
the [producer API](producer-api.md) instead.

Every code sample on this page is a file under
[`examples/integration/`](../examples/integration/). The tests run these files.
See [Tests of the samples](#tests-of-the-samples).

## Install

```sh
npm install --save-exact @forschungsgruppe-digital-health/bpm-plus-diagnostics@rc
```

Name the tag `rc` until `0.1.0` is published. Without a tag npm installs an
empty version. See [Install](../README.md#install) in the README.

The package has no runtime dependencies. `diagram-js` is the only required
peer. A host installs the bpmn.io packages that it uses anyway.

| The host uses | It needs the peer |
|---|---|
| any export | `diagram-js` |
| a BPMN editor | `bpmn-js` |
| a DMN editor | `dmn-js` |
| the properties panel of BPMN | `bpmn-js-properties-panel` and `@bpmn-io/properties-panel` |
| the properties panel of DMN | `dmn-js-properties-panel` and `@bpmn-io/properties-panel` |
| lint results of the plugin | `bpmn-js-bpmnlint` and `bpmnlint` |
| a linter of its own | `bpmnlint` or `dmnlint` |

The library imports no optional peer statically. A subpath loads in a host that
has none of them (K4, K9). The [README](../README.md#peer-dependencies) lists
the ranges.

## From an empty page to the first finding

Three files make a page that shows the editor, the properties panel and one
finding. They need a bundler that resolves package names and CSS imports, for
example Vite. Install the editor and its panel next to the library.

```sh
npm install bpmn-js bpmn-js-properties-panel @bpmn-io/properties-panel
```

The page has one element per display.

<!-- sample: examples/integration/index.html -->
```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>BPMN host</title>
  </head>
  <body>
    <div class="app">
      <div id="banner"></div>
      <div id="canvas"></div>
      <div id="panel"></div>
      <div id="findings"></div>
    </div>
    <script type="module" src="./main.js"></script>
  </body>
</html>
```

The stylesheet puts the panel to the right of the canvas and the findings list
below both. The canvas gets the height that is left. Without a layout the
canvas has no height of its own.

<!-- sample: examples/integration/style.css -->
```css
body {
  margin: 0;
  font-family: sans-serif;
}

.app {
  display: grid;
  grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr) 300px;
  height: 100vh;
}

#banner,
#findings {
  grid-column: 1 / -1;
}

/* The toast needs a positioned container. */
#canvas {
  position: relative;
}

#panel {
  overflow: auto;
  border-left: 1px solid #ccc;
}

#findings {
  max-height: 40vh;
  overflow: auto;
  border-top: 1px solid #ccc;
}
```

The script imports the stylesheets of bpmn-js and of the properties panel.
Without them the palette and the panel are plain text. It then starts the host
of the [next section](#a-complete-bpmn-host) and reports one finding.

<!-- sample: examples/integration/main.js#page -->
```js
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';

import './style.css';

import { createBpmnHost } from './bpmn-host.js';

const slot = (id) => document.getElementById(id);

const { modeler } = createBpmnHost({
  canvas: slot('canvas'),
  panel: slot('panel'),
  bannerSlot: slot('banner'),
  findings: slot('findings')
});

await modeler.createDiagram();

modeler.get('bpmPlusDiagnostics').set('sample', [ {
  key: 'sample:name',
  severity: 'warning',
  scope: { type: 'element', elementId: 'StartEvent_1' },
  message: 'The start event has no name.'
} ]);
```

Copy the three files, `bpmn-host.js`, `diagnostics.json` and `import-toast.js`
from [`examples/integration/`](../examples/integration/) into one directory.
The start event then has one marker, and the findings list has one row.

## A complete BPMN host

This host loads every module and shows the recommended set of displays: markers,
properties panel and findings list. The file `diagnostics.json` holds the set. The
banner, the counter and the toast are part of the code and off in the file. One word
in the file turns each of them on. [Choosing displays](#choosing-displays) shows the
file and explains the choice. The displays are the numbered spots of the
[editor mockup](mockups/editor-mockup.html).

<!-- sample: examples/integration/bpmn-host.js#host -->
```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import { readDisplays } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import { createBanner } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host/host.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel/properties-panel.css';

import recommended from './diagnostics.json' with { type: 'json' };
import { createImportToastWithList } from './import-toast.js';

// The standard provider of bpmn-js-properties-panel maps no path to the entry
// "Name". This function gives a lint report about the name its entry. A plain
// `'name'` would show every other lint report of the element there, too.
const nameEntry = ({ report }) => {
  const path = report && report.path;

  return Array.isArray(path) && path.length === 1 && path[0] === 'name' ? 'name' : null;
};

export function createBpmnHost({ canvas, panel, bannerSlot, findings, onToggle, config = recommended }) {
  const displays = readDisplays(config);

  const modeler = new BpmnModeler({
    container: canvas,
    propertiesPanel: { parent: panel },
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      CanvasModule,
      FindingsListModule,
      ImportModule,
      PanelAdapterModule
    ],

    // The markers, the counter and the panel adapter read their switch here.
    bpmPlusDiagnostics: {
      ...config,
      propertiesPanel: { ...config.propertiesPanel, fallbackEntryId: nameEntry }
    }
  });

  const translate = modeler.get('translate');

  // Sketch number 1. It is off in the recommended set. `"banner": true` turns it
  // on. The banner follows the findings with the scope `application`.
  const banner = displays.banner
    ? createBanner({ container: bannerSlot, diagnostics: modeler.get('bpmPlusDiagnostics'), translate })
    : null;

  // Sketch number 8. The configuration starts it expanded. The user can collapse
  // it. The page changes the height of the list in `onToggle`.
  const list = displays.findingsList
    ? modeler.get('bpmPlusDiagnosticsFindingsList').mount(findings, { onToggle })
    : null;

  // Sketch number 9. It is off in the recommended set. `"toast": true` turns it
  // on. The one action of the toast leads to the findings list.
  const toast = displays.toast
    ? createImportToastWithList({
      container: canvas,
      eventBus: modeler.get('eventBus'),
      translate,
      list,
      label: translate('Show in findings list')
    })
    : null;

  return { modeler, banner, list, toast };
}
```

What each line adds:

| Line | Display | Sketch number |
|---|---|---|
| `CanvasModule` | Markers with a hover list. The counter is part of the module. It is off until the file turns it on. | 2 and 3 |
| `PanelAdapterModule` | Badge at the group, message at the field, warning with an action, mirrored hint | 4 to 7 |
| `FindingsListModule` and `mount` | The findings list. It starts expanded. | 8 |
| `ImportModule` | The warnings of the import as findings. The list shows them. | |
| `readDisplays` and `bpmPlusDiagnostics: { ...config }` | Nothing. They switch the displays on and off. | |
| `nameEntry` as `fallbackEntryId` | A lint report about the name shows at the field "Name". See [Lint sources](#lint-sources). | 5 |
| `createBanner` | The banner for the system status, when the file turns it on | 1 |
| `createImportToastWithList` | The toast after the import, when the file turns it on. Its button leads to the list. | 9 |

- Every module brings the core module along. The host does not add it twice.
- The order of the modules does not matter.
- The host imports the four stylesheets of the library itself. The JavaScript of
  the library imports no CSS. The page also imports the stylesheets of bpmn-js and
  of the properties panel, as
  [`main.js`](#from-an-empty-page-to-the-first-finding) does. The stylesheet for the properties panel draws a box and one icon per
  severity at the messages in the panel. It also covers the messages of other extensions.
  See [message box](properties-panel-adapter.md#message-box) and
  [severity icons](properties-panel-adapter.md#severity-icons).
- Every module stays in the list. A module whose display is off draws nothing.
- Banner and toast are never registered by a module. The host creates them and
  owns them. Call `destroy()` on both when the editor goes away. A display that
  is off is `null` in the result of this function.
- The page owns the height of the findings list. It passes `onToggle` and reads
  `list.isCollapsed()` once at the start. Otherwise an empty area stays below the
  header of a collapsed list. See
  [layout](findings-list.md#layout-and-state-belong-to-the-host).
- The toast container needs a CSS position. diagram-js positions its own inner
  element, not the element of the host. Give the canvas element
  `position: relative`.
- A finding now reaches every display that is on. The host renders nothing itself.

The banner and the import toast need no properties panel and no lint plugin. They
work with every supported version of the peers. A host without a findings list
starts with them.

## Choosing displays

The library has nine displays. All of them at once repeat each other. The
recommended set keeps one place for each task. It is also the default of the
library. A host without the file gets the same displays.

| Display | Default | Task | Turn it on when |
|---|---|---|---|
| 2 markers | on | The place of a finding in the diagram. | |
| 4 to 6 in the panel, 7 with a mirror rule | on | The message at the field that causes it or suffers from it. | |
| 8 findings list | on, expanded at the start | The overview of all findings. It also shows the state of the application with its action and the warnings of the import. | |
| 1 banner | off | A state of the whole application, above the canvas. | The page has no findings list, the list starts collapsed, or nobody may miss the state. |
| 9 toast | off | The result of the last import. | The page has no findings list, or the list starts collapsed. |
| 3 counter | off | The counts, and a button that hides the markers. | The page has no findings list, or users want to hide the markers. |

### Without the banner

A finding with the scope `application` is about the whole application. An example is
a server that is not reachable. By default it shows in the findings list only.

- The action of the finding, for example "Retry", is a button in its row. See
  [findings list](findings-list.md#action-of-an-application-finding).
- The canvas has no marker for it, because it belongs to no element. The panel shows
  it only with a [mirror rule](properties-panel-adapter.md#mirrored-hints-number-7).
- The row comes first among the findings of its severity. A warning about a server stands
  below the errors and above every other warning. With many errors the row can lie below
  the visible rows of a low list. The user then has to scroll. See
  [order of the rows](findings-list.md#order-of-the-rows).
- A collapsed list hides the state behind a count in its header, such as
  "1 warning". The user has to open the list to read it and to reach the action.
- The banner is a live region. It reads the message to a screen reader, an error at
  once. The list announces the new number of findings only.
- **A host that runs without a findings list should turn the banner on.** Otherwise
  the state shows nowhere, or only as a mirrored hint. The library gives no warning.

The toast is similar. Without it the list shows the warnings of an import. A warning
that names an element also has a marker. A warning about the whole diagram shows in the
list only, for example content that the import cannot parse.

### The configuration file

One JSON file holds the set. The BPMN host above and the
[DMN host](#dmn-wiring) import the same file.

<!-- sample: examples/integration/diagnostics.json -->
```json
{
  "displays": {
    "banner": false,
    "toast": false,
    "propertiesPanel": true,
    "markers": true,
    "findingsList": true,
    "counter": false
  },
  "findingsList": {
    "collapsible": true,
    "collapsed": false
  }
}
```

- `displays` holds the six switches. A missing name means its default. The file
  names all six, so that a reader sees what is off. Every value equals the default.
  A wrong name throws a `TypeError`. [Display switches](displays.md) describes the
  rules.
- A TypeScript host finds the types of the library under
  [TypeScript](finding-contract.md#typescript).
- `"banner": true`, `"toast": true` and `"counter": true` turn on the three displays
  that are off. The code of the host stays as it is.
- `findingsList` holds the start state of the list. The list starts expanded, because
  no other display shows the state of the application. The user can collapse it.
  `collapsible` is no default of the library. A host that turns it on also changes
  the height of the list. [Collapsing](findings-list.md#collapsing) describes the
  options.
- The markers, the counter and the panel adapter read the file through the editor
  option `bpmPlusDiagnostics`. The host asks `readDisplays` for the banner, the
  toast and the list, because it creates them itself.
- A switch hides a display. It never switches off a source. An import warning
  is in the list while the toast is off.
- The file may hold every other option of the library that is plain JSON. A
  [mirror rule](properties-panel-adapter.md#mirrored-hints-number-7) is one
  example. It turns number 7 on. The entry ids belong to your properties panel, so
  this file names none.
- `"markers": { "corner": "bottom-left" }` is another example. It moves the marker
  away from the top right corner of a shape. Use it next to an extension that draws a
  badge there, for example bpmn-extension-medical-terminology. See
  [the corner of the marker](canvas-markers.md#the-corner-of-the-marker).
- `with { type: 'json' }` is the standard form of a JSON import. A bundler that
  does not know it takes the line without it.

### Load the file at the start

An import puts the file into the build. A change then needs a new build. A host
that fetches the file reads it on every start. An operator can change it on the
server.

<!-- sample: examples/integration/fetch-config.js#fetch -->
```js
import { createBpmnHost } from './bpmn-host.js';

// The file lies next to the page. An operator can change it without a new build.
export async function startBpmnHost(slots, url = './diagnostics.json') {
  const response = await fetch(url, { cache: 'no-cache' });

  if (!response.ok) {
    throw new Error(`${url} answers with the status ${response.status}.`);
  }

  return createBpmnHost({ ...slots, config: await response.json() });
}
```

- The library never loads a file. The host does.
- The host waits for the file before it creates the editor. The switches are read
  when the editor starts.
- A file that is missing or wrong stops the start with an error. A host that
  prefers to start anyway catches the error and calls `createBpmnHost` without
  `config`.
- The DMN host takes `config` the same way.

### The button of the toast

This part is for a host that turns the toast on. The toast says that the import had
warnings. Its button leads to them. The list may be collapsed at that moment.

<!-- sample: examples/integration/import-toast.js#toast -->
```js
import { IMPORT_SUMMARY_EVENT } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import { createImportToast } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';

// It takes the options of `createImportToast`, the list and the label of the
// button. Without a list the toast keeps its own button "Show details".
export function createImportToastWithList({ list, label, eventBus, ...options }) {

  // The filter from before the button was pressed. The next import restores it.
  let before = null;

  const toast = createImportToast({
    ...options,
    action: list ? { label, onClick: showInList } : undefined
  });

  function showInList(summary) {
    before = before || list.getFilter();

    list.setCollapsed(false);
    list.setFilter({ severities: [], source: summary.source });

    // First the focus, then the toast. The focus would fall to the page.
    list.element.focus();
    toast.close();
  }

  // Runs after every import, also after one without a warning.
  function show(summary) {
    if (before) {
      const { severities, source } = list.getFilter();

      list.setFilter({
        severities: severities.length ? severities : before.severities,
        source: source === summary.source ? before.source : source
      });

      before = null;
    }

    toast.show(summary);
  }

  // The user picked a source. It takes the place of the one from before.
  const onPick = () => { before = before && { ...before, source: list.getFilter().source }; };

  if (list) {
    list.element.addEventListener('change', onPick);
  }

  const onSummary = ({ summary }) => { show(summary); };

  if (eventBus) {
    eventBus.on(IMPORT_SUMMARY_EVENT, onSummary);
  }

  return {
    ...toast,
    show,
    destroy() {
      if (eventBus) {
        eventBus.off(IMPORT_SUMMARY_EVENT, onSummary);
      }

      if (list) {
        list.element.removeEventListener('change', onPick);
      }

      toast.destroy();
    }
  };
}
```

- The button expands the list, filters it by the source of the import, moves the
  focus to the list and closes the toast.
- The filter belongs to one import. The next import takes it back. Without this
  step the list would hide every finding after a clean import. It would say
  "No finding matches the filters."
- A filter of the user stays. A filter from before the button comes back with the
  next import. A source or a severity that the user picks after the button is
  kept.
- Without a list the toast keeps its own button "Show details".
- Use the returned object like the toast itself. `show(summary)` has to run after
  every import. The BPMN host passes `eventBus` for that. The DMN host calls
  `show` in `onSummary`.
- This is code of the host. It joins two displays, and a display of the library
  never knows another display
  ([arc42, section 5.2](arc42/05_building_block_view.md#52-dependency-rules)).
  Copy the file as it is.

### Displays that should not be combined

| Pair | Why | What to do |
|---|---|---|
| Counter (3) and findings list (8) | The header of the list shows the same counts. | Keep the default. Turn the counter on in a host without a list. |
| Counter (3) and the button of an active bpmn-js-bpmnlint | The plugin adds its own button to the canvas. It counts lint errors and lint warnings and toggles the overlays of the plugin. The library avoids a second marker (K3). It does not avoid the second count. | Keep the default. |

- Without the counter no button hides the markers. A host that needs one binds
  the editor action `toggleBpmPlusDiagnosticsMarkers`. See
  [canvas counter](canvas-counter.md#toggle).
- The banner (1) and the findings list (8) both offer the action of an application
  finding. This is no reason to avoid the pair. The user can close the banner, and
  the list then still has the action.
- The banner (1) and the hint (7) show one finding at two places. They do not
  repeat each other if the mirror rule has a text of its own. See
  [own text of a hint](properties-panel-adapter.md#own-text-of-a-hint).

### Errors at elements that are not selected

**Do not switch off the markers and the list together.** The banner, the toast
and the messages in the panel (1, 9 and 4 to 7) alone hide errors.

- The properties panel shows the messages of the selected element only. An error
  at any other element shows nowhere.
- The user can close the banner and the toast. After that nothing on the page
  tells about a finding until the right element is selected.
- Keep the markers (2) or the findings list (8). Both are on by default.
- `readDisplays` accepts such a file, because a host can have an overview of its
  own. The library gives no warning.

## The exports one by one

| Export | The host adds | Service or function | Guide |
|---|---|---|---|
| `.` | the default export as a module | `bpmPlusDiagnostics` | [diagnostics service](diagnostics-service.md), [finding contract](finding-contract.md) |
| `./properties-panel` | the default export as a module and `properties-panel/properties-panel.css` for the box and the icons | `bpmPlusDiagnosticsPanelAdapter` | [properties panel adapter](properties-panel-adapter.md) |
| `./bpmnlint` | the default export as a module | `bpmPlusDiagnosticsBpmnlintSource` | [bpmnlint source](bpmnlint-source.md) |
| `./dmnlint` | nothing next to `./dmn`. Without the coordinator one function call. | `bindDmnlint` | [DMN](dmn.md#dmnlint-source) |
| `./dmn` | two function calls | `withDmnDiagnostics`, `createDmnDiagnostics` | [DMN](dmn.md) |
| `./import` | the default export as a module, or `bindDmnImport` for dmn-js | `bpmPlusDiagnosticsImportSource` | [import source](import-source.md) |
| `./canvas` | the default export as a module and `canvas/canvas.css`. The counter also needs `"counter": true`. | `bpmPlusDiagnosticsMarkers`, `bpmPlusDiagnosticsCounter` | [canvas markers](canvas-markers.md), [canvas counter](canvas-counter.md) |
| `./findings-list` | the default export as a module and `findings-list/findings-list.css` | `bpmPlusDiagnosticsFindingsList` | [findings list](findings-list.md) |
| `./host` | function calls and `host/host.css` | `createBanner`, `createImportToast` | [host renderers](host-renderers.md) |
| `./types` | nothing at runtime | TypeScript declarations | [finding contract](finding-contract.md) |

Each export works alone. A host that wants the markers only adds `./canvas` and
nothing else. [Theming](theming.md) and [translation](i18n.md) apply to every
display.

### `.` and a host with its own channels

A host that has a notification area of its own does not need `./host`. It
listens to three events instead.

<!-- sample: examples/integration/own-channels.js#channels -->
```js
import {
  CHANGED_EVENT,
  IMPORT_SUMMARY_EVENT,
  NOTIFY_EVENT
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

export function connectHostChannels(editor, { showStatus, showBanner, showToast }) {
  const eventBus = editor.get('eventBus');

  // Fires once per effective change. `findings` is the complete list.
  eventBus.on(CHANGED_EVENT, ({ findings }) => {
    showStatus(findings);
  });

  // Fires once per new key of a finding with the scope `application`.
  eventBus.on(NOTIFY_EVENT, ({ finding }) => {
    showBanner(finding);
  });

  // Fires once per import. Needs the module of `./import`.
  eventBus.on(IMPORT_SUMMARY_EVENT, ({ summary }) => {
    showToast(summary);
  });
}
```

- Write each listener with a block body. A diagram-js listener that returns a
  value stops the event.
- `bpmPlusDiagnostics.notify` fires once per new key. A repeated failure of the
  same cause does not fire again.
- The rules of sketch number 1 then belong to the host: at most one banner, the
  most severe wins, `role="alert"` for an error and `role="status"` otherwise.
  [Host renderers](host-renderers.md) lists them.
- A host that only wants another look keeps `./host`. It passes the option
  `render` to `createBanner` and `createImportToast`. The hook adjusts,
  replaces or suppresses one notice. The rules and the live regions stay with
  the library. See [the render hook](host-renderers.md#render-hook).

### Lint sources

A lint source adopts the results of a lint plugin, or it runs the linter of the
host. The library ships no rules.

| Notation | Subpath | Adopted plugin | Standalone linter | Optional peer |
|---|---|---|---|---|
| BPMN | `./bpmnlint` | bpmn-js-bpmnlint | bpmnlint | `bpmn-js-bpmnlint`, `bpmnlint` |
| DMN | `./dmnlint` | dmn-js-dmnlint | dmnlint | `dmnlint`. The plugin is found by its behaviour and is no peer. |

- Both sources know the modes `auto`, `adopt` and `standalone`. `auto` is the
  default. It prefers the plugin.
- A lint report names a `path` and no entry of the properties panel. The standard
  provider of bpmn-js-properties-panel maps the path `documentation` only. The
  [BPMN host](#a-complete-bpmn-host) sets the option `fallbackEntryId` for the
  path `name`. So "Element is missing label/name" shows at the field "Name". See
  [entry resolution](properties-panel-adapter.md#entry-resolution).
- There is no lint source for CMMN, because no CMMN linter exists.
  [Upstream verification](upstream-verification.md#10-cmmn-linters) records the
  check of 2026-12-22.
- `./bpmnlint` does not adopt `@camunda/linting`. Its service `linting` has no
  `lint` method and fires no `linting.completed`. The messages that it sends to
  the properties panel arrive as foreign findings of the source `external`. The
  [panel adapter](properties-panel-adapter.md) takes them over in the mode
  `owner`.

### `./bpmnlint` next to bpmn-js-bpmnlint

The source takes over the results of the plugin. It never lints a second time.

<!-- sample: examples/integration/bpmnlint-adopt.js#adopt -->
```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import LintModule from 'bpmn-js-bpmnlint';

import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

export function createLintingModeler(container, bpmnlintConfig) {
  return new BpmnModeler({
    container,
    additionalModules: [ LintModule, BpmnlintSourceModule, CanvasModule ],
    linting: { bpmnlint: bpmnlintConfig }
  });
}
```

- `bpmnlintConfig` is the packed configuration that bpmn-js-bpmnlint uses. It
  holds `{ config, resolver }`. A bundler plugin creates it from the file
  `.bpmnlintrc`. See
  [Create the lint configuration](bpmnlint-source.md#create-the-lint-configuration).
- The plugin keeps its own overlays. The canvas module draws no second marker
  for a lint result while the plugin shows its own (K3).
- While the plugin is switched off, the canvas module shows the lint results.

### `./bpmnlint` without a lint plugin

The source runs the linter of the host after an import and after a change.

<!-- sample: examples/integration/bpmnlint-standalone.js#standalone -->
```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { Linter } from 'bpmnlint';

import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

export function createStandaloneLintModeler(container, { config, resolver }) {
  return new BpmnModeler({
    container,
    additionalModules: [ BpmnlintSourceModule, CanvasModule ],
    bpmPlusDiagnostics: {
      bpmnlint: { Linter, config, resolver }
    }
  });
}
```

A bundled application passes the `Linter` class. The library never imports
bpmnlint statically. `config` and `resolver` come from the packed
configuration. See
[Create the lint configuration](bpmnlint-source.md#create-the-lint-configuration).

## Who owns the panel map: `owner` and `consumer`

The properties panel holds one map of messages. The events
`propertiesPanel.setDiagnostics` and `propertiesPanel.setErrors` replace the
whole map. Two senders overwrite each other. So exactly one part of the host
sends the map. [ADR-0003](adr/0003-panel-ownership-and-compatibility-modes.md)
records the decision.

| Mode | Who sends the map | Use it when |
|---|---|---|
| `owner` (default) | The panel adapter | Always, unless another part of the host must own the map. |
| `consumer` | Another part of the host | A module such as `@camunda/linting/modeler` owns the map and cannot give it up. |

### Mode `owner`

The host adds `PanelAdapterModule` and sets no option. The complete host above
runs in this mode.

- The adapter sends the map for the element that the panel shows.
- Other extensions keep sending their own panel events. The adapter catches
  them, keeps their messages as findings of the source `external` and sends one
  merged map. No message of another extension is lost (K2).
- This interception is the one documented exception to the rule against side
  effects (K7). It uses the public event bus only.
- An extension that was not migrated keeps working. See the
  [migration guide](migration-guide.md).

### Who wins an entry: `precedence`

The panel renders one message per entry. Another sender and this library can
claim the same entry. The option `precedence` decides what the entry shows.

| Value | The entry shows |
|---|---|
| `foreign-first` (default) | the message of the other sender |
| `own-first` | the finding of this library |
| `most-severe` | the more severe one. A tie goes to the other sender. |
| `merge` | both as one message. The message of the other sender comes first. |
| a function | what the function returns for this entry |

- The default adopts foreign results. A message of another sender keeps its
  entry. This is safe next to every sender that is known today.
- Nothing is lost in any case. Both messages stay findings. The canvas marker
  counts both and the findings list has a row for each.
- The rule runs only for an entry that both sides claim.
- A function returns the name of a strategy, one finding, or a list of
  findings. A list shows as one message. No result means the default.

<!-- sample: examples/integration/panel-precedence.js#precedence -->
```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

// A rule of the host. It runs only for an entry that both sides claim.
// `foreign` holds the messages of other senders. `own` holds the findings.
function hostPrecedence({ entryId, foreign, own }) {
  // The documentation shows both messages as one.
  if (entryId === 'documentation') {
    return 'merge';
  }

  // An error of this library must not hide behind a foreign hint.
  if (own[0].severity === 'error' && foreign[0].severity !== 'error') {
    return own[0];
  }

  // No answer means the default: the foreign message keeps its entry.
}

export function createPrecedenceModeler({ canvas, panel, precedence = hostPrecedence }) {
  return new BpmnModeler({
    container: canvas,
    propertiesPanel: { parent: panel },
    additionalModules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, PanelAdapterModule ],
    bpmPlusDiagnostics: {

      // A name: 'foreign-first' (default), 'own-first', 'most-severe', 'merge'.
      // Or a function.
      propertiesPanel: { precedence }
    }
  });
}
```

- The option works in both modes and on both panel events.
- A sender that reads the panel map back can depend on its own text. Hosts
  that run `usePropertiesPanelErrors` of an extension that was not migrated
  keep `foreign-first` or `most-severe`. See
  [the limits](properties-panel-adapter.md#known-limits).

[properties-panel-adapter.md](properties-panel-adapter.md#precedence-between-own-findings-and-foreign-messages)
describes every rule.

### Mode `consumer`

The adapter sends nothing and intercepts nothing. The owner asks it for the map
of the findings and merges that into its own map.

<!-- sample: examples/integration/consumer-mode.js#consumer -->
```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import { CHANGED_EVENT } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import PanelAdapterModule, { toErrorsMap }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

export function createConsumerModeler({ canvas, panel, getOwnDiagnostics }) {
  const modeler = new BpmnModeler({
    container: canvas,
    propertiesPanel: { parent: panel },
    additionalModules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, PanelAdapterModule ],
    bpmPlusDiagnostics: {
      propertiesPanel: { mode: 'consumer' }
    }
  });

  const eventBus = modeler.get('eventBus');
  const adapter = modeler.get('bpmPlusDiagnosticsPanelAdapter');

  // The owner sends the one map of the panel. The adapter merges the findings
  // into it. The option `precedence` decides an entry that both sides claim.
  function sendPanelMap() {
    const own = getOwnDiagnostics();

    // A panel without `setDiagnostics` takes the first event only.
    eventBus.fire('propertiesPanel.setErrors', { errors: adapter.mergeErrors(toErrorsMap(own)) });
    eventBus.fire('propertiesPanel.setDiagnostics', { diagnostics: adapter.mergeDiagnostics(own) });
  }

  // The panel subscribes when it renders. It misses every earlier event.
  eventBus.on([
    'selection.changed',
    'propertiesPanel.attach',
    'propertiesPanel.rendered',
    CHANGED_EVENT
  ], () => {
    sendPanelMap();
  });

  return { modeler, sendPanelMap };
}
```

- `mergeDiagnostics(map)` merges the map of the owner with the findings of
  the element that the panel shows. `mergeErrors(map)` does the same for the
  legacy error map. Both apply the option `precedence`. They store nothing
  and send nothing.
- `getDiagnostics()` returns the map of the findings alone. It is keyed by
  entry id.
- The owner sends again on `selection.changed` and on
  `bpmPlusDiagnostics.changed`. It also sends when the panel attaches and
  renders, because the panel misses every event before that.
- `toErrorsMap` reduces a map to its errors. Sending both events serves old and
  new panels alike. See [The compatibility baseline](#the-compatibility-baseline).
- The canvas, the findings list and the host renderers do not depend on the
  mode.

## DMN wiring

dmn-js is a manager. It creates one editor per view. Each editor has its own
event bus and its own services. Three things follow for a host.

- All views share one findings store. The host creates it.
- `import.done` fires on the manager. No view sees it.
- The banner and the toast read the store and the manager. They cannot follow
  the event bus of one view.

<!-- sample: examples/integration/dmn-host.js#dmn -->
```js
import DmnModeler from 'dmn-js/lib/Modeler';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';
import { Linter } from 'dmnlint';

import { createDiagnosticsStore, readDisplays } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import { createDmnDiagnostics, withDmnDiagnostics }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmn';
import { createBanner } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import recommended from './diagnostics.json' with { type: 'json' };
import { createImportToastWithList } from './import-toast.js';

export function createDmnHost({ canvas, panel, bannerSlot, findings, onToggle, dmnlint, config = recommended }) {
  const displays = readDisplays(config);
  const store = createDiagnosticsStore();

  // Step 1: the options of dmn-js. Every view gets the core module and the store.
  const dmnModeler = new DmnModeler(withDmnDiagnostics({
    container: canvas,

    // `common` reaches every view. The markers, the counter and the panel
    // adapter read their switch there.
    common: { bpmPlusDiagnostics: config },
    drd: {
      additionalModules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
      propertiesPanel: { parent: panel },

      // dmn-js-properties-panel has no `getEntryId`. A lint finding shows at the
      // name. A key of a view replaces the same key of `common`.
      bpmPlusDiagnostics: { propertiesPanel: { ...config.propertiesPanel, fallbackEntryId: 'name' } }
    }
  }, {
    store,
    modules: { drd: [ CanvasModule, PanelAdapterModule ] }
  }));

  // It is off in the recommended set. `"banner": true` turns it on. The host
  // renderers read the store, not the event bus of one view.
  const banner = displays.banner ? createBanner({ container: bannerSlot, diagnostics: store }) : null;

  // Step 2: the manager. `import.done` fires here and on no view. The source
  // stays on without a toast.
  const diagnostics = createDmnDiagnostics(dmnModeler, {
    store,
    dmnlint: { Linter, config: dmnlint.config, resolver: dmnlint.resolver },
    findingsList: config.findingsList,
    import: { onSummary: (summary) => toast && toast.show(summary) }
  });

  // The list spans the views. The configuration starts it expanded. The user can
  // collapse it. The page changes the height of the list in `onToggle`.
  const list = displays.findingsList ? diagnostics.mountFindingsList(findings, { onToggle }) : null;

  // It is off in the recommended set. `"toast": true` turns it on. The one action
  // of the toast leads to the list.
  const toast = displays.toast
    ? createImportToastWithList({ container: canvas, list, label: 'Show in findings list' })
    : null;

  return { dmnModeler, store, diagnostics, banner, toast, list };
}
```

- Both steps come from `./dmn`. It loads `./dmnlint`, `./import` and
  `./findings-list` itself. The host imports none of the three. It still
  imports the stylesheet of the findings list. The markers, the messages in the panel and
  the host renderers have stylesheets too. They are the ones of the BPMN host.
- Step 1 runs before dmn-js creates an editor. Modules cannot be added later.
- Step 2 binds the import source and the dmnlint source to the manager. Call it
  before the first import.
- The DRD gets markers and the properties panel. Decision tables and expressions
  get the findings list only. Nothing is highlighted in a table cell in v0.1.
- `mountFindingsList` mounts a list that belongs to no view. It stays when the
  view changes. A row opens the view of its finding.
- The host shows the recommended set of [Choosing displays](#choosing-displays). The
  defaults are the same as in bpmn-js. The host passes the file to `common`, so every
  view gets it. The coordinator takes the
  start state of the list as its own option `findingsList`.
- With the option `dmnlint` the host passes its linter. Without it the
  library lints nothing itself. `config` and `resolver` come from a packed
  configuration. See
  [Create the lint configuration](dmn.md#create-the-lint-configuration).
- A host that runs the editor plugin dmn-js-dmnlint in the DRD needs no
  linter option. The dmnlint source adopts the results of the plugin. The
  plugin lints only while the DRD is open and its overlays are switched on.
- Each view has its own `translate` service. A host registers the same
  translation in every view.

[DMN](dmn.md) describes every option.
[ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md) records the decision.

## The compatibility baseline

The library supports bpmn.io versions that are one year old. The lower bound of
every peer range is the version that was current on 2025-12-21. CI runs every
test against this `lowest` set and against the `latest` set.
[testing.md](testing.md) describes the matrix.

| Peer | `lowest` | `latest` |
|---|---|---|
| `diagram-js` | 15.4.0 | 15.30.1 |
| `bpmn-js` | 18.9.1 | 18.33.1 |
| `dmn-js` | 17.5.0 | 18.2.0 |
| `@bpmn-io/properties-panel` | 3.35.1 | 3.62.0 |
| `bpmn-js-properties-panel` | 5.45.0 | 5.65.4 |
| `dmn-js-properties-panel` | 3.9.0 | 3.13.1 |
| `bpmn-js-bpmnlint` | 0.23.0 | 0.25.0 |
| `bpmnlint` | 11.7.2 | 12.2.0 |
| `dmnlint` | 0.2.0 | 2.0.0 |

Newer upstream APIs are detected at runtime. The library never compares a
version string. A host therefore sets no option for an old peer.

### What degrades on old peers

| Peer | Missing before | Effect | What still works |
|---|---|---|---|
| `@bpmn-io/properties-panel` | 3.56.0: `propertiesPanel.setDiagnostics` | The panel shows errors only. A warning, a hint, an action and the warning badge do not appear in the panel (sketch numbers 6 and 7). | The error at the field and the error badge at the group (numbers 4 and 5). Every finding still shows in the list. A finding of an element still has its marker. |
| `bpmn-js-properties-panel` | 5.63.0: `getEntryId` | A lint report that names a `path` only resolves to no entry. From 5.63.0 on the standard provider resolves a path that ends in `documentation`, and no other path. | A finding with `scope.entryId`, a report with `propertiesPanel.entryIds` and the option `fallbackEntryId`. The BPMN host above sets it for the path `name`. |
| `dmn-js-properties-panel` | every version: `getEntryId` | The same as above. | The same as above. The DMN host above sets `fallbackEntryId`. |
| `dmnlint` | 2.0.0: `path`, entry ids and the category `rule-error` in a report | A failed rule is a plain error without the name of the rule. | Every other report. |

- The banner and the import toast need no bpmn.io package. Nothing degrades
  there.
- The adapter sends `propertiesPanel.setErrors` first and
  `propertiesPanel.setDiagnostics` second. A panel without `setDiagnostics`
  ignores the second event. The host can force one event with the option
  `channel`.
- A message that must show at its field on every supported panel has the
  severity `error`.
- A panel subscribes to its events when it renders. The adapter sends the map
  again when the panel attaches and renders. The sample of the mode `consumer`
  does the same.
- dmn-js-drd 17.5.0 imports `ids` and does not declare it. The `lowest` set of
  the tests pins `ids` 1.0.5 for that reason.
  [upstream-verification.md](upstream-verification.md) records the defect as
  deviation D19.

## Next to other extensions

The names of the library are fixed and collision free (K1).
[ADR-0004](adr/0004-name-scope-and-naming-conventions.md) lists them.
[collision-scan.md](collision-scan.md) holds the scan.

| Next to | Behaviour | Proven by |
|---|---|---|
| bpmn-js-bpmnlint | Lint results become findings. No second marker (K3). | matrix case b |
| bpmn-extension-medical-terminology | Its panel errors survive (K2). Its event `medicalTerminology.error` becomes an application finding through the [producer example](producer-api.md). The list shows it. So does the banner, if it is on. | matrix case c |
| `@camunda/linting/modeler` | Its panel messages survive in the mode `owner`. It owns the map in the mode `consumer`. | matrix case d |
| dmn-js-properties-panel and dmnlint | DRD, decision table and the import through the manager | matrix case e |
| dmn-js-dmnlint | Lint results become findings. No second marker (K3). | `test/browser/dmn-lint-plugin.test.js`, against a test double. See [testing.md](testing.md#dmn-js-dmnlint). |
| no panel, no lint plugin | Every module loads and stays quiet (K4). | matrix case a |

[testing.md](testing.md#integration-matrix-a-to-e) describes the matrix.

## Checklist for a host

- The host adds the modules of the displays that it wants. A configuration file
  switches them on and off. See [Choosing displays](#choosing-displays).
- At least one of the markers and the findings list is on.
- The banner is on in a host without a findings list. See
  [Without the banner](#without-the-banner).
- The host changes the height of a collapsed list.
- The host imports the stylesheets of these displays, also the one for the messages in
  the properties panel.
- A host that turns on the banner or the toast creates it itself, or listens to the
  events.
- Exactly one sender owns the panel map.
- A DMN host creates one store and passes it to both steps.
- The host registers its translation. See [i18n.md](i18n.md).
- The host destroys the banner, the toast and the DMN coordinator with the
  editor.

## Tests of the samples

| Sample | Test |
|---|---|
| [`index.html`](../examples/integration/index.html) | `test/browser/docs-samples/quickstart.test.js` |
| [`style.css`](../examples/integration/style.css) | `test/browser/docs-samples/quickstart.test.js` |
| [`main.js`](../examples/integration/main.js) | `test/browser/docs-samples/quickstart.test.js` |
| [`bpmn-host.js`](../examples/integration/bpmn-host.js) | `test/browser/docs-samples/integration.test.js` |
| [`own-channels.js`](../examples/integration/own-channels.js) | `test/unit/docs-samples/integration.test.js` |
| [`bpmnlint-adopt.js`](../examples/integration/bpmnlint-adopt.js) | `test/browser/docs-samples/integration.test.js` |
| [`bpmnlint-standalone.js`](../examples/integration/bpmnlint-standalone.js) | `test/browser/docs-samples/integration.test.js` |
| [`consumer-mode.js`](../examples/integration/consumer-mode.js) | `test/browser/docs-samples/integration.test.js` |
| [`panel-precedence.js`](../examples/integration/panel-precedence.js) | `test/browser/docs-samples/integration.test.js` |
| [`dmn-host.js`](../examples/integration/dmn-host.js) | `test/browser/docs-samples/integration.test.js` |
| [`diagnostics.json`](../examples/integration/diagnostics.json) | `test/browser/docs-samples/integration.test.js`. `test/docs-samples.test.mjs` compares it with the defaults of the library. |
| [`import-toast.js`](../examples/integration/import-toast.js) | `test/browser/docs-samples/integration.test.js` |
| [`fetch-config.js`](../examples/integration/fetch-config.js) | `test/browser/docs-samples/integration.test.js` |

`test/docs-samples.test.mjs` compares every code block of this page with its
file. A block that differs from the tested file fails the quality gate. The
browser tests run on both peer sets.

## References

- Specification, section 4 (subpath exports, panel adapter, compatibility
  modes) and section 6 (K1 to K9, test matrix)
- Concept note "Presentation and embedding", guidelines L1 to L11 and the
  matrix "who renders what"
- Sketch numbers 1 to 9 of the [editor mockup](mockups/editor-mockup.html)
- [ADR-0003](adr/0003-panel-ownership-and-compatibility-modes.md),
  [ADR-0004](adr/0004-name-scope-and-naming-conventions.md) and
  [ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md)
