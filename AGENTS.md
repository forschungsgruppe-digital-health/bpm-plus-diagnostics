# AGENTS.md

Canonical context for AI coding agents working in this repository. Tool-specific
files (e.g. `CLAUDE.md`) import this file. Point other agents (Cursor, Codex, …)
at it too.

## Project
`@forschungsgruppe-digital-health/bpm-plus-diagnostics` is a findings
(diagnostics) layer for bpmn.io editors. It covers BPMN and DMN. CMMN is out of
scope. It collects findings from several sources and shows them in the canvas,
the properties panel, a findings list and through host channels.

Node 24 for development, Node 22 works too. Node 22.12 or newer for hosts. ES modules, no build step. The library has no XML namespace of its own.

- `src/` — library source. One directory per subpath export. `src/lint/` and `src/shared/` are internal. No export names them.
- `types/` — TypeScript declarations. One file per subpath export.
- `test/` — `*.test.mjs` run by `node --test`. `unit/` runs in Vitest with jsdom. `browser/` runs in Vitest Browser Mode. `browser/matrix/` holds the integration matrix a–e. `helpers/` and `fixtures/` are shared. `matrix.json` defines the peer versions. See `docs/testing.md`.
- `tools/` — deterministic checkers. Their exit code is the source of truth for pass/fail.
- `examples/` — copyable examples. `integration/` holds the hosts of the integration guide. `host/` holds the render hooks of the host renderers guide. `migration/` holds the before and after example of the migration guide. `producers/` holds a producer. `several-extensions/` holds the host of the guide for several extensions. `i18n/` holds the German translation. Not published.
- `skills/` — agent skills. `.claude/skills/` and `.agents/skills/` hold links to them, see *Skills*.
- `docs/` — `concepts.md` explains the idea. Each building block has its own guide. `integration-guide.md` is for hosts, `migration-guide.md` is for extension authors. `open-questions.md` is the table of decisions. `releasing.md` holds the release steps, `publishing.md` the registries, `continuous-integration.md` the workflows and their rules. ADRs are under `docs/adr/`, the architecture documentation is under `docs/arc42/`, the editor mockup is under `docs/mockups/`.
- `demo/` — private (non-published) demo playground. An npm workspace. NOT a pass/fail gate. `docs/demo.md` is its guide. `compose.yaml` and `demo/Dockerfile` serve it in a local container.
- `.devcontainer/` + `.github/workflows/` — dev environment, CI, release, the Pages deploy for `demo/` and the weekly comparison with the template.
- `.github/dependabot.yml` — weekly version updates against `dev`. It leaves out the packages of `test/matrix.json`.
- `.template.json` — the commit of `bpmn-extension-template` up to which every change was looked at. `npm run template:update -- --record` writes it. See `CONTRIBUTING.md`.

## Layout

| Export | Source | Types | Content |
|---|---|---|---|
| `.` | `src/core/` | `types/core.d.ts` | Finding contract, helpers, core module |
| `./properties-panel` | `src/properties-panel/` | `types/properties-panel.d.ts` | Panel adapter for BPMN and DMN |
| `./bpmnlint` | `src/bpmnlint/` | `types/bpmnlint.d.ts` | Source: bpmnlint results |
| `./dmnlint` | `src/dmnlint/` | `types/dmnlint.d.ts` | Source: dmnlint results |
| `./dmn` | `src/dmn/` | `types/dmn.d.ts` | DMN coordinator: composes the DMN sources and the findings list |
| `./import` | `src/import/` | `types/import.d.ts` | Source: import warnings |
| `./canvas` | `src/canvas/` | `types/canvas.d.ts` | Markers, hover list, counter |
| `./findings-list` | `src/findings-list/` | `types/findings-list.d.ts` | Findings list |
| `./host` | `src/host/` | `types/host.d.ts` | Optional banner and toast renderers |
| `./types` | `src/types/` (runtime stub) | `types/index.d.ts` | Shared types |

The entry of every subpath is `src/<dir>/index.js`. Every subpath is implemented.
Keep the `.d.ts` file of a subpath in step with its exports. A new subpath needs a
directory, a `.d.ts` file and an entry in the `exports` map of `package.json`. Ask
first, because it is public API. *Where a change goes* in `CONTRIBUTING.md` lists
the files that a new option, event, source or text touches.

