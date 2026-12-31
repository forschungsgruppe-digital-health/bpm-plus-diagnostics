# Demo

The demo is a small host application with a BPMN tab and a DMN tab. It wires
every module of the library. A "Scenario" control reproduces the states 1 to 9
of the editor sketch. It covers issue #19.

Two more controls switch options of the library. "Precedence" decides what a
panel entry shows that an own finding and a foreign message claim. "Host
rendering" switches the banner and the toast between the default notice and a
render hook of the host. The demo also runs in Docker with one command. This
covers issue #48.

A row of checkboxes switches the six displays and the start state of the list.
The scenario "Recommended set" starts with the displays that the
[integration guide](integration-guide.md#choosing-displays) recommends. They are
the defaults of the library: markers, properties panel and findings list. This
covers the issues #66 and #72.

- The sketch is
  [sketch-editor.png](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/concepts/validation-ui/sketch-editor.png).
- The mockup of the sketch is [`mockups/editor-mockup.html`](mockups/editor-mockup.html).
- The demo lives in [`../demo`](../demo/README.md). It is a private npm workspace.

The demo is not a pass/fail gate of the package.

## Hosted demo

The demo is hosted on GitHub Pages (maintainer decision of 2026-12-22).

- The address is <https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/>.
- `.github/workflows/pages.yml` builds and deploys it on every push to `main`.
  A maintainer can also start the workflow by hand.
- The site shows the state of `main`. It has been online since 2026-12-22.
- The repository holds no screenshots. The guides link the hosted demo
  instead. See [testing.md](testing.md#screenshots).

The scenario [All states](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=all) shows every display of the
sketch in the BPMN tab. The scenario
[Recommended set](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=recommended) shows the
same findings with the default displays of the library.

## Run it

```bash
npm install
npm run demo          # Vite dev server on http://localhost:5173
npm run demo:build    # static build in demo/dist
```

The URL carries the state. `?tab=dmn&scenario=6` opens the DMN tab with the
state 6.

| Parameter | Values | Default |
|---|---|---|
| `tab` | `bpmn`, `dmn` | `bpmn` |
| `scenario` | `1` to `9`, `all`, `recommended`, `precedence`, `render`, `clean` | `all` |
| `precedence` | `foreign-first`, `own-first`, `most-severe`, `merge`, `host-rule` | `foreign-first` |
| `render` | `default`, `custom` | `default` |
| `banner`, `markers`, `counter`, `propertiesPanel`, `findingsList`, `toast` | `on`, `off` | the scenario decides |
| `list` | `collapsed`, `expanded` | the scenario decides |

An unknown value falls back to the default. The address leaves out every
parameter but `tab` and `scenario` while it holds its default.

## Run it in Docker

The demo runs as a local container. This needs Docker with Compose. It needs
no Node on the computer.

Run the command in the repository root. The compose file is `compose.yaml` in
the repository root.

```bash
docker compose up --build
```

Then open <http://localhost:8080/>. `Ctrl+C` stops the container. This command
removes it:

```bash
docker compose down
```

| Task | Command |
|---|---|
| Build and serve in the foreground | `docker compose up --build` |
| Build and serve in the background, wait until the server answers | `docker compose up --build --detach --wait` |
| Use another host port, for example 8081 | `DEMO_PORT=8081 docker compose up --build` |
| Stop and remove the container | `docker compose down` |
| Check the served demo in headless Chromium | `npm --prefix demo run check -- --url http://localhost:8080/` |

Docker reports "port is already allocated" when another program uses the port
8080. Then set `DEMO_PORT` and open that port instead.

How the container is built:

| File | Content |
|---|---|
| `compose.yaml` | The service `demo`. It builds `demo/Dockerfile` with the repository root as the build context. It publishes the port as `127.0.0.1:8080`. |
| `demo/Dockerfile` | Two stages. `node:24-slim` installs the demo workspace with `npm ci` and builds it. `nginxinc/nginx-unprivileged` serves `demo/dist`. |
| `demo/nginx.conf` | The server block. It listens on 8080 inside the container and sends the content security policy. |
| `.dockerignore` | Only `package.json`, `package-lock.json`, `src/` and `demo/` go into the build context. |

- **Local only.** The port is bound to `127.0.0.1`. Other computers cannot
  reach the demo.
- **No root rights.** nginx runs as the user 101. The file system of the
  container is read-only. The container has no Linux capability.
- **Same versions as CI.** The build installs from the committed lock file.
  No install script of a dependency runs.
- **Offline once built.** The build pulls the two base images and the npm
  packages. The running container needs no network. The page loads nothing
  from another host. The server sends a content security policy that forbids
  it, so the browser enforces the rule.
- **No change to the package.** The Docker files are not published. `files`
  in `package.json` still names `src` and `types` only.
- **Not a gate.** `npm run verify` and CI do not build the image.

## The host shell

The shell follows the mockup.

| Area | Content | Owner |
|---|---|---|
| Host bar | Title, the tabs BPMN and DMN, the "Scenario" control | the demo |
| Options bar | The controls "Precedence" and "Host rendering" | the demo. It is not part of the sketch. |
| Displays bar | A checkbox per display switch and one for the start state of the list | the demo. It is not part of the sketch. |
| Banner area | The system status banner (number 1) | `createBanner` of `./host` |
| Canvas | Markers (2), counter (3), import toast (9) | `./canvas`, `createImportToast` of `./host` |
| Findings area | The findings list (8). It is 190 pixels high while the list is open. A collapsed list needs its header only. The canvas gets the rest. | `./findings-list`. The demo owns the height. |
| Panel | Group badge (4), field error (5), warning with an action (6), hint (7) | the properties panel, fed by `./properties-panel` |
| Footer | What the scenario shows, and the displays that the user switched on or off | the demo |

A scenario starts a fresh editor. It imports a synthetic diagram, runs the
sources and then puts the display of the state in front. Every step uses the
public API of the library or of the editor.

One scenario runs at a time. A change during a run starts after it. Only the
latest change counts. An editor is never destroyed in the middle of its import.

## The option controls

The library reads both options when an editor starts. A change of a control
therefore starts a fresh editor, like a change of the scenario.

### Precedence

The control sets the option `precedence` of the panel adapter. See
[properties-panel-adapter.md](properties-panel-adapter.md#precedence-between-own-findings-and-foreign-messages).

The scenario [Precedence](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=precedence) shows what it does. A
synthetic foreign plugin writes its own messages into the properties panel.
It claims two entries that also carry a finding of the library. The severities
differ on purpose.

| Entry | Foreign message | Own finding |
|---|---|---|
| Annotation ID | warning | error of the synthetic lint rule |
| Coding | error | warning of the terminology check, with the action "Use successor DEMO-043" |

| Value of the control | "Annotation ID" shows | "Coding" shows |
|---|---|---|
| `foreign-first` (default) | the foreign warning | the foreign error |
| `own-first` | the own error | the own warning with its action |
| `most-severe` | the own error | the foreign error |
| `merge` | both as one error, the foreign text first | both as one error, with the action of the own warning |
| a function of the host | the own error | both as one error, with the action of the own warning |

- Whatever an entry shows, nothing is lost. The marker counts two errors and
  two warnings. The findings list has four rows. The foreign messages have the
  source `external`.
- The function is `hostRule` in `demo/src/options.js`. It returns `merge` for
  the entry "Coding". It returns the own finding when that is an error and the
  foreign message is weaker. Otherwise it returns nothing, which means the
  default.
- The action "Use successor DEMO-043" removes the cause of both messages at
  "Coding". The foreign plugin follows the diagram and withdraws its message.
- The control has no visible effect in a scenario without a foreign message.
- The scenario needs a panel that knows `propertiesPanel.setDiagnostics`. That
  is `@bpmn-io/properties-panel` 3.56.0 or newer. An older panel cannot show a
  warning. The lock file installs a newer one.

### Host rendering

The control sets the option `render` of `createBanner` and of
`createImportToast`. See [host-renderers.md](host-renderers.md#render-hook).

| Value of the control | Banner | Toast |
|---|---|---|
| Default notice | the default notice of the library | the default notice of the library |
| Render hook of the host | a status line of the host. The hook replaces the notice. | the default notice with one more line. The hook adjusts the notice. |

- The hooks are `bannerHook` and `toastHook` in `demo/src/host-rendering.js`.
- The status line names the severity as text. It keeps the action "Retry" of
  the finding and offers a close button. It sets no role. The live region of
  the banner keeps `role="status"`.
- The adjusted toast keeps its action and its close button.
- The scenario [Render hook](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=render&render=custom) shows the banner
  and the toast at once. The control works in every scenario that shows one of
  them.

## The display controls

The bar "Displays" has one checkbox per switch of the option `displays`. The
numbers are those of the sketch. See [Display switches](displays.md). A second
control sets the start state of the findings list.

| Control | Option of the library |
|---|---|
| 1 Banner | `displays.banner` |
| 2 Markers | `displays.markers` |
| 3 Counter | `displays.counter` |
| 4–7 Panel | `displays.propertiesPanel` |
| 8 List | `displays.findingsList` |
| 9 Toast | `displays.toast` |
| List starts collapsed | `findingsList.collapsed` |

- The library reads the options when an editor starts. A changed control starts a
  fresh editor.
- The scenario "Recommended set" starts with the file `demo/src/diagnostics.json`.
  It is a copy of the file in the integration guide. It equals the defaults of the
  library. The markers, the panel and the expanded list show. The banner, the counter
  and the toast are off. Their controls turn them on.
- Only the list then shows the warning of the import and "Retry" for the unreachable
  server. The panel shows the hint at "Search concept" without an action.
- The row of the server is the second one, below the error and above the other warnings.
  At 1280 by 720 pixels the row and "Retry" are visible without scrolling. See
  [order of the rows](findings-list.md#order-of-the-rows).
- The canvas gets the room of the banner. At 1280 by 720 pixels it is 390 pixels high
  next to the expanded list. The whole diagram fits.
- The palette lies over the left edge of the canvas. In a narrow window the BPMN diagram is
  smaller and starts beside the palette. The code is `demo/src/fit.js`.
- Every other scenario names all six displays and starts with an expanded list. The
  banner, the counter and the toast would be off without that. So the numbered
  scenarios and "All states" show the nine states of the sketch.
- A choice of the user wins over the scenario. It stays when the scenario or the
  tab changes. The scenario "Recommended set" is the exception. It loads the file
  and forgets the earlier choices.
- The button in the header of the list collapses and expands it without a fresh
  editor. The control "List starts collapsed" follows. The next scenario starts
  with the same state.
- The counter needs the markers. Its control is disabled while the markers are
  off. The control of the start state is disabled while the list is off.
- The footer names every display that the user switched on or off. Otherwise a
  scenario would describe a display that nobody sees, or say nothing about one that
  shows.

## Wiring

| Module | BPMN tab (`demo/src/bpmn-editor.js`) | DMN tab (`demo/src/dmn-editor.js`) |
|---|---|---|
| core (`.`) | through the other modules, and `readDisplays` | `createDiagnosticsStore`, one store for all views, and `readDisplays` |
| `./import` | the module in `additionalModules` | through the coordinator, `import: { onSummary }` |
| `./bpmnlint` | the module in the mode `standalone` | not used |
| `./dmnlint` | not used | through the coordinator, `dmnlint: { Linter, config, resolver }` |
| `./dmn` | not used | `withDmnDiagnostics` and `createDmnDiagnostics` |
| `./canvas` | the module | the module in the DRD |
| `./findings-list` | `bpmPlusDiagnosticsFindingsList.mount` with `onToggle` | `coordinator.mountFindingsList` with `onToggle` |
| `./properties-panel` | the module with a `mirror` rule and the option `precedence` | the module in the DRD with a `mirror` rule and the option `precedence` |
| `./host` | `createBanner` and `createImportToast`, both with the option `render` | the same. The banner follows the store. |

The demo imports the library from `../src`. It never copies library code. It imports
the four stylesheets of the library, also the one with the box and the icons for the panel.

The toast gets a host action. "Show in findings list" expands the list, filters it
by the source `import`, moves the focus to the list and closes the toast. The next
import takes the filter back. The code is `demo/src/import-toast.js`. It is the
sample of the [integration guide](integration-guide.md#the-button-of-the-toast)
with the import paths of the demo. A static check compares the two. Without a list
the toast has its own button "Show details".

## Synthetic data

Nothing in the demo describes a real process, a real decision, a real code
system or a real server.

- Codes start with `DEMO-`, for example `DEMO-042`.
- The server is `tx.example.org`. The name is reserved for examples. The demo
  sends no request at all.
- Names and messages carry the word "synthetic".
- The attributes `demo:annotationId` and `demo:coding` use the namespace
  `http://example.org/schema/bpd-demo`. It is no published namespace.

The findings come from four sources.

| Source | Where | What it reports |
|---|---|---|
| `bpmnlint`, `dmnlint` | `demo/src/lint.js` | Synthetic rules, run by the real linters. A coding without an annotation ID is an error. The report names the entry `demo-annotation-id`. In DMN an empty input entry is a warning. |
| `import` | the library | The import warning about `<demo:foo>`, content that the import cannot parse. |
| `terminology-check` | `demo/src/terminology.js` | `DEMO-042` is inactive. A warning at the entry `demo-coding` with a check time and the action "Use successor DEMO-043". `DEMO-007` yields a hint at the element. |
| `terminology-request` | `demo/src/terminology.js` | The server is unreachable. One finding with the scope `application` and the action "Retry". |

The scenario "Precedence" adds a fifth sender. It is no source of the library.

| Sender | Where | What it sends |
|---|---|---|
| a synthetic foreign plugin | `demo/src/foreign-sender.js` | The panel event `propertiesPanel.setDiagnostics` with a warning at `demo-annotation-id` and an error at `demo-coding`. It imports nothing from the library. The panel adapter takes its messages over as findings of the source `external`. |

`demo/src/provider.js` adds the group "Synthetic terminology" to the properties
panel. Its three entries are the places of the numbers 5, 6 and 7. The same
provider serves bpmn-js-properties-panel and dmn-js-properties-panel.

The provider creates its entry components once. The panel compares components
by identity. A provider that creates a new component per `getGroups` call
mounts a new field on every change. The field then loses the focus and writes
its old text back. An action that changes the value of its own entry would be
undone.

## The states

Each state exists in both tabs. The links open the BPMN tab of the hosted demo.

| Number | Scenario | What it shows |
|---|---|---|
| 1 | [Banner](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=1) | The server is unreachable. One banner with `role="status"`, the action "Retry" and a close button. |
| 2 | [Marker with a findings list](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=2) | An error and a warning at one element. The marker has the focus, so its list is open. |
| 3 | [Counter](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=3) | The counter counts per severity. It has the focus. A click hides the markers. |
| 4 | [Badge at the group](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=4) | The closed group shows the badge of its most severe entry. |
| 5 | [Error at the field](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=5) | The lint error shows at the entry that the report names. |
| 6 | [Warning with an action](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=6) | The warning shows the check time and one action. The action writes the successor code. |
| 7 | [Hint at an entry](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=7) | The banner says what happened. The hint at "Search concept" says what it means for the search. It has its own text. The banner keeps the action. The list shows the cause once. |
| 8 | [Findings list](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=8) | A row was activated. The element is selected and its entry is open. In DMN the row [opens the decision table](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?tab=dmn&scenario=8). |
| 9 | [Toast after the import](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=9) | "Import finished with 1 warning", the first warning and one action. |

The scenario "All states" shows everything at once, like the sketch. The
[DMN tab](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?tab=dmn&scenario=all) has the same scenario.

In DMN the decision table and the expressions have no markers and no panel.
They get the list only. This is the scope of v0.1.

The scenario [Recommended set](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=recommended) shows the
findings of "All states" with the default displays of the library. It exists in both
tabs. It is no state of the sketch.

Two more scenarios belong to the option controls. They are no states of the
sketch. Each exists in both tabs.

| Scenario | What it shows |
|---|---|
| [Precedence](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=precedence) | A foreign message and an own finding at the entries "Annotation ID" and "Coding". [`merge`](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=precedence&precedence=merge) shows both as one message. |
| [Render hook](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=render) | The banner and the toast at once. With [the hook](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=render&render=custom) the banner is a status line of the host and the toast has one more line. |

## Comparison with the sketch

Screenshots of the demo were compared with the mockup at the same size, 1280
by 720 pixels. The numbers 1 and 9 and then 4 to 7 got the most attention.

| Number | Sketch | Demo |
|---|---|---|
| 1 | One line with the host name in bold. | The same text as plain text. A second line shows `finding.detail`. The banner is higher because of it. |
| 2, 3, 5, 8 | An error has a round icon with `!`. | A round icon with a cross. A warning has a triangle with `!`. Each severity has its own glyph. The maintainer decided it on 2026-12-22. See [severity icons](theming.md#severity-icons). |
| 1 | A "Retry" button and a close cross. | The same. "Retry" shows because the synthetic producer sets `finding.action`. Without an action the banner has no button. |
| 1 | The icon stands behind the number badge. | The icon stands at the left edge. The number badges of the sketch are not part of the editor. |
| 2 | The list shows the rule name below a message. | The list shows the source below every message. |
| 2 | The list opens above and to the right of the marker. | The list opens above the marker. Near an edge of the canvas it opens to the other side. |
| 3 | "1 error, 2 warnings, 2 infos". | "1 error, 3 warnings, 1 info". The finding about the server is a warning in the demo. The sketch lists it as an info, but shows a warning banner. One finding has one severity. |
| 3 | In the lower left corner, below the palette. | At the lower edge, to the right of the palette. The palette of bpmn-js is higher than the one of the sketch and would cover the counter. The demo moves it with its own stylesheet. See [canvas-counter.md](canvas-counter.md#limits). |
| 4 | A red dot and the count "2". | A red dot. The panel renders the badge itself. It shows no count. |
| 4 | The group is open. | The scenario 4 shows the closed group. The other panel scenarios show the open group with the same dot. |
| 5 | An icon in front of the error text. | An icon in front of the text. The panel renders the text and the stylesheet `properties-panel/properties-panel.css` draws the icon. It also draws a box around both, which the sketch does not have. The maintainer asked for it in issue #85. The field has a red border and a red background, as in the sketch. |
| 6 | "Inactive on tx.example.org (checked 10:42)." with an icon. | The full message and "(checked at 10:42)" with an icon. The adapter appends the check time to the message. |
| 6 | An action with an orange outline. | An action with the outline of the panel theme. The panel renders the button. |
| 6 | The coding shows as a chip with a code system and a display text. | A plain text field. The chip belongs to the terminology extension, not to this library. |
| 7 | "Server unreachable. Bundled code systems only." | The same text and the word "synthetic". The mirror rule has a `message` of its own. See [own text of a hint](properties-panel-adapter.md#own-text-of-a-hint). |
| 7 | A filled info icon. | The same. The stylesheet replaces the outlined info icon of the panel. |
| 8 | A count pill, severity pills and a hint text at the right. | A count text with `role="status"`, severity buttons with `aria-pressed` and a source filter at the right. |
| 8 | No column headers. Rows of 30 pixels. | Column headers "Message", "Element" and "Source". A row with a detail, a check time or an action is higher. About three rows fit into the 190 pixels of the sketch. The list scrolls. |
| 8 | The finding about the server is the last row. | It is the second row in both tabs. It is a warning in the demo. An application finding comes first among the findings of its severity. |
| 8 | One selected row. | Every row of the selected element is marked with `aria-current`. |
| 9 | Aligned with the counter at the lower edge. | Lower right corner, above the bpmn.io logo. |
| 9 | A "Show" link, no close control. | The button "Show in findings list" and a close button. A toast with an action never hides by itself. |
| 9 | "Unparsable mt: content in line 42". | The warning of the import as the editor reports it. |
| Shell | "File", "Edit", "View" in the host bar. | The tabs, the "Scenario" control and a footer line. |
| 8 | Always open. | The header has a button that collapses the list. The numbered scenarios start with an open list. |
| Shell | No options bar. | Two more bars. One has the controls "Precedence" and "Host rendering". The other one has the display controls. The canvas is 62 pixels lower because of them. |
| Shell | The font stack `Arial, sans-serif`. | The same. This is the default of bpmn-js. Neither the mockup nor the demo loads a font. The demo loads nothing from another host. |
| Shell | A text annotation with an "MT" badge at the task. The toggles and the annotation list in the panel. | Not shown. They belong to the terminology extension. |

## Accessibility of the shell

- The tabs follow the tab pattern. The arrow keys switch between them.
- The "Scenario" control is a native `<select>` with a label. So are the
  controls "Precedence" and "Host rendering". The options bar is a group with
  the name "Library options".
- The display controls are native checkboxes with a label. They are a group with
  the name "Displays". A label is 24 pixels high (WCAG 2.2, 2.5.8 Target Size).
- "Show in findings list" moves the focus to the list, because the button goes away
  with the toast. The list is a region with a name.
- The shell adds no live region. The banner, the toast and the list bring
  their own.
- A state that loads from the URL moves the focus to the display that it
  shows.
- A change of the tab, of the scenario or of an option leaves the focus at that control
  (WCAG 2.2, 3.2.2 On Input). The list of the marker then opens like under a
  pointer. The panel takes the focus when a row of the findings list is
  activated. The shell hands it back to the control.
- Colours come from the `--bio-*` tokens with the fallbacks of
  `@bpmn-io/theme`.

## Checks

| Command | What it does |
|---|---|
| `npm --prefix demo test` | Static checks without a browser. Every number has a scenario. The data is synthetic. No source file names another host. The control "Precedence" offers every strategy of the library. Every display switch of the library has a control. The configuration file and the toast are those of the integration guide. The recommended set equals the defaults of the library, and every other scenario names all six displays. The demo imports every stylesheet of the library. The foreign plugin imports nothing from the library. The page brings its icon along. The BPMN diagram starts beside the palette. The Docker files build in two stages, run without root rights and publish the port 8080. |
| `npm --prefix demo run check` | Builds the demo, serves it on localhost and opens 13 scenarios in both tabs in headless Chromium. It checks each state in the DOM, the box and the one icon at every message of the panel, and runs the action of the numbers 1, 3, 6 and 9 and of the recommended set. It then operates the shell in both tabs. "No findings" shows none and an edit of "Coding" produces one. At 1024 by 768 pixels the BPMN diagram is free of the palette. After the window got narrower, a finding still leads to its element. The controls keep the focus. Fast changes of the scenario break nothing. It fails on a console error and on a request to another host. |
| `npm --prefix demo run check -- --url http://localhost:8080/` | The same checks against a demo that is served already, for example the Docker container. It builds and serves nothing. The variable `DEMO_URL` does the same. |
| `npm --prefix demo run screenshots` | The same as `check`. It also writes one screenshot per state to `docs/screenshots/demo/`. The folder is git-ignored. |

The browser check covers the controls of the shell.

- **Precedence.** It selects each of the five values in the scenario
  "Precedence". It reads the severity and the text of both shared entries. It
  checks that the list keeps four rows and that the marker counts two errors
  and two warnings. It runs the action inside a merged message. It opens a
  value through the address. An unknown value falls back to the default.
- **Host rendering.** It switches to the hook in the scenario "Render hook".
  The banner slot then holds the status line of the host and no default
  notice. The live region is still the only one. "Retry" and the close button
  of the status line work. Both controls are at least 24 by 24 pixels and their
  border has a contrast of 3 to 1. The toast keeps its action and shows the
  added line. Back at "Default notice" the default markup shows again.

- **Displays.** It switches each display off and on again with the keyboard. Only
  that display goes away. With the markers the counter goes too. The control keeps
  the focus. The address carries the value. Without the list the toast says "Show
  details".
- **Start state of the list.** The button of the list, the control and the address
  each collapse the list. The canvas gets the freed room. The state stays through a
  change of the scenario and of the tab.
- **Recommended set.** The markers, the panel and the expanded list show. The banner,
  the counter and the toast do not. The list has the row of the server with "Retry"
  and the warning of the import. At 1280 by 720 pixels that row and its button lie inside
  the scroll area of the list, below its sticky header. The list is not scrolled. The
  canvas has more than half of the editor and cuts no element off. The list collapses to
  its counts and gives its room to the canvas. "Retry" in the list resolves the finding.
  The controls turn the banner, the counter and the toast on, one after the other. An
  earlier choice is gone after the scenario was selected again. The scenario 3 shows every
  display again.

The browser check runs no second import in the same editor. The demo has no
control for it. `test/browser/docs-samples/integration.test.js` checks that the
next import takes the filter of the toast back.

The check passed against the container of `docker compose up --build`. A
content security policy that blocked a part of the demo would fail it, because
the browser reports a blocked request as a console error.

Run `npx playwright install chromium` once before the browser checks.

CI builds the demo and runs the static checks in the job `verify`. The job
`demo` runs the browser check, writes the screenshots and uploads them as the
artifact `screenshots-demo`. Neither job deploys anything. Only `pages.yml`
deploys. No job builds the Docker image.

A screenshot depends on the fonts of the system that wrote it. Arial is not
installed everywhere. Write the screenshots again after a change of the
displays and compare them with the mockup.

## Fonts

The demo and the mockup use the font stack `Arial, sans-serif` (maintainer
decision of 2026-12-22). No font is loaded from a font host.

| Upstream package | Default font stack | Where |
|---|---|---|
| bpmn-js 18.9.1 and 18.33.1 | `Arial, sans-serif` | `--bjs-font-family` in `bpmn-js.css` and the label font of `TextRenderer` |
| `@bpmn-io/properties-panel` 3.35.1 and 3.62.0 | `sans-serif` and `monospace` | `--font-family` and `--font-family-monospace` in `properties-panel.css` |
| diagram-js 15.30.1 | `"IBM Plex Sans", sans-serif` | The popup menu, the search pad and the hover tooltip. The stylesheet names the font and does not load it. |
| `@bpmn-io/theme` 0.3.0 | none | The theme has no font token. A token `--bio-font-family` does not exist. |

The values were read in the installed packages of both peer sets. The shell of
the demo therefore sets the stack directly and reads no token. The panel and
the popups keep their own upstream defaults.
