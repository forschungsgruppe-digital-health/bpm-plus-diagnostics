# Canvas counter

The `./canvas` export puts a counter into the canvas. It counts the findings
per severity. It is also the toggle that shows and hides the
[canvas markers](canvas-markers.md). This is number 3 of the
[editor sketch](mockups/editor-mockup.html).

The [hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=3) shows the counter. The scenario 3 reads
"1 error, 3 warnings, 1 info" and two tasks carry a marker.

## Usage

The canvas module brings the counter along. The counter is off by default. The
switch `displays.counter` turns it on.

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';

import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ CanvasModule ],
  bpmPlusDiagnostics: {
    displays: { counter: true }
  }
});
```

The header of the [findings list](findings-list.md) shows the same counts. A host
turns the counter on when it has no list, or when users want to hide the markers.
See [Choosing displays](integration-guide.md#choosing-displays).

Without the switch the service exists and draws nothing. The markers, the method
`toggle()` and the [editor action](#editor-action) work without the counter. The
switch `displays.markers` turns off both, because the counter toggles the markers.
See [Display switches](displays.md).

`CounterModule` is the module of the counter alone. It brings the markers module
and the core module along. It needs the switch too. `MarkersModule` has no counter
at all.

The counter needs the `canvas` service of diagram-js. bpmn-js and the DRD view
of dmn-js have it. In the decision table and in the expression views of dmn-js
the module loads and adds no button.

## What the counter shows

- The text counts the findings per severity, for example
  "1 error, 2 warnings, 2 infos".
- A severity without a finding is left out. The most severe comes first.
- Without any finding the text reads "No findings".
- The icon, the border and a light tint show the most severe severity.
- The counts come from `getCounts()` of the core service. Findings with the same
  key count once.
- The counter counts every finding. Findings with the scope `diagram` or
  `application` count too, although they get no marker.
- Findings of a lint source count too, also while a lint plugin draws their
  markers itself.
- The counter updates on every `bpmPlusDiagnostics.changed` event.
- The counter keeps counting while the markers are hidden.

The counter sits in the bottom left corner of the canvas, as in the sketch. It
does not move when the user scrolls or zooms. bpmn-js-bpmnlint puts its own
button into the bottom centre. The two do not overlap.

## Toggle

A click on the counter hides the markers. A second click shows them again.
Hidden markers leave the document. So they also leave the tab order. The
findings stay in the core service. The findings list and the properties panel
are not affected.

The state belongs to the markers service. The counter only reflects it.

```js
const markers = modeler.get('bpmPlusDiagnosticsMarkers');

