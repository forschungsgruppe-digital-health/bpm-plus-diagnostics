# Display switches

A host switches the displays of this library on and off with one option. The
option is plain JSON. So it can come from a configuration file.

The markers, the properties panel and the findings list are on by default. The
banner, the toast and the counter are off by default. A host turns them on.

A switch hides a display. It never switches off a source. A default does not
either. The findings stay in the core service. The displays that are left still
show and count them.

## The configuration file

The file holds the object that the host passes as `bpmPlusDiagnostics`. The
switches are its key `displays`.

```json
{
  "displays": {
    "banner": false,
    "toast": false,
    "propertiesPanel": true,
    "markers": true,
    "findingsList": true,
    "counter": false
  }
}
```

These are the defaults of the library. They are also the set that the
[integration guide](integration-guide.md#choosing-displays) recommends. The guide
explains the set and says when a host turns on the other three displays. It names
the pairs that should not be combined and warns about errors that nobody sees.

A file names only what it changes. This one adds the banner and keeps the other
defaults.

```json
{
  "displays": {
    "banner": true
  }
}
```

The host loads the file. The library never loads a file. The file may hold the
other options of the library as well, for example `markers` or
`propertiesPanel`.

## The six switches

| Name | Default | Display | Sketch number | Who reads the switch |
|---|---|---|---|---|
| `banner` | off | Banner for the system status | 1 | the host |
| `markers` | on | Markers in the canvas with their list | 2 | the service `bpmPlusDiagnosticsMarkers` |
| `counter` | off | Counter in the canvas | 3 | the service `bpmPlusDiagnosticsCounter` |
| `propertiesPanel` | on | Group badge, error, warning and mirrored hint in the properties panel | 4 to 7 | the service `bpmPlusDiagnosticsPanelAdapter` |
| `findingsList` | on | Findings list | 8 | the host |
| `toast` | off | Toast after the import | 9 | the host |

The findings list shows every finding. The markers and the panel show the place of
a finding. The banner, the toast and the counter repeat what the list shows. So
they wait for a host that wants them.

The numbers 4 to 7 share one switch, because the panel draws them from one
message map. Number 7 needs a [mirror rule](properties-panel-adapter.md#mirrored-hints-number-7).
It is off without one.

## Rules

- A missing name means its default. A host without `displays` gets all six
  defaults. A file that names some switches keeps the defaults of the others.
- The defaults are the same for BPMN and for DMN.
- A default changes no source. An import warning is in the list and in the counts
  while the toast is off.
- An unknown name throws a `TypeError`. So does a value that is not a boolean.
  The message names the place of the mistake and lists the known names.
- The core service checks the switches when the editor starts. Every module of
  the library brings the core service along. So a wrong name is reported with
  any of them, also in a host that never calls `readDisplays`.
- The switches are read once, when the editor starts. A later change of the
  object has no effect. dmn-js starts the editor of a view when it opens the
  view for the first time.
- The order of `additionalModules` does not matter.
- `counter` is off whenever `markers` is off. The counter toggles the markers.
  Without them it would be a button that does nothing. This also holds for a
  file that says `"counter": true`.
- A host that turns the findings list off should turn the banner on. Without both,
  a finding about the whole application shows nowhere, or only as a mirrored hint.
  The library gives no warning. See [the integration guide](integration-guide.md#without-the-banner).

## BPMN host

The markers, the counter and the panel adapter read their switch themselves. The
host creates the banner, the toast and the findings list. It asks
`readDisplays` first.

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';

import { readDisplays } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import { createBanner, createImportToast }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

const file = await fetch('./diagnostics.json').then((response) => response.json());

const displays = readDisplays(file);

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ CanvasModule, FindingsListModule, ImportModule ],
  bpmPlusDiagnostics: file
});

if (displays.banner) {
  createBanner({
    container: document.querySelector('#banner'),
    diagnostics: modeler.get('bpmPlusDiagnostics')
  });
}

if (displays.toast) {
  createImportToast({
    container: document.querySelector('#canvas'),
    eventBus: modeler.get('eventBus')
  });
}

if (displays.findingsList) {
  modeler.get('bpmPlusDiagnosticsFindingsList').mount(document.querySelector('#findings'));
}
```

All modules stay in the list. A module whose display is off stays inert. The
counter comes with `CanvasModule`. It stays inert until the file says
`"counter": true`. The markers and their editor action work without it.

`mount`, `createBanner` and `createImportToast` do not look at the switches. A host
that calls them without `readDisplays` gets the display.

## DMN host

dmn-js creates one editor per view. Each editor gets the options of its own
view. The option `common` reaches every view.

```js
import DmnModeler from 'dmn-js/lib/Modeler';

import { createDiagnosticsStore, readDisplays }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import { createDmnDiagnostics, withDmnDiagnostics }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/dmn';
import { createImportToast } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';

const displays = readDisplays(file);
const store = createDiagnosticsStore();

