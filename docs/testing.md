# Testing

This page describes the test setup of `bpm-plus-diagnostics`. It covers the
runners, the test helpers, the peer version matrix, the integration matrix, the
coverage and the CI jobs.

## Runners

| Command | Runner | Files | Environment |
|---|---|---|---|
| `npm run test:node` | Node test runner | `test/*.test.mjs` | Node |
| `npm run test:unit` | Vitest | `test/unit/**/*.test.js` | jsdom |
| `npm run test:browser` | Vitest Browser Mode | `test/browser/**/*.test.js` | headless Chromium through Playwright |
| `npm run coverage` | Vitest with coverage | the unit and the browser tests in one run | jsdom and headless Chromium |
| `npm run test:types` | TypeScript (`tsc --noEmit`) through `tools/type-tests.mjs` | every project under `test/types` | none, compile only |
| `npm test` | | node tests and unit tests | |
| `npm run styles` | `tools/check-styles.mjs` | every stylesheet under `src/` | Node |
| `npm run contrast` | `tools/contrast.mjs` | the colour pairs of the stylesheets | Node |
| `npm run i18n` | `tools/check-i18n.mjs` | `examples/i18n/de.js` | Node |
| `npm run pack:check` | `tools/check-package-contents.mjs` | the file list of `npm pack --dry-run` | Node |
| `npm run versions` | `tools/check-versions.mjs` | the files that carry the release version, the last two entries of `CHANGELOG.md` | Node |
| `npm run release:gate` | `tools/check-release-blockers.mjs --gate` | `LICENSE`, the version files, the lock file, the candidate before a candidate in `CHANGELOG.md`. Only when the switch in `tools/release-gate.json` is on | Node |
| `npm run verify` | | lint, conventions, versions, package contents, release gate, styles, contrast, i18n, `npm run test:types`, `npm test` | |

