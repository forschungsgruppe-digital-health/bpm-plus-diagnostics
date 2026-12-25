# Canvas markers

The `./canvas` export draws one marker on every diagram element that has
findings. A marker opens a list of the findings of its element. This is number 2
of the [editor sketch](mockups/editor-mockup.html).

The markers are on by default. The counter shows and hides them. It is off by
default. See [Canvas counter](canvas-counter.md) for the counter, the toggle and
the editor action (number 3).

The [hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=2) shows the markers. In the scenario 2 a
task carries a marker and its list is open.

## Usage

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';

import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ CanvasModule ]
});

modeler.get('bpmPlusDiagnostics').set('my-source', [
  {
    key: 'my-source:Task_1:name',
    severity: 'warning',
    scope: { type: 'element', elementId: 'Task_1' },
    message: 'The task has no name.'
  }
]);
```

The module brings the core module along. There is no need to add both.

The host imports the stylesheet itself. The JavaScript of the library never
imports CSS. So the `./canvas` export also loads in Node and in a test runner
without a CSS loader.

In dmn-js the module belongs to the DRD view.

```js
new DmnModeler({
  container: '#canvas',
  drd: { additionalModules: [ CanvasModule ] }
});
```

The module needs the `overlays` service of diagram-js. bpmn-js and the DRD view
of dmn-js bring it along. In an editor without `overlays` the module loads and
draws nothing. This holds for the decision table and the expression views of
dmn-js.

## What gets a marker

- A finding with the scope `element` or `entry` counts for the element that its
  scope names.
- An element has at most one marker. The marker shows the most severe severity
  of its findings.
- Findings with the same key count once. The rules of
  [`dedupeFindings`](finding-contract.md) decide which one is shown.
- A shape carries the marker on its top right corner. A host can choose
  [another corner](#the-corner-of-the-marker).
- A connection carries the marker on the middle of its path.
- Findings with the scope `diagram` or `application` get no marker.
- An element without a shape gets no marker. The root element, such as the
  process, is one of them. The findings list shows these findings.

Markers follow the findings. A change of the findings updates the marker in
place. The marker keeps its focus and its open list. A marker disappears when
its element has no findings left. Markers also follow the diagram through
import, delete, undo and move.

## The corner of the marker

The option `corner` sets the corner of a shape that carries the marker. Use it when
another extension draws something on the top right corner.

```js
new BpmnModeler({
  additionalModules: [ CanvasModule ],
  bpmPlusDiagnostics: {
    markers: {
      corner: 'bottom-left'
    }
  }
});
```

| Value | Place of the marker on a shape |
|---|---|
| `'top-right'` | The default. |
| `'top-left'` | The top left corner. |
| `'bottom-right'` | The bottom right corner. |
| `'bottom-left'` | The bottom left corner. This is the recommended value when the default does not fit. |

- The value is plain JSON. It can come from the
  [configuration file](displays.md#the-configuration-file) of the host.
- The option holds for every shape. It is read once, when the editor starts.
- Another value throws a `TypeError` that names the option and the four values.
- A connection has no corner. Its marker stays on the middle of the path.
- The option also holds for the DRD of dmn-js. Set it in `common` or in `drd`.
- The list opens away from the shape. It opens above a marker on a top corner and
  below a marker on a bottom corner. So an open list hides neither the shape nor a
  badge on it. Near an edge of the canvas it opens to the other side and can cover
  both until it closes.
- An open list lies in front of the context pad on every corner. See
  [What an open list covers](#what-an-open-list-covers).
- A closed marker lies behind the palette. A click on a row of the
  [findings list](findings-list.md#navigation) brings the element and its marker out from
  behind it.

### Which corner is free

At the zoom 1 the centre of the marker lies on the corner. The table names what else
can sit there. It covers bpmn-js, dmn-js and their lint plugins.

| Corner | What else sits there | Use it when |
|---|---|---|
| `top-right` | No overlay of bpmn-js or dmn-js. Extensions such as bpmn-extension-medical-terminology put a badge there. The context pad of a selected shape reaches it when the user zooms out. | No extension draws a badge there. |
| `top-left` | The overlay of bpmn-js-bpmnlint and of dmn-js-dmnlint. The icon of a task type, for example a user task. The button of the DRD that opens a decision. | The editor has no lint plugin and is no DRD. |
| `bottom-right` | The button of a collapsed sub-process that opens its content. The context pad when the user zooms out. The label below an event, a gateway or a data object. | The diagrams have no collapsed sub-processes. |
| `bottom-left` | The label below an event, a gateway or a data object. | The top right corner is taken. **This is the recommendation.** |

- The marker touches a label below an event by about 5 pixels at the zoom 1. The
  user can move the label.
- The resize handles sit on all four corners of a selected pool, lane, group or
  expanded sub-process. The marker covers the inner part of the handle. The outer
  edge of the handle stays free, so the user can still resize the shape. This is
  the same on every corner.
- The loop marker and the plus sign of a sub-process sit in the middle of the lower
  edge. They reach no corner.
- A boundary event can sit anywhere on the edge of its host, also on a corner. No
  value avoids that.
- The marker keeps its 24 pixels when the user zooms out. It then reaches further to
  the right and further down. A drawn badge gets smaller with its shape. With
  `bottom-left` the marker and a badge on the top right corner stay apart at every
  zoom. With `top-left` they meet on a small shape, for example on an event at the
  zoom 0.5.

### Next to bpmn-extension-medical-terminology

The extension draws its round `MT` badge on the top right corner of a shape with an
annotation. The badge and the marker have the same size and the same centre. By
default the marker covers the badge.

**Both are visible and both are usable when the host sets `corner`.** The library has
no rule for the badge of a single extension. So the host decides. This configuration
file moves the marker to the free corner.

```json
{
  "markers": {
    "corner": "bottom-left"
  }
}
```

```js
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

