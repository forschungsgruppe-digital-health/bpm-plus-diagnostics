# Continuous integration

What runs on GitHub, the rules for changing it, and what to do when a dependency
or an action needs an update. The comments in each workflow file explain its
details.

| Workflow | Runs on | Does |
|----------|---------|------|
| `validate.yml` | every pull request, every push to `main` or `dev` | Runs `npm run validate` on Node 24 and on Node 22, the demo checks, the browser tests against two peer sets and `npm audit`. It runs the [publish check](publishing.md#2-run-the-publish-check) once publishing is on. Its job `validate` passes only if all of it passed. [testing.md](testing.md#continuous-integration) describes each job. |
| `pr-title.yml` | every pull request | Checks the [form of the title](../CONTRIBUTING.md#pull-requests). |
| `release-please.yml` | every push to `main` | Runs the same checks. Then it updates the release pull request or, after its merge, makes the [release](releasing.md). |
| `pages.yml` | every push to `main`, or by hand | Publishes the [demo](demo.md) to GitHub Pages. |
| `template-status.yml` | every Monday, or by hand | Keeps one issue about [later changes of the template](../CONTRIBUTING.md#later-changes-of-the-template). |

## How a release is published

`release-please.yml` keeps the code of the repository away from the right to
publish:

1. `verify` runs all checks on the commit. It calls `validate.yml`.
2. `release-please` creates the tag and the GitHub Release. `release-pr` updates
   the next release pull request.
3. `pack` runs the publish check and packs the package once. It cannot write
   anything. It fails if the tag of the release does not fit the version it
   packs.
4. `attest` signs the tarball.
5. `publish-npm` and `publish-github-packages` check that they have the tarball
   of `pack`, and upload it. They check out only `.nvmrc`, install nothing and
   run no code of the repository. `publish-disabled` runs in their place when no
   registry is on.

Publishing runs inside this workflow and not on a tag. A tag that `GITHUB_TOKEN`
pushes starts no second workflow.

## Rules for workflows

- **Permissions:** `contents: read` at the top of each file. Give more only to
  the job that needs it, and say why in a comment.
- **Checkout:** always with `persist-credentials: false`.
- **Actions:** pinned to a full commit SHA, [see below](#pinned-actions).
- **Secrets:** `RELEASE_PLEASE_TOKEN` goes only to the jobs `release-please` and
  `release-pr`, `NPM_TOKEN` only to `publish-npm`, and none to `validate.yml`.
  This repository has neither secret.
- **Names:** only `validate.yml` may have a job called `validate`. Keep its
  `if: always()`, because GitHub counts a skipped job as passed. Keep the names
  `verify`, `demo (states 1 to 9)`, `browser (lowest peers)` and
  `browser (latest peers)` as long as the ruleset of `main` requires them.
- **Reserved names:** never start the name of a variable, a secret or an
  environment variable of your own with `GITHUB_`. GitHub reserves the prefix
  and refuses such a variable or secret. `test/reserved-names.test.mjs` fails
  on one.
- **File names:** never rename `release-please.yml`. The trusted publisher on
  npmjs.com names this file and the environment `npm`.

## What a copy may change

This repository was created from
[bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template).
It shares the release process of the template, not every file.

**Its own:**

- **The gate jobs** in `validate.yml`: their number, their names and their
  steps. `npm run verify` is the chain of checks, and `npm run validate` runs
  it.
- **The package path, the tag and the candidates** in
  `release-please-config.json`: the package is at the root, a tag reads
  `v0.1.0-rc.3`, and `"prerelease": true` marks a candidate on GitHub. No
  `extra-files` entry is needed, because only `package.json` and the lock file
  carry the version. `npm run versions` checks that.
- `pages.yml` and `dependabot.yml`.
- **No `.npmrc` with `engine-strict`.** dmnlint declares Node 24, and `npm ci`
  would fail on Node 22. `devEngines` stops npm on any other Node.
- **The conventions check** `tools/check-package-conventions.mjs` and the release
  check `tools/check-release-blockers.mjs`.
- **The tests.** The tests of the template for its workflows and tools are in
  `test/`, not in `tools/test/`.

**The same as in the template:**

- `release-please.yml`, `pr-title.yml`, `template-status.yml` and the tools they
  run, unchanged. No other workflow publishes a package.
- Exactly one package in `release-please-config.json`, and the bump rule. Below
  `1.0.0` a feature and a breaking change raise the minor version.
- `validate.yml` runs on every pull request, on a push to `main` or `dev` and
  when `release-please.yml` calls it. Its job `validate` needs every other job
  and fails unless all of them succeeded. None of them has `continue-on-error`.
  One of them runs `npm audit --audit-level=high`. One runs the publish check in
  the step of the template, with its `if:`, `env:` and `run:`.
- The [rules for workflows](#rules-for-workflows), the two variables and the two
  environments of [Publishing](publishing.md).

`npm run template:status` reports when `validate.yml` no longer does what a
release relies on. `test/validate-workflow.test.mjs` and
`test/release-workflow.test.mjs` fail then too.

## Settings on GitHub

`npm run template:status -- --settings` compares them with this list. An owner
of the repository sets them. No script does.

| Setting | Value |
|---|---|
| Merge methods | Squash merging only. Default commit message: *Pull request title and commit details*. |
| Ruleset of `main` | A pull request is required. The only allowed merge method is squash. The required check is `validate`. It replaces the four job names that were required before. |
| Variables | `NPM_PUBLISH` is `stage`. `GH_PACKAGES_PUBLISH` is `true`. |
| Environments | `npm` and `github-packages`, each for the branch `main` only. `github-packages` has a required reviewer. |
| Dependabot | Alerts and security updates are on. |

[Publishing](publishing.md#state-of-this-repository) says which of them are
still open.

## Updates

### Dependabot

`.github/dependabot.yml` makes Dependabot open pull requests against `dev` once
a week. One entry covers the npm packages of the root and of the demo. The other
one covers the GitHub Actions.

- Their titles have the types `build` and `ci`. They start no release.
- Dependabot leaves out the packages of `test/matrix.json`. The lock file holds
  exactly the set `latest`, so a maintainer updates both together. See
  [Updating the matrix](testing.md#updating-the-matrix). It also leaves out
  `@bpmn-io/theme`, because the stylesheets repeat its values.
  `test/dependabot.test.mjs` compares the list with the matrix.
- A security update opens against `main`. Change its base branch to `dev`. If
  `pr-title` rejects its title, write `build(deps): …`. For a package of the
  matrix, update the matrix instead.

### npm audit

The job `verify` runs `npm audit --audit-level=high` after the gate. It fails on
an advisory with the level high or critical for any package of the lock file. It
is no step of `npm run validate`, because the result depends on the day of the
run. It can fail without any change here, and it also stops a release.

1. Run `npm ci` and `npm audit`. The output names the package and the fixed
   version.
2. Merge the open Dependabot pull request, if there is one.
3. Otherwise run `npm update <package>` if the fixed version is inside the
   range. Raise the range if it is not. Commit the lock file with the change.
4. Open an issue if no fixed version exists. Do not lower the level without it.

### Pinned actions

A tag such as `v7` can move to other code. A commit SHA cannot. Write the
release in a comment behind it, and change every use of an action together:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

`test/action-pins.test.mjs` fails on an action without a full SHA, on a missing
comment and on two versions of one action. Dependabot updates the SHA and the
comment together. To look up the SHA of a release:

```bash
gh api repos/actions/checkout/git/ref/tags/v7.0.1 --jq '.object.type + " " + .object.sha'
```

If the type is `tag`, look up its commit:

```bash
gh api repos/actions/checkout/git/tags/<sha from above> --jq '.object.sha'
```

### Node.js versions

`.nvmrc` holds the major that the dev container, `pages.yml`, the Node 24 jobs
of `validate.yml` and the pack and publish jobs of the release use.
[testing.md](testing.md#node-versions) explains `engines.node` and `devEngines`.
`test/node-versions.test.mjs` fails if the workflows, `.nvmrc`, the dev container
and `devEngines` disagree.
