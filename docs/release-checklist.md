# Release checklist for 0.1.0

This page lists what the maintainers decide and do before the first release.
It covers issue #21. Nothing on this page was done by the release preparation.
No tag, no release and no package exists.

Release Please owns the version, the changelog and the tag.
[ADR-0001](adr/0001-versioning-and-release-please.md) records that.
[CONTRIBUTING.md](../CONTRIBUTING.md) describes the flow.

## What is proven today

| Point | Proof |
|---|---|
| The tarball holds only intended files. | `npm run pack:check` and `test/package-contents.test.mjs`. Both are part of `npm run verify`. |
| The peer ranges equal the tested matrix (K5). | `test/unit/peer-matrix.test.js` compares `package.json` with `test/matrix.json`. The CI job `browser` runs the unit and the browser tests against the sets `lowest` and `latest`. |
| The declarations cover every export. | `test/types-coverage.test.mjs` compares the runtime exports of each subpath with its declaration file. `npm run test:types` compiles the consumers. Both are part of `npm run verify`. |
| The Release Please files are consistent. | `test/release.test.mjs` checks the configuration, the manifest and the workflow. |
| Nothing is published. | No tag and no release exists. The publish job only runs after a merged release PR. |

### The tarball

At the time of the preparation `npm pack --dry-run` listed 75 files with about
355 kB unpacked.

| Part | Files |
|---|---|
| `package.json`, `README.md`, `LICENSE` | 3 |
| `src/` | 60 JavaScript files and 3 stylesheets |
| `types/` | 9 declaration files |

Release Please writes `CHANGELOG.md` with the first release. The file does not
join the tarball. npm 11 packs only what `files` names, plus `package.json`,
the README and the licence. This was checked with npm 11.19.0 and a
`CHANGELOG.md` in the root. The policy tolerates the file, so that the gate
does not depend on the npm version. See question 21-5 in
[open-questions.md](open-questions.md).

Tests, the demo, the examples, the documentation, the tools and `.cache/` stay
out. The policy is an allow-list in `tools/check-package-contents.mjs`.

The README of the package links pages under `docs/`. Those pages are not part
of the tarball. The links work in the repository only.

## Blockers

These points stop a clean release. `npm run release:check` reports the ones
that a script can see. It is not a step of `npm run verify`.

### 1. Copyright holder in `LICENSE`

`LICENSE` holds the template placeholder `<year> <your name>`. The file ships in
the package. See question 1-1 in [open-questions.md](open-questions.md).

- [ ] Name the year and the copyright holder.
- [ ] Run `npm run release:check`. It must pass.

### 2. `main` and `dev` share no history

`main` starts at the commit "Initial commit". `dev` starts at the commit
"Initialize dev". Both commits hold the same files. They are different root
commits. GitHub cannot open a pull request from `dev` to `main` in this state.

- [ ] Decide how `dev` reaches `main`. See question 21-2 in
  [open-questions.md](open-questions.md).

### 3. The first version number

