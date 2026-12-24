# ADR-0008: A package of its own, two registries and a hook into the host renderers

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** the maintainer

## Context

The findings layer started as a proposal inside
`bpmn-extension-medical-terminology`.
[ADR-0005](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/adr/0005-finding-contract-and-diagnostics-aggregator.md)
of that repository decided to build it as an internal module of the extension.
This ADR calls it the terminology ADR-0005. It is not
[ADR-0005](0005-lint-report-on-findings.md) of this repository.

The terminology ADR-0005 says three things about the package boundary.

- The module lives in `extension/src/diagnostics/` and is exported through the
  subpath `./diagnostics` of the existing package.
- A separate diagnostics package is "rejected for now". The reasons are one
  consumer, a young upstream API and the rule of that repository to publish one
  package.
- An extraction is to be considered when three conditions hold. It needs an ADR
  of its own.

[ADR-0002](0002-finding-contract.md) took the contract over and built it in
this repository. It lists the state of the three conditions. Two are partly
met. One is not met, because the internal module was never built.
[ADR-0004](0004-name-scope-and-naming-conventions.md) fixed the package name
and named one registry, GitHub Packages.

Three points stayed open.

- **Boundary.** Does the library stay a package of its own, or does it move
  back into the terminology extension until the three conditions hold?
- **Registry.** GitHub Packages asks every installer for a token, also for a
  public package. A consumer outside the organisation cannot install without
  one.
- **Presentation.** An internal module can be changed by the extension that
  owns it. A released package cannot. A host that wants another look for the
  banner or the toast would have to fork the package, or drop `./host` and
  rebuild its rules.

The maintainer decided on 2026-12-22: "Own release package (GitHub and npm),
ideally with a configurable hook into the host renderer."

## Decision

We will keep the findings layer as a package of its own. We will publish it to
two registries. We will let a host change the presentation through a hook.

### 1. Package boundary

- The library is the package
  `@forschungsgruppe-digital-health/bpm-plus-diagnostics`. It has its own
  repository, its own version and its own release.
- It is not a module of `bpmn-extension-medical-terminology` or of another
  FGDH extension.
- This deviates from the terminology ADR-0005 on purpose. That ADR rejected a
  separate package for now. The maintainer decided for the package before all
  three conditions hold.
- An FGDH extension uses the library as an optional peer. The library imports
  no code of an extension. An extension keeps working without the library.

### 2. Registries

- The package is published to GitHub Packages and to npmjs.com.
- Both registries get the same name, the same version and the same files.
- Only the release workflow publishes. Release Please owns the version. See
  [ADR-0001](0001-versioning-and-release-please.md).
- This extends section 2 of ADR-0004, which named GitHub Packages alone.

### 3. Hook into the host renderers

- A consumer changes the presentation through an option, not through a fork.
- `createBanner` and `createImportToast` take the option `render`. It is the
  same option in both.
- The hook handles one notice. It can adjust the default notice, replace it or
  suppress it.
- The hook receives the finding or the import summary, the severity, a factory
  for the default notice, `translate` and `close`.
- Without a hook the output is unchanged.
- The live region and its role stay with the renderer. A hook cannot remove
  them.
- A hook that fails does not break the editor. The renderer shows the default
  notice and writes the error to `console.error`.
- The hook is public API. [host-renderers.md](../host-renderers.md) describes
  it and lists what a replacement must keep.

## Consequences

- The FGDH extensions and their hosts share one layer and one release. No
  extension carries a copy.
- The contract is not yet proven inside a consumer. The integration matrix and
  the migration guide carry that proof. Until release 1.0.0 a breaking change
  of the contract is still possible through an ADR.
- The terminology ADR-0005 is superseded in substance. It still has the status
  `proposed` in its repository. Closing it there is a change in another
  repository and is not part of this ADR.
- Two registries mean two publish steps. One can fail while the other
  succeeds. The release workflow must be able to repeat the second step alone.
- The step for npmjs.com came with issue #47. `package.json` names no registry.
  The publish jobs of the release workflow name them. See
  [publishing.md](../publishing.md).
- The package on npmjs.com is public. Everything in the tarball is public. The
  scope `@forschungsgruppe-digital-health` must belong to the research group
  there. The name check against both registries runs before the first release.
- The hook makes the structure of the default notice public. The classes that
  host-renderers.md lists are stable. A change of one of them is a breaking
  change.
- A replacement moves accessibility duties to the host. The library can test
  its own notice only.
- `console.error` is the first output of the library outside the DOM. The
  library has no error channel of its own. A later ADR can add one.

## Alternatives considered

- **An internal module of the terminology extension (the terminology ADR-0005
  as written).** Rejected by the maintainer. Three FGDH extensions need the
  same layer. A copy per extension would bring back the overwrite problem
  between them.
- **A package of its own, but only after the three conditions hold.**
  Rejected. The consumers migrate now. A later move would change their
  imports a second time.
- **GitHub Packages alone (ADR-0004 as proposed).** Rejected. Every installer
  needs a token there.
- **npmjs.com alone.** Rejected. The other FGDH packages live on GitHub
  Packages. A host that maps the scope to GitHub Packages keeps working.
- **No hook. A host with other wishes renders from the events itself.** This
  stays possible. It is rejected as the only way. Such a host must rebuild the
  rules of the banner: one notice, de-duplication, the order and the roles.
- **One option per part, for example for the icon, the texts and the buttons.**
  Rejected. The list grows with every wish. One function covers them all.
- **Let the hook return the whole live region.** Rejected. A host could then
  drop the role or insert the region too late. Screen readers would miss the
  notice.
- **Rethrow the error of a hook.** Rejected. The banner renders inside a store
  listener and the toast inside an import listener. An error there breaks the
  producer or the import.
