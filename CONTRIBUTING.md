# Contributing

Thanks for contributing to `bpm-plus-diagnostics`. The library is a findings
layer for bpmn.io editors. It covers BPMN and DMN.
[docs/concepts.md](docs/concepts.md) explains the idea. Keep the quality gate green
and follow the commit convention.

## Development setup

```bash
npm ci             # Node 24+. Installs the committed lock file and the demo workspace.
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
- CI (`.github/workflows/validate.yml`) runs the same gate on Node 24 for every
  push and every PR.
- Link the issue with `Closes #<nr>` and tick the acceptance checklist.
- Record architectural decisions as an ADR under `docs/adr/`.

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
3. When a maintainer merges that release PR, Release Please tags the commit, for
   example `v0.1.0-rc.2`, and creates a GitHub Release. It marks a candidate and
   every version below 1.0.0 as a pre-release.
4. Two jobs of the same workflow then run `npm run verify` and
   `npm run release:check` (gated on `release_created`). The job
   `publish-github-packages` publishes to GitHub Packages. The job `stage-npmjs`
   stages the version on npmjs.com when the repository variable
   `NPM_STAGED_PUBLISH` is `true`. It signs in with OIDC. No npm token is stored.
5. A maintainer reviews the staged version on npmjs.com and approves it with
   2FA. npmjs.com has the version only after that.

> Publishing runs inside `release-please.yml`, not on a tag trigger. A tag
> pushed by `GITHUB_TOKEN` does not start a second workflow, so a tag-triggered
> publish would never fire.

Never hand-edit the version in `package.json` or the manifest. Release Please
owns it. Never publish by hand.

[docs/release-checklist.md](docs/release-checklist.md) lists what the
maintainers decide and do for a release candidate and for `0.1.0`.
`npm run release:check` reports the blockers that a script can see. Both publish
jobs run it. The step `release:gate` of `npm run verify` runs it too, once the
switch in `tools/release-gate.json` is on.
