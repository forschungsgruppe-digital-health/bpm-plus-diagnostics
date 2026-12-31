# Maintainer decisions

This page lists what the maintainers decided on 2026-12-22 and since. Each row
names the place that describes the result. That place is the source of truth.

The page was the list of questions that the first issues raised. Every question
had a default, and the code follows it. A default that nobody questioned is
described in the guide of its building block. What still needs an answer before
`0.1.0` is not an entry here. It is in
[issue 186](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/issues/186).
The roadmap is
[issue 22](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/issues/22).

The maintainers also accepted the ADRs on 2026-12-22. See
[arc42 section 9](arc42/09_architecture_decisions.md).

## Maintainer decisions of 2026-12-22

| Topic | Decision | Described in |
|---|---|---|
| Language | English is the default language. The German translation stays a copyable example outside the package. | [i18n.md](i18n.md) |
| GitHub Pages | Enabled. `pages.yml` deploys the demo on a push to `main` and on demand. | [demo.md](demo.md#hosted-demo) |
| Screenshots | No screenshots in the repository. The guides link the hosted demo. Tests write to a git-ignored folder. CI uploads artifacts. | [testing.md](testing.md#screenshots) |
| Fonts | No extra fonts and no request to a font host. The mockup and the demo use the default font stack of bpmn-js. | [demo.md](demo.md#fonts) |
| Release check | The manual script stays. The release workflow runs it before it publishes. `npm run verify` runs it behind the switch in `tools/release-gate.json`, which is on. | [releasing.md](releasing.md) |
| Copyright holder | 2026 Technische Universität Dresden, Forschungsgruppe Digital Health. | [LICENSE](../LICENSE) |
| Registry | GitHub Packages and npmjs.com. | [publishing.md](publishing.md) |
| Way to npmjs.com | Trusted publishing and staged publishing. A job of its own signs in with OIDC and only stages the version. A maintainer approves it with 2FA. No npm token is stored. | [publishing.md](publishing.md) |
| First version | `0.1.0`. | [releasing.md](releasing.md#versions) |
| Release candidates and SemVer | Every version follows SemVer 2.0.0. A candidate `X.Y.Z-rc.N` goes through the normal release workflow with the tag `rc`. | [releasing.md](releasing.md#release-candidates) |
| Histories of `main` and `dev` | `dev` was set up again on top of `main`. | [releasing.md](releasing.md#bringing-dev-into-main) |
| Lock file | `package-lock.json` is committed. CI uses `npm ci`. The job for the `lowest` set still installs its pinned versions. | [CONTRIBUTING.md](../CONTRIBUTING.md#lockfile) |
| Peer ranges | They stay open at the top. | [upstream-verification.md](upstream-verification.md#6-lowest-supported-peer-versions) |
| Matrix case c | The test double stays in CI. The suite against the real extension is opt-in. | [testing.md](testing.md#case-c-test-double-and-real-extension) |
| Visible behaviour | The defaults are accepted. | [displays.md](displays.md) and the guide of each display |
| API shape | The defaults are accepted. | [finding-contract.md](finding-contract.md), [diagnostics-service.md](diagnostics-service.md) |
| Interplay with foreign findings | The option `precedence` of the panel adapter. By default the library adopts foreign results, for example lint results. | [properties-panel-adapter.md](properties-panel-adapter.md#precedence-between-own-findings-and-foreign-messages) |
| Subpath of the DMN coordinator | It lives in `./dmn`. `./dmnlint` holds the lint source only. | [ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md) |
| Lint sources | BPMN lint next to DMN lint. CMMN lint if a linter exists. None was found. | [upstream-verification.md](upstream-verification.md#10-cmmn-linters) |
| Default displays | The markers, the properties panel and the findings list are on. The banner, the toast and the counter are switches that a host turns on. | [displays.md](displays.md#the-six-switches) |
| Action in the findings list | The list shows the action of a finding with the scope `application`. The marker list and the rows of other findings show none. | [findings-list.md](findings-list.md#action-of-an-application-finding) |
| Severity icons | Every severity has an icon of its own, in every display and in the properties panel. The panel gets a stylesheet with a subpath export. | [ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md) |
| Box around a panel message | A message in the properties panel stands in a box in the colour of its severity. The stylesheet of the icons draws it. | [ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md) |
| Order of the findings list | An application finding comes first among the findings of its severity. There is no option. | [findings-list.md](findings-list.md#order-of-the-rows) |
| Architecture next to the terminology extension | The library stays a release package of its own. The host renderers take the option `render` as a hook. | [ADR-0008](adr/0008-own-package-and-host-render-hook.md) |

A change of one of these decisions needs an issue. A change of the contract, of
a name or of the panel ownership also needs an ADR.
