# 2. Architecture constraints

## 2.1 Technical constraints

| Constraint | Background |
|---|---|
| ES modules without a build step | The package ships its source. Consumers bundle it themselves. |
| No runtime dependencies | All bpmn.io packages are peer dependencies. A new runtime dependency needs the maintainer's approval. |
| Only `diagram-js` is a required peer | Every other peer is optional through `peerDependenciesMeta` (K4). |
| Every subpath export is importable on its own | An import must not fail when an optional peer is missing (K9). Importing has no side effects, except CSS imports. |
| Node 22.12 or newer in a host | `engines` of `package.json` allows it. The source uses no Node API. |
| Node 24 or Node 22 for development and tooling | `devEngines` of `package.json` lists both. The CI runs `npm run verify` on both. Every other job of the CI runs on Node 24. |
| No global side effects and no monkey-patching | The only exception is the interception of panel events in the mode `owner` (K7, ADR-0003). |
| CSS classes carry the prefix `bpd-` | No global selectors. Colours use `--bio-*` tokens with fallbacks (K8). One stylesheet names classes of the properties panel ([ADR-0009](../adr/0009-stylesheet-for-the-properties-panel.md)). |
| All user-facing texts go through `translate` | English is the default language. |
| New upstream APIs are feature-detected at runtime | The library never assumes `propertiesPanel.setDiagnostics` or `propertiesPanel.getEntryId`. |
| Publication through GitHub Packages and npmjs.com | Only the release workflow publishes. |

## 2.2 Compatibility baseline

The maintainer requires support for bpmn.io versions that are one year old,
where possible. The baseline is the newest version of each peer that was
published on or before 2025-12-21.

| Peer | Baseline | Note |
|---|---|---|
| diagram-js | 15.4.0 | required peer |
| bpmn-js | 18.9.1 | |
| dmn-js | 17.5.0 | |
| @bpmn-io/properties-panel | 3.35.1 | `propertiesPanel.setDiagnostics` arrived in 3.56.0 |
| bpmn-js-properties-panel | 5.45.0 | `getEntryId` arrived in 5.63.0 |
| dmn-js-properties-panel | 3.9.0 | |
| bpmn-js-bpmnlint | 0.23.0 | |
| bpmnlint | 11.7.2 | |

- The baseline is tested. CI runs the unit and the browser tests against it.
- The test matrix of issue #4 holds the baseline as its `lowest` set and the
  current versions as its `latest` set (K5).
- A peer range in `package.json` starts at the baseline only when the tests
  prove it.
- If a baseline version cannot be supported, the lower bound moves to the first
  working version. `docs/upstream-verification.md` records the reason.

## 2.3 Organisational constraints

| Constraint | Background |
|---|---|
| English for code, comments, documentation, issues and pull requests | The library addresses the bpmn.io community. |
| Conventional Commits and Release Please | See [ADR-0001](../adr/0001-versioning-and-release-please.md). |
| Work is organised through GitHub issues | One branch and one pull request per issue. Nobody merges without the maintainer. |
| `npm run verify` is the quality gate | It must pass before a commit or pull request is proposed. |
| Architecture changes need an ADR | Extensions of the finding contract need an ADR as well (ADR-0002). |
| Upstream facts are verified in the package source | Nobody relies on memory or on documentation alone. |

## 2.4 Conventions

| Convention | Source |
|---|---|
| Names of services, events, overlay types, CSS classes, editor actions and the config key | [ADR-0004](../adr/0004-name-scope-and-naming-conventions.md) |
| Guidelines L1 to L11 for messages | [Presentation and embedding](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/concepts/validation-ui/presentation-and-extension.md) |
| Compatibility rules K1 to K9 | [`../concepts.md`](../concepts.md), section 6 |
| Documentation style | Short, standalone sentences. No semicolons between clauses. |
