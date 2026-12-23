# Release checklist for 0.1.0

This page lists what the maintainers decide and do for a release candidate and
for `0.1.0`. The candidate `0.1.0-rc.2` was released on 2026-12-22. The next step
is [the way to 0.1.0](#the-way-to-010). The release steps come first. The rules,
the decisions and the one-time setup follow.

It covers issue #21. Issue #47 applied the maintainer decisions of 2026-12-22 to
it. Issue #80 moved npmjs.com to trusted and staged publishing. Issue #86 added
the release candidates.

| Version | State on 2026-12-23 |
|---|---|
| `0.1.0-rc.1` | Built by hand for a trial. It was staged on npmjs.com, never approved and then rejected. npm deleted it. Its number is used. |
| `0.1.0-rc.2` | Released on 2026-12-22. It is the first version that went through the release workflow. It is public on npmjs.com with the tag `rc`. |
| `0.1.0` | The first stable version. It follows the last candidate. |

[open-questions.md](open-questions.md) records each decision with its date.

Release Please owns the version, the changelog and the tag.
[ADR-0001](adr/0001-versioning-and-release-please.md) records that.
[CONTRIBUTING.md](../CONTRIBUTING.md) describes the flow.

## Release steps

### The way to the candidate 0.1.0-rc.2

`0.1.0-rc.2` was released on 2026-12-22. An open box is a point that is left. The
steps stay here, because the next release repeats them without the setup.

1. Prepare the accounts and the environment `npm`. The list "Prepare these
   points" of the [setup of npmjs.com](#one-time-setup-of-npmjscom) names them.
   They have no time limit.
2. Bring the changes to `main`. Use merge commits only. After a squash merge
   Release Please does not read the footer that sets the version. See
   [blocker 3](#3-the-next-version-number).
   - [x] The whole library reached `main` on 2026-12-22 with #78.
   - [x] Merge #96 into `dev` with a merge commit. It contains the commits of
     #81, #82, #87, #88, #89, #90, #94 and #95. Do not merge those eight one by
     one. GitHub writes the title of a pull request into its merge commit. Release
     Please reads this title too, and `CHANGELOG.md` would name five changes twice.
   - [x] Close #95 by hand. This was not needed. Its base was changed to `dev`
     first, so GitHub marked it as merged like the other seven.
   - [x] Merge any other open pull request into `dev` now when it belongs to the
     candidate. A later merge belongs to the next version. See
     [A branch from before the last release](#a-branch-from-before-the-last-release).
   - [x] Open a pull request from `dev` to `main`. Merge it with a merge commit.
     `pages.yml` then deploys the demo.
   - [x] Check the footer. This command must print `Release-As: 0.1.0-rc.2`.

     ```sh
     git fetch origin
     git log origin/main --format="%(trailers:key=Release-As)" | grep -m 1 .
     ```

     Another version means that a merge lost the footer. Do not merge the release
     PR then. [Blocker 3](#3-the-next-version-number) says how to repair it.

3. Read the release PR. Release Please updates the open pull request #79. The
   number and the branch stay. The title changes from
   `chore(main): release bpm-plus-diagnostics 0.1.0` to
   `chore(main): release 0.1.0-rc.2`. Do not merge #79 before that.
   - [x] The title names `0.1.0-rc.2`.
   - [x] It changes `package.json`, `package-lock.json`,
     `.release-please-manifest.json` and `CHANGELOG.md`, and no other file.
   - [x] `CHANGELOG.md` lists features, fixes and documentation.
4. Run the checks on the branch of the release PR. `gh pr checkout 79` gets the
   branch. You can also close and reopen the pull request. GitHub then runs the
   workflow `validate`, which covers the first four points.
   - [x] `npm ci`
   - [x] `npm run verify`
   - [x] `npm run test:browser` with both peer sets, see [testing.md](testing.md)
   - [x] `npm run release:check`. The release workflow runs it again. A blocker
     stops the release.
   - [x] `npm run pack:check` passes. `npm pack --dry-run` lists nothing
     unexpected. `CHANGELOG.md` is listed only if question 21-5 was decided
     that way.
5. Do the numbered steps 1 and 2 of the
   [setup of npmjs.com](#one-time-setup-of-npmjscom) now.
6. Merge the release PR. This is the point of no return. The release workflow
   first runs the whole gate of `validate.yml` for the merged commit. The job
   `release-please` then tags the commit with `v0.1.0-rc.2` and creates the
   GitHub Release. It marks the release as a pre-release. The job `pack` runs
   `npm run release:check` and `npm run pack:check` and packs one tarball. The
   jobs `publish-github-packages` and `stage-npmjs` then run side by side with
   this tarball. The first one publishes to GitHub Packages. The second one stages
   the version on npmjs.com. Both use the tag `rc`.
7. Review and approve the staged version. See
   [Steps on npmjs.com for each release](#steps-on-npmjscom-for-each-release).
   This ends the 2 days of the trusted publisher.
8. After the release:
   - [x] The GitHub Release `v0.1.0-rc.2` is marked as a pre-release.
   - [ ] The package page on GitHub Packages shows the version and the README.
   - [ ] The package page on npmjs.com shows the version, the README and the
     provenance statement. Without the variable `NPM_STAGED_PUBLISH` the
     workflow run shows the job `stage-npmjs` as skipped.
   - [ ] The tag `rc` names `0.1.0-rc.2` on both registries. On npmjs.com
     `latest` names another version. These commands show the tags. The first one
     asks npmjs.com. The second one asks GitHub Packages and needs the token of
     [Install a candidate](#install-a-candidate).

     ```sh
     npm view @forschungsgruppe-digital-health/bpm-plus-diagnostics dist-tags --@forschungsgruppe-digital-health:registry=https://registry.npmjs.org
     npm view @forschungsgruppe-digital-health/bpm-plus-diagnostics dist-tags --@forschungsgruppe-digital-health:registry=https://npm.pkg.github.com
     ```

     The commands name the registry of the scope. Your own `.npmrc` may point the
     scope to GitHub Packages. That entry wins over `--registry`.

   - [ ] The numbered steps 5 and 6 of the setup are done.
   - [ ] Decide the visibility of the package on GitHub Packages. It starts
     private, although the repository is public. Only an account with read access
     can install it then. To change that, open the package under "Packages" on the
     page of the organisation. Choose "Package settings", then "Change visibility"
     in the "Danger Zone". A public package can never become private again.
   - [ ] A host can install the candidate from each registry. See
     [Install a candidate](#install-a-candidate).
   - [x] Merge `main` into `dev` with a merge commit. `dev` then holds the
     version and `CHANGELOG.md`.

### The way to 0.1.0

1. Try the candidate in a host. A mistake gets a fix and the next candidate. The
   footer is then `Release-As: 0.1.0-rc.3`. The steps 2 to 8 above repeat
   without the setup.
2. Write a commit with the footer `Release-As: 0.1.0`. Write it after the
   release PR of the last candidate was merged. Release Please reads the commits
   since the last release only. The older footers with `0.1.0` do not count any
   more.

   ```
   chore: set the next release version to 0.1.0

   Release-As: 0.1.0
   ```

   - [ ] Change the status note at the top of the [README](../README.md) in the
     same pull request. It says "No stable version is published yet." The README
     is part of the package. No script finds the old note, and a published
     version is never replaced.
   - [ ] Change the section "Install" of the README too. The command needs no tag
     then.

3. Do the steps 2, 3, 4, 6, 7 and 8 above for `0.1.0`. These points differ.

   | Point | `0.1.0-rc.2` | `0.1.0` |
   |---|---|---|
   | Release PR | #79, which is updated | A new pull request |
   | Title | `chore(main): release 0.1.0-rc.2` | `chore(main): release 0.1.0` |
   | Entry in `CHANGELOG.md` | Every change so far | Only the changes since the last candidate. The entries of the candidates stay below it. |
   | Git tag | `v0.1.0-rc.2` | `v0.1.0` |
   | GitHub Release | Marked as a pre-release | Marked as a pre-release too. Release Please does this for every version below 1.0.0. That fits the notice at the top of the [README](../README.md). |
   | Tag on both registries | `rc` | `latest` |

4. After the release a plain `npm install` gives `0.1.0`. The tag `rc` still
   names the last candidate.

Do not merge a release PR that names another version than the decided one. A
missing footer after a candidate gives a wrong version. See
[blocker 3](#3-the-next-version-number).

Do not create the tag, the release or the release PR by hand. Do not run
`npm publish` by hand.

## Versions

### SemVer

Every version follows [SemVer 2.0.0](https://semver.org/). The maintainer
decided this on 2026-12-22.

- A stable version has the form `X.Y.Z`. A candidate has the form `X.Y.Z-rc.N`.
  `N` counts up from 1.
- The order is `0.1.0-rc.1`, `0.1.0-rc.2`, `0.1.0`. A candidate comes before its
  stable version.
- A published or staged version is never replaced. A change gets the next number.
  This also holds for a version that was rejected on npmjs.com. GitHub Packages
  may already have it.
- `npm run release:check` fails for a version that is not valid SemVer and for a
  prerelease with another form than `rc.N`. It also fails for build metadata
  such as `0.1.0+build.1`, because npm drops it. The release workflow runs it
  before it creates the tag and again before it packs.
- `tools/dist-tag.mjs` gives the tag for both registries. A stable version gets
  `latest`. A candidate gets `rc`. npm refuses a candidate without a tag.

### What a breaking change is

The public API of this library has these parts.

- The subpath exports and the names that they export.
- The service names and the event names. The other names in section 3 of
  [ADR-0004](adr/0004-name-scope-and-naming-conventions.md) belong to them.
- The options.
- The types.
- The lower end of each peer range.

It is a breaking change to remove or rename one of the first four or to change
it so that a host has to adapt. It is also a breaking change to raise the lower
end of a peer range.

| Change | Commit | Below 1.0.0 | From 1.0.0 on |
|---|---|---|---|
| Breaking change | `feat!:` or the footer `BREAKING CHANGE:` | Minor, `0.1.0` to `0.2.0` | Major, `1.0.0` to `2.0.0` |
| New feature | `feat:` | Patch, `0.1.0` to `0.1.1` | Minor, `1.0.0` to `1.1.0` |
| Fix | `fix:` | Patch, `0.1.0` to `0.1.1` | Patch, `1.0.0` to `1.0.1` |

SemVer allows any change below 1.0.0. This library still raises the minor version
for a breaking change. The range `^0.1.0` of a host does not reach `0.2.0`, so a
breaking change does not arrive by itself.

### Install a candidate

A host names the tag `rc` or the exact version. A range such as `^0.1.0` does not
match a candidate.

From npmjs.com, after the approval:

```sh
npm install --save-exact @forschungsgruppe-digital-health/bpm-plus-diagnostics@rc
npm install --save-exact @forschungsgruppe-digital-health/bpm-plus-diagnostics@0.1.0-rc.2
```

- `--save-exact` writes the exact version into `package.json`. Without it npm
  writes `^0.1.0-rc.2`. That range also matches the later candidates of `0.1.0`,
  `0.1.0` itself and `0.1.1`.
- Do not leave out the tag before `0.1.0` is approved. npm then takes `latest`.
  On 2026-12-22 `latest` names `0.0.0-stage`, an empty placeholder. npm created
  it together with the first staged version. An approved candidate does not take
  `latest`. The package `bpmn-extension-medical-terminology` shows this. It has
  two approved candidates, and its `latest` still names `0.0.0-stage`.
- GitHub Packages holds no placeholder. The candidate is the first version there.
  The job asks for the tag `rc` only. The GitHub docs do not say whether the
  first version of a package also gets `latest`. In both cases `latest` names
  `0.1.0` after its release.

From GitHub Packages a host needs a token, also for a public package. It is a
personal access token (classic) with the scope `read:packages`. The host adds
these lines to its `.npmrc` and puts the token into the environment variable. The
two commands above are then the same. As long as the package is private, the
account of the token also needs read access to it.

```ini
@forschungsgruppe-digital-health:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_PACKAGES_TOKEN}
```

The first line sends every package of the scope to GitHub Packages. Never commit
the token itself.

## What is proven today

| Point | Proof |
|---|---|
| The tarball holds only intended files. | `npm run pack:check` and `test/package-contents.test.mjs`. Both are part of `npm run verify`. |
| The peer ranges equal the tested matrix (K5). | `test/unit/peer-matrix.test.js` compares `package.json` with `test/matrix.json`. The CI job `browser` runs the unit and the browser tests against the sets `lowest` and `latest`. |
| The declarations cover every export. | `test/types-coverage.test.mjs` compares the runtime exports of each subpath with its declaration file. `npm run test:types` compiles the consumers. Both are part of `npm run verify`. |
| The Release Please files are consistent. | `test/release.test.mjs` checks the configuration, the manifest and the workflow. |
| CI installs the committed lock file. | Every workflow runs `npm ci`. `test/maintainer-decisions.test.mjs` compares `package-lock.json` with the `latest` set. |
| The repository holds no screenshots and loads no font. | `test/maintainer-decisions.test.mjs` fails on a tracked file under `docs/screenshots` and on the name of a font host. |
| The release steps pass for a candidate and for a stable version. | On 2026-12-22 the files of the release PR were written into a copy of the repository, for `0.1.0-rc.2`, `0.1.0` and `0.2.0-rc.1`. `npm ci`, `npm run verify`, `npm run release:check` and the dry runs of both publish commands passed. The dry runs named the tags `rc`, `latest` and `rc`. |
| A wrong version stops the release. | With `0.1.0-beta.1` in the same kind of copy `npm run verify`, `npm run release:check` and both publish commands failed. No publish command reached npm. |
| The release workflow works for a candidate. | The run of 2026-12-22 released `0.1.0-rc.2`. The jobs `release-please`, `publish-github-packages` and `stage-npmjs` passed. npmjs.com serves the version with the tag `rc` and a provenance statement. GitHub marks the release as a pre-release. Each publish job installed the packages and ran the checks itself in that run. |
| The jobs with the gate and the job `pack` fit together. | `test/release-jobs.test.mjs` runs the scripts of the jobs with a stand-in for npm. It checks the order of the jobs, the tarball with its hash and the rights of each job. No release has used this order yet. The next one is the first real run. |

### The tarball

With the pull request #96 on 2026-12-22 `npm pack --dry-run` listed 98 files with
about 470 kB unpacked.

| Part | Files |
|---|---|
| `package.json`, `README.md`, `LICENSE` | 3 |
| `src/` | 81 JavaScript files and 4 stylesheets |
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

Settled on 2026-12-22. `LICENSE` names the year 2026 and the holder Technische
Universität Dresden, Forschungsgruppe Digital Health. The sister package
`bpmn-extension-medical-terminology` has the same line. The file ships in the
package. See question 1-1 in [open-questions.md](open-questions.md).

The step `release:gate` of `npm run verify` checks this before Release Please
creates the tag. A placeholder in `LICENSE` would stop the release there. The job
`pack` runs `npm run release:check` again before it packs.

- [x] Name the year and the copyright holder.
- [x] Set `verify` to `true` in `tools/release-gate.json` in the same commit.
  `npm test` fails if the holder is named and the switch is off.
- [x] Run `npm run release:check`. It passes.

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

### 3. The next version number

Decided on 2026-12-22: the first stable version is `0.1.0`. See question 21-1 in
[open-questions.md](open-questions.md). The candidate `0.1.0-rc.2` comes before
it. Issue #86 records that.

Release Please takes the version from the commit footer `Release-As: <version>`.
The newest commit with such a footer wins. Two branches carry one.

| Branch | Footer | Effect |
|---|---|---|
| `chore/47-maintainer-decisions` | `Release-As: 0.1.0` | It is older and has no effect any more. |
| `ci/86-release-candidates` | `Release-As: 0.1.0-rc.2` | It is the newest one. The commit is "chore: set the next release version to 0.1.0-rc.2". |

The footer must survive every merge on the way to `main`. The pull request #96
and the one from `dev` to `main` therefore need a merge commit. Do not squash
them. #96 contains the branch of issue #86.

- A merge commit keeps the commit and its message.
- A rebase keeps the message. The graft of blocker 2 kept it too.
- A squash merge replaces the commits by one new commit. GitHub joins all
  messages in its body. The footer is still there, but other text follows it.
  Release Please then does not read it and proposes `0.1.0`.
- The line must start at the first column, in the last paragraph of the
  message. Release Please does not read the footer when it is indented or when
  other text follows that paragraph. A line `Co-Authored-By:` in the same
  paragraph does no harm.
- The command of step 2 reads the footer in the same way as Release Please. A
  search for the text alone also finds a footer that has no effect.
- To repair a lost footer, bring a new commit with the footer
  `Release-As: 0.1.0-rc.2` to `main` with merge commits. Release Please then
  updates the release PR.

The next version depends on the last release and on the commits since then.

| Last release | Commits since then | Next version |
|---|---|---|
| none | The footer `Release-As: 0.1.0-rc.2` | `0.1.0-rc.2` |
| `0.1.0-rc.2` | The footer `Release-As: 0.1.0-rc.3` | `0.1.0-rc.3` |
| `0.1.0-rc.2` | The footer `Release-As: 0.1.0` | `0.1.0` |
| `0.1.0-rc.2` | A fix, a feature or documentation without a footer | `0.1.1-rc.2`, which nobody wants |
| `0.1.0-rc.2` | A breaking change without a footer | `0.2.0-rc.2`, which nobody wants |
| `0.1.0` | A fix, a feature or documentation | `0.1.1` |
| `0.1.0` | A breaking change | `0.2.0` |
| `0.1.0` | The footer `Release-As: 0.2.0-rc.1` | `0.2.0-rc.1` |

So every version after a candidate needs a footer. The release check does not
find a missing one, because `0.1.1-rc.2` is a valid form. A stable version needs
no footer for the next one.

#### A branch from before the last release

Release Please reads the commits from the newest one back to the commit of the
last release. GitHub sorts them by the commit date. A commit that is older than
the release but reaches `main` after it is not read.

- The merge commit of the pull request is newer, so it is read. GitHub writes the
  title of the pull request into it. `CHANGELOG.md` names the change by this title
  when the title is a Conventional Commit. Otherwise it does not name the change.
- The single commits of the branch are missing in `CHANGELOG.md`.
- A footer `Release-As:` or a breaking change in such a commit has no effect.

So rebase a branch on `dev` when its commits are older than the last release. Do
this before you merge it. The rebase gives the commits a new date. The code of
Release Please showed this with two branches of 2026-12-22.

The first row of the table is a dry run of Release Please 17.13.1 against the
branch of issue #86. The other rows come from a run of its code against a
repository in memory. Both gave the same result with the version 17.3.0. The
action `googleapis/release-please-action@v4` contained that version on
2026-12-22. The workflow now pins version 5.0.4 of the action. That version
contains Release Please 17.13.1.

- [x] After `dev` reached `main`, check the footer. Step 2 of the
  [release steps](#release-steps) has the command.
- [x] Check that the release PR proposes `0.1.0-rc.2`.

The Git tag is the version with a leading `v`, for example `v0.1.0-rc.2`. The
option `include-component-in-tag` is `false`, because the repository holds one
package. The compare link in the first entry of `CHANGELOG.md` starts at
`v0.1.0`, the version in the manifest. That tag does not exist yet, so the link
does not work before `0.1.0` is released.

Nobody edits the version by hand. Release Please also updates the version in
`package-lock.json`.

## Decisions

The maintainers took these decisions on 2026-12-22. Each section lists what is
left to do.

### Registry and package visibility

The package is published to GitHub Packages and to npmjs.com. See the questions
1-3, 47-2 and 47-3 in [open-questions.md](open-questions.md).

- Both registries get the same tarball. The job `pack` builds it once. It has no
  right to publish. The two publish jobs check out no file of the repository,
  install nothing and run no script of it. They compare the tarball with the hash
  of the job `pack` and pass it to npm.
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
- The job runs `npm stage publish` with `--registry https://registry.npmjs.org`,
  `--tag`, `--access public`, `--provenance` and `--json`. It has the permission
  `id-token: write` for the sign-in and for the provenance statement.
- The job summary shows the version, the tag, the stage id and the two commands
  to approve or to reject. The job `stage-summary` writes it. The workflow never
  approves by itself.
- The repository is public. A provenance statement needs that.
- The provenance statement goes to a public transparency log when the version is
  staged. That is before the approval. The log names the package, the version
  and the commit. The entry stays there when you reject the version.

These points are left to do for GitHub Packages and for the consumers.

- [ ] Decide the visibility of the package on GitHub Packages. A new package
  starts private, also when the repository is public. It takes over the access
  permissions of the repository, but not the visibility. See the
  [GitHub docs](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility).
  The package has existed since the release of `0.1.0-rc.2`. Step 8 of the
  [release steps](#release-steps) says where to change it.
- [ ] Tell consumers how to install. [Install a candidate](#install-a-candidate)
  has the commands for both registries. From `0.1.0` on, a plain `npm install`
  is enough on npmjs.com. GitHub Packages always needs the two lines in `.npmrc`
  and the token.

Know these limits.

- The two publish jobs do not depend on each other. One can fail while the
  other one succeeds. GitHub then offers "Re-run failed jobs" for the workflow
  run. Only the failed job and the jobs that need it run again. GitHub allows
  this for 30 days after the first run. The tarball is kept for the same time.
- Do not choose "Re-run all jobs". Release Please creates no second release for
  the same release PR. The job `pack` and both publish jobs are then skipped.
- A failed gate stops the release before the tag. "Re-run failed jobs" repeats it
  and then goes on with the release. When the repository needs a fix, bring it to
  `main`. The next run then creates the tag for the merge of the release PR and
  packs the newer commit. The job `pack` shows a warning, because the tag and the
  package differ.
- After a failed gate, run only the workflow run of the merged release PR again,
  or a later one. An older run would create the tag of the new version, but its
  commit has the old one. The job `pack` then fails, and the new version reaches
  no registry.
- Run a workflow run again only while no other run of `release-please.yml` waits
  or is in progress. The runs share one queue. A second run can replace a waiting
  one.
- A second run uses the same commit. It helps against a failure from outside,
  for example a registry that does not answer or a wrong field of the trusted
  publisher. A mistake in the repository needs the next version. That is the next
  candidate or a patch version. Do not publish the missing registry by hand. A
  publish from a local machine carries no provenance statement.
- A registry takes each version once. On npmjs.com a staged version counts like
  a published one. If the job failed after the staging, a second run fails too.
  Look for the staged version before you run the job again. npm takes the same
  version again after you rejected it. That only helps a second run of the same
  commit. A changed version gets the next number.
- Both jobs ran for the first time with `0.1.0-rc.2` on 2026-12-22. Both passed.
  The sign-in of GitHub Actions at npmjs.com works for this package.
- The same way works in the repository `bpmn-extension-medical-terminology` of
  the same organisation. A run of 2026-10-28 signed in, staged a version and
  signed the provenance statement.
- A dry run of the npm command was made on 2026-12-22 with npm 11.21.3, the
  version in CI, and the scope registry that `setup-node` writes. It named
  `https://registry.npmjs.org` and public access. A dry run on a computer does
  not sign in. The tags were checked with npm 11.19.0.

### One-time setup of npmjs.com

A maintainer does this once. The numbered steps 1 to 5 were done for `0.1.0-rc.2`.
npm deleted the staged `0.1.0-rc.1` after its rejection. Step 6 is not confirmed yet. The text
stays as it was before that release. It helps when the trusted publisher must be
created again. The sources are the npm pages
[Trusted publishing](https://docs.npmjs.com/trusted-publishers),
[Staged publishing](https://docs.npmjs.com/staged-publishing) and
[npm stage](https://docs.npmjs.com/cli/v11/commands/npm-stage).

Know these rules of npmjs.com first.

- The package must exist before its settings can hold a trusted publisher. The
  staged `0.1.0-rc.1` created it on 2026-12-22.
- A new trusted publisher expires after 2 days without a first successful
  publish. The npm docs do not say whether staging counts. So approve
  `0.1.0-rc.2` inside these 2 days.
- An expired trusted publisher cannot be used or edited. Delete it and create a
  new one. The 2 days then start again.

The npm docs leave more points open.

- They do not say whether you can still approve a staged version after its
  trusted publisher expired.
- They do not say how long npm keeps a staged version.
- They do not say what happens to a new package when its only staged version is
  rejected. So keep the staged `0.1.0-rc.1` until `0.1.0-rc.2` is approved.

**Prepare these points.** They have no time limit.

- [ ] Turn on 2FA for your account on npmjs.com.
- [ ] Check that your account belongs to the organisation
  `forschungsgruppe-digital-health` on npmjs.com. Every role there may create
  and publish packages. The organisation exists. It already holds the package
  `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`. An
  owner of the organisation can invite you.
- [x] Create the environment `npm` on GitHub under Settings, Environments. You
  need admin access to the repository. Choose "Selected branches and tags" under
  "Deployment branches" and add a rule for the branch `main`. The environment
  needs no secret. If it is missing, GitHub creates it with the first run and
  without this rule.
- [ ] Install npm 11.15.0 or later and Node 22.14.0 or later on your computer.
  `npm --version` and `node --version` show the versions.

Then do the [release steps](#release-steps) 1 to 4 of the candidate. These points
must be true after them.

- [ ] The blockers above are closed. A blocker stops the release, and the 2 days
  pass.
- [ ] `main` holds the job `stage-npmjs`. The release runs the workflow file of
  `main`.
- [ ] The release PR names `0.1.0-rc.2`. It is checked and still open.
- [ ] `0.1.0-rc.1` is still staged. Do not approve it. It was built on a computer
  and has no provenance statement.

Then follow this order for the first release. Finish the steps 2 to 4 inside the
2 days after step 1.

1. Create the trusted publisher. Open the settings of the package on npmjs.com.
   Choose "GitHub Actions" in the section "Trusted Publisher". Every field is
   case-sensitive. npm does not check the fields when you save them.

   | Field | Value |
   |---|---|
   | Organization or user | `forschungsgruppe-digital-health` |
   | Repository | `bpm-plus-diagnostics` |
   | Workflow filename | `release-please.yml` |
   | Environment name | `npm` |
   | Allowed actions | `npm stage publish` is always allowed. Leave `npm publish` and `npm dist-tag` off. |

2. Create the repository variable `NPM_STAGED_PUBLISH` with the value `true` on
   GitHub under Settings, Secrets and variables, Actions, Variables. A variable
   of the environment `npm` does not work. GitHub reads the condition of the job
   before the environment.
3. Merge the release PR.
4. Approve the staged version `0.1.0-rc.2`. See
   [Steps on npmjs.com for each release](#steps-on-npmjscom-for-each-release).
5. Reject the staged version `0.1.0-rc.1`. Its number stays used.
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

You need publish access to the package and 2FA on npmjs.com. Merge the release PR
and wait for the job `stage-summary`. The summary of the workflow run shows the
version, the tag, the stage id and the two commands to approve or to reject. When
that job fails after `stage-npmjs` passed, the version is staged all the same.

Review the version before you decide.

- [ ] The version is the one of the release PR.
- [ ] The tag is `rc` for a candidate and `latest` for a stable version.
- [ ] The files are the ones that `npm pack --dry-run` lists in this repository.

There are two ways. Both need 2FA for the decision. GitHub Actions can neither
approve nor reject.

**In the browser**

1. Sign in at <https://www.npmjs.com/>.
2. Open the avatar menu at the top right and choose "Staged Packages".
3. Open the version and compare it with the three points above.
4. Choose "Approve" or "Reject" and confirm it with 2FA.

**On the command line**

1. Sign in.

   ```sh
   npm login --registry https://registry.npmjs.org
   ```

2. Find the version and look at it. The first command lists the stage ids. The
   third one saves the tarball in the current folder. You can install that file
   in another project to test it before the approval.

   ```sh
   npm stage list @forschungsgruppe-digital-health/bpm-plus-diagnostics --registry https://registry.npmjs.org
   npm stage view <stage-id> --registry https://registry.npmjs.org
   npm stage download <stage-id> --registry https://registry.npmjs.org
   ```

3. Approve or reject it. npm asks for 2FA.

   ```sh
   npm stage approve <stage-id> --registry https://registry.npmjs.org
   npm stage reject <stage-id> --registry https://registry.npmjs.org
   ```

After an approval the version is public. After a rejection npm deletes the staged
version. The version stays on GitHub Packages. Fix the problem and release the
next version for both registries. After a candidate that is the next candidate.

### GitHub Pages

Pages is enabled for the repository with the source "GitHub Actions". See
question 1-2 in [open-questions.md](open-questions.md) and [demo.md](demo.md).

- `pages.yml` deploys the demo on every push to `main` and on demand.
- The site is
  <https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/>.
- The guides link the site where a screenshot was embedded before. The first
  deploy from `main` ran on 2026-12-22. The site has been online since then.

- [x] After `dev` reached `main`, check that the run of `deploy-demo` is green.
- [x] Open the site and one deep link, for example `?scenario=3`.

### Repository settings for Release Please

- [x] Allow GitHub Actions to create pull requests. The setting is under
  Settings, Actions, General, Workflow permissions. Without it the workflow
  cannot open the release PR.
- [ ] Know that a pull request opened with `GITHUB_TOKEN` starts no other
  workflow. The release PR gets no `validate` run on its own. Close and reopen
  it to start one. The release workflow runs the same gate before it creates the
  tag in any case.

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

`npm run release:check` checks the copyright holder in `LICENSE`, the form of the
version and that the three version files agree. It runs in three places. See
question 21-4 in [open-questions.md](open-questions.md).

| Place | When it checks |
|---|---|
| The manual script `npm run release:check` | Always. |
| The job `pack` of the release workflow, before it packs | Always. |
| The step `release:gate` of `npm run verify` | Only when `verify` is `true` in `tools/release-gate.json`. The switch is on since `LICENSE` names the copyright holder. |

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

This section is a record. The stack reached `dev` with #77 and `main` with #78 on
2026-12-22. A new pull request targets `dev` directly and needs none of these steps.

The pull requests are stacked. Each one targets the branch of the issue it
depends on. Merge from the bottom to the top. Use merge commits. A squash merge
of a lower pull request leaves its children with conflicts.

GitHub retargets a child to the base of its parent only when the branch of the
parent is deleted on merge. Otherwise retarget each child to `dev` by hand
before its merge.

| Step | Pull request | Branch | Target |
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
- `chore/47-maintainer-decisions` carries the footer `Release-As: 0.1.0`. The
  newer footer of issue #86 wins. See blocker 3.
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
- [x] Check that `validate` is green on `dev`, with both peer sets.
