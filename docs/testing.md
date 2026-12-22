# Testing

This page describes the test setup of `bpm-plus-diagnostics`. Every later issue
builds on it.

## Runners

| Command | Runner | Files | Environment |
|---|---|---|---|
| `npm run test:node` | Node test runner | `test/*.test.mjs` | Node |
| `npm run test:unit` | Vitest | `test/unit/**/*.test.js` | jsdom |
| `npm run test:browser` | Vitest Browser Mode | `test/browser/**/*.test.js` | headless Chromium through Playwright |
| `npm run test:types` | TypeScript (`tsc --noEmit`) through `tools/type-tests.mjs` | every project under `test/types` | none, compile only |
| `npm test` | | node tests and unit tests | |
| `npm run styles` | `tools/check-styles.mjs` | every stylesheet under `src/` | Node |
| `npm run contrast` | `tools/contrast.mjs` | the colour pairs of the stylesheets | Node |
| `npm run i18n` | `tools/check-i18n.mjs` | `examples/i18n/de.js` | Node |
| `npm run verify` | | lint, conventions, styles, contrast, i18n, `npm run test:types`, `npm test` | |

`npm run verify` is the quality gate. It does not start a browser.
`npm run styles`, `npm run contrast` and `npm run i18n` are steps of the gate.
[theming.md](theming.md) and [i18n.md](i18n.md) describe them.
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
  markers and overlays in the canvas, positions, focus and hover behaviour and
  the integration matrix a–e.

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
npm install                        # back to the default (latest)
```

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
3. Run `npm install`, `npm run verify` and `npm run test:browser`.

Raising a `lowest` version narrows the public peer range. Record the reason in
[`upstream-verification.md`](upstream-verification.md), section 6. That
section also holds the table of ranges and tested versions. Keep it in step
with `test/matrix.json`.

### What the matrix proves today

The sample tests prove that both sets install together and that bpmn-js and
dmn-js start in jsdom and in Chromium. They do not prove library features yet,
because the library has none at this stage. Every later issue adds its tests
to `test/unit` or `test/browser`. They then run against both sets without
further setup.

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

## Continuous integration

`.github/workflows/validate.yml` has two jobs.

- **`verify`** runs `npm run verify` on Node 24. This includes the type tests
  and the unit tests.
- **`browser`** runs once per peer set. It installs the set with its companions, installs Chromium
  and runs the unit and the browser tests with `BPD_PEER_SET`.
