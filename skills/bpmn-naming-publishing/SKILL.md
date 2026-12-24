---
name: bpmn-naming-publishing
description: Check npm packaging and naming conventions of this library before a release. Use when preparing a release, editing package.json, or changing the publish workflow.
---

# Naming & publishing conventions

Run `npm run conventions`. Its exit code is the decision. Then confirm:

- The package name is `@forschungsgruppe-digital-health/bpm-plus-diagnostics`.
  The name does not follow the bpmn.io prefixes `bpmn-js-` or
  `bpmnlint-plugin-`, because the library covers BPMN and DMN. It is accepted
  through the explicit allow-list `ALLOWED_NAMES` in
  `tools/check-package-conventions.mjs`.
  [ADR-0004](../../docs/adr/0004-name-scope-and-naming-conventions.md) records
  the decision.
- `diagram-js` is the only required peer. Every other peer is optional through
  `peerDependenciesMeta`.
- There are no runtime `dependencies`.
- `license` is set, `type` is `module` and `engines.node` is `>=22.12`.
- `publishConfig.registry` is `https://npm.pkg.github.com`.
- Every subpath in `exports` points to an existing file. `npm test` proves this.
- The tarball holds only `src/`, `types/`, the README and the licence. Run
  `npm run pack:check`. Its exit code is the decision.
- No release blocker is left. Run `npm run release:check` and read
  [the release checklist](../../docs/release-checklist.md).
- Publishing runs inside `.github/workflows/release-please.yml` when the Release
  Please PR is merged. It does not run on a tag push, because a tag pushed by
  `GITHUB_TOKEN` starts no second workflow.
- The two publish jobs of that workflow run no code of the repository. They pass
  the tarball of the job `pack` to npm. `npm test` proves this.

Report violations with the exact field to change.
Do not bump versions or publish unless asked.
