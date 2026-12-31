# SOLID review

This page records the inspection of `src/` against the five SOLID principles
(issue #49). It lists every finding with its verdict and its outcome.

The library is written in plain ES modules. It has no class hierarchy. The
principles are read for that style.

| Principle | What it means here |
|---|---|
| SRP, single responsibility | A module has one reason to change. |
| OCP, open and closed | A new producer, a new display or a new host rule needs no edit of an existing module. |
| LSP, Liskov substitution | Two parts that promise the same contract behave the same. A declared type is true at runtime. |
| ISP, interface segregation | A module asks for the methods that it uses and for no more. |
| DIP, dependency inversion | Building blocks meet through the core. Collaborators come from the injector or from an option. |

## Method

1. The inspection read every file of `src/` and `types/`. It had five parts:
   the core, the panel adapter, the sources, the displays and the edges between
   the building blocks. It ran on the branch `chore/21-release-prep` at
   `c3757c5`.
2. Each finding names a file, a principle, the evidence and a proposed fix.
3. A second reviewer checked each finding. The reviewer read the code again and
   ran a probe where a behaviour was claimed. A finding counts only if the
   evidence holds and the fix improves more than the layout of the code.
4. Issue #49 located every confirmed finding again on the current branch. Each
   fix started with a test that fails without it. A fix that changes no
   behaviour started with a test that pins the behaviour.

The prefix of an ID names the part of the inspection. `cross` stands for the
edges between the building blocks.

| Verdict | Meaning | Count |
|---|---|---|
| confirmed | The evidence holds and a fix pays off. | 19 |
| cosmetic | The observation is true. A fix moves code and improves nothing else. | 17 |
| refuted | The behaviour is deliberate and documented, or the principle does not apply. | 4 |

## Findings

The column "File" names the main place at the time of the inspection. The issues
#49 and #57 moved some of these files.

| ID | Principle | File | Verdict | Outcome |
|---|---|---|---|---|
| core-1 | LSP | `src/core/BpmPlusDiagnostics.js` | confirmed | Fixed. The service closes last, with the priority 250. A producer can withdraw its findings in its own destroy listener. The service also closes if such a listener ends the event early. |
| core-2 | ISP | `types/core.d.ts` | cosmetic | Rejected. The service announces changes through events and the store through `subscribe`. That is documented. No typed consumer is forced onto methods that it does not use. |
| core-3 | SRP | `src/core/store.js` | cosmetic | Rejected. Only the store knows which keys it held before a change. The rule for `notify` sits in one place already. |
| core-4 | OCP | `src/core/BpmPlusDiagnostics.js` | confirmed | Fixed together with core-1. `src/core/lifecycle.js` holds the two destroy events. Three files had a copy. |
| core-5 | OCP | `src/core/severity.js` | cosmetic | Rejected. [ADR-0002](adr/0002-finding-contract.md) closes the set of severities and of scope types. The literals sit a few lines apart in the module that owns them. |
| core-6 | LSP | `types/core.d.ts` | confirmed | Fixed. `normalizeFinding` returns the new type `NormalizedFinding`. It says that scope and action hold the contract fields only and are frozen. |
| panel-1 | SRP | `src/properties-panel/PanelAdapter.js` | confirmed | Fixed. The parts of arc42 5.4 and the echo memory are modules of their own: `map.js`, `channel.js`, `interception.js` and `echo.js`. The adapter keeps the listeners and connects the parts. |
| panel-2 | LSP | `src/properties-panel/checkedAt.js` | confirmed | Fixed. The default formatter no longer reads the finding as its options. |
| panel-3 | OCP | `src/properties-panel/PanelAdapter.js` | cosmetic | Rejected. The two panel events are a fixed upstream set. Their differences would come back as flags in a table. |
| panel-4 | DIP | `src/properties-panel/PanelAdapter.js` | cosmetic | Rejected. The adapter reads a documented option of the library. The two readings of it cannot differ in a documented setup. |
| panel-5 | SRP | `src/properties-panel/PanelAdapter.js` | cosmetic | Rejected on its own. The fix of cross-7 removed the duplicate anyway. |
| panel-6 | LSP | `src/properties-panel/PanelAdapter.js` | confirmed | Fixed together with cross-3. |
| sources-1 | DIP | `src/dmnlint/DmnDiagnostics.js` | confirmed | Fixed. Part A gave arc42 5.2 its rules, and `test/layering.test.mjs` enforces them. Part B is the same move as cross-1. Issue #57 fixed it. |
| sources-2 | SRP | `src/dmnlint/DmnDiagnostics.js` | cosmetic | Rejected. The complex logic lives in `model.js`, `watch.js` and the two bindings already. The rest is a facade. |
| sources-3 | DIP | `src/dmnlint/DmnlintSource.js` | cosmetic | Rejected on its own. The fix of cross-2 removed the import from the sibling anyway. |
| sources-4 | SRP | `src/bpmnlint/BpmnlintSource.js` | confirmed | Fixed. `src/lint/runner.js` holds the debounce, the count of the runs, the linter and the failure path. The sources keep their triggers and their modes. |
| sources-5 | LSP | `src/bpmnlint/findings.js` | confirmed | Fixed together with cross-3. |
| sources-6 | SRP | `src/import/dmn.js` | cosmetic | Rejected. About 20 lines of glue exist twice. The difference between the two copies is deliberate. |
| sources-7 | LSP | `src/import/dmn.js` | refuted | Rejected. dmn-js has no event bus above its views. The guide documents `onSummary` for this case. |
| sources-8 | LSP | `src/bpmnlint/BpmnlintSource.js` | refuted | Rejected. In the mode `adopt` the plugin owns the linting. The guide and the types say so. |
| ui-1 | SRP | `src/host/translate.js` | confirmed | Fixed together with cross-3 and cross-4. |
| ui-2 | DIP | `src/findings-list/BpmPlusDiagnosticsFindingsList.js` | cosmetic | Rejected on its own. The fix of cross-7 removed the import anyway. |
| ui-3 | LSP | `src/findings-list/list.js` | confirmed | Fixed together with cross-5. |
| ui-4 | ISP | `src/host/banner.js` | cosmetic | Rejected. The banner enforces the type that it declares. A host with another provider has the option `eventBus` and the method `set`. |
| ui-5 | SRP | `src/canvas/BpmPlusDiagnosticsMarkers.js` | cosmetic | Rejected as a code change. The probe for lint plugins belongs to the option `skipSources`. arc42 5.1 names the detected plugins now. |
| ui-6 | DIP | `src/host/toast.js` | confirmed | Fixed together with cross-8. |
| ui-7 | SRP | `src/findings-list/BpmPlusDiagnosticsFindingsList.js` | cosmetic | Rejected. The service connects one component to one editor. A split adds a file and an indirection. |
| ui-8 | OCP | `src/findings-list/list.js` | cosmetic | Rejected. A public option `onDestroy` would serve internal bookkeeping only. |
| cross-1 | DIP | `src/dmnlint/DmnDiagnostics.js` | confirmed | Fixed by issue #57. The coordinator lives in `./dmn`. See [the decision](#the-decision-about-cross-1). |
| cross-2 | SRP | `src/bpmnlint/findings.js` | confirmed | Fixed. `src/lint` holds what both lint sources need. |
| cross-3 | LSP | `src/canvas/texts.js` | confirmed | Fixed. `src/core/safe-translate.js` holds the one policy for the `translate` of a host. The type `Translate` is declared once. |
| cross-4 | OCP | `src/canvas/icons.js` | confirmed | Fixed. `src/shared` holds one icon geometry and one set of severity texts. |
| cross-5 | ISP | `src/core/store.js` | confirmed | Fixed for the confirmed point. `FindingsProvider` says when the list follows its provider. A `subscribe` of the service was rejected. The event bus is its channel. |
| cross-6 | SRP | `src/properties-panel/PanelAdapter.js` | cosmetic | Rejected on its own. It describes the same class as panel-1. The fix of panel-1 removed the mix anyway. |
| cross-7 | DIP | `src/findings-list/BpmPlusDiagnosticsFindingsList.js` | confirmed | Fixed. `src/shared/entries.js` holds the entry resolution and the detection of `getEntryId`. |
| cross-8 | DIP | `src/host/toast.js` | confirmed | Fixed. The toast takes the event name from the core. `test/layering.test.mjs` guards the rule. |
| cross-9 | LSP | `src/bpmnlint/BpmnlintSource.js` | refuted | Rejected. It is the same point as sources-8. The proposed promise could hang. |
| cross-10 | OCP | `src/findings-list/BpmPlusDiagnosticsFindingsList.js` | cosmetic | Rejected. It is the same point as ui-8. |
| cross-11 | SRP | `src/import/dmn.js` | cosmetic | Rejected. It is the same point as sources-6. A shared helper needs a further internal module for two callers. |
| cross-12 | DIP | `src/properties-panel/PanelAdapter.js` | refuted | Rejected. [ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md) decides the rule. No failing case was found. |

## Behaviour that changed

Issue #49 removed and renamed no export. These changes are visible to a host.

- A blank translation yields the English text in `./canvas` and in
  `./findings-list`. It left a control without a name before.
- A `translate` that throws yields the English text everywhere. It broke the
  banner, the toast, the import source, the lint sources and the panel adapter
  before. The exported text functions such as `severityName` and
  `describeCounts` follow the same rule.
- The canvas passes a count to `translate` as a string. The other displays did
  so before.
- The core service accepts a write in a destroy listener with the default
  priority. It ignored that write before. It needs an event bus whose `on` takes
  a priority. The event bus of diagram-js does.
- A finding with a property `locale` or `now` no longer changes the check time
  in the properties panel.
- The icon of an unknown severity is the icon of `info` in every display.
- `./bpmnlint` ignores the parameters `source` and `peer`. No declaration named
  them.

The fixes of panel-1 and sources-4 move code only.

Issue #57 moved five exports from `./dmnlint` to `./dmn`. Their behaviour is the
same. See [the decision about cross-1](#the-decision-about-cross-1).

## Declared types that changed

Four confirmed findings are about the public types. Their fixes change
declarations. TypeScript code of a host can need an edit.
They were corrected before the first release, because a correction after it
would be a breaking change.

| Type | Change | Finding |
|---|---|---|
| `normalizeFinding` | It returns the new type `NormalizedFinding<T>` and no longer `Readonly<T>`. A field of scope or action that the contract does not know is gone from the type, as it is at runtime. | core-6 |
| `Translate` of `./canvas` and `./findings-list` | The replacements are `Record<string, string>` and no longer `Record<string, unknown>`. A function with the wider parameter still fits. `./types` exports the type too. | cross-3 |
| `EventBusLike` | `on` also has the form with a priority. An object with the short form only does not fit any more. | core-1 |
| `FindingsProvider` | It names the optional members `subscribe` and `getStore`. | ui-3, cross-5 |

## Where two proposed fixes disagreed

| Topic | Proposals | Choice |
|---|---|---|
| Name of the translate helper | `src/core/translate.js` or `src/core/safe-translate.js` | `safe-translate.js`. `test/i18n.test.mjs` takes a file named `translate.js` for a text catalogue. |
| How much of the translate copies to merge | The panel and the lint sources only, or all copies | All copies. The render hook of issue #46 has landed. The reason to wait is gone. |
| Place of the severity icons | The core or an internal folder for displays | `src/shared`. The core has no DOM code. |
| Place of the entry resolution | The core or `src/shared` | `src/shared`. Both users are displays. The core knows no panel. |
| Size of the split of the panel adapter | The echo memory and the map builder only, or every part of arc42 5.4 | Every part. The state of the last map and the state of the foreign messages each have one owner now. The listeners stay in the adapter, so the one exception to K7 stays in one place. |
| Place of the lint runner | A copy in each source, `src/bpmnlint` or a neutral folder | `src/lint`. The folder exists since cross-2. `./dmnlint` needs no import from `./bpmnlint`. |
| Provider of the findings list | One helper in the core for list and banner, or types only | Types only. The banner and the list each honour their own declared type. |

## The decision about cross-1

The DMN coordinator lived in `./dmnlint`. It composes the import source, the
dmnlint source and the findings list. So a source contained the one file that
imports a display and another source.

- **Option 1.** `withDmnDiagnostics` and `createDmnDiagnostics` stay in
  `./dmnlint`. arc42 5.2 names the exception. The layering test allows exactly
  this one file.
- **Option 2.** A new subpath `./dmn` holds the coordinator. `./dmnlint` becomes
  a pure source. The move changes the public API. It is cheap before the first
  release and breaking after it.

The maintainer decided for option 2 on 2026-12-22. Issue #57 implemented it.

- `src/dmn` is the one composition block of arc42 5.2. The allow-list of
  `test/layering.test.mjs` is empty.
- `./dmnlint` reaches the core and `src/lint` only. The same test walks its
  imports and compares the result with the files that Node loads.
- `findNavigationTarget` and `sameView` moved along. The index of the DMN model
  and the listeners stay in `src/dmnlint`, because the source uses them.
- `./dmnlint` has no alias for the moved exports. Nothing was published before.

Before the move a host that only called `bindDmnlint` loaded the coordinator
too. The static imports of `./dmnlint` reached 34 files of `src` in six folders.
Now they reach 18 files in three folders: `core`, `dmnlint` and `lint`.

## What follows the principles already

- **The core knows nobody.** `src/core` imports no other building block and no
  bpmn.io package. It reaches no global of the browser.
- **A new source or display needs no edit.** The store keeps findings under any
  source name. A display needs the change event and the read methods only.
- **Optional peers are received, not imported.** The injector returns a service
  or nothing. A module without its peer stays inert. One place loads a linter on
  demand.
- **Service and DOM are separate.** `counter.js`, `marker.js`, `list.js` and
  `notice.js` build DOM from a document, a `translate` function and callbacks.
  The diagram-js services only wire them. Each part has its own tests.
- **Upstream facts arrive as arguments.** Entry resolution, import conversion,
  the map of the panel, check time and DMN navigation are pure functions.
- **Closed sets are tables.** ADR-0002 closes severities and scope types. The
  core drives them with lookup tables and not with chains of branches.
- **Small collaborator types.** The counter asks for `getCounts`. The import
  source asks for `set`. The panel adapter asks for four methods.
- **Extension through options.** A host changes behaviour with `skipSources`,
  `precedence`, `mirror`, `fallbackEntryId`, `render`, `describeElement` and
  `formatTime`. It edits no module.
