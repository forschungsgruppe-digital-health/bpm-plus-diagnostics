# Demo

The demo is a small host application with a BPMN tab and a DMN tab. It wires
every module of the library. A "Scenario" control reproduces the states 1 to 9
of the editor sketch. It covers issue #19.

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
- The site shows the state of `main`. It does not exist before the first
  deploy from `main`.
- The repository holds no screenshots. The guides link the hosted demo
  instead. See [testing.md](testing.md#screenshots).

The scenario [All states](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=all) shows every display of the
sketch in the BPMN tab.

## Run it

```bash
npm install
npm run demo          # Vite dev server on http://localhost:5173
npm run demo:build    # static build in demo/dist
```

The URL carries the state. `?tab=dmn&scenario=6` opens the DMN tab with the
state 6. The parameter `scenario` takes `1` to `9`, `all` and `clean`.

## The host shell

The shell follows the mockup.

| Area | Content | Owner |
|---|---|---|
| Host bar | Title, the tabs BPMN and DMN, the "Scenario" control | the demo |
| Banner area | The system status banner (number 1) | `createBanner` of `./host` |
| Canvas | Markers (2), counter (3), import toast (9) | `./canvas`, `createImportToast` of `./host` |
| Findings area | The findings list (8) | `./findings-list` |
| Panel | Group badge (4), field error (5), warning with an action (6), hint (7) | the properties panel, fed by `./properties-panel` |
| Footer | One sentence about the scenario | the demo |

A scenario starts a fresh editor. It imports a synthetic diagram, runs the
sources and then puts the display of the state in front. Every step uses the
public API of the library or of the editor.

One scenario runs at a time. A change during a run starts after it. Only the
latest change counts. An editor is never destroyed in the middle of its import.

## Wiring

| Module | BPMN tab (`demo/src/bpmn-editor.js`) | DMN tab (`demo/src/dmn-editor.js`) |
|---|---|---|
| core (`.`) | through the other modules | `createDiagnosticsStore`, one store for all views |
| `./import` | the module in `additionalModules` | through the coordinator, `import: { onSummary }` |
| `./bpmnlint` | the module in the mode `standalone` | not used |
| `./dmnlint` | not used | `withDmnDiagnostics` and `createDmnDiagnostics` |
| `./canvas` | the module | the module in the DRD |
| `./findings-list` | `bpmPlusDiagnosticsFindingsList.mount` | `coordinator.mountFindingsList` |
| `./properties-panel` | the module with a `mirror` rule | the module in the DRD with a `mirror` rule |
| `./host` | `createBanner` and `createImportToast` | the same. The banner follows the store. |

The demo imports the library from `../src`. It never copies library code.

The toast gets a host action. "Show in findings list" filters the list by the
source `import`. The toast keeps exactly one action.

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
| 7 | [Hint at an entry](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=7) | The finding about the server shows as a hint at "Search concept". The banner keeps the action. The list shows the cause once. |
| 8 | [Findings list](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=8) | A row was activated. The element is selected and its entry is open. In DMN the row [opens the decision table](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?tab=dmn&scenario=8). |
| 9 | [Toast after the import](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=9) | "Import finished with 1 warning", the first warning and one action. |

The scenario "All states" shows everything at once, like the sketch. The
[DMN tab](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?tab=dmn&scenario=all) has the same scenario.

In DMN the decision table and the expressions have no markers and no panel.
They get the list only. This is the scope of v0.1.

## Comparison with the sketch

Screenshots of the demo were compared with the mockup at the same size, 1280
by 720 pixels. The numbers 1 and 9 and then 4 to 7 got the most attention.

| Number | Sketch | Demo |
|---|---|---|
| 1 | One line with the host name in bold. | The same text as plain text. A second line shows `finding.detail`. The banner is higher because of it. |
| 1 | A "Retry" button and a close cross. | The same. "Retry" shows because the synthetic producer sets `finding.action`. Without an action the banner has no button. |
| 1 | The icon stands behind the number badge. | The icon stands at the left edge. The number badges of the sketch are not part of the editor. |
| 2 | The list shows the rule name below a message. | The list shows the source below every message. |
| 2 | The list opens above and to the right of the marker. | The list opens above the marker. Near an edge of the canvas it opens to the other side. |
| 3 | "1 error, 2 warnings, 2 infos". | "1 error, 3 warnings, 1 info". The finding about the server is a warning in the demo. The sketch lists it as an info, but shows a warning banner. One finding has one severity. |
| 4 | A red dot and the count "2". | A red dot. The panel renders the badge itself. It shows no count. |
| 4 | The group is open. | The scenario 4 shows the closed group. The other panel scenarios show the open group with the same dot. |
| 5 | An icon in front of the error text. | No icon. The panel renders the error itself. The field has a red border and a red background, as in the sketch. |
| 6 | "Inactive on tx.example.org (checked 10:42)." with an icon. | The full message and "(checked at 10:42)". No icon. The adapter appends the check time to the message. |
| 6 | An action with an orange outline. | An action with the outline of the panel theme. The panel renders the button. |
| 6 | The coding shows as a chip with a code system and a display text. | A plain text field. The chip belongs to the terminology extension, not to this library. |
| 7 | "Server unreachable. Bundled code systems only." | The message of the finding, unchanged. The hint shows what the banner shows. |
| 7 | A filled info icon. | The outlined info icon of the panel. |
| 8 | A count pill, severity pills and a hint text at the right. | A count text with `role="status"`, severity buttons with `aria-pressed` and a source filter at the right. |
| 8 | No column headers. Rows of 30 pixels. | Column headers "Message", "Element" and "Source". A row with a detail or a check time is higher. Three to four rows fit into the 190 pixels of the sketch. The list scrolls. |
| 8 | One selected row. | Every row of the selected element is marked with `aria-current`. |
| 9 | Aligned with the counter at the lower edge. | Lower right corner, above the bpmn.io logo. |
| 9 | A "Show" link, no close control. | The button "Show in findings list" and a close button. A toast with an action never hides by itself. |
| 9 | "Unparsable mt: content in line 42". | The warning of the import as the editor reports it. |
| Shell | "File", "Edit", "View" in the host bar. | The tabs, the "Scenario" control and a footer line. |
| Shell | The font stack `Arial, sans-serif`. | The same. This is the default of bpmn-js. Neither the mockup nor the demo loads a font. The demo loads nothing from another host. |
| Shell | A text annotation with an "MT" badge at the task. The toggles and the annotation list in the panel. | Not shown. They belong to the terminology extension. |

## Accessibility of the shell

- The tabs follow the tab pattern. The arrow keys switch between them.
- The "Scenario" control is a native `<select>` with a label.
- The shell adds no live region. The banner, the toast and the list bring
  their own.
- A state that loads from the URL moves the focus to the display that it
  shows.
- A change of the tab or of the scenario leaves the focus at that control
  (WCAG 2.2, 3.2.2 On Input). The list of the marker then opens like under a
  pointer. The panel takes the focus when a row of the findings list is
  activated. The shell hands it back to the control.
- Colours come from the `--bio-*` tokens with the fallbacks of
  `@bpmn-io/theme`.

## Checks

| Command | What it does |
|---|---|
| `npm --prefix demo test` | Static checks without a browser. Every number has a scenario. The data is synthetic. No source file names another host. |
| `npm --prefix demo run check` | Builds the demo, serves it on localhost and opens the 20 scenarios in headless Chromium. It checks each state in the DOM and runs the action of the numbers 1, 3, 6 and 9. It then operates the shell in both tabs. "No findings" shows none and an edit of "Coding" produces one. The controls keep the focus. Fast changes of the scenario break nothing. It fails on a console error and on a request to another host. |
| `npm --prefix demo run screenshots` | The same. It also writes one screenshot per state to `docs/screenshots/demo/`. The folder is git-ignored. |

Run `npx playwright install chromium` once before the browser checks.

CI builds the demo and runs the static checks in the job `verify`. The job
`demo` runs the browser check, writes the screenshots and uploads them as the
artifact `screenshots-demo`. Neither job deploys anything. Only `pages.yml`
deploys.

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
