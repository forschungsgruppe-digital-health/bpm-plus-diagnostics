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
> [release checklist](docs/release-checklist.md) lists what is left before
> `0.1.0`.

CMMN is out of scope. cmmn-js has been dormant since 2020 and there is no
cmmnlint.

**Where to start:** [`docs/concepts.md`](docs/concepts.md) explains the idea.
The scenario [All states](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=all)
of the demo shows the displays 1 to 9 in an editor. The table in
[What it does](#what-it-does) explains the numbers.
A host author reads the [integration guide](docs/integration-guide.md). An
extension author reads the [migration guide](docs/migration-guide.md).
[Documentation](#documentation) lists every page.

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
- An `.npmrc` can point the scope `@forschungsgruppe-digital-health` to GitHub
  Packages. npm then does not ask npmjs.com. Add
  `--@forschungsgruppe-digital-health:registry=https://registry.npmjs.org` to the
  command.
- GitHub Packages always needs a token. While the package is private there, the
  account also needs read access. See
  [install a candidate](docs/release-checklist.md#install-a-candidate).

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

- **Display switches.** A host switches the displays on and off with one JSON file.
  There are six switches. The numbers 4 to 7 share one. A switch hides a display and
  never switches off a source. By default the markers (2), the properties panel
  (4 to 7) and the findings list (8) are on. Number 7 also needs a
  [mirror rule](docs/properties-panel-adapter.md#mirrored-hints-number-7). The
  banner (1), the counter (3) and the toast (9) are off. See
  [display switches](docs/displays.md).
- **Collapsible list.** The findings list can collapse to one line. The start state
  comes from the same file. See [findings list](docs/findings-list.md#collapsing).
- **Recommended set.** All nine displays at once repeat each other. The recommended set
  is the default of the library. The integration guide
  [says when to turn on the others](docs/integration-guide.md#choosing-displays) and has
  the file to copy.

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

Each display module ships one stylesheet. The host imports the ones it needs. The
JavaScript of the library imports no stylesheet. The properties panel renders its
messages itself, so its stylesheet only adds a box and the severity icons.

| Stylesheet export | For |
|---|---|
| `./canvas/canvas.css` | Markers, hover list and counter |
| `./findings-list/findings-list.css` | Findings list |
| `./host/host.css` | Banner and toast |
| `./properties-panel/properties-panel.css` | A box and an icon per severity at the messages in the properties panel, also at those of other extensions |

### Lint sources

A lint source adopts the results of a lint plugin, or it runs the linter of the
host. The library ships no rules.

| Notation | Subpath | Adopted plugin | Standalone linter | Optional peer |
|---|---|---|---|---|
| BPMN | `./bpmnlint` | bpmn-js-bpmnlint | bpmnlint | `bpmn-js-bpmnlint`, `bpmnlint` |
| DMN | `./dmnlint` | dmn-js-dmnlint | dmnlint | `dmnlint`. The plugin is found by its behaviour and is no peer. |

- There is no lint source for CMMN, because no CMMN linter exists. The
  [upstream verification](docs/upstream-verification.md#10-cmmn-linters) records
  the check of 2026-12-22.
- `./bpmnlint` does not adopt `@camunda/linting`. The messages that it sends to
  the properties panel arrive as foreign findings of the source `external`. The
  [panel adapter](docs/properties-panel-adapter.md) takes them over in the mode
  `owner`.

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

The ranges start at the one-year compatibility baseline. These are the versions
that were published on or before 2025-12-21. `test/matrix.json` defines the
tested versions in one place. CI runs the tests against the `lowest` and the
`latest` set. A range only stays as wide as the tests cover it. See
[docs/testing.md](docs/testing.md).

---

## Documentation

### For hosts and extension authors

| Page | Content |
|---|---|
| [Concepts](docs/concepts.md) | What a finding is and how the parts fit |
| [Integration guide](docs/integration-guide.md) | A complete BPMN host and a DMN host. The recommended set of displays and its configuration file. Every subpath, the modes `owner` and `consumer`, the option `precedence`, the compatibility baseline |
| [Display switches](docs/displays.md) | How a host switches the displays on and off with a configuration file. The six switches and their defaults |
| [Migration guide](docs/migration-guide.md) | From `usePropertiesPanelErrors` and `propertiesPanel.setErrors` to findings, with a before and after example |
| [Producer API](docs/producer-api.md) | How an extension reports findings. The example for `medicalTerminology.error` |
| [Theming](docs/theming.md) | Tokens, fallbacks and the measured contrast |
| [Translation](docs/i18n.md) | Every translation key and the German example |
| [Demo](docs/demo.md) | The demo host with a BPMN and a DMN tab. The states 1 to 9 with links into the hosted demo. The recommended set of displays. The controls for the displays, the precedence and the render hook. The Docker command |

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
| [SOLID review](docs/solid-review.md) | The inspection of `src/` against the SOLID principles, with the outcome of every finding |
| [Editor mockup](docs/mockups/editor-mockup.html) | The target editor with the display spots 1 to 9 |
| [Testing](docs/testing.md) | The test projects, the peer matrix and the integration matrix a to e |
| [Upstream verification](docs/upstream-verification.md) | The checked facts about the bpmn.io packages and the FGDH extensions |
| [Collision scan](docs/collision-scan.md) | The scan for name collisions (K1) |
| [Open questions](docs/open-questions.md) | The decisions that are left to the maintainers |
| [Release checklist](docs/release-checklist.md) | The steps to the release candidate and to `0.1.0`. The rules for versions. How to install a candidate. The package contents |
| [Changelog](CHANGELOG.md) | The changes per version. Release Please writes it |
| [Contributing](CONTRIBUTING.md) | The workflow, Conventional Commits and releases |

---

## Repository layout

```
.
├── AGENTS.md                  # canonical agent context
├── CLAUDE.md                  # imports AGENTS.md
├── CONTRIBUTING.md            # dev workflow, Conventional Commits, releases
├── SECURITY.md                # supported versions, how to report a vulnerability
├── CHANGELOG.md               # changes per version, written by Release Please
├── LICENSE                    # MIT
├── package.json               # exports, peers, scripts
├── package-lock.json          # committed lock file, CI installs it with `npm ci`
├── eslint.config.js           # ESLint flat config
├── release-please-config.json # SemVer release automation (Release Please)
├── .release-please-manifest.json
├── .template.json             # commit of the template that was last compared, see CONTRIBUTING.md
├── src/                       # library source, one directory per subpath export and the internal ones
│   ├── core/                  # "."
│   ├── properties-panel/      # "./properties-panel"
│   ├── bpmnlint/              # "./bpmnlint"
│   ├── dmnlint/               # "./dmnlint"
│   ├── dmn/                   # "./dmn", the DMN coordinator
│   ├── import/                # "./import"
│   ├── canvas/                # "./canvas"
│   ├── findings-list/         # "./findings-list"
│   ├── host/                  # "./host"
│   ├── lint/                  # internal, code that both lint sources need
│   ├── shared/                # internal, code that several displays need
│   └── types/                 # runtime stub of "./types"
├── types/                     # TypeScript declarations, one file per export
├── test/                      # node tests, unit/ (jsdom), browser/ (Chromium), helpers/, fixtures/
├── examples/                  # copyable examples: hosts, render hooks, the migration, a producer, the German translation. Not published
├── tools/                     # conventions, package contents, style, contrast and translation checks, peer matrix, type tests, release check, staging summary, comparison with the template
├── docs/
│   ├── concepts.md            # what a finding is and how the parts fit
│   ├── *.md                   # one guide per building block, see the export table
│   ├── open-questions.md      # decisions that are left to the maintainers
│   ├── release-checklist.md   # steps to the candidate and to 0.1.0
│   ├── solid-review.md        # the SOLID review of src/ and its outcome
│   ├── theming.md, i18n.md    # tokens, contrast numbers, translation keys
│   ├── upstream-verification.md, collision-scan.md, testing.md
│   ├── arc42/                 # architecture documentation
│   ├── adr/                   # architecture decision records (TEMPLATE.md)
│   ├── screenshots/           # git-ignored output of the screenshot tests, never committed
│   └── mockups/               # editor mockup with the display spots 1 to 9
├── demo/                      # demo playground (private, not published), with its Dockerfile
├── compose.yaml               # serves the demo in a local container, see docs/demo.md
├── skills/                    # agent skills, linked from .claude/skills/ and .agents/skills/
├── .devcontainer/             # reproducible dev environment / Codespaces
└── .github/
    ├── dependabot.yml         # weekly version updates of the packages and the actions
    └── workflows/
        ├── validate.yml       # runs `npm run verify` on every push and PR
        ├── pages.yml          # deploys demo/ to GitHub Pages on a push to main and on demand
        ├── release-please.yml # release PR and publish on merge
        └── template-status.yml # weekly comparison with the template
```

---

## Development

```bash
npm ci             # Node 24, or Node 22. Installs the committed lock file. `npm install` works too.
npm run verify     # lint, package conventions, package contents, style and text checks, type tests, tests
```

| Command | What it proves |
|---|---|
| `npm run lint` | The code passes ESLint. |
| `npm run conventions` | `package.json` follows the packaging rules. |
| `npm run pack:check` | `npm pack --dry-run` lists only intended files: `src/`, `types/`, the README and the licence. Part of `verify`. |
| `npm test` | The node tests and the unit tests pass. They cover the library, the tools, the documentation and the release files. |
| `npm run test:unit` | Unit tests pass in jsdom (Vitest). Part of `npm test`. |
| `npm run test:types` | The declarations compile in a TypeScript consumer. Part of `verify`. |
| `npm run test:browser` | Canvas and integration tests pass in headless Chromium (Vitest Browser Mode). Needs `npx playwright install chromium` once. Not part of `verify`. |
| `npm run coverage` | The unit and the browser tests in one run cover at least 80 percent of `src`, and 75 percent of its branches. Needs Chromium. Not part of `verify`. See [docs/testing.md](docs/testing.md#coverage). |
| `npm run matrix:install -- lowest` | Installs one peer set of `test/matrix.json` without changing `package.json`. |
| `npm run verify` | Lint, package conventions, package contents, release gate, styles, contrast, translations, type tests and `npm test`. This is the quality gate. |
| `npm run validate` | Alias of `verify`. |
| `npm run release:check` | No known release blocker is left, for example an unnamed copyright holder in `LICENSE` or a version that is not valid SemVer. The release workflow runs it before it packs. See the [release checklist](docs/release-checklist.md). |
| `npm run release:gate` | The same check as a step of `verify`. It only checks when the switch in `tools/release-gate.json` is on. The switch is on. |
| `npm run demo` | Starts the demo playground. Not a gate. |
| `docker compose up --build` | Builds the demo and serves it on <http://localhost:8080/> in a local container. Not a gate. See the [demo guide](docs/demo.md#run-it-in-docker). |

The tools are the source of truth. Their exit code decides pass or fail.

### Package naming

bpmn.io packages are usually named `bpmn-js-*` or `bpmnlint-plugin-*`. This
library covers BPMN and DMN, so it is named `bpm-plus-diagnostics`. The
conventions check accepts exactly this name through an explicit allow-list. It
still rejects any other name outside the bpmn.io prefixes.
[ADR-0004](docs/adr/0004-name-scope-and-naming-conventions.md) records the
decision.

## Continuous integration

- **`validate.yml`** runs `npm run verify` on Node 24 and on Node 22 for every
  push and every pull request. PRs are stacked, so there is no branch filter. Another
  job runs the unit and the browser tests against the peer sets `lowest` and
  `latest`. The run against `latest` also checks the coverage thresholds. A
  further job checks the states of the demo. The jobs upload their screenshots
  and the coverage report as artifacts. The repository holds none. The gate also
  runs `npm audit --audit-level=high`. The check `validate` joins the results of
  all jobs.
- **`release-please.yml`** runs on every push to `main`. It maintains a release
  PR from the Conventional Commits. After a maintainer merges that PR, it runs
  the gate of `validate.yml`, tags the release and packs one tarball. It publishes
  the tarball to GitHub Packages. It also stages it on npmjs.com when the
  repository variable `NPM_STAGED_PUBLISH` is `true`. A maintainer approves the
  staged version with 2FA. No npm token is stored.
- **`pages.yml`** deploys the `demo/` playground to GitHub Pages. It runs on
  every push to `main` and on demand.
- **`template-status.yml`** compares the repository with the template it was
  created from. It runs once a week and keeps one issue about new changes.

Every workflow that needs packages installs them with `npm ci` from the
committed `package-lock.json`. Every action is pinned to a commit. See
[Dependency updates](CONTRIBUTING.md#dependency-updates).

## Versioning

Versioning follows [SemVer](https://semver.org/) and is automated by
[Release Please](https://github.com/googleapis/release-please). Nobody edits a
version by hand. After a stable version the commit types drive the next version.
After a candidate the commit footer `Release-As:` sets it. See
[the next version number](docs/release-checklist.md#3-the-next-version-number).

| Commit | Release effect |
|--------|----------------|
| `fix:` | PATCH |
| `feat:` | MINOR (PATCH while pre-1.0) |
| `feat!:` / `BREAKING CHANGE:` | MAJOR (MINOR while pre-1.0) |

See [`CONTRIBUTING.md`](CONTRIBUTING.md) and
[ADR-0001](docs/adr/0001-versioning-and-release-please.md).

## Agent skills

`AGENTS.md` is the single source of project context. `CLAUDE.md` imports it.
The `skills/` directory contains portable `SKILL.md` capabilities.

- **bpmn-naming-publishing** checks packaging and naming before a release.
- **architecture-review** is a multi-axis code and architecture review. It is
  vendored from [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) (MIT).

Claude Code finds the skills in `.claude/skills/`, Codex finds them in
`.agents/skills/`. Both folders hold links to `skills/`.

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

## License

MIT. See [`LICENSE`](LICENSE).
