# Open questions for the maintainers

This page is the decision list of the milestones M0 to M6. The issues #1 to #21
were implemented as stacked pull requests (#23 to #44). Each implementation
took the most conservative option where the specification left a choice. This
page collects those choices. Questions that several reports raised appear once.
The issues #45 to #48 of the milestone M6 applied the maintainer decisions.
Issue #49 inspected the structure of `src`. Issue #57 moved the DMN coordinator.
Issue #62 made the findings list collapsible. Issue #63 added the display
switches. Issue #64 added the action of application findings to the list. Issue
#65 added the own text of a mirrored hint. Issue #66 added the recommended set of
displays. Issue #72 made that set the default of the library. Issue #73 added one icon
per severity, also in the properties panel. Issue #85 added the box around a message in
the properties panel. The first test of a release candidate in a real host led to the
issues #83, #84, #91 and #92. Their own questions are at the end of the page. Issue #76 applied
the decision of question 72-2 and raised no question. Issue #80 applied the decisions of
the questions 47-2 and 47-3 and raised no question. Issue #86 added the release
candidates and raised no question. Issue #91 raised none either.

How to read an entry:

- **Options** lists the answers that were considered.
- **Default taken** is what the implementation of the issue did.
- **Status** says whether the maintainers decided the question, and when.
  [Maintainer decisions of 2026-12-22](#maintainer-decisions-of-2026-12-22)
  explains the values.
- A decision that differs from the default needs a follow-up issue. A decision
  that changes the contract, a name or the panel ownership also needs an ADR.

These ADRs are part of the list. The maintainer accepted them on 2026-12-22. See
[arc42 section 9](arc42/09_architecture_decisions.md).

- [ADR-0002](adr/0002-finding-contract.md): finding contract and aggregator
  service
- [ADR-0003](adr/0003-panel-ownership-and-compatibility-modes.md): panel
  ownership and compatibility modes
- [ADR-0004](adr/0004-name-scope-and-naming-conventions.md): name, scope and
  naming conventions
- [ADR-0005](adr/0005-lint-report-on-findings.md): lint findings carry their
  lint report
- [ADR-0006](adr/0006-theme-tokens-through-fallbacks.md): theme tokens through
  fallbacks
- [ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md): DMN coordinator on
  manager level

Issue #46 added
[ADR-0008](adr/0008-own-package-and-host-render-hook.md). It records the
package boundary, the two registries and the hook into the host renderers.
Issue #73 added [ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md). It
records the stylesheet for the properties panel. Issue #85 added the box to it.

## Maintainer decisions of 2026-12-22

The maintainers went through this page on 2026-12-22. Issue #47 recorded the
result here and applied the decisions that concern the repository, the release
and the documentation. Nothing was merged, tagged or published for it.

### Decisions

| Topic | Decision | Questions | Applied by |
|---|---|---|---|
| Language | English is the default language. The German translation stays a copyable example. | 16-1 | already the case |
| GitHub Pages | Enabled. `pages.yml` deploys the demo on a push to `main` and on demand. | 1-2 | issue #47 |
| Screenshots | No screenshots in the repository. The guides link the hosted demo. Tests write to a git-ignored folder. CI uploads artifacts. | 11-8, 16-8, 17-9 | issue #47 |
| Fonts | No extra fonts. The mockup and the demo use the default font stack of bpmn-js. No request to a font host. | 1-4 | issue #47 |
| Release check | All three options. The manual script stays. The release workflow runs it before it publishes. `npm run verify` runs it behind a switch. | 21-4 | issue #47 |
| Copyright holder | 2026 Technische Universität Dresden, Forschungsgruppe Digital Health. This is the line of `bpmn-extension-medical-terminology`. | 1-1 | a later commit of 2026-12-22 |
| Registry | GitHub Packages and npmjs.com. | 1-3 | issue #47 |
| Way to npmjs.com | Trusted publishing and staged publishing. A job of its own signs in with OIDC and only stages the version. A maintainer approves it with 2FA. No npm token is stored. | 47-2, 47-3 | issue #80. The maintainer sets up npmjs.com. |
| First version | `0.1.0`, through the commit footer `Release-As: 0.1.0`. | 21-1 | issue #47 |
| Release candidates and SemVer | Every version follows SemVer 2.0.0. A candidate `X.Y.Z-rc.N` goes through the normal release workflow with the tag `rc`. The first one is `0.1.0-rc.2`, through the commit footer `Release-As: 0.1.0-rc.2`. `0.1.0` follows it. | none | issue #86 |
| Histories of `main` and `dev` | `dev` is set up again on top of `main`. | 21-2, 47-12 | done on 2026-12-22 with the approval of the maintainer. |
| Lock file | `package-lock.json` is committed. CI uses `npm ci`. The job for the `lowest` set still installs its pinned versions. | I-4 | issue #47 |
| Peer ranges | They stay open at the top. | I-2, 21-3 | already the case |
| Matrix case c | The test double stays in CI. | 18-1 | already the case |
| Visible behaviour | The defaults are accepted. | see the groups below | already the case |
| API shape | The defaults are accepted. | see the groups below | already the case |
| Interplay with foreign findings | A configurable precedence rule in the API. By default the library adopts foreign results, for example lint results. | 7-1, 17-7, 18-3 and the group below | issue #45 |
| Subpath of the DMN coordinator | It moves to `./dmn`. `./dmnlint` holds the lint source only. | 17-1 | issue #57 |
| Lint sources | BPMN lint next to DMN lint. CMMN lint if a linter exists. | none | `./bpmnlint` exists since issue #8. Issue #57 found no CMMN linter. |
| Default displays | The markers, the properties panel and the findings list are on. The banner, the toast and the counter are switches that a host turns on. This holds in the library itself. The list of the recommended set starts expanded. | none | issue #72 |
| Severity icons | Every severity has an icon of its own: circle with a cross, triangle with `!`, circle with `i`. This holds in every display and in the properties panel. The panel gets a stylesheet with a new subpath export. | none | issue #73 |
| Box around a panel message | A message in the properties panel stands in a box in the colour of its severity. The edge at the start is thicker. The text is dark for the contrast. The stylesheet of the icons draws it. | none | issue #85 |
| Order of the findings list | An application finding comes first among the findings of its severity. There is no option. | 72-2 | issue #76 |
| Architecture next to the terminology extension | The library stays a release package of its own. The host renderers take a configurable hook, the option `render`. | 2-1, 2-5, 10-1 | issue #46 |

The maintainers look at the visible behaviour and the API shape again in the
local demo of issue #48. A change after that needs a follow-up issue. The demo
runs with `docker compose up --build` in the repository root. It then answers
at `http://localhost:8080/`. See [demo.md](demo.md#run-it-in-docker).

### Outcome of the issues #45, #46 and #47

The three issues applied the decisions. Issue #48 merged their branches and
recorded here what each of them settled. The status line of a question that
is named below says the same.

| Issue | Question | Outcome |
|---|---|---|
| #45 | 7-1 Tie between an own and a foreign finding at one entry | Replaced by the option `precedence`. The default is `foreign-first`. The value `most-severe` keeps the old rule. |
| #45 | 17-7 Results of the editor plugin dmn-js-dmnlint | Option 2. The dmnlint source adopts them through the modes `auto` and `adopt`. |
| #45 | 18-3 Foreign panel messages as markers and list rows | Option 1 is confirmed. A foreign message stays a finding of the source `external` with every precedence. |
| #45 | 11-3 Sources that are skipped next to an active lint plugin | Option 1 is confirmed. The detection now also reads `drdLinting` of dmn-js-dmnlint. |
| #45 | 2-2, 7-2, 7-3, 7-4, 7-5, 8-5, 11-4, 18-5 | Assigned to the issue and not changed by it. The default stays in effect. |
| #45 | 15-1 to 15-5, 18-1, 18-4 | Not touched. Each keeps the status of its entry. |
| #46 | 2-1 Acceptance of the ADRs | ADR-0002 to ADR-0007 are accepted with the date 2026-12-22. ADR-0004 was accepted with one change, the second registry. ADR-0008 records that change. |
| #46 | 1-3 Registry of the publish job | ADR-0008 records the decision for both registries, GitHub Packages and npmjs.com. The change of the workflow was left to issue #47. |
| #46 | 2-5 The proposed ADR-0005 in `bpmn-extension-medical-terminology` | ADR-0008 records that it is superseded in substance and that the library stays a package of its own. The other repository was not changed. Option 2 stays. |
| #46 | 11-9 Which decisions need an ADR | The part about the host renderers is covered. ADR-0008 and section 8 of ADR-0002 describe the host renderers and their render hook. The other two parts are untouched. |
| #46 | The decision "own release package with a configurable hook into the host renderer" | Implemented as the option `render` of `createBanner` and of `createImportToast`. |
| #47 | I-2, 21-3 | The peer ranges stay open at the top. Option 1. |
| #47 | I-4 | `package-lock.json` is committed and CI uses `npm ci`. Option 2. |
| #47 | 1-1 | Issue #47 left the holder in `LICENSE` open. The maintainer named it later on the same day. |
| #47 | 1-2 | GitHub Pages is enabled. `pages.yml` deploys on a push to `main` and on demand. Option 2. |
| #47 | 1-3 | The workflow publishes to GitHub Packages and to npmjs.com. The npm step needed the secret `NPM_TOKEN`. Issue #80 replaced it. |
| #47 | 1-4 | No external font. The mockup and the demo use the default font stack of bpmn-js. Option 2. |
| #47 | 11-8, 16-8, 17-9 | No screenshots in the repository. The guides link the hosted demo and CI uploads artifacts. |
| #47 | 16-1 | English is the default language. The German translation stays a copyable example. Option 1. |
| #47 | 18-1 | The test double of the medical terminology extension stays in CI. Option 1. |
| #47 | 21-1 | The first version is 0.1.0, through the commit footer `Release-As: 0.1.0`. Option 2. |
| #47 | 21-2, 47-12 | `dev` was set up again on top of `main`. The stack was grafted and force-pushed. The maintainer approved the push. |
| #47 | 21-4 | All three options of the release check are available: the manual script, the publish jobs and `npm run verify` behind a switch. |
| #47 | 7-1, 17-7, 18-3 | The precedence between own and foreign findings becomes a configurable option of the API. Its default adopts foreign results. Issue #47 recorded it. Issue #45 implemented it. |
| #47 | The groups of the visible behaviour and of the API shape | The 31 entries of the visible behaviour and the 37 entries of the API shape are marked as accepted with their defaults. Issue #57 took 17-1 out of the API shape. |
| #57 | 17-1 Subpath of the DMN coordinator | Option 2. The coordinator lives in `./dmn`. `./dmnlint` has no alias for it. |
| #64 | 11-5 Actions outside the panel | The default stays with one exception. The findings list shows the action of a finding with the scope `application`. |
| #72 | The decision "Default displays" | Implemented in `readDisplays` and in every module that reads a switch. The recommended file equals the defaults. |
| #73 | 11-1 Stylesheet exports | Option 1 stays. The maintainer approved a fourth export of the same kind, `./properties-panel/properties-panel.css`. |
| #73 | The decision "Severity icons" | Implemented in `src/shared/severity-icon.js` for the displays and in the new stylesheet for the panel. The cross replaces the `!` of the sketch for an error. |
| #76 | 72-2 An application finding below the visible rows | Option 2. `sortFindings` of `./findings-list` puts it first among the findings of its severity. |
| #80 | 47-2 One job or two for the two registries | Option 2. The jobs are `publish-github-packages` and `stage-npmjs`. A failed one can run again alone. |
| #80 | 47-3 Token or trusted publishing for npmjs.com | Option 2, together with staged publishing. No file uses the secret `NPM_TOKEN` any more. It is replaced. |
| #86 | The decision "Release candidates and SemVer" | Implemented in the release check, in `tools/dist-tag.mjs` and in both publish jobs. The Git tag has no package name, for example `v0.1.0-rc.2`. |
| #85 | The decision "Box around a panel message" | Implemented in the stylesheet of issue #73, `./properties-panel/properties-panel.css`. It adds no export and no option. |

The four issues and the issues #49, #57, #62 to #66, #72, #73, #83 to #85 and #92 raised
questions of their own. They are entries of this page with the status `open`. Six of
them are closed already: 46-11, 47-2, 47-3, 47-9, 47-12 and 72-2.

- [Issue #45](#issue-45-precedence-and-adopted-lint-results): 45-1 to 45-10
- [Issue #46](#issue-46-render-hook-and-accepted-adrs): 46-1 to 46-11
- [Issue #47](#issue-47-maintainer-decisions): 47-1 to 47-12
- [Issue #48](#issue-48-docker-demo-and-option-controls): 48-1 to 48-11
- [Issue #49](#issue-49-solid-review): 49-1 to 49-4
- [Issue #57](#issue-57-subpath-dmn): 57-1 and 57-2
- [Issue #62](#issue-62-collapsible-findings-list): 62-1 to 62-3
- [Issue #63](#issue-63-display-switches): 63-1 to 63-4
- [Issue #64](#issue-64-action-in-the-findings-list): 64-1 to 64-3
- [Issue #65](#issue-65-own-text-of-a-mirrored-hint): 65-1 and 65-2
- [Issue #66](#issue-66-recommended-set-of-displays): 66-1 and 66-2
- [Issue #72](#issue-72-default-displays): 72-1 to 72-3
- [Issue #73](#issue-73-severity-icons): 73-1 to 73-3
- [Issue #83](#issue-83-corner-of-the-markers): 83-1
- [Issue #84](#issue-84-one-row-for-a-repeated-message): 84-1
- [Issue #85](#issue-85-box-around-a-panel-message): 85-1
- [Issue #92](#issue-92-open-marker-list-in-front): 92-1 and 92-2

### Status values

Every entry of this page ends with a status line.

| Status | Meaning |
|---|---|
| `decided on <date>` | The maintainers decided this question by itself. The line names the option. |
| `accepted on <date>` | The default was accepted with its group. The line names the group. |
| `assigned on <date>` | The decision of the group is implemented in another issue. The line names the issue. That issue may change the default. |
| `settled earlier` | An issue of the stack closed the question itself. No decision of the maintainers was needed. The line says how. |
| `open` | No decision covers the question. The default stays in effect. |

The decisions named five groups. The entries carry no group of their own. Issue
#47 assigned each entry to a group. A wrong assignment is a mistake of that
pass, not a decision.

The entries 45-1 to 92-2 came after the decisions. They belong to no group.
They are `open` until the maintainers go through them. There are six
exceptions. The stack closed 46-11 and 47-9 itself. The maintainer decided
47-2, 47-3, 47-12 and 72-2.

| Status | Count | Questions |
|---|---|---|
| decided | 23 | I-2, I-4, 1-1, 1-2, 1-3, 1-4, 7-1, 11-8, 16-1, 16-8, 17-1, 17-7, 17-9, 18-1, 18-3, 21-1, 21-2, 21-3, 21-4, 47-2, 47-3, 47-12, 72-2 |
| accepted, visible behaviour | 31 | 8-4, 9-1, 9-2, 9-3, 10-2, 10-3, 11-2, 11-5, 11-6, 11-7, 11-11, 12-2, 12-3, 12-4, 12-6, 13-3, 14-1, 14-2, 14-3, 14-4, 14-5, 15-1, 15-2, 15-3, 15-5, 16-4, 16-6, 16-7, 17-4, 17-6, 20-1 |
| accepted, API shape | 36 | I-3, 2-3, 2-4, 3-1, 5-1, 5-2, 5-3, 6-1, 6-2, 6-3, 6-4, 6-5, 6-6, 7-7, 8-1, 8-2, 8-3, 8-6, 9-4, 9-5, 9-6, 11-1, 12-1, 12-5, 14-6, 15-4, 16-2, 16-3, 16-5, 17-2, 17-3, 17-5, 17-8, 18-6, 20-2, 20-3 |
| accepted, architecture | 1 | 10-1 |
| assigned to issue #45 | 9 | 2-2, 7-2, 7-3, 7-4, 7-5, 8-5, 11-3, 11-4, 18-5 |
| assigned to issue #46 | 2 | 2-1, 2-5 |
| settled earlier | 6 | 7-6, 13-1, 13-2, 14-7, 46-11, 47-9 |
| open | 84 | I-1, 1-5, 3-2, 3-3, 3-4, 4-1, 4-2, 4-3, 4-4, 11-9, 11-10, 18-2, 18-4, 20-4, 21-5, 45-1, 45-2, 45-3, 45-4, 45-5, 45-6, 45-7, 45-8, 45-9, 45-10, 46-1, 46-2, 46-3, 46-4, 46-5, 46-6, 46-7, 46-8, 46-9, 46-10, 47-1, 47-4, 47-5, 47-6, 47-7, 47-8, 47-10, 47-11, 48-1, 48-2, 48-3, 48-4, 48-5, 48-6, 48-7, 48-8, 48-9, 48-10, 48-11, 49-1, 49-2, 49-3, 49-4, 57-1, 57-2, 62-1, 62-2, 62-3, 63-1, 63-2, 63-3, 63-4, 64-1, 64-2, 64-3, 65-1, 65-2, 66-1, 66-2, 72-1, 72-3, 73-1, 73-2, 73-3, 83-1, 84-1, 85-1, 92-1, 92-2 |

The page has 192 entries.

## Integration (M0 to M3 stack)

### I-1 Number of the ADR for the lint report

The ADRs of issue #2 use the name ADR-0005 for the proposed ADR of
`bpmn-extension-medical-terminology`. Issue #8 added ADR-0005 of this
repository.

- Options:
  1. Keep the number 0005. Name the repository whenever the foreign ADR is
     meant.
  2. Renumber the local ADR, for example to 0006, and leave 0005 unused.
- Default taken: option 1. 0005 is the next free number. No two files share a
  number. Every reference to the foreign ADR now names its repository.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect.

### I-2 Upper bound for `bpmn-js-properties-panel`

The 6.0.x line is deprecated upstream. An open range admits it.
[upstream-verification.md](upstream-verification.md) proposes `>=5.45.0 <6`.

- Options:
  1. Keep the open range `>=5.45.0`.
  2. Use `>=5.45.0 <6` and adapt `test/unit/peer-matrix.test.js`, which expects
     `>=<lowest>`.
- Default taken: option 1. `package.json` follows the tested matrix exactly.
- Status: decided on 2026-12-22: option 1. The peer ranges stay open at the
  top.

### I-3 Upstream event names

`propertiesPanel.setErrors`, `propertiesPanel.setDiagnostics` and
`propertiesPanel.showEntry` belong to `@bpmn-io/properties-panel`. The modules
that fire them hold them as constants.

- Options:
  1. Keep them in `./properties-panel` and `./findings-list`.
  2. Move them into `src/core/names.js` next to the names of this library.
- Default taken: option 1. `src/core/names.js` holds only names that this
  library owns.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### I-4 Lock file

`package-lock.json` was git-ignored. `npm ci` could not run. The `verify` job
resolved caret ranges at install time. Only the two `browser` jobs pinned exact
versions.

- Options:
  1. Keep it ignored, as in the template.
  2. Commit the lock file and switch CI to `npm ci`.
- Default taken: option 1.
- Status: decided on 2026-12-22: option 2. `package-lock.json` is committed.
  Every workflow installs with `npm ci`. Issue #47 did this.

## Issue #1: convert the template

### 1-1 Copyright holder in `LICENSE`

`LICENSE` held the template placeholder `<year> <your name>` at the time of
issue #1. The file ships in the package.

- Options:
  1. `2026 Technische Universität Dresden, Forschungsgruppe Digital Health`, as
     in `bpmn-extension-medical-terminology`.
  2. Another holder.
  3. Keep the placeholder for now.
- Default taken: option 3.
- Status: decided on 2026-12-22: option 1. The maintainer first kept the holder
  open and named it later on the same day. The switch of the release gate is on
  since then. See [releasing.md](releasing.md#versions).

### 1-2 GitHub Pages workflow

Pages was not enabled for the repository at the time of issue #1.

- Options:
  1. Keep the deploy on demand only (`workflow_dispatch`).
  2. Enable Pages and restore the push trigger for `main`.
  3. Remove `pages.yml`.
- Default taken: option 1.
- Status: decided on 2026-12-22: option 2. Pages is enabled. `pages.yml`
  deploys the demo on a push to `main` and on demand. Issue #47 did this.

### 1-3 Registry of the publish job

- Options:
  1. GitHub Packages with `GITHUB_TOKEN`, matching `publishConfig.registry`.
  2. npmjs.org with `NPM_TOKEN` and provenance, as in the template.
- Default taken: option 1. `--provenance` was dropped. The job cannot be
  exercised before the first release.
- Status: decided on 2026-12-22: both registries. The workflow publishes to
  GitHub Packages as before. The version also goes to npmjs.com, with `--access
  public` and a provenance statement. Issue #47 did this with the secret
  `NPM_TOKEN`. Issue #80 replaced the secret, see the questions 47-2 and 47-3.
  The organisation of the scope exists on npmjs.com. ADR-0008 of issue #46
  records the decision.

### 1-4 External font in the editor mockup

`docs/mockups/editor-mockup.html` was a verbatim copy. It loaded the font IBM
Plex Sans from a font host.

- Options:
  1. Keep the copy verbatim.
  2. Remove the external font link.
- Default taken: option 1.
- Status: decided on 2026-12-22: option 2. No font is loaded. The mockup and
  the demo use `Arial, sans-serif`, the default font stack of bpmn-js. Issue
  #47 did this. See [demo.md](demo.md#fonts).

### 1-5 Strictness of two guards

- `tools/check-package-conventions.mjs` treats any truthy
  `peerDependenciesMeta.<peer>.optional` as optional, for example the text
  `"false"`.
- `test/repository.test.mjs` forbids the texts `xsd` and `extension/` in
  `AGENTS.md`, `README.md`, `CONTRIBUTING.md` and `docs/concepts.md`. A later
  link into a path of an extension repository may trip it.
- Options:
  1. Keep both as they are.
  2. Require the boolean `true` and narrow the docs guard to template names.
- Default taken: option 1.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect.

## Issue #2: arc42 and ADRs

### 2-1 Acceptance of the ADRs

ADR-0002 (contract), ADR-0003 (panel ownership), ADR-0004 (names) and ADR-0005
(lint report) are proposed.

- Options:
  1. Accept them as written.
  2. Accept them with the changes that follow from this page.
- Default taken: none. The status stays `proposed`.
- Status: assigned on 2026-12-22 to issue #46. Issue #46 accepted ADR-0002 to
  ADR-0007 with the date 2026-12-22. ADR-0004 was accepted with one change,
  the second registry. ADR-0008 records that change.

### 2-2 Stop or observe foreign panel events in the mode `owner`

The adapter stops a foreign `setErrors` or `setDiagnostics` event and sends the
merged map. A foreign listener with a lower priority does not see the foreign
event. The hook `usePropertiesPanelErrors` of
`bpmn-extension-medical-terminology` is such a listener.

- Options:
  1. Keep stop-and-resend and prove it in issue #18.
  2. Switch to observe-and-resend. The foreign event passes and the merged map
     follows.
  3. Make it configurable.
- Default taken: option 1. ADR-0003 names option 2 as the fallback. Issue #18
  proved option 1 with the real extension on both peer sets. The hook keeps
  working next to the adapter. See question 18-1.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 did not
  change it. The default stays in effect.

### 2-3 Is a finding key unique per source or across sources?

Also raised in issue #5.

- Options:
  1. `key` alone everywhere. Equal keys collapse across sources. The most
     severe finding wins, then the latest `checkedAt`.
  2. The pair of `source` and `key` inside the service. `key` alone only for
     `application` findings in host channels.
- Default taken: option 1. `dedupeFindings` has the option `keyOf` for
  option 2. Producers that want no merge put their source name into the key.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 2-4 Name of the editor action

- Options:
  1. `toggleBpmPlusDiagnosticsMarkers`.
  2. `toggleBpmPlusDiagnostics`, as the collision scan recommends.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 2-5 The proposed ADR-0005 in `bpmn-extension-medical-terminology`

It is superseded by ADR-0002 of this repository but still proposed there.

- Options:
  1. The maintainers mark it as superseded in that repository.
  2. Leave it as it is.
- Default taken: nothing was changed in another repository.
- Status: assigned on 2026-12-22 to issue #46 (architecture). The library stays
  a package of its own. ADR-0008 of issue #46 records that, and that the
  foreign ADR is superseded in substance. Nothing changed in the other
  repository. Option 2 stays.

## Issue #3: upstream verification

### 3-1 Lower bound of `dmnlint`

Also raised in issue #4. The one-year baseline has no usable version. 0.2.0 is
from 2020 and predates `@bpmn-io/lint-core`. 1.0.0 has another report contract.

- Options:
  1. Accept `>=2.0.0`.
  2. Inspect and test 1.0.0 in issue #17 and lower the floor if it works.
  3. `>=0.2.0`, the strict one-year rule.
- Default taken: option 3, since issue #17. The report shape of 0.2.0 and
  1.0.0 fits the dmnlint source. The `lowest` set tests 0.2.0. See question
  17-3.
- Status: accepted on 2026-12-22 (API shape). The range `>=0.2.0` stays.

### 3-2 Check of the package name against the registries

- Options:
  1. The maintainer runs or approves the query against npm and GitHub
     Packages.
  2. No query. The scoped name under the organisation is sufficient.
- Default taken: not queried, so that the project name is not sent to an
  outside service. `collision-scan.md` lists this as a limit.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect. The registry decision makes it due for npmjs.com. The organisation of
  the scope exists there and already holds another package. Nobody outside of it
  can take a name in the scope. See
  [publishing.md](publishing.md).

### 3-3 Guard tests for the research documents

- Options:
  1. No test for research documents beyond the peer table.
  2. A test that every claim row has one of the three statuses.
- Default taken: option 1. `test/docs.test.mjs` guards the table of peer ranges
  and the `ids` note only.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect.

### 3-4 Unmerged branches of `bpmn-extension-fhir-mapping`

Section 9.1.1 of the report describes feature branches that were not merged at
the time of the check. This is a follow-up, not a choice. The section must be
checked again when they merge. Two independent `propertiesPanel.setErrors`
senders then run side by side. Matrix case c in issue #18 should gain a variant
with two senders. Issue #18 added none, because the branches are not merged.
See question 18-4.

- Status: open. It is a follow-up, not a choice.

## Issue #4: test infrastructure

### 4-1 Definition of the `latest` set

- Options:
  1. Pinned exact versions in `test/matrix.json`, updated by hand or by a bot.
  2. The npm dist-tag `latest`. This finds upstream breakage earlier. CI
     results then change without a commit.
  3. Pinned versions plus a scheduled CI job against the dist-tag.
- Default taken: option 1.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect. The committed lock file now pins the `latest` set as well.

### 4-2 Browsers

- Options:
  1. Chromium only.
  2. Add Firefox and WebKit instances to the browser job.
- Default taken: option 1.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect.

### 4-3 The `ids` companion of the `lowest` set

`dmn-js-drd` 17.5.0 imports `ids` without declaring it.

- Options:
  1. Pin `ids` 1.0.5 as a companion, so that the real dmn-js 17.5.0 baseline
     runs.
  2. Raise the dmn-js lower bound to the first version whose view packages
     declare `ids`.
  3. Leave the view packages unpinned and accept that `lowest` tests the newest
     dmn-js 17.x internals.
- Default taken: option 1.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect.

### 4-4 Editor bootstrap tests under machine load

The jsdom tests that start an editor hit their 5 s timeout when the machine is
heavily loaded. They pass in CI and on a quiet machine.

- Options:
  1. Leave the timeout.
  2. Raise `testTimeout` for the bootstrap tests.
- Default taken: option 1.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect. The timeout was hit again on 2026-12-22 on a heavily loaded machine.

## Issue #5: finding contract

### 5-1 Unknown lint category

- Options:
  1. `severityFromLintCategory` returns `null`.
  2. It throws a `TypeError`.
  3. It falls back to `warning`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 5-2 Frozen findings

- Options:
  1. `normalizeFinding` returns a frozen copy. This matches the read-only rule
     of ADR-0002.
  2. It returns a plain mutable copy.
- Default taken: option 1. Only the finding, its scope and its action are
  frozen. Properties outside the contract are not frozen in depth.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 5-3 The property `actions`

`normalizeFinding` rejects a property `actions`, even when its value is
`undefined`. This enforces the rule of at most one action.

- Options:
  1. Keep the strict rejection.
  2. Ignore `actions: undefined`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

## Issue #6: diagnostics service

### 6-1 Change event on `diagram.destroy`

- Options:
  1. Clear silently.
  2. Fire one last `bpmPlusDiagnostics.changed` event.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 6-2 Writes after `diagram.destroy`

The service still accepts `set()` after the diagram was destroyed. With a shared
store such a call reaches the other diagrams. The bpmnlint source behaves the
same way. See 8-6.

- Options:
  1. Leave it.
  2. A destroyed service ignores writes.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 6-3 Identity of `action.onClick`

- Options:
  1. A new function identity on an otherwise equal finding is a change.
  2. Compare actions by label only and swap the handler silently.
- Default taken: option 1. The docs tell producers to keep the handler in a
  constant.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 6-4 Order of `getAll()`

- Options:
  1. Sources by name, then report order.
  2. Severity first, then source and report order.
  3. The order in which sources first reported.
- Default taken: option 1. Displays sort by severity themselves.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 6-5 Reserved source names

- Options:
  1. `set` accepts `bpmnlint`, `dmnlint`, `import` and `external` from any
     caller.
  2. `set` rejects them for foreign callers, with an internal token for the
     sources of the library.
- Default taken: option 1. The names are exported as `SOURCES` only.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 6-6 Meaning of `added` and `removed` in the change event

- Options:
  1. Per source.
  2. The difference of the de-duplicated `getAll()` view.
  3. Both, as separate payload fields.
- Default taken: option 1. Renderers read `findings` from the payload for the
  de-duplicated state.
- Status: accepted on 2026-12-22 (API shape). The default stays.

## Issue #7: properties panel adapter

### 7-1 Tie between an own and a foreign finding at one entry

The panel renders one message per entry. Two findings of the same severity
compete.

- Options:
  1. The foreign panel message wins. Its sender then sees its own message in
     the panel. The own finding stays in the canvas and the list.
  2. Own findings win.
  3. The first in core-service order wins (sources by name).
- Default taken: option 1. The review changed it from option 3. It needs
  confirmation, because an own error is then hidden in the panel.
- Status: decided on 2026-12-22: the precedence becomes an option of the API.
  By default the library adopts the foreign result. Issue #45 implemented it
  as the option `precedence`. The default is `foreign-first`. The value
  `most-severe` keeps the old rule of this question.

### 7-2 Foreign findings after the panel shows another element

- Options:
  1. Drop the `external` findings on element change. ADR-0003 binds the
     snapshot to the shown element.
  2. Keep them per element until the sender sends again. Senders that never
     clean up then leave stale entries.
- Default taken: option 1.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 did not
  change it. The default stays in effect.

### 7-3 Late echo in the channel `diagnostics`

When an entry with the errors hook unmounts, the hook sends the error map of
the previous element back. An own error of that element then shows at the new
element as `external` until the next selection change. The channels `auto` and
`errors` are not affected.

- Options:
  1. Document the limit and keep `auto` as the default.
  2. Also treat an entry as an echo if it equals an own finding of another
     element. An identical foreign message is then dropped, which touches K2.
  3. Remove the channel `diagnostics`.
- Default taken: option 1.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 did not
  change it. The default stays in effect.

### 7-4 Echo memory

A foreign text that equals a message this library sent at the same entry is
dropped until the selection changes.

- Options:
  1. Keep the memory for the time the panel shows the element.
  2. Limit it to the last sent map and accept a stale restore.
- Default taken: option 1.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 did not
  change it. The default stays in effect.

### 7-5 Lists of diagnostics per entry

`@bpmn-io/properties-panel` 3.62.0 accepts a list of diagnostics per entry. The
adapter sends one per entry. A foreign sender that sends a list gets only its
most severe diagnostic shown.

- Options:
  1. Keep one diagnostic per entry.
  2. Follow-up issue to send lists where the panel supports them.
- Default taken: option 1.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 did not
  touch it. The default stays in effect.

### 7-6 The source `external` in a shared store

Diagrams that share a store also share the source `external`. One view can drop
or show the foreign snapshot of another view. This concerns the DMN views.

- Options:
  1. Decide in issue #17 together with the DMN adapter.
  2. Use one source name per diagram.
  3. Keep foreign messages out of a shared store.
- Default taken: option 1. Issue #17 settled it. Each adapter marks its
  snapshots and touches only its own. See question 17-5 and
  [ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md).
- Status: settled earlier by issue #17. See question 17-5.

### 7-7 Host callbacks that throw

Also raised in issue #15. `fallbackEntryId`, the `entryIds` function of a
mirror rule and `formatCheckedAt` are not guarded. In the mode `owner` the
foreign panel event is already stopped at that point. Its message does not
reach the panel for that send.

- Options:
  1. Keep it. A faulty host callback is a host bug.
  2. Catch the error, skip the hint or the time and log once.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

## Issue #8: bpmnlint source

### 8-1 Lint data on a finding

Also raised in the issues #2, #5 and #7. The panel adapter needs `path` and
`propertiesPanel.entryIds` of a lint report. ADR-0005 proposes the answer.

- Options:
  1. The property `finding.report`, outside the contract.
  2. Named contract fields such as `path` and `entryIds`, added by ADR.
  3. One opaque contract field `report?: unknown`, added by ADR.
  4. Resolve the entry inside the source and report the scope `entry`.
- Default taken: option 1. The typedefs of ADR-0002 are unchanged.
  `normalizeFinding` passes unknown properties through.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 8-2 Key of a lint finding

The key is rule, element and message. Two reports that differ only in `path`
collapse into one finding. The first one wins.

- Options:
  1. Keep the key.
  2. Add `path` to the key when present.
  3. Append a counter on collision.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 8-3 Loading bpmnlint on demand

`config` and `resolver` without `Linter` work only where the runtime resolves
the bare name `bpmnlint`. That is Node or an import map. A bundled browser host
must pass `Linter` or `linter`.

- Options:
  1. Keep the hidden on-demand import and document it.
  2. Use a literal dynamic import and accept build errors in hosts without
     bpmnlint.
  3. Drop the on-demand path and always require `Linter` or `linter`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 8-4 A linter that fails as a whole

- Options:
  1. A finding with the scope `diagram` and the key `bpmnlint:failed`.
  2. The scope `application`, so that a host banner shows it.
  3. An event instead of a finding.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 8-5 Which `linting` service the mode `auto` adopts

- Options:
  1. Only a service with a `lint` method. That is bpmn-js-bpmnlint.
  2. Any `linting` service, including `@camunda/linting`.
- Default taken: option 1. The explicit `mode: 'adopt'` accepts any `linting`
  service.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 did not
  change it. Its dmnlint source finds dmn-js-dmnlint by the same rule. The
  default stays in effect.

### 8-6 Lint findings in a shared store after `diagram.destroy`

- Options:
  1. Keep them. The core docs leave the clean-up of a shared store to the host.
  2. The source clears its findings on `diagram.destroy`.
  3. `lint()` becomes a no-op after destroy.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

## Issue #9: import source

### 9-1 Scope of a warning for an element the editor cannot address

Examples are a DI element or a process inside a collaboration.

- Options:
  1. The scope `diagram` with `element: <id>` in `detail`.
  2. The scope `element` with the model id, although no shape exists.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 9-2 Summary for a clean import

- Options:
  1. Deliver a summary with the severity `info` and `warningCount: 0`. The
     toast renderer can then remove the old toast.
  2. Fire only for warnings or errors.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 9-3 Import findings on `diagram.clear`

`modeler.clear()` without a new import keeps findings whose element ids no
longer exist.

- Options:
  1. Keep them until the next `import.done`.
  2. Clear the source on `diagram.clear`. This costs a second change event on
     every import.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 9-4 A failed dmn-js import without a shared store

A failed import leaves no active view. The findings then exist only in the
binding (`getFindings()`, `onSummary`).

- Options:
  1. Document it and recommend the shared store.
  2. `bindDmnImport` creates and exposes its own store when none is given.
  3. Make `options.store` mandatory.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 9-5 Summary channel in dmn-js

The summary event fires only on the event bus of the active view. It does not
fire after a failed parse.

- Options:
  1. `options.onSummary` and `binding.getSummary()` are the documented dmn-js
     channel.
  2. Also fire on the event bus of the manager. That needs the private
     `Manager._emit`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 9-6 A subscriber that throws during the import

Also raised in issue #10 for producers. A throwing store subscriber, change
listener or `onSummary` callback breaks the import. In dmn-js it leaves the
`importXML` promise pending. In a producer the exception reaches the extension
that fired the error event.

- Options:
  1. Leave it as a host error.
  2. Catch and log inside the import listener and inside the producer example.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

## Issue #10: producer API

### 10-1 Home of the producer example

- Options:
  1. A copyable file under `examples/`, not published.
  2. A published subpath such as `./producers/medical-terminology`.
  3. Move it into `bpmn-extension-medical-terminology`.
- Default taken: option 1. The guard in `test/repository.test.mjs` was narrowed
  to `examples/valid` and `examples/invalid` for it.
- Status: accepted on 2026-12-22 (architecture). The library stays a package of
  its own. The example stays a copyable file under `examples/`.

### 10-2 An error without `kind`

- Options:
  1. Treat it as `network` with a warning banner.
  2. A separate kind `unknown` with a warning banner.
  3. No banner at all.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 10-3 Clear signal for `medicalTerminology.error`

The extension sends no success event. Two kinds for one host, for example
`network` and later `authorization`, stay side by side until they are
dismissed.

- Options:
  1. The host calls `dismiss(key)` when the user closes the banner.
  2. Clear on the next `import.done`.
  3. Add a success event to `bpmn-extension-medical-terminology`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

## Issue #11: canvas markers

### 11-1 Stylesheet exports

Also raised in the issues #13 and #14.

- Options:
  1. One export per module: `./canvas/canvas.css`,
     `./findings-list/findings-list.css`, `./host/host.css`.
  2. One aggregated stylesheet export, introduced in issue #16.
  3. A wildcard export for all stylesheets under `src`.
- Default taken: option 1. `test/exports.test.mjs` holds the list.
- Addition: the maintainer approved `./properties-panel/properties-panel.css` on
  2026-12-22. It follows option 1. Issue #73 added it.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 11-2 Markers for the root element and for elements without a shape

- Options:
  1. No marker. The findings list shows them.
  2. A marker at a fixed position for the root element.
  3. Attach to the participant or parent as bpmn-js-bpmnlint does, marked as a
     child finding.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 11-3 Sources that are skipped next to an active lint plugin

- Options:
  1. Skip `bpmnlint` and `dmnlint`.
  2. Skip only `bpmnlint` and decide `dmnlint` in issue #17.
- Default taken: option 1.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 confirmed
  option 1. The detection now also reads `drdLinting` of dmn-js-dmnlint.

### 11-4 `@camunda/linting/modeler`

It draws markers and registers `linting` as well. It was not installed, so its
behaviour is not verified.

- Options:
  1. Leave it to the host through `skipSources: ['bpmnlint']`.
  2. Add a specific detection in issue #18 (matrix case d) after a test against
     the real package.
- Default taken: option 1. Matrix case d ran the real package. It fires no
  `linting.completed`, so the detection does not see it. A test proves
  `skipSources` next to it.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 did not
  change it. The default stays in effect.

### 11-5 Actions outside the panel

Also raised in issue #13. The hover list of a marker and the findings list do
not render `finding.action`.

- Options:
  1. No action there. The panel and the host renderers show actions.
  2. Turn the hover list into a popover with focus management and add an
     action column to the findings list.
- Default taken: option 1.
- Exception: the maintainer approved it on 2026-12-22 for findings with the scope
  `application`. The findings list shows their action. Such a finding has no
  field in the panel. After the user closed the banner, no other place offers the
  action. The hover list and the other scopes keep option 1. Issue #64 added the
  exception.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays with the
  exception above.

### 11-6 Lint rule name in the hover list

The sketch shows it. The contract has no field for it.

- Options:
  1. Show the source name, plus `detail` if present.
  2. Extend the contract by ADR with a rule or documentation field.
  3. Let the lint source put the rule name into `detail`.
- Default taken: option 1. `finding.report.rule` holds the name outside the
  contract. See 8-1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 11-7 Tab stops

Also raised in issue #13. Every marker and every row button of the findings
list is a tab stop. A diagram with many findings has many stops.

- Options:
  1. Keep one tab stop per marker and per row.
  2. A roving tabindex with one tab stop per display.
  3. The grid pattern for the list. Markers that are focusable only through the
     list.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 11-8 Screenshots from the demo

Also raised in the issues #13 and #14. The acceptance criteria asked for a
screenshot from the demo. The demo was a placeholder until issue #19. The
screenshots in `docs/screenshots/` came from the browser tests.

- Options:
  1. Accept the browser-test screenshots until issue #19 and tick the boxes
     there.
  2. Keep the browser-test screenshots as the reference for good.
  3. Block the pull requests on issue #19.
- Default taken: option 1.
- Status: decided on 2026-12-22: none of the options. The repository holds no
  screenshots. The guides link the hosted demo. Tests write screenshots to the
  git-ignored folder `docs/screenshots/` and CI uploads them as artifacts.
  Issue #47 did this. See [testing.md](testing.md#screenshots).

### 11-9 Which decisions need an ADR

Also raised in the issues #14 and #15. Three decisions are documented in their
guides only.

- The lint detection by behaviour and the option `skipSources`
  ([canvas-markers.md](canvas-markers.md)).
- The opt-in rule for host renderers ([host-renderers.md](host-renderers.md)).
- The mirror configuration
  ([properties-panel-adapter.md](properties-panel-adapter.md)).
- Options:
  1. The guides are enough.
  2. One ADR each.
  3. Amend ADR-0002 and ADR-0003.
- Default taken: option 1.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect. Issue #46 covered the part about the host renderers. ADR-0008 and
  section 8 of ADR-0002 describe the host renderers and their render hook. The
  other two parts are untouched.

### 11-10 Accessibility checks that were not done by hand

No manual screen reader check was done for the markers. The contrast of the
panel states was not measured, because issue #15 adds no CSS. Automated browser
tests and a contrast calculation for the own stylesheets cover the rest.

- Options:
  1. Do the manual checks in issue #16 or #19.
  2. Accept the automated checks.
- Default taken: none. The boxes are unticked in the pull requests.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect. The manual checks are still not done.

### 11-11 Known edge cases of the markers

- A marker that is hovered, not focused, while its connection overlay is placed
  again may keep a stale hover state until the pointer moves.
- `canvas.css` has selectors that name foreign classes, for example
  `.djs-overlay:has(> .bpd-marker--open)`. Each one is scoped by a `bpd-` class
  and needs `:has()` support. Issue #92 added three of them. The list is in
  `tools/check-styles.mjs`.
- With the deprecated host setting `keyboard.bindTo: document`, key presses on a
  focused marker other than Escape reach the editor.
- Options:
  1. Accept them as documented limits.
  2. Fix them in issue #16.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

## Issue #12: canvas counter

### 12-1 Name of the toggle event

The name now lives in `src/core/names.js` and in ADR-0004. Its form differs
from the other events, which have one camel-case segment.

- Options:
  1. Keep `bpmPlusDiagnostics.markers.toggled`.
  2. Rename it to `bpmPlusDiagnostics.markersToggled`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 12-2 Position of the counter

The bpmn-js palette reaches the bottom left corner in a canvas lower than about
450 px. It then covers the counter.

- Options:
  1. Keep the sketch position at the bottom left. The host moves it by CSS.
  2. Move it to the bottom centre next to the lint button.
  3. Add a position option to the config.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 12-3 The counter without findings

- Options:
  1. Show "No findings".
  2. Hide the counter.
  3. A config option.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 12-4 What the counter counts

- Options:
  1. All de-duplicated findings of the core service. This includes the scopes
     `diagram` and `application` and the lint findings.
  2. Only findings that have a marker.
  3. Both numbers.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 12-5 The editor action in views without markers

The markers service registers the editor action wherever `editorActions`
exists. This includes the dmn-js decision table view.

- Options:
  1. Keep it. The toggle does nothing there.
  2. Register it only when the overlays service exists.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 12-6 Focus when the markers are hidden

`setVisible(false)` or the editor action, called while the focus is inside a
marker, drops the focus to the document body. A click on the counter is not
affected.

- Options:
  1. Keep it.
  2. Move the focus to the counter.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

## Issue #13: findings list

### 13-1 Shared helpers

The issues #11, #13 and #14 each carry their own `safeTranslate` helper and
their own severity icons.

- Options:
  1. Keep the copies until issue #16 (theming and i18n) merges them.
  2. Move them to the core now.
- Default taken: option 1 at first. Issue #16 left the copies in place. They
  had come to differ. Issue #49 merged them. `src/core/safe-translate.js` holds
  the helper. The icons went to `src/shared`, an internal folder of the
  displays, because the core has no DOM code. The [SOLID review](solid-review.md)
  gives the reasons.
- Status: settled earlier by issue #49. No export changed.

### 13-2 Test with a second plane

The list switches the canvas to the plane of the element. No test uses a
collapsed sub-process.

- Options:
  1. Cover it in the integration matrix of issue #18.
  2. Add a fixture and a browser test now.
- Default taken: option 1. Matrix case a follows a finding into the plane of a
  collapsed sub-process.
- Status: settled earlier by issue #18. Matrix case a covers it.

### 13-3 Filter behaviour

Toggling all three severity filters resets the filter to "All".

- Options:
  1. Keep it.
  2. Allow an empty selection that shows nothing.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

## Issue #14: host renderers

### 14-1 Toast for a failed import

- Options:
  1. No toast, unless the host sets `showFailed: true`.
  2. A toast with `role="alert"` by default.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 14-2 A closed banner whose key returns

- Options:
  1. A resolved key that returns counts as new. The banner comes back.
  2. It stays closed for the rest of the session.
  3. It comes back only after a configurable quiet time.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 14-3 A closed banner whose finding escalates

A closed banner stays closed when the same key changes its severity or its
message. Only a new key reopens it.

- Options:
  1. Keep it. This follows the issue text.
  2. Reopen on a severity escalation.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 14-4 Default action of the toast

- Options:
  1. "Show details". The host passes its own action for the findings list.
  2. Switch to "Show in findings list" when the findings list service is
     present.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 14-5 Focus after a notice is closed by keyboard

Closing removes the focused button. The focus falls back to the document.

- Options:
  1. Leave it to the host through `onClose`.
  2. Add a default focus target.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 14-6 The toast after `modeler.destroy()`

- Options:
  1. The toast stays until the host calls `toast.destroy()`. The host owns it.
  2. Clear it on `diagram.destroy`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 14-7 Fallback values of the theme tokens

The CSS fallback values were first compared with the research notes, not with
the package. Issue #16 closed this. `@bpmn-io/theme` 0.3.0 is a devDependency
and `npm run styles` compares every fallback with it. This is not a choice.

- Status: settled earlier by issue #16. It is not a choice.

## Issue #15: mirrored hints and panel states

### 15-1 Action on a mirrored hint

- Options:
  1. No action. The action stays at the banner.
  2. Always copy the action to the hint.
  3. A rule option `action: true`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 15-2 The hint after the banner was closed

- Options:
  1. The hint follows the finding until its source clears it.
  2. The hint disappears, through a dismissal state in the core service that
     the banner writes.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 15-3 A hint in a collapsed group

The upstream panel shows no group badge for the severity `info`. On panels
without `setDiagnostics` a hint is not visible at all.

- Options:
  1. Accept the upstream behaviour and document it.
  2. Mirror with the severity `warning`, so that the group badge appears.
  3. A rule option `severity`.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 15-4 Key patterns of a mirror rule

- Options:
  1. Exact text or `RegExp`.
  2. Glob patterns such as `network:*` in addition.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 15-5 Presentation of `checkedAt`

- Options:
  1. Append the absolute time to the message through `translate`.
  2. Put it into the tooltip of the action.
  3. A relative time with a periodic refresh.
- Default taken: option 1. A screen reader reads the time with the message.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

## Issue #16: theming and i18n

### 16-1 Where the German example lives

- Options:
  1. `examples/i18n/de.js` and `examples/i18n/translate.js`. They are in the
     repository and not in the published package. A host copies them.
  2. A new subpath export such as `./i18n/de`. A host imports it.
- Default taken: option 1. The issue calls the translation an example. A new
  subpath export is public API and needs a maintainer decision. The producer
  example lives under `examples/` too. See [i18n.md](i18n.md).
- Status: decided on 2026-12-22: option 1. English is the default language. The
  German translation stays a copyable example.

### 16-2 Token placement for `bpmn-io-theme-validate`

- Options:
  1. Inline fallbacks `var(--bio-x, fallback)` and no `.bio-theme-parent`
     block. The own check compares the fallbacks with the theme and runs the
     upstream tool on a generated block.
  2. A `.bio-theme-parent` block in every stylesheet, as `@bpmn-io/theme`
     describes. The upstream tool runs on the shipped files.
- Default taken: option 1. The block is a selector without the prefix `bpd-`
  and acts on roots of other libraries. K8 excludes it.
  [ADR-0006](adr/0006-theme-tokens-through-fallbacks.md) records the decision.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 16-3 The class `bio-theme-parent` on the roots

- Options:
  1. The library sets no foreign class. A display inherits the tokens of its
     ancestors. A host with a theme for `@bpmn-io/theme` marks the containers
     of the banner, the toast and the findings list with `bio-theme-parent`.
  2. Every root of the library carries `bio-theme-parent`, as `@bpmn-io/theme`
     asks of a library. Such a theme then reaches every display without help of
     the host. A token on a plain ancestor no longer arrives, because the
     stylesheet of diagram-js declares the defaults on that class.
- Default taken: option 1. Option 2 was tried. It broke the tests of the issues
  #11 and #14 that set a token on a plain ancestor. Option 1 changes no
  behaviour and keeps the `bpd-` prefix rule. See [theming.md](theming.md).
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 16-4 Dark values

- Options:
  1. No dark values. `@bpmn-io/theme` 0.3.0 has none. A dark look is the task
     of the host theme.
  2. Own dark fallbacks behind `prefers-color-scheme: dark`.
- Default taken: option 1. The editor stays light without a host theme. A
  browser test proves that a theme recolours every display.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 16-5 Plural forms beyond two

- Options:
  1. Two templates per count. The form for one is used for exactly one. Every
     call passes `count`, so the `translate` of a host can pick more forms.
     `createTranslate` of the example does that with `Intl.PluralRules`.
  2. One template per count with a plural syntax of its own, such as ICU
     MessageFormat.
- Default taken: option 1. The `translate` service of diagram-js maps one
  template to one text. Option 2 would need a parser and a different contract
  for translations.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 16-6 Translated technical detail of import warnings

- Options:
  1. The line `element: {id}` in the detail of an import warning passes through
     `translate`.
  2. It stays English as technical detail.
- Default taken: option 1. The detail is shown to the user in the marker list,
  the findings list and the toast. It was the only text that bypassed
  `translate` before issue #16.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 16-7 Outline of the icons in the findings list

- Options:
  1. An outline in `--bio-surface` around every list icon. The warning colour
     of the theme has only 2.55:1 to 2.89:1 on a hovered filter, a pressed
     filter and the selected row.
  2. Other background tokens for these three states.
  3. Accept the lower contrast. The icon has its own shape and a hidden text.
- Default taken: option 1. It keeps the look of the states and meets 3:1
  against the outline. [theming.md](theming.md) records the numbers.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 16-8 Screenshots

- Options:
  1. Screenshots from the browser test, in German with the default values and
     with a synthetic dark theme.
  2. Screenshots from the demo.
- Default taken: option 1. The demo of issue #19 does not exist yet. This
  matches question 11-8.
- Status: decided on 2026-12-22: none of the options. The repository holds no
  screenshots. See question 11-8.

## Issue #17: DMN

[ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md) records the decisions
of this issue. [dmn.md](dmn.md) is the guide.

### 17-1 Subpath of the DMN coordinator

`withDmnDiagnostics` and `createDmnDiagnostics` are not specific to dmnlint.

Issue #49 added the evidence. Issue #57 moved the coordinator.

- The coordinator imports two files of `./findings-list` and one file of
  `./import`. In `./dmnlint` it was the only file of `src` that crossed the rules
  of [arc42 section 5.2](arc42/05_building_block_view.md).
- A host that only called `bindDmnlint` loaded the coordinator too. The static
  imports of `./dmnlint` reached 34 files of `src` in six folders. Since the move
  they reach 18 files in three folders: `core`, `dmnlint` and `lint`.
- `watch.js` and the index of the DMN model stay in `src/dmnlint`, because the
  dmnlint source uses them. The subpath `./dmnlint` lost `DmnDiagnostics`,
  `createDmnDiagnostics`, `withDmnDiagnostics`, `findNavigationTarget` and
  `sameView`.
- The move fixes the findings cross-1 and sources-1 of the
  [SOLID review](solid-review.md).

- Options:
  1. Export them from `./dmnlint`. The specification lists no other DMN
     subpath.
  2. A new subpath `./dmn` for the coordinator. `./dmnlint` keeps the lint
     source only.
- Default taken: option 1. A new subpath export is public API and needs a
  maintainer decision. A move is cheap before the first release.
- Status: decided on 2026-12-22: option 2. The coordinator moved to `./dmn`. The
  maintainer had accepted the default first and changed that on the same day.
  Issue #57 implemented it. No alias is left in `./dmnlint`.

### 17-2 One call or two steps

dmn-js reads the view options when it creates an editor.

- Options:
  1. Two steps. `withDmnDiagnostics` prepares the options before
     `new DmnModeler(...)`. `createDmnDiagnostics` binds to the instance.
  2. One call that writes the modules into `dmnModeler._options` before the
     first import.
- Default taken: option 1. Option 2 writes to a private field of the manager.
  That breaks K7.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 17-3 Lower bound of `dmnlint`

- Options:
  1. `>=0.2.0`, the one-year baseline. A failed rule shows as a plain error
     there, and a report has no `path`.
  2. `>=2.0.0`, the only version on `@bpmn-io/lint-core`.
- Default taken: option 1. The `lowest` set proves it. dmnlint 1.0.0 is inside
  the range and has the linter code of 0.2.0. It is not part of the matrix.
- Status: accepted on 2026-12-22 (API shape). The range `>=0.2.0` stays.

### 17-4 Which element a finding inside a decision names

- Options:
  1. The decision in `scope.elementId` and the reported element in
     `finding.report.id`. The DRD shows a marker at the decision.
  2. The reported element in `scope.elementId`. Nothing shows in the DRD.
  3. A new scope type for parts of a decision table.
- Default taken: option 1. Option 3 changes the contract and belongs to cell
  highlighting, which is not part of v0.1.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 17-5 Foreign panel snapshots in a shared store

- Options:
  1. Each adapter marks its snapshots. With a shared store the owner is part of
     the key. A store of its own keeps the plain keys.
  2. The owner is always part of the key.
  3. One source name per diagram.
- Default taken: option 1. It changes nothing for bpmn-js hosts.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 17-6 Where a row of the list leads for a decision itself

The issue says that a row opens the view of the affected decision.

- Options:
  1. A finding on a decision opens the DRD and selects the decision. The panel
     entry opens. A finding on a part of the decision opens the decision table
     or the expression.
  2. Every finding of a decision opens its decision table or expression.
- Default taken: option 1. Only the DRD has a properties panel. A finding with
  the scope `entry` needs it.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 17-7 Results of the editor plugin dmn-js-dmnlint

- Options:
  1. Do not adopt them. The host passes a linter to the dmnlint source.
  2. A mode `adopt` like the one of the bpmnlint source.
- Default taken: option 1. The plugin was not installed and its events are not
  verified. The canvas markers skip the source `dmnlint` while a lint plugin
  shows its own markers (question 11-3).
- Status: decided on 2026-12-22: option 2. The results of the plugin are
  adopted when the plugin is present. Issue #45 implemented it. The dmnlint
  source adopts them through the modes `auto` and `adopt`.

### 17-8 Custom view types of dmn-js

- Options:
  1. `withDmnDiagnostics` configures the four built-in view types.
  2. An option that lists further view types.
- Default taken: option 1. No consumer has a custom view provider. A host
  configures such a view by hand.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 17-9 Screenshots

- Options:
  1. No new screenshot. The markers, the list and the panel look like in
     bpmn-js. The screenshots of the issues #11, #13 and #15 show them.
  2. Screenshots of the DRD from the browser test.
  3. Screenshots from the demo of issue #19.
- Default taken: option 1. Issue #17 adds no control and no style.
- Status: decided on 2026-12-22: option 1. The repository holds no screenshots
  at all. See question 11-8.

## Issue #18: integration matrix

### 18-1 The real medical-terminology extension in CI

The package is private on GitHub Packages. CI has no token for it. Matrix
case c runs a test double in CI. The suite against the real extension is
opt-in through `BPD_MT_PATH`. It passed locally against version 1.0.0-rc.2 on
both peer sets.

- Options:
  1. Keep the double in CI and the real suite opt-in.
  2. Grant the workflow read access to the package and add it as a
     devDependency. This needs a repository setting and a token.
  3. Check the public repository out in CI and point `BPD_MT_PATH` to it. The
     checkout needs its own install with the FHIR packages of the extension.
- Default taken: option 1. Repository settings and tokens are not changed
  without the maintainers.
- Status: decided on 2026-12-22: option 1. The test double stays in CI.

### 18-2 Version of `@camunda/linting` in the `lowest` set

`@camunda/linting` 4 needs `@bpmn-io/properties-panel` 3.56.0 or later. It
cannot join the `lowest` set.

- Options:
  1. Run 3.45.0 in the `lowest` set. It is the newest version from before
     2025-12-21. It sends `propertiesPanel.setErrors`.
  2. Skip case d in the `lowest` set with a logged reason.
- Default taken: option 1. Case d then runs against a real foreign linter in
  both sets. `test/matrix.json` pins both versions as a companion.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect.

### 18-3 Foreign panel messages as markers and list rows

In the mode `owner` a foreign panel message becomes a finding of the source
`external`. The canvas marks the element and the list shows a row. The search
error of the terminology extension reaches two entries. The task then shows a
marker with two errors of the same text.

- Options:
  1. Keep it. A foreign message is a finding like every other.
  2. Leave the source `external` out of the markers and the counter.
  3. Count foreign messages with the same text at one element once.
- Default taken: option 1. The matrix asserts this behaviour in case c.
- Status: decided on 2026-12-22: option 1. A foreign panel message stays
  visible as a marker and as a list row. Issue #45 confirmed it. A foreign
  message stays a finding of the source `external` with every precedence. The
  first test in a real host showed the doubled row as a defect. Issue #84 then
  added option 3 for the messages of one sender with the same severity and text.

### 18-4 Two senders that run the hook

The unmerged branches of `bpmn-extension-fhir-mapping` copy the hook
`usePropertiesPanelErrors`. A host with both extensions has two such senders.

- Options:
  1. Add the variant when the branches are merged and the extension can be
     installed or checked out.
  2. Add a second double now.
- Default taken: option 1. A double of unmerged code would prove nothing.
- Status: open. It is a follow-up. The branches are still not merged. Issue
  #45 did not touch it.

### 18-5 A foreign map that arrives while a diagram is imported

While a diagram is imported the panel shows no element. A foreign panel event
then passes the adapter. `@camunda/linting/modeler` sends an empty map when the
import clears the selection. The next own event replaces it.

- Options:
  1. Keep it. The foreign map cannot be bound to an element.
  2. Stop such an event as well and drop its content.
- Default taken: option 1. The matrix records the panel events after the
  import only.
- Status: assigned on 2026-12-22 to issue #45 (interplay). Issue #45 did not
  change it. The default stays in effect.

### 18-6 `propertiesPanel.showEntry` without a properties panel

The findings list fires `propertiesPanel.showEntry` after it selected the
element of a finding. It does so in a host without the service
`propertiesPanel` too. Nothing listens then.

- Options:
  1. Keep it. A host with a panel of its own can follow the event.
  2. Fire the event only if the service `propertiesPanel` exists.
- Default taken: option 1. The event changes no state. The adapter still
  sends no panel map without a panel (K4).
- Status: accepted on 2026-12-22 (API shape). The default stays.

## Issue #20: integration and migration guide

### 20-1 Lifetime of a migrated entry error

The migrated sample entry keeps its error in the state of the component. It
withdraws its finding when the entry leaves the panel. The marker in the canvas
then goes with the selection, like the error of the hook did.

- Options:
  1. Withdraw with the entry. The behaviour equals the hook.
  2. Recommend a service of the extension that keeps the errors. The marker
     then stays while another element is selected.
- Default taken: option 1 in the sample. The guide names option 2 as the next
  step.
- Status: accepted on 2026-12-22 (visible behaviour). The default stays.

### 20-2 Replacing one finding of a source

`set(source, findings)` replaces the whole list of a source. An extension with
several entries reads the list back and replaces one key. The sample holds a
helper for that.

- Options:
  1. Keep the contract. The helper stays a sample.
  2. Add a method to the core service that replaces one key. This extends the
     contract and needs an ADR.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 20-3 Entry ids in lint rules

The guide recommends that a lint rule reports `path` and
`propertiesPanel.entryIds`. The entry ids tie a rule to the panel of its
extension. They are the only way to an entry on bpmn-js-properties-panel before
5.63.0.

- Options:
  1. Recommend both while the one-year baseline is supported.
  2. Recommend `path` and `getEntryId` only. Lint findings then show at no
     entry on the baseline panel.
- Default taken: option 1.
- Status: accepted on 2026-12-22 (API shape). The default stays.

### 20-4 The hook file of the samples

The samples import the hook `usePropertiesPanelErrors` from
`examples/migration/usePropertiesPanelError.js`. That file points to the
verbatim copy under `test/browser/support/`.

- Options:
  1. One copy of the hook. The stand-in file re-exports it.
  2. A second copy under `examples/migration/`.
- Default taken: option 1. Two copies could drift apart.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect.

## Issue #21: release preparation

The questions below are the ones that the preparation raised. Their entries
record the decisions of 2026-12-22.

On 2026-12-24 the owner decided that this repository uses the release process of
`bpmn-extension-template`. Pull requests are squash-merged, and the title of a
pull request is the commit that Release Please reads. Below `1.0.0` a feature
raises the minor version. `dev` reaches `main` through one pull request with a
commit override. The workflow of the template publishes to npmjs.com in staged
mode and to GitHub Packages. The first release through it is a candidate again.
Where an entry below names merge commits, a commit footer or a job of the
earlier workflow, [releasing.md](releasing.md) and
[publishing.md](publishing.md) replace it.

### 21-1 The first version number

`package.json` and `.release-please-manifest.json` hold `0.1.0` since the
template. No tag exists. Release Please treats the manifest version as the last
release. With the current history it proposes `0.1.1` as the first release.

- Options:
  1. Accept `0.1.1` as the first published version.
  2. Add the footer `Release-As: 0.1.0` to a commit that reaches `main`.
     Release Please then proposes `0.1.0`.
  3. Set `release-as` in `release-please-config.json` for one release and
     remove it afterwards.
- Default taken: none of them. The preparation changed no version file and
  added no footer. Without a decision the result is option 1.
- Status: decided on 2026-12-22: option 2. One commit of the branch
  `chore/47-maintainer-decisions` carries the footer `Release-As: 0.1.0`. Issue
  #86 put the candidate `0.1.0-rc.2` in front of it. A new footer
  `Release-As: 0.1.0` then makes the stable version. See
  [releasing.md](releasing.md#release-candidates).

### 21-2 Unrelated histories of `main` and `dev`

`main` and `dev` had different root commits with the same files. GitHub opens
no pull request between them.

- Options:
  1. Merge `dev` into `main` locally with `--allow-unrelated-histories` and
     push `main`. This needs the right to push to `main`.
  2. Recreate `dev` on top of `main` and rebase the stack. Every stacked pull
     request changes its commits.
  3. Make `dev` the default branch and let Release Please run on it. This
     changes `release-please.yml` and the documented flow.
- Default taken: none. The preparation pushes neither `main` nor `dev`.
- Status: decided on 2026-12-22: option 2. `dev` was set up again on top of
  `main` on the same day. Question 47-12 names the way.

### 21-3 Upper bounds of the peer ranges

Every peer range is open at the top. K5 asks for ranges that reach only as far
as the tests. The matrix tests one `lowest` and one `latest` version per peer.
A new major of a peer is inside the range before any test ran against it.

- Options:
  1. Keep `>=<lowest>`. A new major works until a test proves the opposite.
  2. Bound every range at the next major of the `latest` version, for example
     `>=18.9.1 <19`. A new major then needs a release of this library.
  3. Bound only `bpmn-js-properties-panel`, see question I-2.
- Default taken: option 1. `test/unit/peer-matrix.test.js` pins this form.
- Status: decided on 2026-12-22: option 1. The peer ranges stay open at the
  top.

### 21-4 Release blockers in the publish job

`npm run release:check` fails while `LICENSE` holds a placeholder. At the
time of issue #21 it was not a step of `npm run verify` and not a step of the
publish job.

- Options:
  1. Keep it a manual step of the checklist.
  2. Run it in the job `publish` before `npm publish`. A failure then leaves a
     tag and a GitHub Release without a package.
  3. Make it a step of `npm run verify` once the holder is named.
- Default taken: option 1.
- Status: decided on 2026-12-22: all three options. The script stays. Both
  publish jobs run it before they publish. The step `release:gate` of `npm run
  verify` runs it once the switch in `tools/release-gate.json` is on. Issue #47
  did this. The job `pack` later took over the check for both publish jobs. The
  gate now runs before the tag exists, so a blocker leaves no tag behind.

### 21-5 `CHANGELOG.md` in the tarball

Release Please writes `CHANGELOG.md` with the first release. `files` names
`src` and `types` only. npm 11 then leaves the changelog out of the tarball.
Older npm versions packed it on their own.

- Options:
  1. Keep the changelog out. Consumers read it in the repository and in the
     GitHub Release.
  2. Add `CHANGELOG.md` to `files`. The policy in
     `tools/check-package-contents.mjs` and its tests then require the file
     once it exists.
- Default taken: option 1. The manifest is unchanged. The package contents
  check tolerates the file in both cases.
- Status: open. No decision of 2026-12-22 covers it. The default stays in
  effect.

## Issue #45: precedence and adopted lint results

Issue #45 implemented the decision about the interplay with foreign findings.
These questions came up in it.

### 45-1 Default of the option `precedence`

The option decides what a panel entry shows that an own finding and a foreign
message claim.

- Options:
  1. `foreign-first` without exception.
  2. `most-severe`, the old rule of question 7-1.
  3. `merge`.
- Default taken: option 1. The request was to adopt foreign results by default.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-2 Text of a merged message

- Options:
  1. `{first} · {second}`.
  2. A line break between the messages.
  3. A template with words.
- Default taken: option 1. The template is translatable through
  `PANEL_TEXTS.MERGED`.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-3 A rule function that returns nothing usable

- Options:
  1. Fall back to the default precedence.
  2. Throw a `TypeError`.
- Default taken: option 1.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-4 Decision for the legacy map of `propertiesPanel.setErrors`

- Options:
  1. Decide it among the errors of an entry only.
  2. Derive it from the full diagnostics map.
- Default taken: option 1. An own error is then never hidden on an old panel.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-5 The mode `auto` while dmn-js-dmnlint is installed but switched off

- Options:
  1. Mirror the plugin and report nothing until the user switches it on.
  2. Lint through the service `linting.lint` of the plugin.
  3. Lint with the linter of the host while the plugin is off.
- Default taken: option 1.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-6 Adopted findings after the user switches the plugin off

- Options:
  1. Drop them.
  2. Keep the last results.
- Default taken: option 1. Kept findings would be stale after the next change.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-7 The real dmn-js-dmnlint in CI

- Options:
  1. A test double only, plus a local opt-in run.
  2. An extra CI job on the `latest` set with the real plugin.
  3. Declare dmn-js-dmnlint as an optional peer.
- Default taken: option 1. The double runs on both peer sets.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-8 `bindDmnlint` without a linter

- Options:
  1. It is idle until a view with the plugin shows up.
  2. It throws as before unless the mode is `adopt`.
- Default taken: option 1.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-9 `createDmnDiagnostics` without the option `dmnlint`

- Options:
  1. Bind the dmnlint source and adopt by default. `dmnlint: false` turns it
     off.
  2. Bind nothing without the option, as before.
- Default taken: option 1.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 45-10 `own-first` and `merge` next to the hook `usePropertiesPanelErrors`

The hook withdraws its error only while the panel shows exactly its text.

- Options:
  1. Document the limit and recommend `foreign-first` or `most-severe` for such
     hosts.
  2. Reject or downgrade these values while such a sender is seen.
- Default taken: option 1.
  [properties-panel-adapter.md](properties-panel-adapter.md#known-limits)
  describes the limit.
- Status: open. Issue #45 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #46: render hook and accepted ADRs

Issue #46 implemented the render hook of the host renderers and accepted the
ADRs. These questions came up in it.

### 46-1 Report of a failing render hook

The library had no error channel.

- Options:
  1. `console.error`, like diagram-js for a failing listener.
  2. A new option such as `onError`.
  3. Rethrow after the default notice is shown.
- Default taken: option 1. A rethrow would break the import or the producer,
  because the renderers run inside their listeners.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-2 Guard for the other host callbacks

The callbacks are `onClose`, `action.onClick` and `onSummary`. The questions
7-7 and 9-6 keep a callback that throws as a bug of the host.

- Options:
  1. Leave them as they are.
  2. Guard them like the render hook.
- Default taken: option 1. Only the render hook is guarded.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-3 Meaning of suppress in the banner

- Options:
  1. The suppressed finding makes room. The banner asks for the next finding in
     its order.
  2. The banner stays empty while the most severe finding is suppressed.
- Default taken: option 1.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-4 Lifetime of a suppress decision of the banner hook

- Options:
  1. It holds while the finding looks the same: key, severity, message, detail
     and action.
  2. The hook is asked on every change of the findings.
  3. A method such as `banner.refresh()` asks again on demand.
- Default taken: option 1. A key that goes away and returns is asked again.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-5 A hook without a return value

- Options:
  1. It means the default notice, with every change that the hook made to it.
  2. It is an error.
- Default taken: option 1. A hook can handle a few findings and ignore the
  rest.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-6 Class names of the default notice as public API

A hook that adjusts the notice relies on them.

- Options:
  1. Yes. The eight classes that the guide lists are stable. A change is
     breaking.
  2. No guarantee. A hook may only add to the root element.
- Default taken: option 1.
  [host-renderers.md](host-renderers.md#the-parts-of-the-default-notice) and
  ADR-0008 state it.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-7 `hideAfter` for a replacement element

- Options:
  1. It applies by the same rule as for the default notice. The options decide.
  2. It never applies. The host hides its own element.
- Default taken: option 1.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-8 Record of the package boundary decision

- Options:
  1. A new ADR-0008 that ADR-0002 and ADR-0004 link.
  2. An amendment of ADR-0002 and ADR-0004 alone.
- Default taken: option 1, with cross references.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-9 Date of the accepted ADRs

- Options:
  1. `2026-12-22, proposed 2026-12-21` where the proposal was a day earlier.
  2. `2026-12-22` alone.
- Default taken: option 1 for ADR-0002 to ADR-0004. ADR-0005 to ADR-0008 carry
  `2026-12-22` alone.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-10 Status of ADR-0005 in `bpmn-extension-medical-terminology`

The ADR is superseded in substance. It is still `proposed` in its repository.
See question 2-5.

- Options:
  1. Leave the other repository alone.
  2. Mark the ADR as superseded there.
- Default taken: option 1. Nothing was changed in another repository. ADR-0008
  records the supersession here.
- Status: open. Issue #46 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 46-11 Texts that still named proposed ADRs and one registry

At the time of issue #46 the introduction of this page called the ADRs
proposed. `publishConfig` and the publish workflow named GitHub Packages alone.

- Options:
  1. Issue #47 updates both.
  2. Update them in the pull request of issue #46.
- Default taken: option 1. The task of issue #46 excluded this page, and the
  publish step was in the scope of issue #47.
- Status: settled earlier. A later commit of issue #46 corrected the
  introduction of this page. Issue #47 added the publish to npmjs.com to the
  workflow. `publishConfig` still names GitHub Packages. That is the registry
  of the job `publish-github-packages`.

## Issue #47: maintainer decisions

Issue #47 applied the decisions about the repository, the release and the
documentation. These questions came up in it.

### 47-1 Home of the switch of the release gate in `npm run verify`

- Options:
  1. A committed file, `tools/release-gate.json`, with the override
     `BPD_RELEASE_CHECK`.
  2. A repository variable that the workflow passes on. This needs a setting.
  3. Automatic. The gate checks as soon as `LICENSE` has no placeholder. It can
     then never report the placeholder.
- Default taken: option 1. The file holds `verify: false`. The override is
  `BPD_RELEASE_CHECK=1|0`. A test fails if `LICENSE` names a holder while the
  switch is off.
- Status: open. Issue #47 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 47-2 One job or two for the two registries

- Options:
  1. Two steps in the existing job `publish`.
  2. A separate job for npmjs.com that can run again alone.
- Default taken: option 1, as the issue says. If the npm step failed, a second
  run failed at the publish to GitHub Packages, because the version existed
  there.
- Status: decided on 2026-12-22: option 2. The jobs `publish-github-packages`
  and `stage-npmjs` do not depend on each other. A failed one can run again
  alone. Issue #80 did this.

### 47-3 Token or trusted publishing for npmjs.com

- Options:
  1. The secret `NPM_TOKEN`.
  2. Trusted publishing through OIDC without a long-lived token.
- Default taken: option 1. On 2026-12-22 the repository had no such secret.
- Status: decided on 2026-12-22: option 2, together with staged publishing. The
  secret `NPM_TOKEN` is replaced. The job `stage-npmjs` signs in with OIDC and
  only stages the version. The job summary shows the stage id. A maintainer
  approves the version with 2FA. Issue #80 did this. [publishing.md](publishing.md#3-set-up-npmjscom)
  describes the setup.

### 47-4 Folder of the screenshots that tests write

- Options:
  1. `docs/screenshots/` stays the folder and is git-ignored.
  2. A folder outside `docs/`, for example `.screenshots/`. This needs a change
     in `demo/`.
- Default taken: option 1. In issue #47 `demo/` could only change for the font.
- Status: open. Issue #47 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 47-5 Font stack from a `--bio-*` token

- Options:
  1. Set `Arial, sans-serif` directly.
  2. Read `var(--bio-font-family, Arial, sans-serif)`.
- Default taken: option 1. `--bio-font-family` exists in no installed package.
  `@bpmn-io/theme` 0.3.0 has no font token. The name would be invented.
- Status: open. Issue #47 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 47-6 Group assignment of the entries of this page

- Options:
  1. Keep the assignment.
  2. Move single entries. Candidates are 3-1 and 17-3 (lower bound of dmnlint,
     marked as API shape) and 10-1 (home of the producer example, marked as
     architecture).
- Default taken: option 1. The table of the status values lists the assignment.
  It is the classification of issue #47, not a decision of the maintainers.
- Status: open. Issue #47 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 47-7 The 16 entries that no decision of 2026-12-22 covers

They are I-1, 1-5, 3-2, 3-3, 3-4, 4-1, 4-2, 4-3, 4-4, 11-9, 11-10, 13-1, 18-2,
18-4, 20-4 and 21-5. Issue #49 closed 13-1 since then.

- Options:
  1. The defaults stay in effect with the status `open`.
  2. Decide them one by one.
- Default taken: option 1.
- Status: open. Issue #47 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 47-8 `AGENTS.md` and the new workflow

The file did not name the second registry, the step `release:gate` and
`npm ci`. It has no rule about screenshots and none about a font host.

- Options:
  1. Leave the instruction file for agents to the maintainer.
  2. Update the three incomplete lines and add the two rules.
- Default taken: option 1. The pull request of issue #47 names the three lines.
  Issue #48 only added the lines about the demo guide and Docker. Issue #50
  corrected the three lines. The file still has neither of the two rules.
- Status: open. Issue #47 raised it after the decisions of 2026-12-22. The
  default stays in effect for the two rules.

### 47-9 The Pages sentence in `demo/README.md`

The file said that the demo is not published through GitHub Pages.

- Options:
  1. Issue #48 fixes it, because it owns `demo/` on this stack.
  2. Fix the sentence in the pull request of issue #47.
- Default taken: option 1 at first.
- Status: settled earlier. A later commit of issue #47 corrected the sentence.
  A test guards it.

### 47-10 Screenshots in every CI run

- Options:
  1. Every run of the job `demo` and of the `latest` run of the job `browser`
     writes and uploads them.
  2. Only on demand or on `main`.
- Default taken: option 1.
- Status: open. Issue #47 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 47-11 `npm ci` in `.devcontainer`

- Options:
  1. Leave `npm install`. It is a development environment.
  2. Switch to `npm ci`.
- Default taken: option 1.
- Status: open. Issue #47 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 47-12 How `dev` is set up again on top of `main`

Question 21-2 decided the goal and left the way open.

- Options:
  1. Graft the first commit of the stack onto `main` and rewrite the stack
     branches. `main` stays unchanged. All branches keep their trees. The
     hashes change.
  2. `git rebase --rebase-merges`. It stops at the merges of `integration/m3`
     that resolve conflicts.
  3. Another way that the maintainer chooses.
- Default taken: issue #47 executed nothing and left the forced pushes to the
  maintainer.
- Status: decided on 2026-12-22: option 1. The maintainer approved the forced
  push. `dev` and 31 branches were pushed.

## Issue #48: Docker demo and option controls

Issue #48 added the Docker setup of the demo and the two option controls. These
questions came up in it.

### 48-1 Host port of the demo container

- Options:
  1. Always 8080.
  2. 8080 by default. The variable `DEMO_PORT` sets another port.
  3. Another default port that is taken less often.
- Default taken: option 2. The issue asks for a local port and names no number.
  8080 is also the port of the web server inside the container. On the computer
  of the check another container already used 8080. The container of the demo
  was therefore checked on other ports.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-2 Who can reach the demo container

- Options:
  1. This computer only. The port is bound to `127.0.0.1`.
  2. Every computer of the network. The port is bound to all interfaces.
- Default taken: option 1. The demo is a local preview.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-3 Web server image of the demo container

- Options:
  1. `nginxinc/nginx-unprivileged` with a tag of its minor version, for example
     `1.29-alpine`.
  2. The same image, pinned by its digest.
  3. A smaller static server, for example the `httpd` of BusyBox.
- Default taken: option 1. The image runs as the user 101 without a change. A
  digest would need an update with every patch release of nginx.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-4 Place of the Docker files

- Options:
  1. `compose.yaml` and `.dockerignore` in the repository root, `Dockerfile`
     and `nginx.conf` under `demo/`.
  2. Everything under `demo/`. The command is then `docker compose -f
     demo/compose.yaml up --build`.
- Default taken: option 1. The plain command `docker compose up --build` then
  works in the repository root. The files are not part of the published
  package.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-5 The Docker image in CI

- Options:
  1. No job builds the image. Static tests guard the Docker files.
  2. A job builds the image and runs the browser check against the container.
- Default taken: option 1. The issue asks for a local container. The check
  against the container ran by hand. See [demo.md](demo.md#checks).
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-6 Content security policy of the demo container

- Options:
  1. The server sends a policy that allows the own origin, data URLs and inline
     styles only.
  2. No policy. The browser check alone watches for foreign requests.
- Default taken: option 1. The browser then enforces that the demo loads
  nothing from another host. GitHub Pages cannot send the header, so the hosted
  demo has no such policy.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-7 Scenario of the control "Precedence"

- Options:
  1. Two shared entries with opposite severities, and a function of the host as
     a fifth value.
  2. One shared entry and the four named strategies only.
- Default taken: option 1. With one entry `most-severe` always looks like one
  of the other strategies. A function shows that the rule is configurable
  through the API.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-8 What the control "Host rendering" shows

- Options:
  1. Two values. The hook replaces the banner and adjusts the toast.
  2. A third value that suppresses the notices.
- Default taken: option 1. Replace and adjust are visible. A suppressed notice
  would look like a missing one.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-9 Place of the two option controls

- Options:
  1. A second bar below the host bar.
  2. Inside the host bar, next to the "Scenario" control.
- Default taken: option 1. The host bar stays as the sketch shows it. The
  canvas is 31 pixels lower than before because of the second bar.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-10 The scenario "Precedence" on an old panel

The foreign plugin of the demo sends a warning. A panel older than
`@bpmn-io/properties-panel` 3.56.0 cannot show one.

- Options:
  1. Accept it. The lock file installs a panel that knows
     `propertiesPanel.setDiagnostics`.
  2. Add a second scenario with errors only for a panel without that event.
- Default taken: option 1. The demo runs on the `latest` set only. The browser
  tests of the library cover the old panel.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 48-11 Status of a question that the stack closed itself

- Options:
  1. Reuse `settled earlier` for 46-11 and 47-9 and widen its meaning.
  2. Add a new status value.
- Default taken: option 1. The table of the status values says what the value
  means now.
- Status: open. Issue #48 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #49: SOLID review

Issue #49 inspected `src` against the SOLID principles. The
[SOLID review](solid-review.md) lists every finding. These questions came up in
the fixes.

### 49-1 `AGENTS.md` and the internal folders

The file says "One directory per subpath export". `src/lint` and `src/shared`
belong to no export.

- Options:
  1. Leave the instruction file for agents to the maintainer. Question 47-8
     took the same default.
  2. Add the internal folders to that line. The pull request of issue #49
     proposes the wording.
- Default taken: option 1. The README and arc42 5.1 name the folders.
- Status: open. Issue #49 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 49-2 A blank translation

A host can map a text to an empty text on purpose, for example to hide it.

- Options:
  1. A blank result of `translate` yields the English text in every building
     block. No control loses its accessible name.
  2. A blank result stays blank.
- Default taken: option 1. The import source and the host renderers did so
  before. `./canvas` and `./findings-list` showed the blank text before.
- Status: open. Issue #49 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 49-3 An event bus without priorities

The core service listens to the destroy events with a priority. An event bus
that knows `on(event, listener)` only does not work any more. The panel adapter
needed priorities before.

- Options:
  1. Require the signature of diagram-js. The type `EventBusLike` declares it.
  2. Detect an event bus without priorities.
- Default taken: option 1. Every documented host passes the event bus of
  diagram-js.
- Status: open. Issue #49 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 49-4 Changed type declarations

Four findings are about the declared types and not about the code. The fixes
make `normalizeFinding`, `Translate`, `EventBusLike` and `FindingsProvider` say
what the code does. The
[SOLID review](solid-review.md#declared-types-that-changed) lists each change.
TypeScript code that relied on the old declaration can fail to compile.

- Options:
  1. Correct the declarations before the first release.
  2. Keep the old declarations and describe the difference in the guides.
- Default taken: option 1. No version is published yet. A correction after the
  first release is a breaking change.
- Status: open. Issue #49 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #57: subpath ./dmn

[ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md) records the decision
about the subpath. See question 17-1.

### 57-1 Home of the view type constants

`DMN_VIEW_TYPES` and `DRD_VIEW_TYPE` describe dmn-js. After the move only the
code of `./dmn` reads them. The decision about 17-1 names five exports that
leave `./dmnlint`. The two constants are not among them.

- Options:
  1. They stay in `./dmnlint`. `./dmn` exports the same constants.
  2. They move to `./dmn` and leave `./dmnlint`.
- Default taken: option 1. A host that binds the lint source without the
  coordinator configures each view by hand and needs the list. Option 2 would
  remove two more exports than the decision names.
- Status: open. Issue #57 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 57-2 A maintained fork of cmmn-js

[ADR-0004](adr/0004-name-scope-and-naming-conventions.md) keeps CMMN out of
scope. It names a maintained CMMN editor for bpmn.io as the precondition of a
change. The CMMN repositories of bpmn-io are archived. `@jylups/cmmn-js` calls
itself a maintained fork of cmmn-js. Its releases on npm date from 2026-11-14 to
2026-11-27. It depends on diagram-js 15 and has a service `problems`. That
service is no linter.
[Upstream verification](upstream-verification.md#10-cmmn-linters) holds the
evidence.

- Options:
  1. CMMN stays out of scope. Check again when a CMMN linter appears.
  2. Support the fork. This needs a new ADR. The findings could come from the
     event `problems.changed`.
- Default taken: option 1. The fork has one npm maintainer and a release history
  of two weeks. The scope is a decision of the maintainer.
- Status: open. Issue #57 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #62: collapsible findings list

The maintainer approved the issue on 2026-12-22. The issue fixes the default, the
header, the storage and the call of `canvas.resized()`. See
[findings list](findings-list.md#collapsing).

### 62-1 What the header of a collapsed list counts

The header of a collapsed list shows the counts per severity. The filter buttons
of an expanded list show counts that follow the source filter. The issue does not
say what a filter does to the header.

- Options:
  1. The counts include every finding. The total before them follows the filter,
     such as "1 of 5 findings".
  2. The counts follow the source filter, like the filter buttons.
- Default taken: option 1. The filters are hidden while the list is collapsed. A
  user would not see why an error is missing in the header.
- Status: open. Issue #62 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 62-2 An exported name for the configuration key

The library exports the configuration keys of the markers, of the panel adapter
and of the bpmnlint source, such as `MARKERS_CONFIG_KEY`. The new key
`findingsList` is documented. The issue names no export for it.

- Options:
  1. The key stays internal. The documentation and the types name it.
  2. `./findings-list` exports `FINDINGS_LIST_CONFIG_KEY`.
- Default taken: option 1. A later export is an addition. Taking one back would
  break a host.
- Status: open. Issue #62 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 62-3 `collapsed` without `collapsible`

A host can set `collapsed: true` and leave out `collapsible`. The list then has no
button.

- Options:
  1. The value has no effect. `setCollapsed` and `toggle` return `false`.
  2. The value throws an error.
  3. The list collapses without a button. Only code expands it.
- Default taken: option 1. Option 3 can hide the findings from a user who has no
  way to show them. Option 2 stops a host that sets `collapsible: false` for one
  list and keeps a configuration with `collapsed: true`.
- Status: open. Issue #62 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #63: display switches

The option `displays` switches the displays on and off. The guide is
[Display switches](displays.md).

### 63-1 Foreign panel messages while the panel display is off

In the mode `owner` the panel adapter takes foreign panel messages over as
findings of the source `external`. It needs them to put them back into the map
that it sends. With `displays.propertiesPanel` set to `false` it sends no map.

- Options:
  1. The adapter takes nothing over. The foreign messages show in the panel
     only, as in the mode `consumer`.
  2. The adapter keeps copying them into the list and into the counts and lets
     the events pass.
- Default taken: option 1. Issue #63 asks for a display that is inert. Option 2
  needs a listener that writes and a rule for messages that the plugin takes
  back.
- Status: open. Issue #63 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 63-2 Editor action while the markers are off

`editorActions.trigger` of diagram-js throws for an action that nobody
registered.

- Options:
  1. The action `toggleBpmPlusDiagnosticsMarkers` stays registered. It does
     nothing and returns `false`.
  2. The action is missing while `displays.markers` is off.
- Default taken: option 1. A shortcut or a button of the host keeps working when
  somebody edits the configuration file.
- Status: open. Issue #63 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 63-3 Result of `readDisplays` for the counter without markers

A file can say `"markers": false` and `"counter": true`. The counter is off
then.

- Options:
  1. `readDisplays` returns the state that applies. `counter` is `false`.
  2. It returns the value of the file. The host has to know the rule.
  3. It throws, because the two values contradict each other.
- Default taken: option 1. The two values can come from two people. A host that
  turned the counter on would not start any more after somebody switches the markers
  off. Before issue #72 a missing `counter` meant on. Option 3 would then have failed
  for a file that only switches the markers off.
- Status: open. Issue #63 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 63-4 The option at the top level of dmn-js

bpmn-js reads `bpmPlusDiagnostics` at the top level of its options. dmn-js hands
only `common` and the options of a view to its editors. A host that writes the
key at the top level of dmn-js gets no error and no effect. This holds for all
options of the library since issue #17.

- Options:
  1. It stays as it is. The guide names `common`.
  2. `withDmnDiagnostics` treats the top level like `common`.
  3. `withDmnDiagnostics` throws for the key at the top level.
- Default taken: option 1. Options 2 and 3 change the behaviour of all options,
  not of the switches alone.
- Status: open. Issue #63 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #64: action in the findings list

The maintainer approved the issue on 2026-12-22. It is an exception to
[11-5](#11-5-actions-outside-the-panel). See
[findings list](findings-list.md#action-of-an-application-finding).

### 64-1 Place of the button in the row

The issue asks for a button in the row. It names no place.

- Options:
  1. At the end of the source column, below the source and the time.
  2. In the message column, below the message.
  3. A column of its own.
- Default taken: option 1. The source is the one that offers the action. With
  option 2 a screen reader reads the label as part of the row header with every
  cell. With option 3 the column is empty in every list without such a finding,
  and the other rows change.
- Status: open. Issue #64 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 64-2 A switch for the action

The button shows without an option. A host that has a finding with the scope
`application` and an action sees one more button after the update.

- Options:
  1. No option. The button follows the finding.
  2. An option of the list turns the button off.
  3. An option of the list turns the button on.
- Default taken: option 1. The acceptance criteria of the issue name no option. A
  host without such a finding sees no difference. A test pins this.
- Status: open. Issue #64 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 64-3 Focus after an action that removes its finding

The row goes away together with the focused button. The issue asks for a defined
place inside the list. It does not name the place.

- Options:
  1. The list itself. It has a name and a focus ring, and it reacts to no key.
  2. The next row button, as for a focused row that goes away.
  3. The status text with the new count.
- Default taken: option 1. With option 2 a second press of the key starts a
  navigation. A list with application findings only has no row button at all. The
  status region announces the new count by itself, so option 3 reads it twice.
- Status: open. Issue #64 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #65: own text of a mirrored hint

A mirror rule can name the text of its hint. The guide is
[Own text of a hint](properties-panel-adapter.md#own-text-of-a-hint).

### 65-1 Several rules with one entry

Two rules can match the same finding and name the same entry. Only one of them
may have a `message`, or both have one.

- Options:
  1. The first rule with a `message` provides the text.
  2. The first matching rule decides, also without a `message`.
  3. Two rules with a text for one entry throw a `TypeError`.
- Default taken: option 1. With option 2 a general rule at the top hides the
  text of a special rule below it without a warning. Option 3 is not possible
  when a rule finds its entries with a function.
- Status: open. Issue #65 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 65-2 Check time after an own text

A finding with `checkedAt` shows its check time at the hint. The own text names
the effect at the field and not the result of a check.

- Options:
  1. The check time follows the own text, as it follows the message of the
     finding.
  2. A hint with an own text shows no check time.
  3. A rule option hides the check time.
- Default taken: option 1. The own text replaces the message and nothing else. A
  host can return an empty text from `formatCheckedAt` for the hint.
- Status: open. Issue #65 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #66: recommended set of displays

The integration guide recommends a set of displays. The samples and the demo load
it from one JSON file. The guide is
[Choosing displays](integration-guide.md#choosing-displays).

### 66-1 Place of the code that leads from the toast to the list

The button of the toast expands the list, filters it, moves the focus and closes
the toast. The next import takes the filter back and keeps a filter of the user.
This needs the toast and the list.

- Options:
  1. The code is a sample of the host, `examples/integration/import-toast.js`. A
     host copies the file.
  2. `./host` exports a function that takes the toast options and a list handle.
  3. The list gets a filter that ends with the next import. The toast button sets
     it.
- Default taken: option 1. The host owns both displays and is the only one that
  knows both. A display of the library never depends on another display. Option 2
  imports no other display, but it ties `./host` to the handle of the list and adds
  public API. Option 3 teaches the list about imports. The sample is one function
  without a setting, and the reset is part of it. So a host cannot forget the
  reset. The demo uses the same file.
- Status: open. Issue #66 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 66-2 Scenario that the demo starts with

The hosted demo starts with "All states". It shows all nine displays at once. The
guide recommends fewer. A visitor may take the first page for the recommendation.

- Options:
  1. The demo starts with "All states", like the sketch.
  2. The demo starts with "Recommended set".
- Default taken: option 1. The demo reproduces the sketch, and links to the page
  without a scenario exist. "Recommended set" is the second entry of the control.
  Issue #72 made the recommended set the default of the library. It did not name the
  start scenario of the demo.
- Status: open. Issue #66 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #72: default displays

The maintainer decided on 2026-12-22 that the markers, the properties panel and the
findings list are the default displays. The banner, the toast and the counter are
switches of the host. The guide is [Display switches](displays.md).

### 72-1 Default of `collapsible`

The recommended file sets `findingsList.collapsible` to `true` and `collapsed` to
`false`. The library default of `collapsible` stays `false`. So a host without the
file gets the same displays, but its list has no button.

- Options:
  1. The library default stays `false`. The recommended file turns the button on.
  2. The library default becomes `true`.
- Default taken: option 1. The issue names the six switches and the content of the
  file. It does not name the options of the list. A collapsed list needs a host that
  changes the height of its container. With option 2 a host that does not know this
  gets an empty area below the header.
- Status: open. Issue #72 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 72-2 An application finding below the visible rows

Without the banner the list is the only display that shows a finding about the whole
application with its action. A mirrored hint in the panel has no action. With issue #72
the list ordered by severity and then by the order of the service. In the demo at 1280
by 720 pixels the row of the unreachable server was the fourth one in BPMN and the fifth
one in DMN. The user had to scroll to it and to "Retry".

- Options:
  1. The order stays. The guide names the limit. A host that wants the state in view
     turns the banner on.
  2. An application finding comes first among the findings of its severity.
  3. An application finding comes first in the whole list.
- Default taken: option 1. Issue #72 changed the switches and not the order of the
  list. Option 3 puts an info above an error.
- Status: decided on 2026-12-22: option 2. Issue #76 implemented it. In the demo the row
  is the second one in both tabs. It is visible without scrolling. See
  [order of the rows](findings-list.md#order-of-the-rows).

### 72-3 A host without a findings list

A file can switch the findings list off and name nothing else. The banner and the
counter are then off as well. A finding about the whole application shows nowhere, or
only as a mirrored hint.

- Options:
  1. A missing name has one meaning. The guides say that a host without a list should
     turn the banner on, and the counter if it wants the counts.
  2. A missing `banner` and a missing `counter` mean on while `findingsList` is off.
  3. The library writes a warning to the console.
- Default taken: option 1. The issue fixes one default per name. With option 2 a reader
  of the file has to know a second rule. With option 3 a host that shows such findings
  in a channel of its own gets a warning without a reason.
- Status: open. Issue #72 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #73: severity icons

The maintainer decided on 2026-12-22 that every severity has an icon of its own, in the
displays and in the properties panel. An error has a circle with a cross. A warning has
a triangle with `!`. An info has a circle with `i`. The maintainer also approved the
subpath export `./properties-panel/properties-panel.css`. The guide is
[Severity icons](properties-panel-adapter.md#severity-icons).
[ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md) records the technique.

### 73-1 Depth of the message inside an entry

The panel puts its message directly into the entry. An extension can wrap it.
`bpmn-extension-fhir-mapping` puts an error into an element of its own inside the entry.

- Options:
  1. A message at any depth inside an entry gets the icon.
  2. Only a direct child of the entry gets the icon.
- Default taken: option 1. The issue asks for the messages of other extensions. The
  colour rule of the panel 3.35.1 has the same reach. No use of the three classes with
  another meaning inside an entry was found in the panel or in the FGDH extensions. A
  later one would get an icon with option 1.
- Status: open. Issue #73 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 73-2 Alignment of a message with an icon

- Options:
  1. Every line of the text and the action start next to the icon.
  2. The first line starts next to the icon. The next lines and the action start below
     the icon. The panel does this with its own info icon.
- Default taken: option 1. The icon stays the first thing that a user sees at the left
  edge. The action belongs to the text. The price is 20 pixels less width for a long
  message.
- Status: open. Issue #73 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 73-3 Severity of a panel message for a screen reader

The icon is decorative and has no name. The displays of the library name the severity
as hidden text. The message in the panel does not name it. A user of a screen reader hears the message
without "Error" or "Warning".

- Options:
  1. The panel keeps its texts. The guide asks a producer for a message that makes
     sense without the icon.
  2. The stylesheet gives the icon a text alternative with `content: "" / "Error"`. The
     text would not pass through `translate`.
  3. The adapter puts the severity in front of the message. The text of every own
     message changes. An echo of it has to be recognised.
- Default taken: option 1. The issue says that the icons are decorative. Option 2 breaks
  the rule that every text passes through `translate`.
- Status: open. Issue #73 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #83: corner of the markers

The marker covered the badge of `bpmn-extension-medical-terminology`, which has the same
size and the same corner. The option `corner` moves the markers to another corner. The
guide is [Canvas markers](canvas-markers.md).

### 83-1 Name of the option

- Options:
  1. `corner`, with the four corners as values.
  2. `position`. The overlays of diagram-js have an option of this name with another
     shape.
- Default taken: option 1. A connection has no corner, and the option does not move its
  marker.
- Status: open. Issue #83 raised it after the decisions of 2026-12-22. The
  default stays in effect. A change is only free of a break before 0.1.0.

## Issue #84: one row for a repeated message

An extension can report one message for a group entry and for the field in it. The adapter
makes one finding of the two. The guide is
[Properties panel adapter](properties-panel-adapter.md).

### 84-1 Two separate fields with the same message

Two visible fields of one element can have the same message, for example "Required". They
also become one finding. The panel still shows the message at both fields.

- Options:
  1. One finding for the same severity and text at one element.
  2. One finding only when one entry lies inside the other. The adapter then needs the
     document when it stores a message.
- Default taken: option 1.
- Status: open. Issue #84 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #85: box around a panel message

The maintainer asked for a rectangle around a message below an input, in the colour of the
severity. The maintainer approved a prototype on 2026-12-22. The guide is
[Message box](properties-panel-adapter.md#message-box).
[ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md) records the technique.

### 85-1 A switch for the box

A host that imports `./properties-panel/properties-panel.css` gets the box and the icons
together.

- Options:
  1. There is no switch. A host that wants the icons without the box adds the rule of the
     guide to an own stylesheet.
  2. A display switch or an option of the adapter turns the box off. The adapter then has to
     mark the panel for the stylesheet. ADR-0009 describes why it cannot do this.
  3. The box and the icons get one stylesheet each. This needs one more subpath export.
- Default taken: option 1. The issue leaves the switch out. The guide shows the rule that
  takes the box away, and a browser test runs it.
- Status: open. Issue #85 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Issue #92: open marker list in front

The context pad covered a part of an open marker list. An open list now lies in front of
the context pad. The guide is [Canvas markers](canvas-markers.md).

### 92-1 A class for a marker on a lower corner

- Options:
  1. There is no class `bpd-marker--below`. No rule of the library needs it.
  2. The marker gets the class. A host can then style a marker on a lower corner.
- Default taken: option 1. The class was never released.
- Status: open. Issue #92 raised it after the decisions of 2026-12-22. The
  default stays in effect.

### 92-2 A list that stays open through the focus

A click on a marker gives it the focus. Its list then stays open without the pointer.

- Options:
  1. The list lies in front of the context pad, like a hovered list.
  2. Only a hovered list lies in front of the context pad.
- Default taken: option 1. The Escape key or a click elsewhere closes the list.
- Status: open. Issue #92 raised it after the decisions of 2026-12-22. The
  default stays in effect.

## Settled during the integration

These points were open in the reports and are closed on `integration/m3`.

| Point | Raised in | Outcome |
|---|---|---|
| Peer ranges versus the one-year baseline | #1, #2, #3 | Issue #4 moved `peerDependencies` to the `lowest` set of `test/matrix.json`. A test guards it. |
| Node requirement of bpmnlint 12 | #1 | Recorded as deviations D1 and D2 in [upstream-verification.md](upstream-verification.md). Node 24 stays for the development. `engines` allows Node 22.12 since 2026-12-24, because no source file needs Node 24 and a host on Node 22 with `engine-strict` could not install the package. `devEngines` lists Node 22 and Node 24 for the work on this repository. |
| Capability detection for panels without `setDiagnostics` | #2, #7 | The channel `auto` sends `setErrors` first and `setDiagnostics` second. ADR-0003 describes it. |
| Guard for the docs structure | #2 | `test/docs.test.mjs` guards the arc42 sections, the ADR structure and the ADR links of the guides. |
| Where the baseline reasoning lives | #4 | [testing.md](testing.md) keeps the matrix mechanics. [upstream-verification.md](upstream-verification.md) holds the table of ranges and the `ids` note. |
| `test/canvas.test.mjs` expected one stylesheet export | #13, #14 | The module tests check membership. `test/exports.test.mjs` holds the full list. |
| Event names outside `src/core/names.js` | #9, #12 | `IMPORT_SUMMARY_EVENT` and `MARKERS_TOGGLED_EVENT` are defined in the core and listed in `EVENTS` and ADR-0004. |
| README status column and guide links | #5, #6, #8 to #14 | The export table states the real status and links each guide. A test guards it. |
| `npm run test:types` outside the quality gate | #8 | It compiles every type test project and is a step of `npm run verify`. |
| Guides that name ADRs of another branch | #10 | Every guide links the ADRs it names. A test guards it. |