import diagnostics from './diagnostics.json' with { type: 'json' };

new BpmnModeler({
  // `terminologyModules` stands for the modules of the extension. Its setup stays as it is.
  additionalModules: [ ...terminologyModules, CanvasModule ],
  bpmPlusDiagnostics: diagnostics
});
```

`top-left` also frees the badge of a task. It is the second choice, because the
extension puts the badge of its generated comments on the top left corner.

## What an open list covers

An open list can be read and used as a whole, also while its element is selected. This
holds for each corner, for bpmn-js and for the DRD of dmn-js.

| The open list lies in front of | The open list lies behind |
|---|---|
| the context pad | the box for direct editing |
| the palette | the search pad |
| the [counter](canvas-counter.md) | the logo of bpmn.io |
| the button and the badges of bpmn-js-bpmnlint | a popup menu |
| the breadcrumbs of a sub-process | |
| the name and the ID of a DRD | |

- The order only changes while a list is open. The stylesheet does it. A closed marker
  lies behind the context pad, so every entry of the pad stays usable.
- An open list can cover entries of the context pad. The list closes when the pointer
  and the focus leave the marker. Escape closes it too.
- The box of all overlays moves as a whole. So the overlays of other elements also lie
  in front of the context pad while a list is open.
- Two lists can be open at once. The focus keeps the one, for example after a click. The
  pointer opens the other. The list under the pointer lies in front.
- A badge of bpmn-js-bpmnlint shows its own list under the pointer. That list lies in front
  of an open list of a marker. Below the zoom 0.7 it lies behind, because diagram-js scales
  the badge there.
- The licence of bpmn.io asks for a logo that nothing covers. The logo has the same
  `z-index` as the context pad. So the context pad steps back while a list is open. The
  list does not rise above the logo.

## Next to a lint plugin (K3)

bpmn-js-bpmnlint and dmn-js-dmnlint draw their own overlay for every lint
result. A second marker for the same result would be a duplicate. So the lint
sources `bpmnlint` and `dmnlint` get no marker while a lint plugin shows its
own.

The module does not trust the service name `linting`. bpmn-js-bpmnlint,
dmn-js-dmnlint and `@camunda/linting` all register a service with that name.
The module looks at the behaviour instead. All of these must hold.

1. The editor has a service `linting` or `drdLinting` with a method
   `isActive()`.
2. The plugin has announced results through the event `linting.completed`.
3. `isActive()` returns `true`.

bpmn-js-bpmnlint reports its state on `linting`. dmn-js-dmnlint reports it on
`drdLinting`. Its service `linting` holds the configuration only.

The result follows the plugin.

| State of the lint plugin | Markers for the lint sources |
|---|---|
| Not installed | drawn by this library |
| Installed and switched off | drawn by this library |
| Installed and switched on | drawn by the plugin only |

Findings of other sources always get their marker. An element can then carry
the overlay of the plugin on its top left corner and the marker of this library
on its top right corner. Do not set `corner: 'top-left'` next to a lint plugin. The
two would cover each other.

The option `skipSources` overrides the detection.

```js
new BpmnModeler({
  additionalModules: [ CanvasModule ],
  bpmPlusDiagnostics: {
    markers: {
      skipSources: 'auto'
    }
  }
});
```

| Value | Effect |
|---|---|
| `'auto'` | The default. The detection above decides. |
| `false` | No source is skipped. Use it if the overlays of the lint plugin are hidden by the host. |
| `[ 'bpmnlint' ]` | The listed sources never get a marker. Use it for a lint plugin that the detection does not recognise. The list replaces the detection. |

**A list replaces the automatic skip.** It does not add to it. With
`skipSources: [ 'import' ]` next to an active bpmn-js-bpmnlint every lint result
shows twice, once by the plugin and once by this library. Name the lint source
in the list as well.

```js
markers: {
  skipSources: [ 'import', 'bpmnlint' ]
}
```

A list is fixed. The lint source then stays without a marker while the plugin is
switched off. The sources of the detection are `bpmnlint` and `dmnlint`.

`getSkippedSources()` of the service tells which sources are skipped right now.

The option `visible` sets whether the markers are shown at the start. The
default is `true`. See [Canvas counter](canvas-counter.md#toggle).

The switch `displays.markers` turns the markers off for good. The counter goes
with them. See [Display switches](displays.md).

The overlays of this library have the type `bpd-marker`. The lint plugins remove
overlays of the type `linting`. They never remove the markers of this library.

## Accessibility

- The marker is a `<button type="button">`. It is in the tab order.
- Its accessible name counts the findings, for example "2 errors, 1 warning".
- Its accessible description is the list of findings. The button references the
  list through `aria-describedby`. The list has `role="tooltip"`. A screen reader
  reads the name first and then every finding with its severity.
- The list opens on hover and on focus. It opens above the marker. On a bottom
  corner it opens below the marker. Near an edge of the canvas it opens to the other
  side. If the left or the right edge would still cut the list, it moves sideways to
  the inside. The start of a list that is wider than the canvas stays visible.
- Escape closes the list. The focus stays on the button. Enter, Space or a click
  opens the list again.
- With the focus on the marker, Escape does not reach the editor. With the focus
  elsewhere, Escape closes a hovered list and goes on to the page.
- The pointer can move from the marker onto the list. The list has no gap to the
  marker (WCAG 1.4.13). The list is wider than the marker, so the straight way to a
  message crosses the canvas. The list stays open for 250 milliseconds after the
  pointer has left. Escape closes it at once, and so does the list of another marker
  that opens.
- Severity is never shown by colour alone (WCAG 1.4.1). Each icon has its own
  glyph, and the warning has its own shape. Every list item also names its severity as text for assistive
  technology.
- The marker is 24 by 24 CSS pixels. It never shrinks when the user zooms out
  (WCAG 2.5.8). It grows up to 36 pixels when the user zooms in.
- The keyboard focus shows as an outline of 2 pixels.
- The stylesheet has no animation and no transition.
- No status message moves the focus.

| Severity | Shape | Glyph | Token | Contrast of the fallback against white |
|---|---|---|---|---|
| `error` | circle | cross | `--bio-danger-marker` | 4.8 : 1 |
| `warning` | triangle | `!` | `--bio-warning-marker` | 3.2 : 1 |
| `info` | circle | `i` | `--bio-info-marker` | 4.7 : 1 |

The marker colours meet the 3 : 1 that the theme asks of a marker. The text of
the list has a contrast of 15.4 : 1. The secondary text has 7.5 : 1.

The markers are a visual aid. The findings list of issue #13 is the accessible
overview of all findings.

## Texts

Every text passes through the `translate` service of the editor. English is the
default. An editor without `translate` gets the English texts. A translation
maps these templates.

| Template | Used for |
|---|---|
| `{count} error`, `{count} errors` | the label of the button |
| `{count} warning`, `{count} warnings` | the label of the button |
| `{count} info`, `{count} infos` | the label of the button |
| `Error`, `Warning`, `Info` | the severity of a list item, for assistive technology |

The message and the detail of a finding are shown as they are. The producer
translates them. They are set as text, never as markup.

[i18n.md](i18n.md) lists every key of the library and describes the German
example and the plural forms.

## Styling

Every class of the stylesheet starts with `bpd-`. Colours come from the
`--bio-*` tokens of `@bpmn-io/theme`. Each use has the value of
`@bpmn-io/theme` 0.3.0 as its fallback. So the stylesheet works with old
versions of diagram-js that do not know the tokens.

Current versions of diagram-js put the class `bio-theme-parent` on the canvas
container. A theme that defines its tokens there also colours the markers.
[theming.md](theming.md) lists the tokens and the measured contrast. It also
covers an old diagram-js that does not set the class.

| Class | Element |
|---|---|
| `bpd-marker` | the root of a marker. Modifiers `--error`, `--warning`, `--info` and `--open`. The attribute `data-severity` holds the same severity. |
| `bpd-marker__button` | the button |
| `bpd-marker__list` | the box of the list. Modifiers `--end` and `--below` near an edge of the canvas. A marker on a bottom corner has `--below` as its normal state. |
| `bpd-marker__items` | the `<ul>` |
| `bpd-marker__item` | one finding. Modifiers per severity. The attributes `data-severity` and `data-source`. |
| `bpd-marker__message`, `bpd-marker__detail`, `bpd-marker__source` | the parts of a finding |
| `bpd-icon` | a severity icon. Modifiers per severity. Parts `__shape` and `__glyph`. |
| `bpd-visually-hidden` | text for assistive technology only. The box around it has a CSS position. A long list then never enlarges the canvas or the page. |

## API

```js
import CanvasModule, {
  BpmPlusDiagnosticsMarkers,
  MarkersModule,
  createMarker,
  describeCounts
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
```

| Export | Content |
|---|---|
| default | The module of the `./canvas` export. It bundles every canvas display. |
| `MarkersModule` | The module of the markers alone. It also registers the editor action. |
| `CounterModule`, `BpmPlusDiagnosticsCounter`, `createCounter` | The counter. See [Canvas counter](canvas-counter.md). |
| `BpmPlusDiagnosticsMarkers` | The class of the service `bpmPlusDiagnosticsMarkers` |
| `createMarker`, `createSeverityIcon`, `sortFindings` | The building blocks of a marker, for hosts that render findings elsewhere. The option `listSide` of `createMarker` is `'above'` (default) or `'below'`. |
| `describeCounts`, `severityName`, `safeTranslate`, `fallbackTranslate` | The text helpers |
| `COUNT_TEMPLATES`, `SEVERITY_NAMES` | The templates to translate |
| `LINT_SOURCES`, `MARKERS_CONFIG_KEY`, `MARKERS_TOGGLED_EVENT`, `MARKER_SIZE` | Constants |

The service `bpmPlusDiagnosticsMarkers` has these methods.

| Method | Content |
|---|---|
| `getMarker(elementId)` | The root element of the marker, or `null` |
| `getSkippedSources()` | The sources that get no marker right now |
| `refresh()` | Redraw the markers. The service calls it itself on every change. |
| `isVisible()` | Whether the markers are shown |
| `setVisible(visible)` | Show or hide the markers. Returns the new state. |
| `toggle()` | Switch between shown and hidden. Returns the new state. |

## Limits

- The action of a finding is not shown in the list. The properties panel shows
  it. A list that opens on hover is no place for a control.
- The corner is one setting for all shapes. There is no value per element type and no
  search for a free corner.
- A long list in a low canvas can find no room on either side of the marker. It then
  opens on its usual side, and the canvas cuts it.
- bpmn-js-bpmnlint attaches results of elements without a shape to the root or
  to the participant. This library does not. See "What gets a marker".
- `@camunda/linting` draws markers of its own. The detection does not recognise
  it unless it fires `linting.completed`. Set `skipSources` if both show the same
  findings. Matrix case d proves this next to the real package in the versions
  3.45.0 and 4.4.0.

## Comparison with the sketch

The comparison used a screenshot of the browser test
`test/browser/canvas-markers.test.js`. This command writes it to the
git-ignored folder `docs/screenshots/`. CI uploads it as an artifact.
The repository holds no screenshots. See [testing.md](testing.md#screenshots).

```bash
VITE_BPD_SCREENSHOTS=1 npm run test:browser -- canvas-markers
```

| Sketch number 2 | Screenshot |
|---|---|
| A round red marker with `!` on the top right corner of the first task | A round red marker with a cross. The maintainer decided on 2026-12-22 that each severity has a glyph of its own. |
| A round blue marker with `i` on the second task | Same |
| The list opens above and to the right of the marker | Same. Its left edge lines up with the marker. |
| List items with a red circle and an orange triangle | Same. The red circle has a cross. |
| The first item names the lint rule in a second line | The second line names the source of the finding. The contract has no field for the rule name. |
| The second item has one line | Every item names its source. |
| The task with the open list is selected | The marker has the keyboard focus. The focus ring shows it. |
