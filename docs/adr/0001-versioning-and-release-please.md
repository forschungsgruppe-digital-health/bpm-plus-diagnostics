# ADR-0001: Release Please owns the single package version

- **Status:** accepted
- **Date:** 2026-06-27, revised 2026-12-21 and 2026-12-24
- **Deciders:** maintainers

## Context

The repository was generated from `bpmn-extension-template`. The template
version of this ADR kept one SemVer across four artefacts: the package, a lint
plugin, a model descriptor and a generated schema. It also separated the release
version from the version inside the XML namespace URI.

`bpm-plus-diagnostics` has no XML namespace, no lint plugin package and no
generated schema. The conversion in issue #1 removed these artefacts. Only the
root `package.json` carries a version.

## Decision

We keep Release Please as the only owner of the version.

- The version lives in the root `package.json` and in
  `.release-please-manifest.json`.
- `release-please-config.json` lists no `extra-files`.
- Nobody edits the version by hand. `npm run versions` compares the files.
- The release process is the one of the template. A pull request is
  squash-merged, and its title is the Conventional Commit that drives the next
  version. Below `1.0.0` a feature and a breaking change raise the minor
  version. [releasing.md](../releasing.md) has the steps.
- The package issues release candidates. `"prerelease": true` in
  `release-please-config.json` marks them on GitHub. The pull request from `dev`
  into `main` names the version of a candidate.

## Consequences

- There is one version, one changelog and one tag per release.
- The release workflow, its tools and their tests come from the template
  unchanged. A change of the process is made there.
- A future artefact that must carry the version needs an `extra-files` entry
  and a revision of this ADR.
- The private `demo/` workspace keeps the fixed version `0.0.0`. It is never
  published.

## Alternatives considered

- **Manual versioning.** Rejected. It invites drift between tag, changelog and
  `package.json`.
- **Separate Release Please components.** Rejected. There is only one published
  package.
- **Merge commits and a commit footer `Release-As:` on a branch.** Used until
  2026-12-24. Replaced, so that the four extension repositories share one
  release process.
