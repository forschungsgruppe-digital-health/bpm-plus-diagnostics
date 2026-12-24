# Contributing

Thanks for contributing to `bpm-plus-diagnostics`. The library is a findings
layer for bpmn.io editors. It covers BPMN and DMN.
[docs/concepts.md](docs/concepts.md) explains the idea. Keep the quality gate green
and follow the commit convention.

## Development setup

```bash
npm ci             # Node 24, or Node 22. Installs the committed lock file and the demo workspace.
npm run verify     # lint, package conventions, package contents, release gate, style and text checks, type tests, tests
npm run demo       # optional: demo playground at http://localhost:5173
```

`npm run verify` is the single quality gate. `npm run validate` is an alias.

| Command | Purpose |
|---------|---------|
| `npm run lint` | ESLint over the sources, tools and tests |
| `npm run conventions` | `package.json` follows the packaging rules |
| `npm run pack:check` | `npm pack --dry-run` lists only intended files |
| `npm run styles` | The stylesheets use `bpd-` classes and `--bio-*` tokens with the fallbacks of `@bpmn-io/theme`. The stylesheet for the properties panel uses a fixed list of panel selectors. See [docs/theming.md](docs/theming.md). |
| `npm run contrast` | Every colour pair meets WCAG 2.2 AA with the default values |
| `npm run i18n` | The German example covers every text. See [docs/i18n.md](docs/i18n.md). |
| `npm test` | Node test runner and Vitest unit tests in jsdom. Includes the smoke test that imports every subpath export. |
| `npm run test:browser` | Vitest Browser Mode in headless Chromium. Run `npx playwright install chromium` once. |
| `npm run coverage` | The unit and the browser tests in one run with the coverage of `src`. Fails under a threshold. See [docs/testing.md](docs/testing.md#coverage). |
| `npm run matrix:install -- <lowest\|latest>` | Installs a peer set of `test/matrix.json`. `npm ci` restores the default. |
| `npm run demo` | Optional demo playground. Not a pass/fail gate. |
| `npm run template:status` | Lists the later changes of the template. See [Later changes of the template](#later-changes-of-the-template). |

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
- `package-lock.json` is committed. A change of a dependency needs
  `npm install` and a commit of the lock file. CI installs with `npm ci`.
- No screenshots and no other binary images in the repository. Link the
  [hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/)
  instead. See [docs/testing.md](docs/testing.md#screenshots).
- No fonts from a font host. The demo and the mockup use the default font
  stack of bpmn-js.

## Pull requests

- Work is organised through GitHub issues. One issue maps to one branch and one PR.
- Name the branch `<type>/<issue-nr>-<slug>`, for example `feat/6-diagnostics-service`.
- Target `dev`. A PR may be stacked on the branch of the issue it depends on.
- `npm run verify` must pass locally before you open the PR.
- CI (`.github/workflows/validate.yml`) runs the same gate on Node 24 and on
  Node 22 for every push and every PR. It also runs the demo checks, the browser tests and
  `npm audit`. The check `validate` passes only when every job passed. See
  [docs/testing.md](docs/testing.md#continuous-integration).
- Link the issue with `Closes #<nr>` and tick the acceptance checklist.
- Record architectural decisions as an ADR under `docs/adr/`.
- Never describe a vulnerability that is not public yet in an issue, a PR or a
  commit. [SECURITY.md](SECURITY.md) names the private way.

## Dependency updates

### Dependabot

`.github/dependabot.yml` makes Dependabot open pull requests against `dev` once
a week. One entry covers the npm packages of the root and of the demo. The other
one covers the GitHub Actions.

- The commits have the types `build` and `ci`. They start no release.
- Dependabot leaves out the packages of `test/matrix.json`. The lock file holds
  exactly the set `latest`, so a maintainer updates both together. See
  [Updating the matrix](docs/testing.md#updating-the-matrix). It also leaves out
  `@bpmn-io/theme`, because the stylesheets repeat its values.
  `test/dependabot.test.mjs` compares the list with the matrix.
- Dependabot opens a pull request for a published advisory against `main`. This
  file does not apply to it. Change its base to `dev` before you merge it. For a
  package of the matrix, update the matrix instead.

### npm audit

The job `verify` runs `npm audit --audit-level=high` after the gate. It fails on
an advisory with the level high or critical for any package of the lock file. It
is no step of `npm run verify`, because the result depends on the day of the run.
A new advisory can fail a PR that changes no dependency.

1. Run `npm ci` and `npm audit`. The output names the package and the fixed
   version.
2. Run `npm update <package>` if the fixed version is inside the range. Raise the
   range otherwise. Commit the lock file with the change.
3. Open an issue if no fixed version exists. Do not lower the level without it.

### Pinned actions

Every action is pinned to the full commit SHA of a release. A comment names the
release:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

A tag such as `v7` can move to other code. A commit cannot.
`test/action-pins.test.mjs` fails on an action without a full SHA, on a missing
comment and on two versions of one action. Dependabot updates the SHA and the
comment together. This command shows the commit of a release:

```bash
gh api repos/actions/checkout/git/ref/tags/v7.0.1 --jq '.object.type + " " + .object.sha'
# The type "tag" means an annotated tag. This command shows its commit:
gh api repos/actions/checkout/git/tags/<sha> --jq .object.sha
```

Update every use of an action together. Read the release notes before a new
major version. Give a job only the permissions that its steps need.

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

- Pull requests need a merge commit because of the footer `Release-As:`. The
  template uses squash merges. `npm run template:status -- --settings` reports
  merge commits. Keep them.
- The tests of the template for its workflows and tools are in `test/`, not in
  `tools/test/`.
- The commands and their files in `tools/lib/` are unchanged copies. Change them
  in the template. Their messages name the page `docs/using-the-template.md`. It
  is in the template.

## Commit messages — Conventional Commits

Releases and version bumps are automated by
[Release Please](https://github.com/googleapis/release-please), which reads
[Conventional Commits](https://www.conventionalcommits.org/). Your commit
**type** determines the next [SemVer](https://semver.org/) version.

```
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

| Commit | Example | Release effect |
|--------|---------|----------------|
| `fix:` | `fix(canvas): keep marker on label move` | PATCH (`0.1.0` → `0.1.1`) |
| `feat:` | `feat(host): add toast renderer` | MINOR from 1.0 on. PATCH while pre-1.0. |
| `feat!:` or `BREAKING CHANGE:` footer | `feat!: rename service` | MAJOR from 1.0 on. MINOR while pre-1.0 (`0.1.0` → `0.2.0`). |
| `docs:` `perf:` | `docs: clarify panel ownership` | PATCH, because the changelog shows them |
| `chore:` `refactor:` `test:` `ci:` `build:` `style:` | `test: cover the import source` | no release |

While the package is below `1.0.0`, breaking changes bump the **minor** and
features bump the **patch**. This is configured through `bump-minor-pre-major`
and `bump-patch-for-minor-pre-major` in `release-please-config.json`.

## Versions — SemVer and release candidates

Every version follows [SemVer 2.0.0](https://semver.org/).

- A stable version has the form `X.Y.Z`. A release candidate has the form
  `X.Y.Z-rc.N`, with `N` from 1. `npm run release:check` refuses every other
  form.
- A published or staged version is never replaced. A change gets the next number.
- A breaking change changes one of these parts so that a host has to adapt: an
  export, a service name, an event name, an option or a type. Raising the lower
  end of a peer range is a breaking change too.
- A candidate gets the tag `rc` on both registries. A stable version gets
  `latest`.

A commit footer `Release-As:` sets a version. It is the only way to a candidate
and from a candidate to the stable version:

```
chore: set the next release version to 0.1.0-rc.2

Release-As: 0.1.0-rc.2
```

The newest footer since the last release wins. It must be in the last paragraph
of the message. The pull requests on its way to `main` need a merge commit. A
squash merge can lose it. The
[release checklist](docs/release-checklist.md#versions) has the details.

## How a release happens

1. Maintainers merge `dev` into `main`.
2. Release Please opens (and keeps updating) a **release PR** that bumps the
   version in `package.json` and `.release-please-manifest.json` and writes the
   `CHANGELOG.md`.
3. When a maintainer merges that release PR, the workflow runs the whole gate of
   `validate.yml` for the merged commit. Release Please then tags the commit, for
   example `v0.1.0-rc.2`, and creates a GitHub Release. It marks a candidate and
   every version below 1.0.0 as a pre-release. After a failed gate there is no
   tag and no release.
4. The job `pack` of the same workflow runs `npm run release:check` and
   `npm run pack:check` and packs one tarball (gated on `release_created`). The
   job `publish-github-packages` publishes it to GitHub Packages. The job
   `stage-npmjs` stages it on npmjs.com when the repository variable
   `NPM_STAGED_PUBLISH` is `true`. It signs in with OIDC. No npm token is stored.
5. A maintainer reviews the staged version on npmjs.com and approves it with
   2FA. npmjs.com has the version only after that.

> Publishing runs inside `release-please.yml`, not on a tag trigger. A tag
> pushed by `GITHUB_TOKEN` does not start a second workflow, so a tag-triggered
> publish would never fire.

The two publish jobs can write to a registry. So they check out no file of the
repository, install nothing and run no script of it. They pass the tarball of
the job `pack` to npm. A step that needs code of the repository belongs to a job
without these rights. `test/release-jobs.test.mjs` fails otherwise.

Never hand-edit the version in `package.json` or the manifest. Release Please
owns it. Never publish by hand.

[docs/release-checklist.md](docs/release-checklist.md) lists what the
maintainers decide and do for a release candidate and for `0.1.0`.
`npm run release:check` reports the blockers that a script can see. The job
`pack` runs it. The step `release:gate` of `npm run verify` runs it too, once the
switch in `tools/release-gate.json` is on.
