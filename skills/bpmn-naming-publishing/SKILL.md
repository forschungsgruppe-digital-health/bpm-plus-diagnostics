---
name: bpmn-naming-publishing
description: Check npm packaging and naming conventions of this library before a release. Use when preparing a release, editing package.json, or changing the publish workflow.
---

# Naming & publishing conventions

1. Run `npm run conventions`, `npm run versions` and `npm run pack:check`. Their
   exit codes are the decision.
2. Before a release, also run the publish check with the values of the
   repository variables:

   ```sh
   npm run publish:check -- --npm stage --github-packages true --repository forschungsgruppe-digital-health/bpm-plus-diagnostics --private false
   ```

3. Report every field these commands name. Then confirm:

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
- `package.json` has no `publishConfig`. The publish jobs set the registry, the
  tag and the access.
- Every subpath in `exports` points to an existing file. `npm test` proves this.
- The tarball holds only `src/`, `types/`, the README and the licence.
- No release blocker is left. Run `npm run release:check`.

**Before a release**

- The titles of the pull requests since the last release have the right type. A
  breaking change has a `!`. For a pull request from `dev` into `main`, the list
  in its description counts instead. It names every change. See
  [Releasing](../../docs/releasing.md).
- While the package issues candidates, that list ends with the footer
  `Release-As:`. `npm run release:changes -- --release-as <version>` writes it.
- The changelog in the release pull request shows all changes, and its title
  names the version that was asked for.

**Publishing**

- Publishing runs inside `.github/workflows/release-please.yml` when the release
  pull request is merged. It is off until `NPM_PUBLISH` is `stage` or `true`, or
  `GITHUB_PACKAGES_PUBLISH` is `true`. Never set a variable, a secret or an
  environment without an explicit request.
- With `stage`, GitHub Packages does not wait for the approval on npmjs.com. A
  public package on GitHub Packages can never become private again.
- [Publishing](../../docs/publishing.md) has the steps in order. Follow them
  there.

**When you edit `release-please.yml`**

- It is the file of the template. Change it there. Never rename it.
- Do not loosen the jobs that publish. They run no code of the repository and
  publish only the tarball of the job `pack`. `npm test` guards their layout.

Report violations with the exact field to change.
Do not bump versions or publish unless asked.
