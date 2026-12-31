# bpm-plus-diagnostics: a findings layer for bpmn.io editors. Scope: BPMN and DMN, no CMMN.

> [!WARNING]
> **Not for production use.** This extension is experimental. It was created by
> AI through vibe coding, not augmented coding. AI agents generated the code,
> the tests and the documentation. No human developer has written or reviewed
> them line by line. The repository serves as a working basis and as an
> internal test. Interfaces and behaviour can change at any time. There is no
> warranty and no support.

[![validate](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.12-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

`@forschungsgruppe-digital-health/bpm-plus-diagnostics` collects findings
(errors, warnings and hints) in editors that are built with bpmn-js or dmn-js.
The findings come from bpmnlint, from dmnlint, from the import and from other
extensions. The library shows them in the canvas, in the properties panel, in a
findings list, and in a banner and a toast of the host. It works alongside other
extensions and keeps their messages.

**Live demo:** The [recommended set](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=recommended)
shows the default displays. [All states](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=all)
shows every display at once. The demo has a BPMN tab and a DMN tab. All data is
synthetic. The [demo guide](docs/demo.md) explains it.

> **Status: early development.** Every subpath export is implemented. No stable
> version is published yet. A release candidate has the tag `rc`. It is public
> on npmjs.com. [Install](#install) has the command. The
> [release guide](docs/releasing.md#before-you-release-010) lists what is left
> before `0.1.0`.

CMMN is out of scope. cmmn-js has been dormant since 2020 and there is no CMMN
linter. The [upstream verification](docs/upstream-verification.md#10-cmmn-linters)
records the check.

**Where to start:** [`docs/concepts.md`](docs/concepts.md) explains the idea.
The scenario [All states](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=all)
of the demo shows the displays 1 to 9 in an editor. The table in
[What it does](#what-it-does) explains the numbers.
A host author reads the [integration guide](docs/integration-guide.md). The
author of an extension that reports findings reads the
[producer API](docs/producer-api.md). If the extension already shows errors in
the properties panel, the [migration guide](docs/migration-guide.md) shows how
to move them. [Documentation](#documentation) lists every page.

---

## Install

```bash
npm install --save-exact @forschungsgruppe-digital-health/bpm-plus-diagnostics@rc
```

- Always name the tag `rc` until `0.1.0` is published. Without a tag npm
  installs the version `0.0.0-stage`. That version is empty.
- npmjs.com needs no token. npm also installs the required peer `diagram-js`.
  The host adds the [other peers](#peer-dependencies) that it uses, for example
  `bpmn-js`.
- If an `.npmrc` points the scope to GitHub Packages, add
  `--@forschungsgruppe-digital-health:registry=https://registry.npmjs.org` to the
  command.
- `--save-exact` writes the exact version into `package.json`. A range such as
  `^0.1.0` does not match a candidate.

GitHub Packages holds the same versions. It always needs a token, also for a
public package. Use a personal access token (classic) with the scope
`read:packages`. While the package is private there, the account of the token
also needs read access to it. Add these lines to the `.npmrc` of the host and
put the token into the environment variable. Never commit the token itself.

```ini
@forschungsgruppe-digital-health:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GH_PACKAGES_TOKEN}
```

### A first finding

This page needs `bpmn-js` and an element with the id `canvas`. It shows one
marker on the start event.

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';

import 'bpmn-js/dist/assets/diagram-js.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';

const modeler = new BpmnModeler({ container: '#canvas', additionalModules: [ CanvasModule ] });

await modeler.createDiagram();
modeler.get('bpmPlusDiagnostics').set('sample', [ {
  key: 'sample:name',
  severity: 'warning',
  scope: { type: 'element', elementId: 'StartEvent_1' },
  message: 'The start event has no name.'
} ]);
```

The [integration guide](docs/integration-guide.md) has a complete host with the
properties panel and the findings list.

---

## What it does

| No. | Display | Export |
|---|---|---|
| 1 | Banner for the system status | `./host` |
| 2 | Marker on the element with a hover list | `./canvas` |
| 3 | Counter in the canvas | `./canvas` |
| 4 | Badge on the panel group | `./properties-panel`. The native panel draws it. |
| 5 | Error on the field | `./properties-panel`. The native panel draws it. |
| 6 | Warning with an action | `./properties-panel`. The native panel draws it. |
| 7 | Hint on an entry | `./properties-panel`. The native panel draws it. |
| 8 | Findings list. It collapses to its header with the counts. | `./findings-list` |
| 9 | Toast after the import | `./host` and `./import` |

The numbers match the editor mockup.

A host switches the displays on and off with one JSON file. By default the
markers (2), the properties panel (4 to 7) and the findings list (8) are on.
Number 7 also needs a
[mirror rule](docs/properties-panel-adapter.md#mirrored-hints-number-7). The
banner (1), the counter (3) and the toast (9) are off, because all nine displays
at once repeat each other. See [display switches](docs/displays.md) and
[Choosing displays](docs/integration-guide.md#choosing-displays).

## Package

- ES modules without a build step.
- Node 22.12 or newer in a host. Node 24 or Node 22 for development and tooling.
- `diagram-js` is the only required peer. All other peers are optional.
- No runtime dependencies.
- Published to GitHub Packages and to npmjs.com through the release workflow.
  The tarball holds `src/`, `types/`, the README and the licence.
- English is the default language of every text. The German translation is a
  copyable example under `examples/i18n/`.

### Subpath exports

| Export | Content | Status | Guide |
|---|---|---|---|
| `.` | Finding contract, helpers, core module | implemented | [finding contract](docs/finding-contract.md), [diagnostics service](docs/diagnostics-service.md), [display switches](docs/displays.md), [producer API](docs/producer-api.md) |
| `./properties-panel` | Panel adapter for BPMN and DMN | implemented | [properties panel adapter](docs/properties-panel-adapter.md), [DMN](docs/dmn.md) |
| `./bpmnlint` | Source: bpmnlint results | implemented | [bpmnlint source](docs/bpmnlint-source.md) |
| `./dmnlint` | Source: dmnlint results | implemented | [DMN](docs/dmn.md) |
| `./dmn` | Coordinator for the views of dmn-js. It connects the DMN sources and the findings list. | implemented | [DMN](docs/dmn.md) |
| `./import` | Source: import warnings of bpmn-js and dmn-js | implemented | [import source](docs/import-source.md) |
| `./canvas` | Markers, hover list, counter | implemented | [canvas markers](docs/canvas-markers.md), [canvas counter](docs/canvas-counter.md) |
| `./findings-list` | Findings list | implemented | [findings list](docs/findings-list.md) |
| `./host` | Optional default renderers for banner and toast, with a render hook | implemented | [host renderers](docs/host-renderers.md) |
| `./types` | TypeScript declarations | implemented | [finding contract](docs/finding-contract.md) |

Every subpath can be imported on its own. Importing a subpath has no side
effects. The [integration guide](docs/integration-guide.md) shows a complete
host for bpmn-js and one for dmn-js.

Each display module ships one stylesheet. The host imports the ones it needs.
The JavaScript of the library imports no stylesheet.

| Stylesheet export | For |
|---|---|
| `./canvas/canvas.css` | Markers, hover list and counter |
| `./findings-list/findings-list.css` | Findings list |
| `./host/host.css` | Banner and toast |
| `./properties-panel/properties-panel.css` | A box and an icon per severity at the messages in the properties panel, also at those of other extensions |

### Lint sources

`./bpmnlint` and `./dmnlint` adopt the results of a lint plugin, or they run the
linter of the host. The library ships no rules. The
[integration guide](docs/integration-guide.md#lint-sources) has the table of
plugins, linters and peers.

### Peer dependencies

| Peer | Range | Required |
|---|---|---|
| `diagram-js` | `>=15.4.0` | yes |
| `bpmn-js` | `>=18.9.1` | optional |
| `dmn-js` | `>=17.5.0` | optional |
| `@bpmn-io/properties-panel` | `>=3.35.1` | optional |
| `bpmn-js-properties-panel` | `>=5.45.0` | optional |
| `dmn-js-properties-panel` | `>=3.9.0` | optional |
| `bpmn-js-bpmnlint` | `>=0.23.0` | optional |
| `bpmnlint` | `>=11.7.2` | optional |
| `dmnlint` | `>=0.2.0` | optional |

The ranges start at the versions that were published on or before 2025-12-21.
CI runs the tests against the `lowest` and the `latest` set of
`test/matrix.json`. See [docs/testing.md](docs/testing.md).

---

## Documentation

### For hosts and extension authors

| Page | Content |
|---|---|
| [Concepts](docs/concepts.md) | What a finding is and how the parts fit |
| [Integration guide](docs/integration-guide.md) | A complete BPMN host and a DMN host, the recommended set of displays, every subpath and the modes `owner` and `consumer` |
| [Display switches](docs/displays.md) | The six switches of the configuration file and their defaults |
| [Migration guide](docs/migration-guide.md) | From `usePropertiesPanelErrors` and `propertiesPanel.setErrors` to findings, with a before and after example |
| [Producer API](docs/producer-api.md) | How an extension reports findings: the call, the fields and the keys, with an example |
| [Theming](docs/theming.md) | Tokens, fallbacks and the measured contrast |
| [Translation](docs/i18n.md) | Every translation key and the German example |
| [Demo](docs/demo.md) | The demo host, its states 1 to 9 with links into the hosted demo, its controls and the Docker command |
| [Several extensions in one editor](docs/several-extensions.md) | A host with this library and the three sibling extensions. The lowest versions and the known limits |

### Building blocks

| Page | Export | Sketch number |
|---|---|---|
| [Finding contract](docs/finding-contract.md) | `.`, `./types` | |
| [Diagnostics service](docs/diagnostics-service.md) | `.` | |
| [Properties panel adapter](docs/properties-panel-adapter.md) | `./properties-panel` | 4 to 7 |
| [bpmnlint source](docs/bpmnlint-source.md) | `./bpmnlint` | |
| [DMN](docs/dmn.md) | `./dmn`, `./dmnlint` | 2, 4 to 8 in dmn-js |
| [Import source](docs/import-source.md) | `./import` | 9 |
| [Canvas markers](docs/canvas-markers.md) | `./canvas` | 2 |
| [Canvas counter](docs/canvas-counter.md) | `./canvas` | 3 |
| [Findings list](docs/findings-list.md) | `./findings-list` | 8 |
| [Host renderers](docs/host-renderers.md) | `./host` | 1 and 9 |

### Architecture and project

| Page | Content |
|---|---|
| [arc42](docs/arc42/README.md) | The architecture documentation |
| [ADRs](docs/adr/) | The architecture decisions |
| [SOLID review](docs/solid-review.md) | The inspection of `src/` against the SOLID principles |
| [Editor mockup](docs/mockups/editor-mockup.html) | The target editor with the display spots 1 to 9 |
| [Testing](docs/testing.md) | The test projects, the peer matrix and the integration matrix a to e |
| [Upstream verification](docs/upstream-verification.md) | The checked facts about the bpmn.io packages and the error hook of two sibling extensions |
| [Collision scan](docs/collision-scan.md) | The scan for name collisions (K1) |
| [Open questions](docs/open-questions.md) | The decisions of the maintainers, as a table |
| [Releasing](docs/releasing.md) | The steps of a release, the rules for versions and what to do when a run fails |
| [Publishing](docs/publishing.md) | The two registries, their setup and the approval of a staged version |
| [Continuous integration](docs/continuous-integration.md) | The workflows, their rules and the settings on GitHub |
| [Changelog](CHANGELOG.md) | The changes per version. Release Please writes it |
| [Contributing](CONTRIBUTING.md) | The setup, every command, the rules for code, where a change goes and the title of a pull request |

---

## Contributing

[`CONTRIBUTING.md`](CONTRIBUTING.md) has the setup, every command and the rules
for a pull request. `npm run validate` is the quality gate.
[Testing](docs/testing.md) says where a test belongs.
[Continuous integration](docs/continuous-integration.md) describes the
workflows. Versions follow [SemVer](https://semver.org/). Release Please sets
them from the titles of the pull requests. See [Releasing](docs/releasing.md).
An AI coding agent reads [`AGENTS.md`](AGENTS.md), which also shows the layout
of the repository.

## Security

[`SECURITY.md`](SECURITY.md) says which versions get a fix and how to report a
vulnerability in private.

## Funding

This work is part of the joint project **MiHUB – Medical Informatics Hub** in the
German Medical Informatics Initiative (MII). It is funded by the German Federal
Ministry of Research, Technology and Space (Bundesministerium für Forschung,
Technologie und Raumfahrt, BMFTR) under grant number **01ZZ2506A**
(01/2026 – 12/2029). The responsibility for the content of this publication lies
with the authors.

**Förderhinweis:** Dieses Artefakt ist im Rahmen des Verbundprojekts **MiHUB –
Medical Informatics Hub** als Teil der **Medizininformatik-Initiative (MII)**
entstanden. Das diesem Repository zugrunde liegende Vorhaben wurde mit Mitteln des
Bundesministeriums für Forschung, Technologie und Raumfahrt (BMFTR) unter dem
Förderkennzeichen 01ZZ2506A gefördert. Die Verantwortung für den Inhalt dieser
Veröffentlichung liegt bei den Autor:innen.

<p>
  <img src="https://mihubx.de/wp-content/uploads/2025/06/BMFTR.png" width="260" alt="Gefördert durch: Bundesministerium für Forschung, Technologie und Raumfahrt">
  <img src="https://mihubx.de/wp-content/uploads/2026/01/FortschrittsHubs_rgb_mihub.png" width="200" alt="Digitale FortschrittsHubs Gesundheit – MiHUB">
</p>

- Project: <https://mihubx.de/mihub/>
- Funding record: [Förderkatalog des Bundes, FKZ 01ZZ2506A](https://foerderportal.bund.de/foekat/jsp/SucheAction.do?actionMode=view&fkz=01ZZ2506A)
- Funder: BMFTR ([ROR 04pz7b180](https://ror.org/04pz7b180))

## Citation

If you use this software, please cite it with the metadata in
[CITATION.cff](CITATION.cff). GitHub shows it under *Cite this repository*.

## License

MIT. See [`LICENSE`](LICENSE).
