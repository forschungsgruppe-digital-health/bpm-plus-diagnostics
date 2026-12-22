# ADR-0001: Release Please owns the single package version

- **Status:** accepted
- **Date:** 2026-06-27, revised 2026-12-21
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
- Nobody edits the version by hand.
- Conventional Commits drive the next version.

## Consequences

- There is one version, one changelog and one tag per release.
- A future artefact that must carry the version needs an `extra-files` entry
  and a revision of this ADR.
- The private `demo/` workspace keeps the fixed version `0.0.0`. It is never
  published.

## Alternatives considered

- **Manual versioning.** Rejected. It invites drift between tag, changelog and
  `package.json`.
- **Separate Release Please components.** Rejected. There is only one published
  package.
