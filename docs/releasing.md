# Releasing

For maintainers. A release has three steps. Bring `dev` into `main`, check the
release pull request, merge it. [Publishing](publishing.md) says where a release
goes and what a maintainer approves there.

The release process is the one of
[bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template).
Release Please runs on `main`, and `dev` reaches `main` by squash merge.
[Continuous integration](continuous-integration.md#what-a-copy-may-change)
lists what is shared and what is this repository's own. The commands below need
the GitHub CLI, `gh`.

| Version | State on 2026-12-24 |
|---|---|
| `0.1.0-rc.1` | Built by hand for a trial. It was staged on npmjs.com and rejected. Its number is used. |
| `0.1.0-rc.2` | Released on 2026-12-22 with the earlier workflow. It is public on npmjs.com with the tag `rc`. |
| `0.1.0-rc.3` | The next version. It is the first one through the workflow of this page, so it is a candidate again. |
| `0.1.0` | The first stable version. It follows the last candidate. |

## Versions

Every version follows [SemVer 2.0.0](https://semver.org/). Release Please owns
the version, the changelog and the tag.
[ADR-0001](adr/0001-versioning-and-release-please.md) records that.

- A stable version has the form `X.Y.Z`. A release candidate has the form
  `X.Y.Z-rc.N`, with `N` from 1. `npm run release:check` refuses every other
  form. `npm run validate` runs the same check as the step `release:gate`,
  while the switch in `tools/release-gate.json` is on. The publish check runs
  it before the package is packed.
- A published or staged version is never replaced. A change gets the next
  number. This also holds for a version that was rejected on npmjs.com.
- A candidate comes before its stable version. A range such as `^0.1.0` does not
  match a candidate.

The title of a pull request decides the next version.
[CONTRIBUTING.md](../CONTRIBUTING.md#pull-requests) has the table. Below `1.0.0`
a feature raises the minor version and a breaking change does too. The range
`^0.1.0` of a host does not reach `0.2.0`, so neither arrives by itself.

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

## Bringing `dev` into `main`

Before the first release, finish the open rows in
[State of this repository](publishing.md#state-of-this-repository). The steps
below need squash merges into `main`. `npm run template:status -- --settings`
must no longer report the merge methods or the required check.

1. **Check that `dev` contains `main`.** This switches to `dev`, and does
   nothing more if `main` has nothing new:

   ```bash
   npm run release:sync
   ```

   If it merged something, run `npm run validate`, then push to `dev` directly.
   A pull request would be squashed and lose the link to `main`.
2. **List the changes.** While the package issues candidates, name the version.
   See [Release candidates](#release-candidates).

   ```bash
   npm run -s release:changes -- --release-as 0.1.0-rc.3 > ../changes.md
   ```

   The file holds a *commit override*. Release Please sees this pull request as
   one commit. With the override it reads every change instead. The command also
   says how the title must start.
3. **Open the pull request**, with a title that names the largest change. You can
   write something above the block in the description, but without the words
   that mark the block, such as `BEGIN_COMMIT_OVERRIDE`:

   ```bash
   gh pr create --base main --head dev --title 'feat: …' --body-file ../changes.md
   ```

4. **Squash-merge it**, with the title GitHub fills in. Keep the branch `dev`.
   Did anything land on `dev` after step 2? Then repeat step 2 first, and replace
   the block in the description. A change that is not listed there is missing in
   the changelog and does not count for the version.
5. **Bring the squash commit back right away.** Otherwise the next pull request
   into `main` has conflicts:

   ```bash
   npm run release:sync && git push origin dev
   ```

   This uses `git merge -s ours`, which ignores what the other side changed. The
   command first checks that nothing gets lost. Never use `-s ours` by hand.

## The release pull request

Release Please opens it once the checks on `main` have passed, and updates it
with every push to `main`. If no change
[makes a release](../CONTRIBUTING.md#pull-requests), it opens none.

1. **Read its title and its changelog.** The title must name the version you
   asked for. If it names another one, or if a change is missing, in the wrong
   section or was released before, correct the override in the description of the
   *merged* pull request. Then re-run only the job `release-pr` of the run that
   this merge started, while no other `release-please` run is queued or running:

   ```bash
   gh run rerun --job "$(gh run view <run id> --json jobs --jq '.jobs[] | select(.name == "release-pr") | .databaseId')"
   ```

2. **Press *Approve workflows to run*** on the pull request, again after each
   update. GitHub holds its checks back until then
   ([how to avoid this](#checks-that-start-by-themselves)).
3. **Merge it when `validate` is green.** The checks run once more on `main`.
   Then Release Please creates the tag and the GitHub Release, and the registries
   that are turned on get the package. Do not merge anything else into `main`
   until this run is finished.
4. Approve the deployment to the environment `github-packages`, if it has a
   reviewer. Then
   [approve the version on npmjs.com](publishing.md#approve-a-staged-version).
5. **Bring the release back:** `npm run release:sync`, then
   `npm run validate && git push origin dev`. If a version conflicts, keep the
   one from `main`.

Never create the tag, the release or the release pull request by hand. Never
publish by hand.

## Release candidates

To choose the version yourself, for a candidate such as `0.1.0-rc.3` or for
`0.1.0` itself, name it in step 2 of
[Bringing `dev` into `main`](#bringing-dev-into-main):

```bash
npm run -s release:changes -- --release-as 0.1.0-rc.3 > ../changes.md
```

The block then ends with the entry `chore: release 0.1.0-rc.3` and its footer
`Release-As: 0.1.0-rc.3`, which Release Please follows instead of counting the
changes. Merge the release pull request only if its title names that version.
Its changelog then has the line `release 0.1.0-rc.3` under *Miscellaneous*.
Leave it, because `npm run versions` reads it.

Two checks fail on a release pull request with a miscounted version:

- `npm run versions` fails after a candidate if the numbers `X.Y.Z` change and
  the changelog entry has no such line.
- The release check fails on a candidate from `rc.2` on that does not follow the
  one before it in `CHANGELOG.md`. The line does not change that.

What to know about candidates:

- **Every release after a candidate needs the option again,** the next candidate
  (`0.1.0-rc.4`) and the final version (`0.1.0`). By itself Release Please keeps
  the suffix and counts on: `0.1.1-rc.3` after a fix, `0.2.0-rc.3` after a
  feature. `npm run release:changes` reminds you of it.
- **If the option was missing,** do not merge the release pull request. The
  message of `npm run versions` shows the entry that names a version. Add it to
  the override, as in [step 1 above](#the-release-pull-request). If the merged
  pull request has no override, use the empty commit of
  [A release without a change in the package](#a-release-without-a-change-in-the-package)
  instead.
- **If `dev` has nothing new,** see
  [A release without a change in the package](#a-release-without-a-change-in-the-package).
- **On the registries** a candidate gets the tag `rc`, never `latest`. See
  [Good to know](publishing.md#good-to-know).
- **On GitHub** a candidate is marked as a pre-release, because
  `release-please-config.json` has `"prerelease": true`. Every version below
  `1.0.0` is marked too.

### A release without a change in the package

`npm run release:changes` fails if `dev` has nothing new, because Release Please
would read nothing. This happens when the last candidate becomes the stable
version unchanged. Use an empty commit then. On a new branch from `main`, run
`git commit --allow-empty -m "chore: release 0.1.0" -m "Release-As: 0.1.0"`, and
open a pull request into `main` with only this commit and the title
`chore: release 0.1.0`.

## Before you release 0.1.0

A published version is never replaced, so check this first:

- [ ] **The last candidate works in a host.** A mistake gets a fix and the next
      candidate.
- [ ] **The status note at the top of the [README](../README.md) is changed** in
      a pull request before the release. It says "No stable version is published
      yet." The README is part of the package, and no script finds the old note.
- [ ] **The section "Install" of the README needs no tag any more.** Take out
      `@rc` and the sentences about the tag and the empty version `0.0.0-stage`,
      in a pull request before the release. After the release a plain
      `npm install` gives `0.1.0`. The tag `rc` still names the last candidate.
- [ ] **Every documented import path works in a host.** `npm run validate`
      imports each entry of `exports` and compiles the declarations. See
      [testing.md](testing.md).
- [ ] **The lowest version of every peer range works.** The CI job
      `browser (lowest peers)` runs the tests against it.
- [ ] **The visibility of the package on GitHub Packages is decided.** See
      [Set up GitHub Packages](publishing.md#4-set-up-github-packages).

## When a release run fails

Three rules come first:

- **Re-run only the failed jobs, never *all jobs*.** After a release was created,
  a full re-run skips every publish job.
- **Re-run only while no other `release-please` run is queued or running**, and
  no release pull request that was merged later still waits for its tag. A re-run
  keeps its old commit and could tag that newer release. `pack` then fails,
  because the tag does not fit the version of its commit.
- **Never delete the tag or the GitHub Release that Release Please made, and
  never publish by hand.**

| Failed job | Do this |
|------------|---------|
| `verify`, by chance (network) | Re-run the failed jobs. |
| `verify`, a real problem | Fix it in a pull request into `main`, from a branch of `main`. Through `dev`, unreleased changes would come along. If the commit was a merged release pull request, the next green run tags that commit but packs the fixed one, with a warning. |
| `verify`, versions differ | `npm run versions` names the file. Run `npm install` if it is the lock file. For another file, add an `extra-files` entry to `release-please-config.json` and set the file to the version in `.release-please-manifest.json`. That is the only time you edit a version. |
| `verify`, nobody asked for the version | A release pull request was merged with a number that Release Please [counted by itself](#release-candidates). Nothing is tagged or published yet. A candidate from `rc.2` on is refused by the release check too: open an issue and change nothing by hand. For a stable version or an `rc.1`, add the line that the message names to `CHANGELOG.md`, in a pull request into `main` from a branch of `main`. |
| `release-pr` | Nothing is lost. Fix the cause and re-run the failed job, or let the next push to `main` repeat it. |
| `pack`, with *the release has the tag …, but … has the version …* | A re-run of this older run tagged a newer release. Nothing was packed or published. Do not re-run this run. [Hand the release on again](#a-release-that-was-not-published) in the run of the commit that the tag points at. |
| `pack`, `attest`, a publish job, anything else | Fix the cause. First approve what was staged. Then re-run the failed jobs, within 30 days. They publish only what is missing. |
| `release-please`, and this run created no GitHub Release | Fix the cause, then re-run the failed jobs. |
| `release-please`, but this run created a GitHub Release | See the next section. |

### A release that was not published

If the run created no GitHub Release, only fix the cause and re-run the failed
jobs.

Otherwise Release Please created it, then failed before it reported it. Usually
the job repairs this itself and warns *Release recovered*. If it failed, the last
error says why:

| Error | Do this |
|-------|---------|
| *Could not …*, or *… is not the merge commit of the release PR* | Hand the release on again, see below. |
| *0 GitHub Releases were made* | Fix the cause, then re-run the failed jobs. |
| *2 GitHub Releases were made*, or more | Delete what Release Please did not make, never its own one or the tag. Then hand the release on again. |
| *no release PR merged as … was still to be tagged* | If `pack` ran in an earlier attempt, nothing is missing. Otherwise look at the commit of the GitHub Release. If it is the commit of this run, hand the release on again, see below. If it is an older one, skip this version, see below. |
| any other *Nothing to recover* | Skip this version, see below. |
| *Release not handed on* | Release Please made the release, but the workflow did not find it in what the action reported. Hand the release on again, see below. |

**Hand a release on again:** on the merged release pull request, set the label
`autorelease: pending` and remove `autorelease: tagged`. Then, at once, re-run
the job `release-please`:

```bash
gh run rerun --job "$(gh run view <run id> --json jobs --jq '.jobs[] | select(.name == "release-please") | .databaseId')"
```

It must show *Release recovered*, and `pack` must run (`publish-disabled` if no
registry is on). If another run was faster and took the label, set the label and
re-run again.

**Skip a version:** on its release pull request, set the label
`autorelease: tagged` and remove `autorelease: pending`. This version stays off
the registries. Release the next one.

## Checks that start by themselves

With a token of its own, Release Please opens pull requests whose checks need no
click. This repository has no such token. To add one, create a fine-grained
personal access token for this repository only, with an expiry date and read and
write access to *Contents*, *Pull requests* and *Issues*, nothing more. The
permissions in the workflow do not limit this token. Use an account that cannot
bypass the ruleset of `main`. Save it as the repository secret
`RELEASE_PLEASE_TOKEN`. Only the jobs `release-please` and `release-pr` get it.
