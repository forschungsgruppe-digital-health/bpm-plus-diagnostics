# Release checklist for 0.1.0

This page lists what the maintainers decide and do before the first release.
It covers issue #21. Issue #47 applied the maintainer decisions of 2026-12-22
to it. No tag, no release and no package exists. Neither issue merged,
tagged or published anything.

[open-questions.md](open-questions.md) records each decision with its date.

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
| CI installs the committed lock file. | Every workflow runs `npm ci`. `test/maintainer-decisions.test.mjs` compares `package-lock.json` with the `latest` set. |
| The repository holds no screenshots and loads no font. | `test/maintainer-decisions.test.mjs` fails on a tracked file under `docs/screenshots` and on the name of a font host. |
| Nothing is published. | No tag and no release exists. The publish job only runs after a merged release PR. |

### The tarball

With issue #85 on 2026-12-22 `npm pack --dry-run` listed 97 files with about
455 kB unpacked.

| Part | Files |
|---|---|
| `package.json`, `README.md`, `LICENSE` | 3 |
| `src/` | 80 JavaScript files and 4 stylesheets |
| `types/` | 10 declaration files |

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
that a script can see.

### 1. Copyright holder in `LICENSE`

`LICENSE` holds the template placeholder `<year> <your name>`. The file ships in
the package. The maintainers left the holder open on 2026-12-22. See question
1-1 in [open-questions.md](open-questions.md).

The job `publish` runs `npm run release:check` before it publishes. With the
placeholder the job fails and no package is published. The tag and the GitHub
Release exist at that point. Name the holder before the release PR is merged.

- [ ] Name the year and the copyright holder.
- [ ] Set `verify` to `true` in `tools/release-gate.json` in the same commit.
  `npm test` fails if the holder is named and the switch is still off.
- [ ] Run `npm run release:check`. It must pass.

### 2. The common history of `main` and `dev`

This blocker is closed since 2026-12-22. See the questions 21-2 and 47-12 in
[open-questions.md](open-questions.md).

`main` and `dev` had different root commits with the same files. GitHub opens
no pull request between such branches. The maintainer decided to set up `dev`
again on top of `main` and approved the forced push. The first commit of the
stack was grafted onto `main`. `dev` and the 31 branches of the stack were then
pushed in one atomic push. `main` was not touched.

The result was compared with the old branches before the push.

- Every branch of the stack kept its files, its number of commits and its
  number of merge commits. Dates, authors and commit messages are the same.
- Every commit of the stack has a new hash. Older links to a commit still open
  on GitHub, but the commit is on no branch any more.
- `dev` equals `main`.

A local clone from before that date holds the old commits. Do not merge or push
them. Fetch and reset each local branch to its remote branch.

- [x] Recreate `dev` on top of `main` and move the stack.
- [x] Push `dev` and every branch of the stack with a lease.
- [x] Check that every open pull request still shows only its own commits.

### 3. The first version number

Decided on 2026-12-22: the first version is `0.1.0`. See question 21-1 in
[open-questions.md](open-questions.md).

