# Findings list

The findings list shows every finding in one place. It is number 8 of the
[editor sketch](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/concepts/validation-ui/sketch-editor.png).
It is the accessible alternative to the canvas markers. It also shows findings
that have no element.

The [hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=8) shows the list below a BPMN diagram. In
the scenario 8 a row was activated. Its element is selected and the rows of
that element are marked.

## Usage

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';

import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ FindingsListModule ]
});

const list = modeler.get('bpmPlusDiagnosticsFindingsList').mount(document.querySelector('#findings'));
```

The module brings the core module along. It registers the service
`bpmPlusDiagnosticsFindingsList` and nothing else. It renders nothing until the
host calls `mount`. The host decides where the list lives. A host with a
configuration file asks `readDisplays` first. The switch `findingsList` is on by
default. See [Display switches](displays.md).

The banner and the toast are off by default. The list is then the only display that
shows a finding about the whole application or about the whole diagram, such as a
server that is not reachable or an import warning without an element. A
[mirror rule](properties-panel-adapter.md#mirrored-hints-number-7) can add a hint in
the panel. The hint has no action. See
[Without the banner](integration-guide.md#without-the-banner).

The JavaScript never imports the stylesheet. The host imports it itself. The
list fills its container and scrolls its rows. Give the container a height. The number
of findings then never changes the height of the page.

The module works without a properties panel and without the panel adapter. All
peers except diagram-js stay optional.

## What the list shows

| Part | Content |
|---|---|
| Title | "Findings" |
| Status | The count, such as "5 findings" or "2 of 5 findings" |
| Severity filter | "All" and one toggle button per severity with its count |
| Source filter | A select with "All sources" and every source |
| Column message | An icon, the severity as hidden text, the message and `finding.detail` |
| Column element | The name of the element, "Diagram" or "Application" |
| Column source | The source and the time of `finding.checkedAt`. An application finding with an action shows it here as a button. See [action](#action-of-an-application-finding). |

### Order of the rows

1. The severity decides first. The most severe comes first.
2. Inside a severity, findings with the scope `application` come before all others.
3. Otherwise the findings keep the [order of the service](diagnostics-service.md#order).

- **Why.** By default the list is the only display that shows a finding about the whole
  application with its [action](#action-of-an-application-finding). The user should not
  have to scroll to it.
- **An error stays above it.** A warning about a server never comes before an error at
  an element. With many errors the row of the server can still lie below the visible rows.
- **Filters.** The order is the same with an active filter.
- **Everywhere in the list.** The list of the service, the list of the DMN coordinator and
  `createFindingsList` use this order. There is no option.
- **Only in the list.** `getAll()` of the service and the markers keep their own order.
- **For a host.** `sortFindings(findings)` of `./findings-list` returns a new array in this
  order. A finding without a scope counts as one of the others.

### Label of the element

The element column depends on the scope of the finding.

| Scope | Label |
|---|---|
| `entry`, `element` | The name of the business object. Without a name it is the id of the element. |
| `diagram` | "Diagram" |
| `application` | "Application" |

## Filters

The two filters combine with AND.

- The severity buttons are toggles. Several can be pressed. "All" clears the
  severity filter. It keeps the source filter.
- The counts on the severity buttons follow the source filter.
- A selected source stays selected when its findings go away. The filter never
  changes behind the back of the user.

```js
list.setFilter({ severities: [ 'error', 'warning' ] });
list.setFilter({ source: 'bpmnlint' });

list.getFilter(); // { severities: [ 'error', 'warning' ], source: 'bpmnlint' }
```

A field that `setFilter` leaves out keeps its value.

## Collapsing

The list can collapse to its header. The option `collapsible` turns this on.
It is off by default. A list without it has the same DOM as before. The
[recommended file](integration-guide.md#the-configuration-file) turns it on and
starts the list expanded.

```js
const panel = document.querySelector('#findings');

function layout({ collapsed }) {
  panel.style.height = collapsed ? 'auto' : '200px';
}

const list = modeler.get('bpmPlusDiagnosticsFindingsList').mount(panel, {
  collapsible: true,
  collapsed: localStorage.getItem('findings-collapsed') === 'true',
  onToggle(state) {
    layout(state);
    localStorage.setItem('findings-collapsed', String(state.collapsed));
  }
});

