# Contributing

Thanks for contributing to `bpm-plus-diagnostics`. The library is a findings
layer for bpmn.io editors. It covers BPMN and DMN.
[docs/concepts.md](docs/concepts.md) explains the idea. Keep the quality gate green
and give every pull request a title that follows the convention below.

- Making a release: [Releasing](docs/releasing.md)
- The registries and what a maintainer approves there:
  [Publishing](docs/publishing.md)
- The workflows and their rules:
  [Continuous integration](docs/continuous-integration.md)

## Development setup

```bash
npm ci             # Node 24, or Node 22. Installs the committed lock file and the demo workspace.
npm run verify     # lint, package conventions, package contents, release gate, style and text checks, type tests, tests
npm run demo       # optional: demo playground at http://localhost:5173
```

`npm run verify` is the single quality gate. `npm run validate` runs it. CI and
the release workflow call `npm run validate`. The tools are the source of truth.
Their exit code decides pass or fail. A command marked with a star is a step of
`verify`.

| Command | Purpose |
|---------|---------|
| `npm run lint` * | ESLint over the sources, tools and tests |
| `npm run conventions` * | `package.json` follows the packaging rules. The name `bpm-plus-diagnostics` is on an allow-list, see [ADR-0004](docs/adr/0004-name-scope-and-naming-conventions.md). |
| `npm run versions` * | Every file that carries the release version agrees with `.release-please-manifest.json`. After a release candidate, somebody asked for the version. |
| `npm run pack:check` * | `npm pack --dry-run` lists only intended files: `src/`, `types/`, the README and the licence |
| `npm run release:gate` * | Runs `release:check` while the switch in `tools/release-gate.json` is on. The switch is on. |
| `npm run styles` * | The stylesheets use `bpd-` classes and `--bio-*` tokens with the fallbacks of `@bpmn-io/theme`. The stylesheet for the properties panel uses a fixed list of panel selectors. See [docs/theming.md](docs/theming.md). |
| `npm run contrast` * | Every colour pair meets WCAG 2.2 AA with the default values |
| `npm run i18n` * | The German example covers every text. See [docs/i18n.md](docs/i18n.md). |
| `npm run test:types` * | The declarations compile in a TypeScript consumer |
| `npm test` * | Runs `test:node` and `test:unit`. They cover the library, the tools, the documentation and the release files. |
| `npm run test:node` | The tests of the Node test runner. They include the smoke test that imports every subpath export. |
| `npm run test:unit` | The Vitest unit tests in jsdom |
| `npm run test:browser` | Vitest Browser Mode in headless Chromium. Run `npx playwright install chromium` once. |
| `npm run coverage` | The unit and the browser tests in one run with the coverage of `src`. Fails under a threshold. Needs Chromium. See [docs/testing.md](docs/testing.md#coverage). |
| `npm run matrix:install -- <lowest\|latest>` | Installs a peer set of `test/matrix.json` without changing `package.json`. `npm ci` restores the default. |
| `npm run matrix:check -- <lowest\|latest>` | The installed peers are the ones of that set |
| `npm run release:check` | No known release blocker is left, for example a version that is not valid SemVer. See [Releasing](docs/releasing.md#versions). |
| `npm run publish:check` | Nothing in the repository would stop a release to the registries. CI runs it once publishing is on. It needs options, see [Publishing](docs/publishing.md#2-run-the-publish-check). |
| `npm run release:changes`, `npm run release:sync` | Helpers for a release. See [Releasing](docs/releasing.md#bringing-dev-into-main). |
| `npm run template:status`, `npm run template:update` | List or merge the later changes of the template. See [Later changes of the template](#later-changes-of-the-template). |
| `npm run demo` | Optional demo playground. Not a pass/fail gate. |
| `npm run demo:build` | Builds the demo as CI and the Pages workflow do |
| `docker compose up --build` | Serves the demo on <http://localhost:8080/> in a local container. See the [demo guide](docs/demo.md#run-it-in-docker). |

See [docs/testing.md](docs/testing.md) for where a test belongs, the test helpers and the peer version matrix.

## Rules for library code

- ES modules without a build step.
- Every subpath export is importable on its own. Only `diagram-js` is a required
  peer. All other peers are optional.
- No runtime `dependencies`. Ask a maintainer before proposing one.
- No global side effects and no monkey-patching.
- CSS classes carry the prefix `bpd-`. Colours come from `--bio-*` tokens with
  fallbacks. `npm run styles` checks it.
- User-facing texts go through the diagram-js `translate` service. English is
  the default. A new text goes into the `texts.js` of its module and into
  `examples/i18n/de.js`. The lint rule `bpd/translated-text` checks it.
- Documentation uses short, standalone sentences. It is written in English.
- `package-lock.json` is committed. See [Lockfile](#lockfile).
- No screenshots and no other binary images in the repository. Link the
  [hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/)
  instead. See [docs/testing.md](docs/testing.md#screenshots).
- No fonts from a font host. The demo and the mockup use the default font
  stack of bpmn-js.

## Where a change goes

| Change | Files |
|---|---|
| New option | The function that reads it and the typedef in the file of the service, `types/<subpath>.d.ts`, the guide of the building block, a unit test for the default and for a wrong value, the type test under `test/types/` |
| New event or service name | `src/core/names.js`, `types/core.d.ts`, [`docs/diagnostics-service.md`](docs/diagnostics-service.md), [ADR-0004](docs/adr/0004-name-scope-and-naming-conventions.md). Ask first, it is public API. |
| New source or display with its own subpath | A folder under `src/`, the `exports` map, `types/<subpath>.d.ts`, a guide, the export table in `README.md`, the lists in `test/exports.test.mjs` and `test/layering.test.mjs`, [arc42 section 5](docs/arc42/05_building_block_view.md). Ask first, it is public API. |
| New text | See [Add a text](docs/i18n.md#add-a-text) |

No check notices an option without a declaration or without a line in the guide.

## Pull requests

- Work is organised through GitHub issues. One issue maps to one branch and one PR.
- Name the branch `<type>/<issue-nr>-<slug>`, for example `feat/6-diagnostics-service`.
- Branch from `dev` and target `dev`. Only a release reaches `main`. See
  [Releasing](docs/releasing.md).
- `npm run validate` must pass locally before you open the PR.
- CI (`.github/workflows/validate.yml`) runs the same gate on Node 24 and on
  Node 22 for every PR. It also runs the demo checks, the browser tests and
  `npm audit`. The check `validate` passes only when every job passed. See
  [docs/testing.md](docs/testing.md#continuous-integration).
- Link the issue with `Closes #<nr>` and tick the acceptance checklist.
- Record architectural decisions as an ADR under `docs/adr/`.
- Never describe a vulnerability that is not public yet in an issue, a PR or a
  commit. [SECURITY.md](SECURITY.md) names the private way.

### The title is the commit

A pull request is squash-merged. It becomes one commit with the title of the
pull request. [Release Please](https://github.com/googleapis/release-please)
reads that title as a [Conventional Commit](https://www.conventionalcommits.org/).
So the title decides which version is released. Give it the form
`<type>[(scope)][!]: <description>`, for example
`fix(canvas): keep the marker on a label move`.

| Type | Below `1.0.0` | From `1.0.0` on |
|------|---------------|-----------------|
| `fix`, `perf` | patch | patch |
| `feat` | minor | minor |
| any type with `!`, for a breaking change | minor | major |
| `docs`, `chore`, `refactor`, `test`, `ci`, `build`, `style`, `revert` | no release | no release |

`bump-minor-pre-major` and `bump-patch-for-minor-pre-major` in
`release-please-config.json` set the column for versions below `1.0.0`.
[Releasing](docs/releasing.md#what-a-breaking-change-is) says what a breaking
change is.

- The check `pr-title` tests the form. It does not test whether the type is
  right. If it fails, edit the title. The check runs again.
- It rejects the title `Revert "…"` that GitHub suggests. Write `revert: …`.
- Write the commits on your branch as you like, with one exception. A paragraph
  that starts with `BREAKING CHANGE:` makes the whole pull request breaking.
- If you merge, keep the title that GitHub fills in. Never merge while
  `pr-title` has failed or has not run.

## Dependencies

Change them with `npm install <package>@<range>` or `npm update <package>`, on
the Node version in `.nvmrc`. Commit `package.json` and `package-lock.json`
together. Add `--save-dev` for a new tool and `-w demo` for the demo. npm 10,
which comes with Node 22, rewrites the lock file. Use `npx npm@11 install` there.

The package has no runtime dependency. Ask a maintainer before you propose one.
[Continuous integration](docs/continuous-integration.md#updates) covers
Dependabot, a failed `npm audit` and the pinned actions.

### Lockfile

Never edit `package-lock.json` by hand. CI installs it with `npm ci`. In a merge
conflict, take the one of the target branch, let npm add your changes, and commit
the result:

```bash
git checkout origin/dev -- package-lock.json
npm install
```

## Later changes of the template

This repository was created from
[bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template).
It is a copy, so later changes of the template do not arrive by themselves.
`.template.json` names the commit of the template up to which every change was
looked at.

- `npm run template:status` lists what changed since that commit and what is
  missing here. It changes nothing. The workflow `template-status` runs it once a
  week and keeps one issue about the result.
- `npm run template:update` merges the changes on a new branch and commits
  nothing. Check every file before you commit.
- This repository has moved far from the template. Taking over single changes by
  hand is often less work. Then run `npm run template:update -- --record`. It
  writes the newest commit of the template to `.template.json`.

Some rules differ here on purpose:

- `validate.yml` has this repository's gate jobs. `npm run verify` is the chain
  of checks, and `npm run validate` runs it.
- The tests of the template for its workflows and tools are in `test/`, not in
  `tools/test/`.
- The release workflow, `pr-title.yml`, `template-status.yml`, the commands
  `template:*`, `release:*`, `versions` and `publish:check` and their files in
  `tools/lib/` are unchanged copies. Change them in the template. Their messages
  and comments name things of the template: the page
  `docs/using-the-template.md`, `npm run test:tools` (here `npm run test:node`)
  and `npm run version:reset` (not part of this repository).

[Continuous integration](docs/continuous-integration.md#what-a-copy-may-change)
has the whole list.

## Releases

Release Please owns the version, the changelog and the tag. Never edit the
version in `package.json` or `.release-please-manifest.json` by hand. Never edit
`CHANGELOG.md`. Only
[When a release run fails](docs/releasing.md#when-a-release-run-fails) names
repairs by hand. Never publish by hand.

1. A maintainer brings `dev` into `main` with one squash-merged pull request.
   Its description lists every change in a commit override.
   `npm run release:changes` writes it.
2. `npm run release:sync` brings the squash commit back to `dev`.
3. Release Please opens the release pull request. Its merge makes the tag and
   the GitHub Release. The package then goes to the registries.

[Releasing](docs/releasing.md) has every step, the rules for versions and for
release candidates, and what to do when a run fails.
[Publishing](docs/publishing.md) has the registries.
`npm run release:check` reports the release blockers that a script can see. The
step `release:gate` of `npm run verify` runs it while the switch in
`tools/release-gate.json` is on.