## Skills
Follow the matching procedure for these tasks:
- Preparing a release, editing `package.json` or changing the publish workflow: `skills/bpmn-naming-publishing/SKILL.md`.
- Reviewing non-trivial changes under `src/` or `tools/`, or any change before merge: `skills/architecture-review/SKILL.md`.

Edit a skill under `skills/` only. A new skill needs the links `.claude/skills/<name>` and `.agents/skills/<name>` to `../../skills/<name>`. Its directory has the name of the frontmatter. `test/skill-links.test.mjs` checks both.

## Always do
- Run `npm run validate` before proposing a commit or PR. It runs `npm run verify`, the chain of checks. CI runs the same.
- Keep every subpath importable on its own. Only `diagram-js` may be assumed to be installed. Never import an optional peer statically from an entry that must work without it.
- Route every user-facing text through the diagram-js `translate` service. English is the default. Put the template into the `texts.js` of the module and its German text into `examples/i18n/de.js`. See `docs/i18n.md`.
- Prefix CSS classes with `bpd-`. Use `--bio-*` tokens with the fallbacks of `@bpmn-io/theme` for colours. No global selectors. The one exception is `src/properties-panel/properties-panel.css` with the selectors that `FOREIGN_SELECTORS` in `tools/check-styles.mjs` lists (ADR-0009). See `docs/theming.md`.
- Keep the shapes of the severity icons in `src/shared/severity-icon.js` only. After a change run `node tools/panel-icons.mjs` and copy the paths into `src/properties-panel/properties-panel.css`. A test compares the two.
- Treat `tools/` and test output as the decision. Do not declare conformance from your own reading.
- Verify upstream API facts in the `node_modules` source before relying on them.
- Take every code sample of `docs/integration-guide.md` and `docs/migration-guide.md`, and the render hook sample of `docs/host-renderers.md`, from a region of a file under `examples/`. A JSON file is shown as a whole. A test under `test/unit/docs-samples` or `test/browser/docs-samples` runs that file. `test/docs-samples.test.mjs` compares the guide with the file.
- Pin every action in `.github/workflows/` to the full commit SHA of a release, with the release in a comment. Look the SHA up, never guess it. See *Pinned actions* in `docs/continuous-integration.md`.
- Keep `permissions: contents: read` at the top of every workflow. Give a wider scope to the one job that needs it. Set `persist-credentials: false` on every checkout.
- Only `validate.yml` may have a job called `validate`. The ruleset of `main` requires this check. It needs every other job, keeps `if: always()` and fails unless all of them succeeded.
- Never start the name of a repository variable, a secret or an environment variable you define with `GITHUB_`. GitHub reserves the prefix and refuses such a variable or secret. `test/reserved-names.test.mjs` fails on one.
- Keep `release-please.yml`, `pr-title.yml` and the tools they run as the template has them. Never rename `release-please.yml` or the environment `npm`. The trusted publisher on npmjs.com names both.
- Keep the jobs `publish-npm` and `publish-github-packages` of `release-please.yml` free of repository code. They check out only `.nvmrc`, install nothing, run no script and publish only the tarball of the job `pack`. `test/release-workflow.test.mjs` guards this.
- Give every PR a title of the form `<type>[(scope)][!]: <description>` whose type fits the change. A PR is squash-merged, so its title is the commit that Release Please reads. Fix a failing `pr-title` check by editing the title.
- Open every fix and feature PR against `dev`.

## Ask first
- Running `npm run template:update`. It changes many files at once. Report `npm run template:status` first.
- Adding a runtime dependency. The package has none. Use `peerDependencies` (optional unless it is `diagram-js`) or `devDependencies`.
- Changing the package name, a subpath export, a service name or an event name. These are public API.
- Widening a peer range beyond what the tests cover.
- Adding a name to `ALLOWED_NAMES` in `tools/check-package-conventions.mjs`. This needs an ADR.