`npm run verify` is the quality gate. It does not start a browser.
`npm run coverage` is therefore no step of it. CI runs it. See
[Coverage](#coverage).
`npm run styles`, `npm run contrast` and `npm run i18n` are steps of the gate.
[theming.md](theming.md) and [i18n.md](i18n.md) describe them.
`npm run pack:check` is a step of the gate. It runs `npm pack --dry-run` and
compares the file list with an allow-list. Nothing is written or published.
`test/types-coverage.test.mjs` compares the runtime exports of every subpath
with its declaration file.
[The deployment view](arc42/07_deployment_view.md#package) lists the content of
the tarball.
`npm run release:gate` is a step of the gate. It runs the release check while
the switch `verify` in `tools/release-gate.json` is on. The switch is on since
`LICENSE` names the copyright holder. `BPD_RELEASE_CHECK=1 npm run release:gate`
runs the check for one time without a change of the switch.
`npm run release:check` always checks. It checks the copyright holder in
`LICENSE`, the form of the version and that the version files agree.
`npm run test:types` is a step of the gate. It compiles `test/types` and every
subfolder with a `tsconfig.json`. `test/types` compiles without the DOM
library. The display modules name DOM types. Their consumers live in
subfolders that add the library. A new subfolder needs no further setup.
The node tests of the modules compile their projects as well. They also hold
the negative controls.
Browser tests run in their own CI job.

Run this once before the first browser test:

```bash
npx playwright install chromium
```

## Where a test belongs

- **`test/*.test.mjs`** checks the package itself. Examples are the subpath
  exports, the conventions tool and the repository layout. These tests run
  without a bundler, like a consumer in Node.
- **`test/unit/`** checks logic. Examples are the finding contract, the
  service, entry resolution and DOM structure with ARIA attributes.
- **`test/browser/`** checks everything that needs layout. Examples are
  markers and overlays in the canvas, positions, focus and hover behaviour.
- **`test/browser/matrix/`** holds the integration matrix a–e. Each suite
  composes the complete library next to another extension. See
  [Integration matrix](#integration-matrix-a-to-e).

- **`test/unit/docs-samples/`** and **`test/browser/docs-samples/`** run the
  code samples of the [integration guide](integration-guide.md) and the
  [migration guide](migration-guide.md). The samples are files under
  `examples/integration` and `examples/migration`. They import the library by
  its package name, as a host does. `test/docs-samples.test.mjs` compares
  every code block of the two guides with its file. A JSON file has no regions.
  The guide shows all of it.
  `test/unit/docs-samples/host-renderers.test.js` runs the render hook sample
  of [host-renderers.md](host-renderers.md). That sample is
  `examples/host/render-hook.js`. The same node test compares the marked code
  blocks of that guide with the file.

jsdom has no layout engine. `test/helpers/jsdom-svg.js` stubs the SVG geometry
calls of diagram-js with empty boxes and plain matrix arithmetic. Because of
that the editors can be bootstrapped in unit tests. Every size and position is
zero there. Never assert geometry in a unit test.

## Browser runner: Vitest Browser Mode with Playwright

Issue #4 asked for a proposal. This is the decision that the setup implements.

- One runner covers unit and browser tests. Both share the configuration, the
  helpers, the fixtures and the assertion API.
- The tests run inside a real Chromium page. SVG layout, overlays, focus and
  CSS behave like in a host application.
- Vite serves the sources as ES modules. The library needs no build step for
  tests, just like it needs none for consumers.
- Playwright installs a pinned Chromium build. CI uses
  `npx playwright install --with-deps chromium`.
- All test tools are `devDependencies`. Consumers install none of them.

Alternatives that were considered:

| Alternative | Reason against it |
|---|---|
| Karma with Mocha (used by bpmn-js itself) | Karma is deprecated. It needs a bundler setup of its own. |
| Playwright Test with a served page | Tests run in Node and drive a page from outside. A second runner and a second assertion style would be needed. |
| jsdom only, with geometry stubs | It cannot prove positions, visibility, focus or contrast. |

`vitest.config.js` defines the two projects `unit` and `browser`. The browser
project only uses Chromium. Firefox and WebKit can be added as further
`instances` if a later issue needs them.

## Test helpers

Import everything from `test/helpers/index.js`.

```js
import { bootstrapBpmnModeler, bootstrapDmnModeler, simpleBpmn, simpleDmn } from '../helpers/index.js';

const { modeler, get, container, warnings } = await bootstrapBpmnModeler({
  modules: [ MyModule ],
  xml: simpleBpmn,
  config: { myModule: { enabled: true } }
});

get('eventBus').fire('…');
```

- `bootstrapBpmnModeler({ modules, xml, config })` creates a bpmn-js modeler
  in a sized container. `modules` are appended to `additionalModules`.
  `config` is merged into the constructor options. `warnings` holds the import
  warnings.
- `bootstrapDmnModeler({ modules, xml, config })` creates a dmn-js modeler.
  dmn-js has one editor per view. `modules` is therefore an object with the
  keys `drd`, `decisionTable`, `literalExpression` and `boxedExpression`. A
  plain array is a shortcut for the DRD. `get(name)` reads a service of the
  active view. `openView('decisionTable')` or `openView('Decision_1')` switches
  the view.
- `createContainer({ width, height })` creates an attached container.
- `destroyAll()` destroys every editor. The setup file calls it after each
  test, so a test needs no cleanup of its own.
- `settleFeelFields()` waits one second if a test of the file opened a dmn-js view
  other than the DRD. dmn-js never destroys the CodeMirror view of a FEEL field.
  That view checks its text once more 750 ms later. Without the wait jsdom can be
  gone by then, and a run fails although every test passed. The setup file calls
  it once at the end of each test file.

The editors are imported lazily. A test that only uses bpmn-js does not load
dmn-js.

### Fixtures

`test/fixtures/` holds small synthetic diagrams. They are loaded as strings.

| Export | File | Content |
|---|---|---|
| `simpleBpmn` | `simple.bpmn` | Start event, task, end event |
| `importWarningBpmn` | `import-warning.bpmn` | A task with an unresolved reference. The import reports a warning. |
| `simpleDmn` | `simple.dmn` | DRD with a decision table, a literal expression and an input |

Fixtures never contain real process or patient data.

## Peer version matrix (K5)

`test/matrix.json` is the single place that defines the peer versions. It
holds two sets.

- **`lowest`** is the one-year compatibility baseline. These are the versions
  that were published on or before 2025-12-21.
- **`latest`** is the newest version at the time of the last update.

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

`package.json` follows the matrix. `test/unit/peer-matrix.test.js` fails if

- a peer of `package.json` is missing in the matrix or the other way round,
- a `peerDependencies` range does not start at the `lowest` version,
- a `devDependencies` range does not install the `latest` version.

### Companions

A set also pins a few packages that are not peers. `test/matrix.json` lists
them under `companions`. They keep a set from being mixed with newer
transitive versions.

| Companion | `lowest` | `latest` | Reason |
|---|---|---|---|
| `dmn-js-drd`, `dmn-js-shared`, `dmn-js-decision-table`, `dmn-js-literal-expression`, `dmn-js-boxed-expression` | 17.5.0 | 18.2.0 | dmn-js is a thin wrapper. It requires its view packages with a caret range. Without a pin, dmn-js 17.5.0 installs the newest 17.x view packages. Those bring a second copy of diagram-js 15.30.1 for the DRD. |
| `ids` | 1.0.5 | not pinned | dmn-js-drd 17.5.0 imports `ids` but does not declare it. It needs the default export of ids 1.x at the top level of `node_modules`. Newer dmn-js-drd versions declare `ids`. |
| `@camunda/linting` | 3.45.0 | 4.4.0 | The foreign linter of matrix case d. It is a test fixture and a devDependency. The library never imports it. Version 4 needs `@bpmn-io/properties-panel` 3.56.0 or later, so the `lowest` set runs the newest version from before 2025-12-21. That version depends on bpmnlint 11 and sends `propertiesPanel.setErrors`. Version 4 depends on bpmnlint 12 and sends `propertiesPanel.setDiagnostics`. Neither set gets a second copy of a peer this way. |

`npm run matrix:install` installs the companions together with the peers.
`npm run matrix:check` and `BPD_PEER_SET` check them too. Both also fail if a
peer exists a second time in another version below the top level of
`node_modules`. The view packages of dmn-js always carry the version of
dmn-js. A unit test checks that.

### dmnlint

The baseline table of the maintainer requirement has no entry for dmnlint.
The newest version that is older than one year is 0.2.0 from 2020. It predates
`@bpmn-io/lint-core`. Its report shape still fits the dmnlint source. The
`lowest` set therefore runs dmnlint 0.2.0, and the peer range starts there.
[dmn.md](dmn.md) lists what the old version cannot report. dmnlint 2.0.0
requires Node 24 for its own tooling.

The synthetic rules of `test/fixtures/dmnlint.js` call `reporter.report` with
two arguments. That is the form that every dmnlint version understands.

### Running a set locally

```bash
npm run matrix:install -- lowest   # npm install --no-save with the exact versions
BPD_PEER_SET=lowest npm run test:unit
BPD_PEER_SET=lowest npm run test:browser
npm ci                             # back to the lock file (latest)
```

`npm run matrix:install` changes `node_modules` only. It writes neither
`package.json` nor `package-lock.json`.

`BPD_PEER_SET` makes Vitest compare `node_modules` with the set before any
test runs. A mismatch stops the run. The browser tests also compare the
versions that Vite serves with `node_modules`.

Tests read the installed versions with `inject('peers')`. Use this only to
describe a test run. Library code detects features at runtime and never reads
a version.

### Updating the matrix

1. Change the version in `test/matrix.json`. If dmn-js changes, change its
   view packages under `companions` to the same version.
2. Change the range in `package.json` to match. `peerDependencies` use
   `>=<lowest>`. `devDependencies` use `^<latest>`.
3. Run `npm install`. It updates `package-lock.json`. Commit the lock file
   with the change.
4. Run `npm run verify` and `npm run test:browser`.

Dependabot does not update these packages. `.github/dependabot.yml` leaves them
out, and `test/dependabot.test.mjs` compares its list with the matrix.

### Lock file

`package-lock.json` is committed (maintainer decision of 2026-12-22). It holds
the `latest` set. `test/maintainer-decisions.test.mjs` compares the lock file
with `test/matrix.json`.

- Every workflow installs with `npm ci`. A run then uses the same versions as
  the last commit of the lock file.
- The job for the `lowest` set runs `npm ci` first. It then installs the
  pinned versions of its set on top with `npm run matrix:install -- lowest`.
- A change of a dependency needs `npm install` and a commit of the lock file.
  `npm ci` fails if `package.json` and the lock file disagree.
- Create the lock file with the public npm registry. The test fails on a lock
  file that names another host.

Raising a `lowest` version narrows the public peer range. Record the reason in
[`upstream-verification.md`](upstream-verification.md), section 6. That
section also holds the table of ranges and tested versions. Keep it in step
with `test/matrix.json`.

### What the matrix proves

Every test under `test/unit` and `test/browser` runs against both sets without
further setup. The suites under `test/browser/matrix` prove the compatibility
requirements next to other extensions. See
[Integration matrix](#integration-matrix-a-to-e).

### Findings from the first matrix run

- The properties panels of the `lowest` set register their `selection.changed`
  listener after the first render. A selection change before that is missed.
  The listener is registered in an effect, so a rendered header is no proof
  that it exists. The panels of the `latest` set passed the same test without
  a retry. The tests select again until the panel shows the element. The panel
  adapter of issue #7 must not rely on events that fire before the panel is
  mounted.
- A set that only pins the peers does not test the baseline of dmn-js. npm
  then resolves the view packages of dmn-js 17.5.0 to 17.13.0 and nests
  diagram-js 15.30.1 below them. The DRD of the `lowest` set would run against
  the newest diagram-js. The companions above prevent that.
- dmn-js-drd 17.5.0 has an undeclared dependency on `ids` 1.x. A host that
  installs this version next to a package that hoists ids 3.x cannot bundle
  the DRD. This is an upstream packaging defect and independent of this
  library. [`upstream-verification.md`](upstream-verification.md) records it
  in section 5.6 and as deviation D19.
- `test/browser/peers.test.js` starts bpmn-js-properties-panel,
  dmn-js-properties-panel and bpmn-js-bpmnlint with bpmnlint on both sets.

## Integration matrix a to e

`test/browser/matrix/` holds one suite per case of the test matrix. Every suite
starts a synthetic host application with a banner slot, a canvas, a properties
panel and a findings list. The host loads every module of the library, the way
a real host would. It turns on the banner, the toast and the counter as well, because
they are off by default. So the matrix covers every display. `support/host.js`
builds it.

| Case | File | Next to | Proves |
|---|---|---|---|
| a | `case-a-library-alone.test.js` | nothing | The basic function in every display. The import toast. Navigation to a second plane. Each diagram-js module of a subpath alone in bpmn-js (K9). No panel and no lint plugin (K4). |
| b | `case-b-bpmn-js-bpmnlint.test.js` | the real bpmn-js-bpmnlint and bpmnlint | The adoption of the lint results. No second marker (K3). The lint error at its panel entry. |
| c | `case-c-medical-terminology.test.js` | a test double of bpmn-extension-medical-terminology up to 1.0.0-rc.4 | Foreign `setErrors` messages survive (K2). The error of the extension at two entries is one row (issue #84). The banner from an error event. The mirrored hint. |
| c, opt-in | `case-c-medical-terminology.real.test.js` | the real bpmn-extension-medical-terminology | The same checks as the double. |
| d | `case-d-camunda-linting.test.js` | the real `@camunda/linting/modeler` | A foreign sender that tracks the selection survives (K2). The modes `owner` and `consumer`. |
| e | `case-e-dmn.test.js` | dmn-js with the real dmn-js-properties-panel and dmnlint | The DRD, the decision table and the import through the manager. |
| K4 | `k4-optional-peers.test.js` | every combination of panel and lint plugin | The same host starts with and without each optional peer. |

The CI job `browser` runs `npm run test:browser` once per peer set. The matrix
suites are part of that run. So each case runs against the `lowest` and the
`latest` set.

A test that needs a warning, a hint or an action in the panel is skipped on the
`lowest` set. The panel 3.35.1 renders errors only. The report of the run lists
the skipped tests.

### Tests that fail without the protecting code

K2, K3 and K4 each have tests that fail when the code that protects the
requirement is removed. This was checked by hand on both peer sets. The code
was broken locally, the matrix ran, and the change was discarded.

| Requirement | Local breakage | Tests that fail |
|---|---|---|
| K2 | `PanelAdapter#_intercept` returns at once. Foreign panel events pass. | Case c: "keeps the errors of the extension while the own findings change". Case d: "keeps the foreign message next to the own finding through selection changes". Case e: "shows a lint finding in dmn-js-properties-panel next to a foreign error". Further tests of the cases c and d fail with them. On the `latest` set the tests that keep an own warning fail as well. |
| K3 | `BpmPlusDiagnosticsMarkers#_lintPluginShowsMarkers` always returns `false`. | Case b: "draws no second marker for a lint result while the plugin shows its own" and "draws the markers itself while the plugin is switched off". The two combinations with the lint plugin in `k4-optional-peers.test.js`. |
| K4 | The panel adapter looks up `propertiesPanel` strictly. | Every host test of case a and its test of the module `./properties-panel` alone. The tests of case b without a panel. The combinations without a panel in `k4-optional-peers.test.js`. |
| K4 | The bpmnlint source looks up `linting` strictly. | Every host test of case a and its test of the module `./bpmnlint` alone. The combinations without a lint plugin in `k4-optional-peers.test.js`. |

### Case c: test double and real extension

`@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` is public
on npm. It is no devDependency all the same. One of its dependencies shares
its name with another package on the npm registry, and `npm audit` in CI would
fail on that name. The `SECURITY.md` of the extension explains the collision.

Up to version 1.0.0-rc.4 the extension sent its panel errors with the hook
`usePropertiesPanelErrors`. Since 1.0.0-rc.5 it reports findings to this
library itself and the hook is gone. Case c keeps the older behaviour, because
it stands for every extension that sends `propertiesPanel.setErrors`.

- `support/medical-terminology-double.js` is a **test double**. It is not the
  extension. It rebuilds the two error paths of the older versions that reach
  a host. Its entry runs a verbatim copy of the hook
  `usePropertiesPanelErrors` with the four entry ids of the extension. A
  failed search fires `medicalTerminology.error` with the payload
  `{ element, error, operation, providerId }`.
- `support/medical-terminology-events.js` turns that event into findings, as a
  host had to do for the older versions.
- `support/medical-terminology-suite.js` holds the checks. They run against a
  driver. The double and the real extension each have one.
- `case-c-medical-terminology.real.test.js` drives the real extension. It runs
  only when `BPD_MT_PATH` points to a checkout of the repository. The checkout
  needs its own `node_modules`. Nothing is installed into it and nothing is
  changed in it.

```bash
BPD_MT_PATH=../bpmn-extension-medical-terminology npm run test:browser -- matrix/case-c
```

With `BPD_MT_PATH` the Vitest configuration points the import
`bpd-opt-in/medical-terminology` to `extension/src/index.js` of the checkout.
It also resolves the peers of the extension to the installed peer set. Without
the variable the import resolves to a stub and the suite reports one skipped
test that names the reason. A path without the extension stops the run.

The real suite uses a synthetic terminology registry whose search rejects. The
panel module, the entry, the hook and the event are the ones of the extension.
The suite passed locally against version 1.0.0-rc.2 on both peer sets. It was
written for the versions with the hook and has not been run against 1.0.0-rc.5
or later. CI does not run it.

### dmn-js-dmnlint

The dmnlint source adopts the results of the editor plugin dmn-js-dmnlint.
The plugin is no devDependency.

- Version 0.2.0 depends on `diagram-js ^15.28.1` and peers on
  `dmnlint ^2.0.0`. In the `lowest` set npm nests a second diagram-js below
  it. `matrix:install` rejects such a set.
- Version 0.1.1 depends on `diagram-js ^5.1.1`. It nests a second diagram-js
  in both sets.
- `test/helpers/dmn-js-dmnlint-double.js` is a **test double**. It is not the
  plugin. It rebuilds the services `linting` and `drdLinting`, the events and
  the overlays of version 0.2.0 from the published source. The head of the
  file lists what it rebuilds and what it leaves out. It takes the `Linter`
  class as an argument, so it runs with the dmnlint of either set.
- `test/unit/dmnlint/adopt.test.js` and
  `test/browser/dmn-lint-plugin.test.js` run against the double on both sets.
- `test/browser/dmn-lint-plugin.test.js` runs the same checks a second time
  against the real plugin, if it is installed. Without it that run reports
  one skipped test that names the reason.

```bash
npm install --no-save dmn-js-dmnlint@0.2.0
npm run test:browser -- dmn-lint-plugin
npm install
```

- The first line works with the `latest` set only. The last line removes the
  plugin again.
- With the plugin installed the Vitest configuration points the import
  `bpd-opt-in/dmn-js-dmnlint` to it. Without it the import resolves to a stub.
- The suite passed locally against dmn-js-dmnlint 0.2.0 on the `latest` set.
  CI does not run it.

### bpmn-extension-fhir-mapping

bpmn-extension-fhir-mapping is public on npm and is not part of the automated
matrix. It sends its entry errors with a copy of the hook
`usePropertiesPanelErrors`, which case c covers with the test double.

## Coverage

`npm run coverage` runs the unit and the browser tests in one run. It measures
which part of `src/` they execute and prints a table with the values per file.
The script needs Chromium, like `npm run test:browser`.

The script fails if a test fails or if a value is below its threshold. The
thresholds are in `vitest.config.js`. They apply to the whole of `src/`, not to
a single file.

| Value | Threshold | Both projects | Unit tests only | Browser tests only |
|---|---|---|---|---|
| Lines | 80 % | 99.4 % | 99.0 % | 89.4 % |
| Statements | 80 % | 99.5 % | 99.1 % | 89.4 % |
| Functions | 80 % | 100 % | 99.6 % | 93.3 % |
| Branches | 75 % | 96.3 % | 95.9 % | 78.9 % |

The values are from 2026-12-22 and from the `latest` peer set. The run of both
projects on the `lowest` set gave the same values. No test compares them with a
later run.

- The maintainer asked for a coverage of about 80 percent. The thresholds are
  that floor. They do not follow the measured values. A change with a small gap
  passes.
- A high value proves that the code ran. It does not prove that a test checks
  the result. Add a test for a behaviour, not for a line.
- The code without a test is mostly an early return. It protects against a host
  that breaks the types, or against a state that the callers rule out. It has
  no test on purpose.
- The tests under `test/*.test.mjs` run in the Node test runner. They are not
  part of the measurement. The imports without an optional peer are an example.
- A file that only re-exports names or only exports its module object holds no
  statement. Every `index.js` and every `module.js` is such a file. The table
  shows 0 for it. It does not count.
- The style sheets and the type declarations are not measured.

The folder `coverage/` holds the report. It is git-ignored. Open
`coverage/index.html` to see the lines and the branches without a test.
`coverage/coverage-summary.json` holds the numbers. If a test fails, Vitest
writes no report.

```bash
npm run coverage
npm run coverage -- --project unit                      # without a browser
npm run coverage -- --coverage.thresholds.lines=100     # must fail
```

The provider `@vitest/coverage-v8` is a devDependency. It must have the version
of `vitest`. Update both together. `test/coverage.test.mjs` compares the two
versions. It also compares the table above with the configuration. Neither peer
set pins the provider, and the provider brings no second copy of a peer.

## Screenshots

The repository holds no screenshots (maintainer decision of 2026-12-22). The
guides link the
[hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/)
instead. `test/maintainer-decisions.test.mjs` fails on a tracked file under
`docs/screenshots` and on a guide that embeds one.

Tests still write screenshots. The folder `docs/screenshots/` is git-ignored.

| Command | Writes |
|---|---|
| `VITE_BPD_SCREENSHOTS=1 npm run test:browser` | The display screenshots of the browser tests, to `docs/screenshots/`. A run without the variable skips these tests. `npm run coverage` reads the variable too. |
| `npm --prefix demo run screenshots` | One screenshot per state of the demo, to `docs/screenshots/demo/`. |

CI uploads both folders as artifacts. The job `browser` of the `latest` set
uploads `screenshots-displays`. The job `demo` uploads `screenshots-demo`.
Download them from the page of the workflow run. A screenshot depends on the
system fonts of the machine that wrote it.

## Continuous integration

`.github/workflows/validate.yml` has four jobs that test and one that joins
their results. Each test job installs with `npm ci` from the committed lock file.
`release-please.yml` calls the same file before it creates a tag. The whole gate
then runs as a part of the release.
[continuous-integration.md](continuous-integration.md) has the other workflows
and the rules for all of them.

- **`verify`** runs `npm run validate` on Node 24. This includes the type tests
  and the unit tests. It also builds the demo and runs its static checks. Once a
  publish variable is set, a step runs `npm run publish:check`. The last step
  runs `npm audit --audit-level=high`. See
  [npm audit](continuous-integration.md#npm-audit).
- **`verify (Node 22)`** runs `npm run validate` on Node 22 and builds the demo.
  Its job id is `node-22`. See [Node versions](#node-versions).
- **`demo`** opens every scenario of the built demo in headless Chromium. It
  writes the screenshots of the demo and uploads them as an artifact. The same
  check runs against a served demo with `--url`, for example against the
  Docker container. No job builds the Docker image. See
  [demo.md](demo.md#checks).
- **`browser`** runs once per peer set. It installs the set with its companions, installs Chromium
  and runs the unit and the browser tests with `BPD_PEER_SET`. The run of the
  `latest` set writes the display screenshots and uploads them as an artifact.
  - The `lowest` set runs `npm run test:unit` and `npm run test:browser`.
  - The `latest` set runs `npm run coverage` in their place. The tests are the
    same. They run once. The job uploads the report as the artifact `coverage`.
- **`validate`** passes only when every job above passed. It also runs after a
  failed or cancelled job. GitHub counts a skipped job as passed, so this job
  has no other condition. It is the one check that the ruleset of `main` should require. See
  [Settings on GitHub](continuous-integration.md#settings-on-github).

The workflow runs for every pull request and for every push to `main` or `dev`.
A new push to a pull request cancels the older run of that pull request. A push
to `main` or `dev` cancels none, so every commit there keeps its result.
`test/workflows.test.mjs` and `test/validate-workflow.test.mjs` guard the job
names, the rights of the workflows, the steps with the publish check and
`npm audit` and the job `validate`.

### Node versions

`package.json` names the Node versions in two fields.

- `engines.node` is `>=22.12`. It is published and is the open floor for a host.
  The source uses no Node API. Every subpath loads on Node 22.12.0.
- `devEngines` is `^22.22.2 || ^24.15.0`. It binds only in this repository. `npm ci`
  and `npm install` stop there on any other Node. These are the versions that jsdom
  31 declares. On Node 22.12.0 the unit tests do not start, and
  `test/layering.test.mjs` needs `registerHooks` of Node 22.15.

The CI runs `npm run validate` on both majors of `devEngines`. Every other job
runs on the Node of `.nvmrc`, which is 24. `test/node-versions.test.mjs` compares
`devEngines` with the Node versions of `validate.yml`. dmnlint 2.0.0 declares
Node 24, so npm prints an engine warning for it on Node 22. The checks pass
there. The template sets `engine-strict` in `.npmrc`. This repository does not,
because `npm ci` would then fail on Node 22.