const dmnModeler = new DmnModeler(withDmnDiagnostics({
  container: '#canvas',
  common: { bpmPlusDiagnostics: file }
}, {
  store,
  modules: { drd: [ CanvasModule ] }
}));

const toast = displays.toast
  ? createImportToast({ container: document.querySelector('#canvas') })
  : null;

const diagnostics = createDmnDiagnostics(dmnModeler, {
  store,
  import: { onSummary: toast ? toast.show : undefined }
});

if (displays.findingsList) {
  diagnostics.mountFindingsList(document.querySelector('#findings'));
}
```

- `withDmnDiagnostics` copies the switches of `common` into every view. It
  checks `common` and all four views. So a wrong name fails before
  `new DmnModeler`. The message names the view, for example
  `config.drd.bpmPlusDiagnostics.displays`.
- A view can have switches of its own. They replace the ones of `common` as a
  whole. The names are not merged.
- dmn-js does not hand the key `bpmPlusDiagnostics` at the top level of its
  options to the views. `withDmnDiagnostics` does not read it either. Use
  `common`.
- Without the toast, do not set `import: false`. That option switches the source
  off. The import findings would be gone from the list and from the counts.
- A host without `withDmnDiagnostics` writes the option into each view by hand.
  The check runs when dmn-js creates the editor of the view.

## `readDisplays(config)`

`readDisplays` is an export of the main entry.

| | |
|---|---|
| Argument | The object under `bpmPlusDiagnostics`. This is the content of the configuration file. It is neither the options of the editor nor the object under `displays`. `undefined` and `null` count as an empty configuration. |
| Result | A new, frozen object with all six names. Every value is a boolean. |
| Error | A `TypeError` for an unknown name, for a value that is not a boolean, for `displays` that is no object, and for a text that nobody parsed. |

The result holds the state that applies. A missing name has its default.
`counter` is `false` when `markers` is `false`. Other keys of the argument are
neither read nor checked.

The types `DisplayName`, `DisplaysConfig` and `Displays` describe the names, the
option and the result.

## What a service does while its display is off

The service exists and keeps its methods. It draws nothing. It adds no listener
that writes. Its other options are still checked.

| Service | Behaviour |
|---|---|
| `bpmPlusDiagnosticsMarkers` | `isVisible()`, `setVisible()` and `toggle()` return `false`. `getMarker()` returns `null`. `getSkippedSources()` returns the list of the option `markers.skipSources`. With the default `auto` it returns an empty list, because the service does not watch the lint plugin. The event `bpmPlusDiagnostics.markers.toggled` never fires. |
| Editor action `toggleBpmPlusDiagnosticsMarkers` | It stays registered. It does nothing and returns `false`. `editorActions.trigger` throws for an unknown name. A shortcut of the host would otherwise fail because of a line in a configuration file. |
| `bpmPlusDiagnosticsCounter` | `getElement()` returns `null`. `refresh()` does nothing. |
| `bpmPlusDiagnosticsPanelAdapter` | It sends nothing and stops nothing. `isActive()` returns `false`. `getDiagnostics()` returns an empty map. `mergeDiagnostics(foreign)` and `mergeErrors(foreign)` return the foreign messages only. |

`displays.markers` is not the option `markers.visible`. The option `visible` sets
the state at the start. The user can change it with the counter, if the counter is
on. The switch turns the markers off for good.

`displays.counter` leaves the markers alone. Without the counter the user has no
button to hide them. This is the default. The host can call `toggle()` of the
markers service or trigger the editor action.

## Messages of other plugins in the panel

`displays.propertiesPanel` hides the messages of this library only. A foreign
plugin that sends to the panel keeps its messages there. This holds for the
mode `owner` and for the mode `consumer`.

In the mode `owner` the adapter also takes foreign panel messages over as
findings of the source `external`. It does this to put them back into the map
that it sends. An adapter that sends nothing takes nothing over. So foreign
panel messages appear in the panel only. They are missing in the findings list
and in the counts. The mode `consumer` behaves the same with the switch on.

The findings list still opens the panel entry of a finding. The adapter keeps
resolving the entry.

## Tests

- `test/unit/core/displays.test.js` checks `readDisplays` with the six defaults
  and that each module reports a wrong name by itself.
- `test/unit/canvas/displays.test.js` checks the markers and the counter, with and
  without a switch.
- `test/unit/properties-panel/adapter-displays.test.js` checks the panel adapter
  in both modes.
- `test/unit/dmn/displays.test.js` checks `withDmnDiagnostics` and the views of
  dmn-js.
- `test/browser/displays.test.js` runs the defaults and every switch in a BPMN host
  and in a DMN host with the real properties panels. It also checks that the list
  shows an application finding with its action and the import warnings while the
  banner and the toast are off.
- `test/docs-samples.test.mjs` compares the recommended file with the defaults.
- `test/core-service.test.mjs` keeps the check in one file.