markers.isVisible();       // true
markers.setVisible(false); // hide
markers.toggle();          // show again
```

The state survives an import of another diagram. The option `visible` sets the
state at the start.

```js
new BpmnModeler({
  additionalModules: [ CanvasModule ],
  bpmPlusDiagnostics: {
    markers: {
      visible: false
    }
  }
});
```

The event `bpmPlusDiagnostics.markers.toggled` fires after every effective
change. Its payload is `{ visible: boolean }`. The constant
`MARKERS_TOGGLED_EVENT` holds the name.

The toggle is independent of a lint plugin. It hides the markers of this library
only. `toggleLinting` of bpmn-js-bpmnlint hides the overlays of the plugin only.

## Editor action

The markers module registers the editor action
`toggleBpmPlusDiagnosticsMarkers`. The constant `TOGGLE_MARKERS_ACTION` of the
main export holds the name.

```js
modeler.get('editorActions').trigger('toggleBpmPlusDiagnosticsMarkers');
```

- The action switches between shown and hidden markers. It returns the new
  state.
- The action is only registered in an editor that has the `editorActions`
  service. A viewer has none. The counter still works there.
- The action comes with `MarkersModule`. It does not need the counter.
- The name is free of collisions (K1). No bpmn.io package uses it. The test
  `test/canvas.test.mjs` scans the installed packages for it.
- If another module has registered the name first, the library leaves that
  action alone. It does not throw.
- The action stays registered while `displays.markers` is off. It then does
  nothing and returns `false`.
- The library binds no key to the action. The host decides on a shortcut.

## Accessibility

- The counter is a `<button type="button">`. It is in the tab order.
- It is a toggle button. `aria-pressed` is `true` while the markers are shown
  and `false` while they are hidden.
- Its accessible name is the text, for example "1 error, 2 warnings, 2 infos".
  The name does not change with the state.
- Its accessible description is "Show or hide the markers". It comes from the
  `title` attribute.
- Enter and Space toggle. The toggle never moves the focus.
- An update of the counts keeps the button and its focus.
- The counter is no live region. The findings list of issue #13 announces the
  number of findings.
- Severity is never shown by colour alone (WCAG 1.4.1). The counter has an icon
  and a text.
- The hidden state is never shown by colour alone. The border changes from a
  solid to a dashed line.
- The button is at least 32 pixels high (WCAG 2.5.8).
- The keyboard focus shows as an outline of 2 pixels.
- The stylesheet has no animation and no transition.

| Part | Token | Background token |
|---|---|---|
| Text | `--bio-text` | the background of the state |
| Text while the markers are hidden | `--bio-text-subtle` | `--bio-surface` |
| Border without findings | `--bio-text-subtle` | `--bio-surface` |
| Border for `error` | `--bio-danger-marker` | `--bio-danger-surface-subtle` |
| Border for `warning` | `--bio-warning-marker` | `--bio-warning-surface` |
| Border for `info` | `--bio-info-marker` | `--bio-info-surface` |

The browser test `test/browser/canvas-counter.test.js` measures the contrast
with the fallback values. The text reaches at least 4.5 : 1 in both states. The
border reaches at least 3 : 1 against the background for every severity and
without findings (WCAG 1.4.11).

## Texts

Every text passes through the `translate` service of the editor. English is the
default. A translation maps these templates.

| Template | Used for |
|---|---|
| `{count} error`, `{count} errors` | the text of the counter |
| `{count} warning`, `{count} warnings` | the text of the counter |
| `{count} info`, `{count} infos` | the text of the counter |
| `No findings` | the text of the counter without findings |
| `Show or hide the markers` | the description of the button |

The count templates are the ones of the markers.

## Styling

| Class | Element |
|---|---|
| `bpd-counter` | the root of the counter. Modifiers `--error`, `--warning`, `--info` and `--off`. The attribute `data-severity` holds the most severe severity. |
| `bpd-counter__button` | the button |
| `bpd-counter__text` | the text |
| `bpd-icon` | the severity icon, as in the markers |

The modifier `--off` is set while the markers are hidden.

A host can move the counter with its own stylesheet.

```css
.my-editor .bpd-counter {
  bottom: 16px;
  left: 80px;
}
```

`getElement()` of the service returns the root element. A host can also move it
into a toolbar of its own.

## API

```js
import CanvasModule, {
  BpmPlusDiagnosticsCounter,
  CounterModule,
  MARKERS_TOGGLED_EVENT,
  createCounter,
  describeSeverityCounts
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
```

| Export | Content |
|---|---|
| `CounterModule` | The module of the counter. It brings the markers module along. |
| `BpmPlusDiagnosticsCounter` | The class of the service `bpmPlusDiagnosticsCounter` |
| `createCounter` | The button alone, for hosts that render it elsewhere |
| `describeSeverityCounts` | The text for counts per severity |
| `COUNTER_TEXTS` | The templates to translate |
| `MARKERS_TOGGLED_EVENT` | The name of the toggle event |

The service `bpmPlusDiagnosticsCounter` has two methods.

| Method | Content |
|---|---|
| `getElement()` | The root element of the counter. `null` in an editor without a canvas and while the counter is off, which is the default. |
| `refresh()` | Write the counts and the state into the button. The service calls it itself. |

## Limits

- The palette of bpmn-js grows downwards from the top left corner. In a canvas
  that is lower than about 450 pixels the palette reaches the counter. Move the
  counter with a stylesheet in that case.
- The counter does not open the findings list. The list follows in issue #13.

## Comparison with the sketch

The comparison used two screenshots of the browser test
`test/browser/canvas-counter.test.js`. This command writes them to the
git-ignored folder `docs/screenshots/`. CI uploads them as an artifact.
The repository holds no screenshots. See [testing.md](testing.md#screenshots).

```bash
VITE_BPD_SCREENSHOTS=1 npm run test:browser -- canvas-counter
```

| Sketch number 3 | Screenshot |
|---|---|
| A button in the bottom left corner of the canvas | Same |
| The text "1 error, 2 warnings, 2 infos" | Same |
| A round red icon with `!` before the text | A round red icon with a cross. See [severity icons](theming.md#severity-icons). |
| A red border | Same |
| A light red background | Same. Each severity has the tint of its surface token. |
| The state of the toggle is not drawn | The second screenshot shows it. The border is dashed and the markers are gone. |

A click on the counter in the hosted demo shows the second state.
