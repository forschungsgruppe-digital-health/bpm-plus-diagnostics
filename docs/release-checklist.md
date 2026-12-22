# Release checklist for 0.1.0

This page lists what the maintainers decide and do before the first release.
It covers issue #21. Issue #47 applied the maintainer decisions of 2026-12-22
to it. Issue #80 moved npmjs.com to trusted and staged publishing. No tag, no
release and no package exists. None of these issues merged, tagged or published
anything.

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
| Nothing is published. | No tag and no release exists. The two publish jobs only run after a merged release PR. |

### The tarball

With issue #76 on 2026-12-22 `npm pack --dry-run` listed 97 files with about
453 kB unpacked.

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

Both publish jobs run `npm run release:check` before they publish. With the
placeholder both jobs fail and no package is published. The tag and the GitHub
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

The package is published to GitHub Packages and to npmjs.com. See the questions
1-3, 47-2 and 47-3 in [open-questions.md](open-questions.md).

- GitHub Packages is the first registry. `publishConfig.registry` names it.
  The job `publish-github-packages` uses `GITHUB_TOKEN`. The version is
  available there at once.
- npmjs.com is the second registry. The job `stage-npmjs` only stages the
  version. A maintainer approves it with 2FA. The version is available there
  only after the approval.
- GitHub Actions signs in to npmjs.com with a short-lived OIDC token. npm calls
  this trusted publishing. No npm token is stored anywhere. This replaced the
  secret `NPM_TOKEN` on 2026-12-22.
- The job `stage-npmjs` runs only when the repository variable
  `NPM_STAGED_PUBLISH` is `true`. Without the variable the job is skipped and
  the workflow passes.
- The job runs `npm stage publish --registry https://registry.npmjs.org
  --access public --provenance --json`. It has the permission `id-token: write`
  for the sign-in and for the provenance statement.
- The job summary shows the version, the tag, the stage id and the two commands
  to approve or to reject. The job never approves by itself.
- The repository is public. A provenance statement needs that.
- The provenance statement goes to a public transparency log when the version is
  staged. That is before the approval. The log names the package, the version
  and the commit. The entry stays there when you reject the version.

These points are left to do for GitHub Packages and for the consumers.

- [ ] Decide the visibility of the package on GitHub Packages. A new package
  takes the visibility of the repository or starts private, depending on the
  settings of the organisation.
- [ ] Tell consumers how to install. From npmjs.com a plain `npm install` is
  enough. A consumer of GitHub Packages needs an `.npmrc` entry for the scope
  `@forschungsgruppe-digital-health` and a token with `read:packages`.

Know these limits.

- The two publish jobs do not depend on each other. One can fail while the
  other one succeeds. GitHub then offers "Re-run failed jobs" for the workflow
  run. Only the failed job runs again. GitHub allows this for 30 days after the
  first run.
- Do not choose "Re-run all jobs". Release Please creates no second release for
  the same release PR. Both publish jobs are then skipped.
- A second run uses the same commit. It helps against a failure from outside,
  for example a registry that does not answer or a wrong field of the trusted
  publisher. A mistake in the repository needs a patch version. Do not publish
  the missing registry by hand. A publish from a local machine carries no
  provenance statement.
- A registry takes each version once. On npmjs.com a staged version counts like
  a published one. If the job failed after the staging, a second run fails too.
  Look for the staged version before you run the job again. npm takes the same
  version again after you rejected it.
- The two jobs cannot be exercised before the first release. The sign-in of
  GitHub Actions at npmjs.com is not tested for this package. It runs for the
  first time with the first release.
- The same way works in the repository `bpmn-extension-medical-terminology` of
  the same organisation. A run of 2026-10-28 signed in, staged a version and
  signed the provenance statement.
- A dry run of the npm command was made on 2026-12-22 with npm 11.21.3, the
  version in CI, and the scope registry that `setup-node` writes. It named
  `https://registry.npmjs.org`, the tag `latest` and public access. A dry run
  on a computer does not sign in.

### One-time setup of npmjs.com

