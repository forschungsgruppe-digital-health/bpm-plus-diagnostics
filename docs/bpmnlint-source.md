# bpmnlint source

The bpmnlint source turns lint results into findings of the source `bpmnlint`.
It renders nothing. It writes to the [diagnostics service](diagnostics-service.md).

It covers two kinds of hosts.

- A host that already runs [bpmn-js-bpmnlint](https://github.com/bpmn-io/bpmn-js-bpmnlint).
  The source takes over its results. This is the mode `adopt`.
- A host without a lint integration. The source runs a linter of the host.
  This is the mode `standalone`.

dmnlint is not part of this module. [dmn.md](dmn.md) describes the dmnlint
source. The module ships no lint rules.

## Setup

The default export of `./bpmnlint` is a diagram-js module. It brings the core
module along and registers the service `bpmPlusDiagnosticsBpmnlintSource`.

### With bpmn-js-bpmnlint

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import LintModule from 'bpmn-js-bpmnlint';
import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';

import bpmnlintConfig from './.bpmnlintrc';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ LintModule, BpmnlintSourceModule ],
  linting: { bpmnlint: bpmnlintConfig }
});
```

The source needs no options here. The order of the two modules does not matter.

### Without bpmn-js-bpmnlint

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { Linter } from 'bpmnlint';
import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';

import bpmnlintConfig from './.bpmnlintrc';

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [ BpmnlintSourceModule ],
  bpmPlusDiagnostics: {
    bpmnlint: { Linter, ...bpmnlintConfig }
  }
});
```

`./.bpmnlintrc` is a packed configuration, as bpmn-js-bpmnlint uses it. It
exports `{ config, resolver }`. A bundler plugin creates it.

### Create the lint configuration

The file `.bpmnlintrc` names the rules. It is JSON.

```json
{ "extends": "bpmnlint:recommended" }
```

A browser cannot import this file as it is. A bundler plugin packs it. The
packed module holds the configuration and the code of its rules.

| Bundler | Plugin |
|---|---|
| Vite, Rollup | `rollup-plugin-bpmnlint` |
| webpack | `bpmnlint-loader` |

Install the plugin as a development dependency next to `bpmnlint`. This is
the `vite.config.js`:

```js
import bpmnlint from 'rollup-plugin-bpmnlint';

export default { plugins: [ bpmnlint() ] };
```