// The start is no change. `onToggle` does not run for it.
layout({ collapsed: list.isCollapsed() });
```

| Option | Default | Meaning |
|---|---|---|
| `collapsible` | `false` | The title becomes a button. The user can collapse and expand the list. |
| `collapsed` | `false` | The state at the start. It has no effect without `collapsible`. |
| `onToggle({ collapsed })` | none | Called after each change of the state, by the user or by code |

| Member of the list | Meaning |
|---|---|
| `isCollapsed()` | Tells whether only the header is shown |
| `setCollapsed(collapsed)` | Changes the state and returns the new one. A value that is not a boolean throws a `TypeError`. |
| `toggle()` | Switches the state and returns the new one |

`setCollapsed` and `toggle` do nothing on a list without `collapsible`. They
return `false` then.

### What a collapsed list shows

The header shows the title, the total and the counts per severity, such as
"Findings", "5 findings" and "1 error, 2 warnings, 2 infos". The table and the
filters are hidden.

- The counts per severity include every finding. A filter never hides an error
  from the header.
- The total still follows the filter, such as "2 of 5 findings".
- A finding about the whole application is only a number in the header. Its message
  and its action show after the list was expanded. A host that starts the list
  collapsed should turn the [banner](host-renderers.md) on.
- New findings update the header. They never expand the list. A selection, a
  navigation and `setFilter` do not expand it either.

### Configuration

The options of the editor hold defaults for `mount`.

```js
const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ FindingsListModule ],
  bpmPlusDiagnostics: {
    findingsList: { collapsible: true, collapsed: true }
  }
});
```

The order is the option of the call, then the configuration, then the default.
Each of the two values follows this order by itself. `undefined` and `null`
stand for a missing value. Any other value that is not a boolean throws a
`TypeError`. The error of a configuration comes when the editor starts.

`createFindingsList` reads no configuration. The DMN coordinator has the option
`findingsList` for the same two values. See [dmn.md](dmn.md).

### Layout and state belong to the host

- A collapsed list is as high as its header. The host changes the height of its
  container in `onToggle`.
- The service calls `canvas.resized()` after `onToggle`. The canvas then has its
  new size. Without that call a later navigation can leave the element behind
  the list.
- A host that changes its layout later calls `canvas.resized()` itself. An
  animation and a framework that renders in the next frame are examples.
- An editor without a canvas gets no call. The decision table of dmn-js is one.
- `createFindingsList` knows no editor. Its host calls `canvas.resized()`.
- The library stores nothing. The host saves the state in `onToggle`.
- The height of the list cannot be dragged.

## Navigation

Activating a row calls `navigate(finding)` of the service.

| Scope | What happens |
|---|---|
| `entry`, `element` | `canvas.scrollToElement(element)`, then `selection.select(element)`, then `propertiesPanel.showEntry` with the resolved entry |
| `entry`, `element` on a root element | The selection is cleared. The panel shows the root element. The entry opens. |
| `diagram` | The selection is cleared. The panel shows the root element. |
| `application` | Nothing. The row has no button of its own. The [action](#action-of-an-application-finding) of the finding is a separate button. |

Details:

- The canvas comes first. `scrollToElement` switches to the plane of the
  element. `selection.select` accepts elements of the visible plane only.
- An element that comes back into view keeps 100 pixels to the edge of the canvas. This is
  the default of diagram-js. A palette with two columns at the left edge is wider than
  that. The element then keeps 30 pixels to the palette. So the palette covers neither the
  element nor its marker.
- An open [import toast](host-renderers.md#import-toast-sketch-number-9) can lie over the
  place where the element would be. The element then moves above the toast. In a canvas that
  is too low for that, it moves to the left of the toast. An element that the toast leaves
  free does not move.
- The entry is resolved through the panel adapter
  (`bpmPlusDiagnosticsPanelAdapter.resolveEntryIds`), if the editor has it. The
  fallback entry of the adapter applies then. Without the adapter the same
  resolution runs without a fallback entry. See
  [properties-panel-adapter.md](properties-panel-adapter.md).
- A foreign panel message can stand at a field and at the entry of its group. It is one
  row. The row leads to the entry that the panel shows. See
  [One foreign message at several entries](properties-panel-adapter.md#one-foreign-message-at-several-entries).
- A finding that resolves to no entry still selects and scrolls.
- `propertiesPanel.showEntry` fires in the next task. The panel renders the
  entries of the new element after the selection change. An entry that is not
  rendered yet would miss the event.
- The panel opens the group of the entry and focuses its field. This is the
  only case in which the list moves the focus.
- A row of an element that the diagram does not have is plain text. It has no
  button.

`navigate` returns what it did.

```js
const result = findingsList.navigate(finding);