`.release-please-manifest.json` and `package.json` already hold `0.1.0`. No tag
`v0.1.0` exists. Release Please then treats `0.1.0` as the last release. This
was read in the source of Release Please 17.13.1 (`manifest.js`, "backfill
latest release tags from manifest").

- The history holds `feat` commits and no breaking change.
- `bump-patch-for-minor-pre-major` is set.
- The first release PR therefore proposes `0.1.1`, not `0.1.0`.

- [ ] Decide the first version. See question 21-1 in
  [open-questions.md](open-questions.md).
- [ ] For `0.1.0`: put the footer `Release-As: 0.1.0` into one commit that
  reaches `main`. A squash merge must keep the footer in its message.

Nobody edits the version by hand.

## Decisions

### Registry and package visibility

`publishConfig.registry` and the publish job point to GitHub Packages. See
question 1-3 in [open-questions.md](open-questions.md).

- [ ] Confirm GitHub Packages, or choose npmjs.org. npmjs.org needs a token,
  `publishConfig.access` and a changed publish job.
- [ ] Decide the visibility of the package. The repository is private. A new
  package starts private on GitHub Packages.
- [ ] Decide the visibility of the repository. A public extension cannot
  resolve a private peer in its CI without a token.
- [ ] Tell consumers how to install. A consumer of GitHub Packages needs an
  `.npmrc` entry for the scope `@forschungsgruppe-digital-health` and a token
  with `read:packages`.

### GitHub Pages

`pages.yml` builds the demo on demand only. Pages is not enabled. See question
1-2 in [open-questions.md](open-questions.md) and [demo.md](demo.md).

- [ ] Decide whether the demo is hosted. Check first whether the plan of the
  organisation allows Pages for a private repository and who can read the site.
- [ ] If yes: enable Pages with the source "GitHub Actions" and restore the
  push trigger in `pages.yml`.

### Repository settings for Release Please

- [ ] Allow GitHub Actions to create pull requests. The setting is under
  Settings, Actions, General, Workflow permissions. Without it the workflow
  cannot open the release PR.
- [ ] Know that a pull request opened with `GITHUB_TOKEN` starts no other
  workflow. The release PR gets no `validate` run on its own. Close and reopen
  it to start one. The publish job runs `npm run verify` in any case.

### Peer ranges

The ranges are open at the top, for example `>=18.9.1`. The tests cover the
`lowest` and the `latest` set.

- [ ] Decide the upper bound of `bpmn-js-properties-panel`. Its 6.0.x line is
  deprecated upstream. See question I-2 in
  [open-questions.md](open-questions.md).
- [ ] Decide whether every range gets an upper bound at the next major. See
  question 21-3.

### Other open decisions

- [x] Accept or change the proposed ADRs 0002 to 0007. The maintainer accepted
  them on 2026-12-22. See
  [arc42 section 9](arc42/09_architecture_decisions.md).
- [ ] Go through [open-questions.md](open-questions.md). A decision that
  differs from a default needs a follow-up issue.
- [ ] Decide on the lock file. See question I-4.
- [ ] Decide whether the tarball holds `CHANGELOG.md`. See question 21-5.

## Merge order of the stacked pull requests

The pull requests are stacked. Each one targets the branch of the issue it
depends on. Merge from the bottom to the top. Use merge commits. A squash merge
of a lower pull request leaves its children with conflicts.

GitHub retargets a child to the base of its parent only when the branch of the
parent is deleted on merge. Otherwise retarget each child to `dev` by hand
before its merge.

| Step | Pull request | Branch | Targets today |
|---|---|---|---|
| 1 | #23 | `chore/1-convert-template` | `dev` |
| 2 | #24, #25, #26 | `docs/2-arc42-adrs`, `docs/3-upstream-verification`, `test/4-test-infrastructure` | `chore/1-convert-template` |
| 3 | #27 | `feat/5-finding-contract` | `test/4-test-infrastructure` |
| 4 | #28 | `feat/6-diagnostics-service` | `feat/5-finding-contract` |
| 5 | #29, #30, #31, #32, #33 | `docs/10-producer-api`, `feat/9-import-source`, `feat/8-bpmnlint-source`, `feat/11-canvas-markers`, `feat/7-panel-adapter` | `feat/6-diagnostics-service` |
| 6 | #34 | `feat/14-host-renderers` | `feat/9-import-source` |
| 7 | #35 | `feat/12-canvas-counter` | `feat/11-canvas-markers` |
| 8 | #36, #37 | `feat/15-panel-mirror`, `feat/13-findings-list` | `feat/7-panel-adapter` |
| 9 | #38 | `integration/m3` | `dev` |
| 10 | #39 | `feat/16-theming-i18n` | `integration/m3` |
| 11 | #40 | `feat/17-dmn` | `feat/16-theming-i18n` |
| 12 | #41, #42 | `feat/19-demo`, `test/18-integration-matrix` | `feat/17-dmn` |
| 13 | #43 | `docs/20-integration-guide` | `test/18-integration-matrix` |
| 14 | the pull request of issue #21 | `chore/21-release-prep` | `docs/20-integration-guide` |

Notes:

- `integration/m3` joins the branches of the steps 1 to 8 and resolves their
  conflicts. The siblings of one step touch the same files, for example the
  README. Expect the conflicts that `integration/m3` already resolved.
- `chore/21-release-prep` contains every commit of every branch in the table.
  It also contains the merge of `feat/19-demo` into the line of
  `docs/20-integration-guide`.
- A shorter way exists. Review the pull requests in the order above and merge
  only `chore/21-release-prep` into `dev` with a merge commit. The other pull
  requests are then closed by hand. This is a decision of the maintainers.

- [ ] Merge the stack into `dev`.
- [ ] Check that `validate` is green on `dev`, with both peer sets.

## Release steps

1. Close the blockers and take the decisions above.
2. Bring `dev` to `main`. Release Please then opens the release PR by itself.
3. Read the release PR.
   - [ ] The version is the decided one.
   - [ ] `CHANGELOG.md` lists features, fixes and documentation.
   - [ ] `package.json` and `.release-please-manifest.json` hold the same
     version.
4. Run the checks on the branch of the release PR.
   - [ ] `npm run verify`
   - [ ] `npm run test:browser` with both peer sets, see [testing.md](testing.md)
   - [ ] `npm run release:check`
   - [ ] `npm run pack:check` passes. `npm pack --dry-run` lists nothing
     unexpected. `CHANGELOG.md` is listed only if question 21-5 was decided
     that way.
5. Merge the release PR. This is the point of no return. Release Please tags
   the commit and creates the GitHub Release. The job `publish` of the same
   workflow then runs `npm publish`.
6. After the release:
   - [ ] The package page shows the version and the README.
   - [ ] A consumer can install the package.
   - [ ] Update the status note at the top of the [README](../README.md).

Do not create the tag, the release or the release PR by hand. Do not run
`npm publish` by hand.