A maintainer does this once. The sources are the npm pages
[Trusted publishing](https://docs.npmjs.com/trusted-publishers),
[Staged publishing](https://docs.npmjs.com/staged-publishing) and
[npm stage](https://docs.npmjs.com/cli/v11/commands/npm-stage).

Know these rules of npmjs.com first.

- The package must exist before its settings can hold a trusted publisher. A
  placeholder creates it.
- A new trusted publisher expires after 2 days without a first successful
  publish. The npm docs do not say whether staging counts. So approve the first
  version inside these 2 days.
- An expired trusted publisher cannot be used or edited. Delete it and create a
  new one. The 2 days then start again.

The npm docs leave more points open.

- They do not say whether you can still approve a staged version after its
  trusted publisher expired.
- They do not say how long npm keeps a staged version.
- They do not say what happens to a new package when its only staged version is
  rejected. So keep the staged placeholder until the first release is approved.

Prepare these points. They have no time limit.

- [ ] Turn on 2FA for your account on npmjs.com.
- [ ] Check that your account belongs to the organisation
  `forschungsgruppe-digital-health` on npmjs.com. Every role there may create
  and publish packages. The organisation exists. It already holds the package
  `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`. An
  owner of the organisation can invite you.
- [ ] Create the environment `npm` on GitHub under Settings, Environments. You
  need admin access to the repository. Choose "Selected branches and tags" under
  "Deployment branches" and add a rule for the branch `main`. The environment
  needs no secret. If it is missing, GitHub creates it with the first run and
  without this rule.
- [ ] Install npm 11.15.0 or later and Node 22.14.0 or later on your computer.
  `npm --version` and `node --version` show the versions.

Then do the [release steps](#release-steps) 1 to 4. These points must be true
after them.

- [ ] The blockers above are closed. With a blocker both publish jobs fail, and
  the 2 days pass.
- [ ] `main` holds the job `stage-npmjs`. The release runs the workflow file of
  `main`.
- [ ] The release PR is checked and still open.

Then follow this order for the first release. Finish the steps 3 to 5 inside the
2 days after step 2.

1. Stage the placeholder package.
   - [ ] Create an empty folder outside of this repository.
   - [ ] Create the file `package.json` in it.

     ```json
     {
       "name": "@forschungsgruppe-digital-health/bpm-plus-diagnostics",
       "version": "0.0.0-bootstrap.0",
       "description": "Placeholder without content. The release workflow stages the first real version.",
       "repository": {
         "type": "git",
         "url": "git+https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics.git"
       }
     }
     ```

   - [ ] Create the file `.npmrc` in it. Your own npm configuration may point
     the scope to GitHub Packages. That entry wins over `--registry`. This file
     wins over that entry.

     ```ini
     @forschungsgruppe-digital-health:registry=https://registry.npmjs.org/
     ```

   - [ ] Sign in and stage the placeholder from this folder. The output must say
     `Staging to https://registry.npmjs.org/ with tag bootstrap`. Add
     `--dry-run` to the second command to see this line without a change.

     ```sh
     npm login --registry https://registry.npmjs.org
     npm stage publish --access public --tag bootstrap --registry https://registry.npmjs.org
     ```

   - [ ] Check that the package page on npmjs.com exists. npm creates the public
     placeholder version `0.0.0-stage` for a new package.
   - [ ] Never approve the staged version `0.0.0-bootstrap.0`. You can reject it
     after the first release.
2. Create the trusted publisher. Open the settings of the package on npmjs.com.
   Choose "GitHub Actions" in the section "Trusted Publisher". Every field is
   case-sensitive. npm does not check the fields when you save them.

   | Field | Value |
   |---|---|
   | Organization or user | `forschungsgruppe-digital-health` |
   | Repository | `bpm-plus-diagnostics` |
   | Workflow filename | `release-please.yml` |
   | Environment name | `npm` |
   | Allowed actions | `npm stage publish` is always allowed. Leave `npm publish` and `npm dist-tag` off. |

3. Create the repository variable `NPM_STAGED_PUBLISH` with the value `true` on
   GitHub under Settings, Secrets and variables, Actions, Variables. A variable
   of the environment `npm` does not work. GitHub reads the condition of the job
   before the environment.
4. Merge the release PR.
5. Approve the staged version `0.1.0`. See
   [Steps on npmjs.com for each release](#steps-on-npmjscom-for-each-release).
6. Open the settings of the package on npmjs.com. Choose "Require two-factor
   authentication and disallow tokens" under "Publishing access". Save it with
   "Update Package Settings". The trusted publisher keeps working.

Set the variable before you merge a release PR. A release without it is not
staged on npmjs.com.

A refused sign-in ends the step "Stage on npmjs.com" with the error `ENEEDAUTH`.
Nothing is staged then. The lines with `oidc` in the log of the step name the
reason. Compare the fields of the trusted publisher with the table. To correct a
field, delete the trusted publisher and create a new one. The 2 days then start
again. Then choose "Re-run failed jobs" on GitHub.

### Steps on npmjs.com for each release

GitHub Packages has the version at once. npmjs.com has it after the approval.

You need publish access to the package and 2FA on npmjs.com.

1. Merge the release PR and wait for the job `stage-npmjs`. The summary of the
   workflow run shows the stage id and the two commands of step 3.
2. Review the staged version. It is listed in the tab "Staged Packages" of your
   account settings on npmjs.com. The command line shows the same. The last
   command lists the files and saves the tarball in the current folder. You can
   install that file in another project to test it before the approval.

   ```sh
   npm login --registry https://registry.npmjs.org
   npm stage list @forschungsgruppe-digital-health/bpm-plus-diagnostics --registry https://registry.npmjs.org
   npm stage view <stage-id> --registry https://registry.npmjs.org
   npm stage download <stage-id> --registry https://registry.npmjs.org
   ```

   - [ ] The version is the one of the release PR.
   - [ ] The tag is `latest`.
   - [ ] The files are the ones that `npm pack --dry-run` lists in this
     repository.
3. Approve or reject it. Both need 2FA. GitHub Actions can do neither.
   - Approve: the button "Approve" on npmjs.com or
     `npm stage approve <stage-id> --registry https://registry.npmjs.org`. The
     version is then public.
   - Reject: npmjs.com or
     `npm stage reject <stage-id> --registry https://registry.npmjs.org`. npm
     deletes the staged version. The version stays on GitHub Packages. Fix the
     problem and release a patch version for both registries.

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
  it to start one. Both publish jobs run `npm run verify` in any case.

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
| The jobs `publish-github-packages` and `stage-npmjs`, before they publish | Always. |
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

- [x] Merge the stack into `dev`.
- [x] Check that `validate` is green on `dev`, with both peer sets.

## Release steps

1. Close the blockers and finish what the decisions above leave to do. For the
   first release, also prepare the accounts and the environment `npm`. They are
   the first list of the [setup of npmjs.com](#one-time-setup-of-npmjscom).
2. Bring `dev` to `main`. Release Please then opens the release PR by itself.
   `pages.yml` deploys the demo.
   - [x] The whole library reached `main` on 2026-12-22 with #78.
   - [ ] The split of the publish jobs of issue #80 reached `main`.
3. Read the release PR.
   - [ ] The version is the decided one.
   - [ ] `CHANGELOG.md` lists features, fixes and documentation.
   - [ ] `package.json` and `.release-please-manifest.json` hold the same
     version.
4. Run the checks on the branch of the release PR.
   - [ ] `npm ci`
   - [ ] `npm run verify`
   - [ ] `npm run test:browser` with both peer sets, see [testing.md](testing.md)
   - [ ] `npm run release:check`. Both publish jobs run it again and fail on a
     blocker.
   - [ ] `npm run pack:check` passes. `npm pack --dry-run` lists nothing
     unexpected. `CHANGELOG.md` is listed only if question 21-5 was decided
     that way.
5. For the first release, do the numbered steps 1 to 3 of the
   [setup of npmjs.com](#one-time-setup-of-npmjscom) now.
6. Merge the release PR. This is the point of no return. Release Please tags
   the commit and creates the GitHub Release. The jobs `publish-github-packages`
   and `stage-npmjs` of the same workflow then run side by side. Each one runs
   `npm ci`, `npm run verify` and `npm run release:check`. The first one
   publishes to GitHub Packages. The second one stages the version on npmjs.com.
7. Review and approve the staged version. See
   [Steps on npmjs.com for each release](#steps-on-npmjscom-for-each-release).
   For the first release this ends the 2 days of the trusted publisher.
8. After the release:
   - [ ] The package page on GitHub Packages shows the version and the README.
   - [ ] The package page on npmjs.com shows the version, the README and the
     provenance statement. Without the variable `NPM_STAGED_PUBLISH` the
     workflow run shows the job `stage-npmjs` as skipped.
   - [ ] The settings of the package on npmjs.com disallow tokens.
   - [ ] A consumer can install the package from each registry.
   - [ ] Update the status note at the top of the [README](../README.md).

Do not create the tag, the release or the release PR by hand. Do not run
`npm publish` by hand.