// { finding, element, selected: true, scrolled: true, entryId: 'name' }
```

`mount` accepts a callback that runs after the navigation.

```js
findingsList.mount(container, {
  onActivate(finding, result) {
    if (!result.selected) {
      // The host can react, for example with its own navigation.
    }
  }
});
```

### dmn-js

The module works in the DRD view like in bpmn-js. In the decision table view
and in the expression views the list shows the findings, but its rows are
plain text. These views have no diagram-js canvas.

A list that a view mounts belongs to that view. The DMN coordinator mounts a
list that spans the views. It opens the view of a finding before it selects.
See [dmn.md](dmn.md).

## Action of an application finding

The row of a finding with the scope `application` shows `finding.action` as a
button. The button stands in the source column, below the source and the time.

```js
diagnostics.set('terminology-request', [ {
  key: 'network:tx.example.test',
  severity: 'warning',
  scope: { type: 'application' },
  message: translate('Terminology server tx.example.test is unreachable.'),
  action: { label: translate('Retry'), onClick: retry }
} ]);
```

- **Why the list shows it.** The [banner](host-renderers.md) shows the same action,
  but it is off by default. The list is then the only place with the action. A host
  with a banner needs the button too. The user can close the banner, and it stays
  closed while the producer reports the same key.
- **An open banner.** The page has the action twice, at the banner and in the
  row. Both call the same handler.
- **Other scopes.** A finding of an entry, of an element or of the diagram shows
  no action in the list. The properties panel shows the action of an entry.
- **Which actions count.** The list and the host renderers use the same check.
  An action needs a label with a visible character and a function `onClick`.
- **The call.** The list calls `onClick()` without an argument. The row is not
  activated. The list navigates nowhere and `onActivate` does not run.
- **Errors and promises.** The list does not catch an error of `onClick`. It does
  not wait for a promise and does not lock the button. The banner does the same.
- **The label.** It is a text of the producer. The producer translates it. The
  list shows it as it is.
- **No option.** The button follows the finding. A finding without an action has
  the same row as before.

A producer keeps the finding while a retry runs and removes it after the
success. See [producer-api.md](producer-api.md#choosing-the-fields).

## Accessibility

The goal is WCAG 2.2 AA.

### Pattern: table

The list follows the
[table pattern](https://www.w3.org/WAI/ARIA/apg/patterns/table/) of the WAI-ARIA
Authoring Practices. It is a native `<table>` with a native `<button>` in the
first cell of each row.

| Reason | Table | Listbox |
|---|---|---|
| Three columns with headers | A screen reader reads the column header with each cell. The message is the row header. | An option is one flat text. The columns are lost. |
| Activation | A native button. Enter and Space work without script. | An option is selected, not activated. The list has no lasting selection. |
| Content of a row | Any content is allowed. The row of an application finding holds its action as a second button. | An option must not hold interactive content. |
| Reading | Table navigation and plain reading both work. | The user has to enter the widget and use the arrow keys. |

The grid pattern was considered too. It needs a full keyboard model for cells.
A row has at most two controls, so a grid adds cost and no benefit.

### Keyboard

| Key | Effect |
|---|---|
| Tab, Shift+Tab | Moves through the filter buttons, the source select, every row button and every action of a finding |
| Enter, Space on a row button | Activates the row |
| Enter, Space on the action of a finding | Runs the action. The row is not activated. |
| Arrow down, arrow up on a row button | Moves to the next or to the previous row button |
| Home, End on a row button | Moves to the first or to the last row button |
| Enter, Space on a filter button | Toggles the filter |
| Enter, Space on the title of a collapsible list | Collapses or expands the list |

The arrow keys are a shortcut. Every row button stays a tab stop, as the table
pattern expects. The arrow keys skip the action of a finding.

### Roles and names

- The root is a `role="region"`. The title names it.
- The count lives in a `role="status"` region. It exists from the start. Only
  its text changes, and only if the count changes. The focus never moves for
  it.
- The severity buttons form a `role="group"` with the name "Filter by
  severity". Each one has `aria-pressed`.
- The source select has the name "Filter by source".
- The icon of a row is decorative (`aria-hidden`). The severity is part of the
  button text, such as "Error: …". It is hidden on screen only.
- Each severity has its own icon shape and glyph. Colour is never the only
  signal.
- The action of a finding is a native button next to the row button, never
  inside of it. It is not part of the row header. Its name is the label of the
  producer. Its description (`aria-describedby`) is the message of the finding,
  because several rows can have the same label.
- The rows of the selected element carry `aria-current="true"`. A bar on the
  left marks them, in addition to the background.
- The title of a collapsible list is a native button. It follows the
  [disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/)
  with `aria-expanded` and `aria-controls`. Its name is the title. The arrow is
  decorative.
- The `role="status"` region of a collapsed list stays visible. It announces a
  new count. The counts per severity are plain text outside of it.

### Focus

- A row keeps its DOM node while its finding stays the same. The focus stays
  on it when other findings change. This also holds when an application finding
  appears above it or goes away.
- A finding that appears above the focused row moves that row down. In a list that
  is not scrolled the row can then lie below the visible rows. The list does not
  scroll by itself. The focus stays on the row, and the next arrow key or Tab
  scrolls to the new focus.
- If the focused row goes away, the focus moves to the same finding, else to a
  neighbour row, else to the list itself. It never falls back to the page.
- If the action of a finding has the focus and the finding goes away, the focus
  moves to the list itself. This happens when the action removes its own
  finding. The neighbour row is no target here. A second press of the key would
  start a navigation or the action of another finding. The next Tab reaches the
  first control of the list.
- If the finding stays and changes, the focus stays on its action. Without an
  action it moves to the row button, else to the list itself.
- Every control has a visible focus ring. The table header stays in view while
  the rows scroll. It never covers the control that has the focus.
- The hidden parts of a collapsed list leave the tab order. The title button is
  its only tab stop.
- The focus stays on the title button when the user toggles the list. If code
  collapses the list while the focus is inside, the focus moves to the button.
  A focus outside the list stays where it is.

### Contrast and motion

- The browser test `test/browser/findings-list.test.js` measures the contrast
  of every text against its background. All are at least 4.5:1, also in the
  row of the selected element.
- The stylesheet has no animation and no transition. The arrow of a collapsible
  list turns at once.
- A `forced-colors` block keeps the pressed filter, the current row and the
  icons visible in the high contrast mode. The arrow takes the colour of its
  button there.

## Styles

- Every class starts with `bpd-list`.
- Colours come from the `--bio-*` tokens of `@bpmn-io/theme`. Each token has
  the value of `@bpmn-io/theme` 0.3.0 as its fallback. The file works without
  the theme.
- The stylesheet has no global selector.
- `bpd-list__finding` has a CSS position. It keeps the hidden severity text in its row.
  `bpd-list__body` has none on purpose. Its rows would cover the focus ring of the list.
  `test/browser/page-scroll.test.js` checks both.
- Every severity icon has an outline in `--bio-surface`. It keeps 3:1 on a
  hovered filter, a pressed filter and the row of the selected element.

[theming.md](theming.md) lists the tokens and the measured contrast.

## Texts

Every text passes through the `translate` service of the editor. English is
the default. `TEXTS`, `COUNT_TEMPLATES` and `SEVERITY_NAMES` hold all templates.

| Template | Example for German |
|---|---|
| `Findings` | `Befunde` |
| `Message`, `Element`, `Source` | `Meldung`, `Element`, `Quelle` |
| `Diagram`, `Application` | `Diagramm`, `Anwendung` |
| `Filter by severity`, `Filter by source` | `Nach Schweregrad filtern`, `Nach Quelle filtern` |
| `All`, `All sources` | `Alle`, `Alle Quellen` |
| `No findings` | `Keine Befunde` |
| `{count} finding`, `{count} findings` | `{count} Befund`, `{count} Befunde` |
| `{shown} of {total} finding`, `{shown} of {total} findings` | `{shown} von {total} Befund`, `{shown} von {total} Befunden` |
| `There are no findings.` | `Es gibt keine Befunde.` |
| `No finding matches the filters.` | `Kein Befund passt zu den Filtern.` |
| `checked at {time}` | `geprüft um {time}` |
| `{count} error`, `{count} errors` | `{count} Fehler`, `{count} Fehler` |
| `{count} warning`, `{count} warnings` | `{count} Warnung`, `{count} Warnungen` |
| `{count} info`, `{count} infos` | `{count} Hinweis`, `{count} Hinweise` |
| `Error`, `Warning`, `Info` | `Fehler`, `Warnung`, `Hinweis` |

The `translate` service of diagram-js skips a replacement that is falsy. The
number `0` would stay as `{count}`. The list passes every replacement as a
string.

[i18n.md](i18n.md) lists every key of the library and describes the German
example and the plural forms.

The name of a source is an identifier such as `bpmnlint`. `describeSource` maps
it to a label.

## Without an editor

`createFindingsList` builds the same list without diagram-js.

```js
import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import { createFindingsList } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';