Without the plugin the import of `./.bpmnlintrc` stops with a syntax error.
[DMN](dmn.md#create-the-lint-configuration) describes the same step for
dmnlint.

## Options

All options live under `config.bpmPlusDiagnostics.bpmnlint`.

| Option | Default | Meaning |
|---|---|---|
| `mode` | `'auto'` | `'adopt'`, `'standalone'` or `'auto'` |
| `linter` | | A ready linter. Any object with a `lint(definitions)` method that returns a promise of the lint results. The source uses it for every run, see [One linter per run](#one-linter-per-run). |
| `Linter` | | The `Linter` class of bpmnlint. The source creates a linter from it with `config` and `resolver` for every run. |
| `config` | | A bpmnlint configuration |
| `resolver` | | Resolves the rules and the configurations |
| `debounce` | `300` | The delay between a change and the lint run in milliseconds |

The linter options only count in the mode `standalone`.

### Modes

| Mode | Behaviour |
|---|---|
| `adopt` | The source listens to `linting.completed`. It never lints. It throws on start if no service `linting` exists. |
| `standalone` | The source lints itself. It throws on start if the options describe no linter. |
| `auto` | See below |

The mode `auto` decides once, when the diagram is created.

1. It adopts if a service `linting` with a `lint` method exists. That is
   bpmn-js-bpmnlint. A configured linter is not used then, so the diagram is
   never linted twice.
2. Otherwise it runs the configured linter.
3. Otherwise the source stays idle. It reports nothing and registers no
   listener. Options that describe half a linter, for example `config` without
   `resolver`, throw a `TypeError`.

`@camunda/linting` registers a service `linting` too. That service has no
`lint` method and fires no `linting.completed`. The mode `auto` does not adopt
it.

`getMode()` returns `'adopt'`, `'standalone'` or `null` for an idle source.

## bpmnlint is an optional peer

The module never imports bpmnlint statically. Importing `./bpmnlint` works in a
host without bpmnlint. The mode `adopt` needs no bpmnlint import of its own.

The standalone linter comes from one of three places. The first match wins.

1. `linter`. The host created it.
2. `Linter` with `config` and `resolver`. The host imported the class.
3. `config` and `resolver` alone. The source then loads the peer `bpmnlint` on
   demand, with the first lint run.

The third way only works where the runtime resolves the bare name `bpmnlint`.
That is Node and a browser page with an import map. The import is hidden from
bundlers on purpose. A bundler would otherwise fail in every host that does not
install bpmnlint. A bundled application therefore passes `Linter` or `linter`.

### One linter per run

A bpmnlint `Linter` keeps the rules that it created. A rule may keep a state.
`no-duplicate-sequence-flows` of `bpmnlint:recommended` remembers every flow
that it saw. A second run with the same linter reports each flow as a duplicate
of itself.

The source therefore creates a new linter for every run. bpmn-js-bpmnlint does
the same. This holds for the second and the third way above.

The source cannot do this for a ready `linter`, because the host created it. A
host that needs its own object creates the linter inside `lint`.

```js
const linter = {
  lint: (definitions) => new Linter({ config, resolver }).lint(definitions)
};
```

### Without bpmnlint

If bpmnlint cannot be loaded, the lint run fails. Nothing else fails. The
failure shows up as a finding, see [Failures](#failures).

## Findings

Every lint report becomes one finding.

| Field | Value |
|---|---|
| `key` | `<rule>:<element>:<message>` |
| `source` | `bpmnlint` |
| `severity` | From the category of the report, see below |
| `scope` | `{ type: 'element', elementId }`, or `{ type: 'diagram' }` for a report without an element |
| `message` | The message of the rule, passed through `translate` |
| `report` | A frozen copy of the lint report with the name of the rule as `rule` |

| Category | Severity |
|---|---|
| `error` | `error` |
| `rule-error` | `error` |
| `warn` | `warning` |
| `info` | `info` |

A report with another category is left out.

### Key

The key consists of the rule name, the element that the rule reported and the
message as the rule reported it. It does not depend on the translation. The
element is empty for a report without one, for example `sample-rule::boom`.

Two reports of one rule with the same element and the same message have the
same key. The service keeps one finding for them.

### Element

`scope.elementId` is the element that shows the finding. Mostly that is the
element that the rule reported. A rule may report an element without a shape.
Then the rules of bpmn-js-bpmnlint apply.

1. A process is shown at the participant that refers to it.
2. Everything else is shown at the root element of the canvas.

The key and `report.id` always name the element that the rule reported. Both
modes yield the same findings for the same diagram and the same rules.

A file can hold a process and no diagram. Its import fails and the canvas stays
empty. bpmn-js-bpmnlint still lints such a file. It files every report under the
root that diagram-js makes up for an empty canvas. The source leaves these reports
out, because no element can show them. The [import source](import-source.md)
reports the failed import.

### The lint report

`report` is not part of the finding contract. [ADR-0005](adr/0005-lint-report-on-findings.md)
describes it. The panel adapter reads two of its fields to find the entry of
the properties panel.

| Field | Content |
|---|---|
| `report.rule` | The name of the rule |
| `report.id` | The element that the rule reported |
| `report.category` | The category of the linter |
| `report.message` | The message, not translated |
| `report.path` | The path from the element to the property, if the rule reported one |
| `report.propertiesPanel.entryIds` | The entries that the rule names, if it names any |
| `report.meta` | The meta data of the rule, for example `meta.documentation.url` |

Every other field that a rule passes to `reporter.report` is kept as well.

### Failed rules

A rule that throws yields a report with the category `rule-error`. It has no
element. The finding gets the severity `error` and the scope `diagram`. Its
message is `The lint rule "<rule>" failed.`. The message of the JavaScript
error is the `detail`.

bpmn-js-bpmnlint shows no overlay for such a report. The findings still hold it.

## When the source reports

### Mode `adopt`

- After every `linting.completed` event. bpmn-js-bpmnlint lints after an
  import, after changes and when the user toggles its overlays. It lints while
  its overlays are off too.
- On `diagram.clear` the findings are removed.
- A lint run of bpmn-js-bpmnlint can end after `diagram.clear`. Its result
  describes the diagram that is gone. The source drops it. It adopts results
  again after the next `import.done`.

The source reads the issues of the event. It does not change them.

### Mode `standalone`

- After `import.done`, at once.
- After `commandStack.changed`, debounced. A burst of changes leads to one run.
- On `diagram.clear` the findings are removed. A failed import removes them
  only if no diagram is shown. A file that cannot be parsed leaves the shown
  diagram on the canvas, so its findings stay.
- `lint()` lints at once and drops a pending run. It returns a promise of the
  findings.

A run that a newer run overtook is dropped. A run that yields the same findings
fires no change event.

### Failures

A linter can fail as a whole. Examples are a rule that the resolver does not
know and a missing bpmnlint. The source then reports one finding.

| Field | Value |
|---|---|
| `key` | `bpmnlint:failed` |
| `severity` | `error` |
| `scope` | `{ type: 'diagram' }` |
| `message` | `The diagram could not be linted.` |
| `detail` | The message of the error |

The finding disappears with the next successful run. The promise of `lint()`
rejects with the error.

## Translation

The source passes these texts through the `translate` service of the diagram.

- Every message of a rule, as bpmn-js-bpmnlint does it
- `The lint rule "{rule}" failed.`
- `The lint rule "{rule}" reported a problem.` for a report without a message
- `The diagram could not be linted.`

`BPMNLINT_TEXTS` holds the three templates. [i18n.md](i18n.md) lists every key
of the library and describes the German example.

## Helpers

`./bpmnlint` also exports the conversion as plain functions. They need no
editor and no bpmnlint.

| Export | Purpose |
|---|---|
| `lintKey(rule, elementId, message)` | Builds the key |
| `reportsFromLintResults(results)` | Flattens the result of `Linter#lint` |
| `reportsFromLintingIssues(issues)` | Flattens the issues of `linting.completed` and restores the reported element |
| `findingFromReport(report, { elementId, translate })` | Converts one report |
| `findingsFromReports(entries, { translate })` | Converts a list |
| `lintFailedFinding(error, { translate })` | The finding for a failed linter |
| `createLinter(options)` | Creates the standalone linter from the options |