`.release-please-manifest.json` and `package.json` already hold `0.1.0`. No tag
`v0.1.0` exists. Release Please then treats `0.1.0` as the last release. This
was read in the source of Release Please 17.13.1 (`manifest.js`, "backfill
latest release tags from manifest"). Without help the first release PR would
propose `0.1.1`.

The footer `Release-As: 0.1.0` overrides that. One commit of the branch
`chore/47-maintainer-decisions` carries it. Its subject is
"chore: set the first release version to 0.1.0". Release Please reads the footer
once the commit is part of `main`. The last commit of the branch repeats the
footer. The squash message that GitHub proposes for the branch then ends with
it.

The footer must survive every merge on the way to `main`.

- A merge commit keeps the commit and its message.
- A rebase keeps the message. The graft of blocker 2 kept it too.
- A squash merge replaces the commits by one new commit. Its body must hold
  the line `Release-As: 0.1.0`. GitHub proposes the messages of the squashed
  commits as the body. Do not delete the line there.
- The line must start at the first column, in the last paragraph of the
  message. Release Please does not read the footer when it is indented or when
  other text follows that paragraph. Move the line to the end of a squash
  message if later commits follow it.

The commit parser of Release Please 17.13.1 was run on the commits of the
branch on 2026-12-22. It reads the note "RELEASE AS 0.1.0" from the commit. It
reads the same note from the squash message that GitHub proposes for the
branch. It reads nothing from a message with the footer in the middle.

- [ ] After `dev` reached `main`, check the footer:
  `git log origin/main --format=%B | grep -x "Release-As: 0.1.0"`.
- [ ] Check that the release PR proposes `0.1.0`.

Nobody edits the version by hand. Release Please also updates the version in
`package-lock.json`.

## Decisions

The maintainers took these decisions on 2026-12-22. Each section lists what is
left to do.

### Registry and package visibility

The package is published to GitHub Packages and to npmjs.com. See question 1-3
in [open-questions.md](open-questions.md).

- GitHub Packages is the first registry. `publishConfig.registry` names it.
  The job `publish` uses `GITHUB_TOKEN`.
- npmjs.com is the second registry. The steps for it run only when the secret
  `NPM_TOKEN` exists. Without the secret they are skipped and the job passes.
- The npm step runs `npm publish --registry https://registry.npmjs.org
  --access public --provenance`. The job has the permission `id-token: write`
  for the provenance statement.
- The repository is public. A provenance statement needs that.

The workflow holds no token. A maintainer creates what npmjs.com needs.

- [ ] Create the organisation `forschungsgruppe-digital-health` on npmjs.com.
  The scope `@forschungsgruppe-digital-health` of the package name belongs to
  it. Nobody checked whether the name is free there. See question 3-2.
- [ ] Create an access token on npmjs.com that may publish packages of that
  scope. Use a granular token with an expiry date.
- [ ] Store the token as the repository secret `NPM_TOKEN` under Settings,
  Secrets and variables, Actions.
- [ ] Decide the visibility of the package on GitHub Packages. A new package
  takes the visibility of the repository or starts private, depending on the
  settings of the organisation.
- [ ] Tell consumers how to install. From npmjs.com a plain `npm install` is
  enough. A consumer of GitHub Packages needs an `.npmrc` entry for the scope
  `@forschungsgruppe-digital-health` and a token with `read:packages`.

Know these limits.

- The two publish steps run one after the other in one job. If the npm step
  fails, the version already exists on GitHub Packages. A second run of the
  job then fails at the first publish step. Release a patch version in that
  case. Do not publish the missing registry by hand. A publish from a local
  machine carries no provenance statement.
- The publish job cannot be exercised before the first release.

### GitHub Pages

Pages is enabled for the repository with the source "GitHub Actions". See
question 1-2 in [open-questions.md](open-questions.md) and [demo.md](demo.md).

- `pages.yml` deploys the demo on every push to `main` and on demand.
- The site is
  <https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/>.
- The guides link the site where a screenshot was embedded before. The links
  lead nowhere until the first deploy from `main`. On 2026-12-22 the address
  answered with the status 404.

- [ ] After `dev` reached `main`, check that the run of `deploy-demo` is green.
- [ ] Open the site and one deep link, for example `?scenario=3`.

### Repository settings for Release Please

- [ ] Allow GitHub Actions to create pull requests. The setting is under
  Settings, Actions, General, Workflow permissions. Without it the workflow
  cannot open the release PR.
- [ ] Know that a pull request opened with `GITHUB_TOKEN` starts no other
  workflow. The release PR gets no `validate` run on its own. Close and reopen
  it to start one. The publish job runs `npm run verify` in any case.

### Peer ranges

The ranges stay open at the top, for example `>=18.9.1`. See the questions I-2
and 21-3 in [open-questions.md](open-questions.md). The tests cover the
`lowest` and the `latest` set. Nothing is left to do.

### Lock file

`package-lock.json` is committed. Every workflow installs with `npm ci`. See
question I-4 in [open-questions.md](open-questions.md) and
[testing.md](testing.md#lock-file).

- The lock file holds the `latest` set. The job for the `lowest` set installs
  the lock file first and its pinned versions on top.
- A change of a dependency needs `npm install` and a commit of the lock file.

### Release check

`npm run release:check` runs in three places. See question 21-4 in
[open-questions.md](open-questions.md).

| Place | When it checks |
|---|---|
| The manual script `npm run release:check` | Always. |
| The job `publish`, before `npm publish` | Always. |
| The step `release:gate` of `npm run verify` | Only when `verify` is `true` in `tools/release-gate.json`. The switch is off today. It goes on with the commit that names the copyright holder. |

`BPD_RELEASE_CHECK=1 npm run release:gate` runs the check for one time without
a change of the switch.

### Screenshots, fonts and language

- The repository holds no screenshots. `docs/screenshots/` is git-ignored test
  output. CI uploads it as an artifact. See
  [testing.md](testing.md#screenshots).
- The demo and the mockup use the default font stack of bpmn-js. No font is
  loaded from a font host. See [demo.md](demo.md#fonts).
- English is the default language. The German translation stays a copyable
  example under `examples/i18n/`. See [i18n.md](i18n.md).

### Other open decisions

- [x] Accept or change the proposed ADRs 0002 to 0007. The maintainer accepted
  them on 2026-12-22. Issue #46 recorded it. See
  [arc42 section 9](arc42/09_architecture_decisions.md).
- [ ] Go through the entries of [open-questions.md](open-questions.md) with
  the status `open`. A decision that differs from a default needs a follow-up
  issue.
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
| 15 | the pull request of issue #47 | `chore/47-maintainer-decisions` | `chore/21-release-prep` |
| 16 | the pull request of issue #48 | `feat/48-docker-demo` | `chore/47-maintainer-decisions` |
| 17 | #56 | `docs/readme-disclaimer-stack` | `feat/48-docker-demo` |
| 18 | #58 | `refactor/49-solid-foundation` | `docs/readme-disclaimer-stack` |
| 19 | #59 | `refactor/49-solid-panel-and-lint` | `refactor/49-solid-foundation` |
| 20 | #60 | `test/50-coverage-gate` | `refactor/49-solid-panel-and-lint` |
| 21 | the pull request of issue #57 | `refactor/57-dmn-subpath` | `test/50-coverage-gate` |
| 22 | #67, #68 | `feat/62-collapsible-findings-list`, `feat/63-display-switches` | `refactor/57-dmn-subpath` |
| 23 | #70 | `feat/64-list-application-action` | `feat/62-collapsible-findings-list` |
| 24 | #69 | `feat/65-mirror-text` | `feat/63-display-switches` |
| 25 | #71 | `docs/66-recommended-display-set` | `feat/64-list-application-action` |
| 26 | #74 | `feat/72-default-displays` | `docs/66-recommended-display-set` |
| 27 | #75 | `feat/73-severity-icons` | `feat/72-default-displays` |
| 28 | #77 | `feat/76-application-findings-first` | `feat/73-severity-icons` |

Notes:

- `integration/m3` joins the branches of the steps 1 to 8 and resolves their
  conflicts. The siblings of one step touch the same files, for example the
  README. Expect the conflicts that `integration/m3` already resolved.
- `chore/21-release-prep` contains every commit of every branch of the steps 1
  to 14. It also contains the merge of `feat/19-demo` into the line of
  `docs/20-integration-guide`.
- `chore/47-maintainer-decisions` carries the footer `Release-As: 0.1.0`. See
  blocker 3. Do not squash it without the footer.
- The pull requests #52 (`feat/46-host-render-hook`) and #54
  (`feat/45-precedence`) of the milestone M6 stack on `chore/21-release-prep`
  as well. They are not part of this table.
- `feat/48-docker-demo` joins the milestone M6. It contains one merge commit
  for `feat/45-precedence` and one for `feat/46-host-render-hook`. Step 16
  therefore brings the commits of #52 and #54 along. Those two pull requests
  are then closed by hand, unless they were merged before.
- `docs/readme-disclaimer-stack` adds the notice of the README to the stack.
  The pull request #51 (`docs/readme-disclaimer`) adds the same notice to
  `main`. It is not part of this table. `refactor/57-dmn-subpath` already
  contains the commit of #51 and keeps the README of the stack. Merge #51 with
  a merge commit. The way from `dev` to `main` then has no conflict in the
  README. A squash merge of #51 brings that conflict back.
- `refactor/49-solid-foundation` and `refactor/49-solid-panel-and-lint` are the
  two parts of issue #49. The second part needs the first one.
- `refactor/57-dmn-subpath` moves the DMN coordinator to the subpath `./dmn`. It
  removes exports from `./dmnlint`. That is no breaking change for Release
  Please, because no version was released before. The commits carry no `!`.
- The issues #62 to #66 form two lines on `refactor/57-dmn-subpath`. One line is
  #67 and #70. The other line is #68 and #69. `docs/66-recommended-display-set`
  joins them with a merge commit. That commit resolves the one conflict, in
  `docs/open-questions.md`. The diff of its pull request also shows the commits of
  #68 and #69, until they are merged.
- In the order of the table #68 conflicts with #67 in `docs/open-questions.md`,
  and #69 can conflict there again. Keep the sections of both sides. The way
  without a conflict is #67, then #70, then `docs/66-recommended-display-set`. It
  brings the commits of #68 and #69 along. Those two pull requests are then closed
  by hand.
- `feat/72-default-displays` follows `docs/66-recommended-display-set` in one line. It
  changes what a missing display switch means. That is no breaking change for Release
  Please, because no version was released before. The commits carry no `!`.
- `feat/73-severity-icons` follows `feat/72-default-displays` in the same line. It adds
  the subpath export `./properties-panel/properties-panel.css`. The maintainer approved
  it.
- `feat/76-application-findings-first` follows `feat/73-severity-icons` in the same line.
  It changes the order of the rows in the findings list. It adds no export and no option.
- A shorter way exists. `feat/76-application-findings-first` contains every commit of
  every branch of this table, and those of #52 and #54. Review the pull requests in
  the order above and merge only `feat/76-application-findings-first` into `dev` with a
  merge commit. The other pull requests of this table and #52 and #54 are then closed
  by hand. This is a decision of the maintainers.

- The stack is merged. #77 brought it into `dev` on 2026-12-22. A later pull request
  targets `dev` directly and has no row in the table. `feat/85-panel-message-box` is one of
  them. It draws a box around a message of the properties panel. It adds no export and no
  option.

- [x] Merge the stack into `dev`.
- [ ] Check that `validate` is green on `dev`, with both peer sets.

## Release steps

1. Close the blockers and finish what the decisions above leave to do.
2. Bring `dev` to `main`. Release Please then opens the release PR by itself.
   `pages.yml` deploys the demo.
3. Read the release PR.
   - [ ] The version is the decided one.
   - [ ] `CHANGELOG.md` lists features, fixes and documentation.
   - [ ] `package.json` and `.release-please-manifest.json` hold the same
     version.
4. Run the checks on the branch of the release PR.
   - [ ] `npm ci`
   - [ ] `npm run verify`
   - [ ] `npm run test:browser` with both peer sets, see [testing.md](testing.md)
   - [ ] `npm run release:check`. The job `publish` runs it again and fails on
     a blocker.
   - [ ] `npm run pack:check` passes. `npm pack --dry-run` lists nothing
     unexpected. `CHANGELOG.md` is listed only if question 21-5 was decided
     that way.
5. Merge the release PR. This is the point of no return. Release Please tags
   the commit and creates the GitHub Release. The job `publish` of the same
   workflow then runs `npm ci`, `npm run verify` and `npm run release:check`.
   It publishes to GitHub Packages. With the secret `NPM_TOKEN` it also
   publishes to npmjs.com.
6. After the release:
   - [ ] The package page on GitHub Packages shows the version and the README.
   - [ ] The package page on npmjs.com shows the version, the README and the
     provenance statement. Without the secret `NPM_TOKEN` the log of the job
     shows the two npm steps as skipped.
   - [ ] A consumer can install the package from each registry.
   - [ ] Update the status note at the top of the [README](../README.md).

Do not create the tag, the release or the release PR by hand. Do not run
`npm publish` by hand.