const store = createDiagnosticsStore();

const list = createFindingsList({
  diagnostics: store,
  container: document.querySelector('#findings'),
  onActivate(finding, event) {
    // The host navigates.
  }
});
```

| Option | Meaning |
|---|---|
| `diagnostics` | The service `bpmPlusDiagnostics` or a findings store. The list follows its changes. An object with `getAll()` only is a snapshot. The list reads it again on `update()`. |
| `findings` | A fixed list, used without `diagnostics`. `setFindings` replaces it. |
| `container` | The list is appended to it. |
| `document` | The default is the document of the container. |
| `translate` | A function like the `translate` service |
| `filter` | The initial filter |
| `onActivate(finding, event)` | Called when the user activates a row. It does not run for the action of a finding. |
| `canActivate(finding)` | Tells whether a row gets a button. The default is every row, if `onActivate` is set. |
| `describeElement(elementId, finding)` | The label of an element |
| `describeSource(source)` | The label of a source |
| `formatTime(checkedAt)` | Formats `finding.checkedAt`. The default is the local time with hours and minutes. |
| `collapsible`, `collapsed`, `onToggle({ collapsed })` | See [collapsing](#collapsing) |

The returned list has these members.

| Member | Meaning |
|---|---|
| `element` | The root node |
| `update()` | Reads the findings again and renders. Labels are computed again too. |
| `setFindings(findings)` | Replaces the fixed list |
| `getFilter()`, `setFilter(filter)` | Reads and changes the filter |
| `getVisibleFindings()` | The findings that pass the filter, in the order of the rows |
| `setCurrentElement(elementId)` | Marks the rows of one element with `aria-current` |
| `isCollapsed()`, `setCollapsed(collapsed)`, `toggle()` | See [collapsing](#collapsing) |
| `destroy()` | Removes the list and stops following changes |

## Service API

| Member | Meaning |
|---|---|
| `mount(container, options)` | Creates a list and appends it to the container. Returns the list. |
| `unmount()` | Removes every list that the service mounted |
| `getLists()` | The mounted lists |
| `navigate(finding)` | Navigates to a finding. Returns the result. |
| `canNavigate(finding)` | Tells whether `navigate` can do something |
| `describeElement(elementId)` | The name of an element, or `null` |

The options of `mount` are `filter`, `onActivate(finding, result)`,
`describeSource`, `formatTime`, `collapsible`, `collapsed` and
`onToggle({ collapsed })`. The [configuration](#configuration) holds the
defaults of `collapsible` and `collapsed`.

The service follows the editor.

- `selection.changed` marks the rows of the selected element.
- `elements.changed`, `import.done` and `root.set` render the list again. A
  renamed element shows its new name.
- `diagram.destroy` and `viewer.destroy` remove the lists.

## Limits

- The list shows the action of an application finding only. See
  [action](#action-of-an-application-finding).
- A list that a view of dmn-js mounts does not open another view. The list of
  the DMN coordinator does. See [dmn.md](dmn.md).
- The list does not virtualise its rows. It renders one row per finding.

## Comparison with the sketch

The comparison used a screenshot of the browser test
`test/browser/findings-list.test.js`. This command writes it to the
git-ignored folder `docs/screenshots/`. CI uploads it as an artifact.
The repository holds no screenshots. See [testing.md](testing.md#screenshots).

```bash
VITE_BPD_SCREENSHOTS=1 npm run test:browser -- findings-list
```

The data follows the HTML mockup `docs/mockups/editor-mockup.html`. It is
synthetic.

| Sketch number 8 | Screenshot |
|---|---|
| Title "Findings" with the total "5" as a pill | Title "Findings" with the status text "5 findings". The status is a live region, so it is text. |
| Pills "All", "1 error", "2 warnings", "2 infos". "All" is dark. | Same pills. Each severity pill has the icon of its severity. The pressed pill has a thicker border and bold text. |
| A hint "Click a row to select the element and open the field" | No hint. The row buttons say what they do. A source filter takes this place. The issue asks for it. |
| No column headers | Column headers "Message", "Element", "Source". The table pattern needs them. |
| A severity icon, the message, the element, the source | Same |
| Round icons for all severities, told apart by colour and glyph | The error has a cross instead of the `!` of the sketch. The warning has a triangle. Shape, glyph and colour tell the severities apart. See [severity icons](theming.md#severity-icons). |
| "Diagram" and "Application" in the element column | Same |
| The finding about the server is the last row. | It is the fourth row. An application finding comes first among the findings of its severity. Issue #76 added the rule. See [order of the rows](#order-of-the-rows). |
| The source with a time, "terminology check, 10:42" | The source and "checked at 10:42" in a second line |
| No action in a row | An application finding with an action shows a button below its source. Issue #64 added it. |
| One selected row with a blue background | Every row of the selected element has a blue background and a bar on the left. |
| Five rows in 190 pixels | Five rows need about 225 pixels. The header wraps on a narrow container. |