## Never do
- Never monkey-patch or add global side effects. Importing a subpath has no side effects besides CSS imports.
- Never hand-edit the version in `package.json`, `package-lock.json` or `.release-please-manifest.json`, and never edit `CHANGELOG.md`. Release Please owns them. The only exceptions are the repairs in *When a release run fails* in `docs/releasing.md`, if you are asked for one. If `npm run versions` fails, report the file or the version it names.
- Never set the variables `NPM_PUBLISH` or `GH_PACKAGES_PUBLISH`, add `NPM_TOKEN`, or create or change the environments `npm` and `github-packages` without an explicit request.
- Never use `git merge -s ours` by hand. `npm run release:sync` runs it after a check.
- Never publish manually or outside the release workflow without an explicit request. Never create a tag, a release or the Release Please PR by hand.
- Never widen `files` in `package.json` beyond `src` and `types`. Tests, the demo, the examples, the docs and `.cache/` are not published.
- Never commit `.cache/`. It holds local research drafts.
- Never describe a vulnerability that is not public yet in an issue, a PR or a commit. See `SECURITY.md`.

## Documentation style
English. Short, standalone sentences. No semicolons between clauses.

## Commits & releases
PRs are squash-merged with the PR title as the commit title. The title is the
[Conventional Commit](https://www.conventionalcommits.org/) that Release Please
reads. Below `1.0.0`: `fix:` and `perf:` → patch, `feat:` → minor, breaking
(`<type>!:`) → minor. From `1.0.0` on: `fix:` and `perf:` → patch, `feat:` →
minor, breaking → major. `docs:`, `chore:`, `refactor:`, `test:`, `ci:`,
`build:` and `style:` alone make no release. Branch commits end up in the squash
body. Their types do not count, but a `BREAKING CHANGE:` paragraph in one of
them makes the PR breaking.

A PR from `dev` into `main` lists every change in a commit override in its
description. `npm run release:changes` writes it. While the package issues
candidates, name the version: `npm run release:changes -- --release-as
0.1.0-rc.<N>`. *Release candidates* in `docs/releasing.md` says how to find
`<N>`. Right after the merge, `npm run release:sync` records the squash
commit on `dev`. Release Please then opens the release PR. Its merge runs the
whole gate, creates the tag and hands the packed tarball to the publish jobs.
The variable `NPM_PUBLISH` (`stage`) stages the version on npmjs.com, where a
maintainer approves it with 2FA. `GH_PACKAGES_PUBLISH` (`true`) publishes it
to GitHub Packages. Feature branches are named `<type>/<issue-nr>-<slug>`. See
`docs/releasing.md`, `docs/publishing.md` and `CONTRIBUTING.md`.

## Commands
- Full check: `npm run validate`, which runs `npm run verify` (lint, conventions, versions, package contents, release gate, styles, contrast, i18n, type tests, tests)
- Lint: `npm run lint`
- Conventions: `npm run conventions`
- Package contents: `npm run pack:check` (`npm pack --dry-run` against the allow-list `src/`, `types/`, README, licence)
- Release blockers: `npm run release:check` always checks. `npm run release:gate` is the same check as a step of `verify`. It only checks when the switch in `tools/release-gate.json` is on. See `docs/releasing.md`.
- Versions (read-only): `npm run versions`. Every file that carries the release version agrees with `.release-please-manifest.json`. After a release candidate it fails on a version that nobody asked for. See *Release candidates* in `docs/releasing.md`.
- Publish check (not part of `validate`, CI runs it once a publish variable is set): `npm run publish:check -- --npm stage --github-packages true --repository forschungsgruppe-digital-health/bpm-plus-diagnostics --private false`. See `docs/publishing.md`.
- Release helpers (both read `origin`): `npm run release:changes` prints the commit override for the PR from `dev` into `main`. `npm run release:sync` brings `main` back into `dev`. See `docs/releasing.md`.
- Stylesheets: `npm run styles` (prefix, tokens, fallbacks), `npm run contrast` (WCAG 2.2 AA)
- Translations: `npm run i18n` (the German example covers every key)
- Tests: `npm test` (node tests and jsdom unit tests)
- Browser tests: `npm run test:browser` (needs `npx playwright install chromium`)
- Coverage: `npm run coverage` (unit and browser tests in one run, thresholds in `vitest.config.js`, needs Chromium, not part of `verify`). See `docs/testing.md`.
- Peer set: `npm run matrix:install -- lowest`, restore with `npm ci`
- Template: `npm run template:status` lists its later changes and changes nothing. It needs the network. See `CONTRIBUTING.md`.
- Demo: `npm run demo`, `npm run demo:build`. Checks: `npm --prefix demo test`, `npm --prefix demo run check`. See `docs/demo.md`.
- Demo in Docker: `docker compose up --build` in the repository root serves <http://localhost:8080/>. `docker compose down` removes the container. See `docs/demo.md`.
