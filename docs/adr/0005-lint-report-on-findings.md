# ADR-0005: Lint findings carry their lint report

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** the maintainer

## Context

The finding contract of ADR-0002 is small. A lint report holds more data than
the contract: the rule name, `path`, `propertiesPanel.entryIds` and the meta
data of the rule with a documentation link.

The panel adapter (issue #7) needs `path` and `propertiesPanel.entryIds` to
find the entry of the properties panel. ADR-0002 left this open. It asked
issues #7 and #8 to either resolve the entry when the lint result is taken over
or to propose an extension by ADR.

The bpmnlint source (issue #8) cannot resolve the entry itself.

- The entry depends on the properties panel and its providers. The source must
  work without a panel (K4).
- `propertiesPanel.getEntryId` needs the element and exists only from
  bpmn-js-properties-panel 5.63.0 on. The adapter feature-detects it.
- A report can name several entries. A scope names one.

`normalizeFinding` already copies properties that the contract does not know.
The store compares plain objects and arrays in depth.

## Decision

We will let a finding of a lint source carry its lint report in the property
`report`.

- `report` is a frozen, shallow copy of the report of the linter. The source
  adds the rule name as `report.rule`.
- `report.id` is the element that the rule reported. `scope.elementId` is the
  element that shows the finding. The two differ for an element without a shape.
- `report` is not a field of the finding contract. The typedefs of ADR-0002
  stay unchanged. Displays must work for findings without it.
- The panel adapter may read `report.propertiesPanel.entryIds` and
  `report.path` for the entry resolution. Other displays may read
  `report.rule` and `report.meta.documentation.url`.
- Only the lint sources of this library set `report`: `bpmnlint` and later
  `dmnlint`. The type `LintFinding` of `./bpmnlint` declares it.
- The key of a lint finding is `<rule>:<element>:<message>`. It uses the
  element that the rule reported and the message that is not translated.

## Consequences

- The entry resolution stays in one place, the panel adapter. Since issue #49
  the function behind it lives in `src/shared/entries.js`. The findings list
  uses the same function to open an entry. The adapter stays the only sender.
- The source works without a properties panel.
- A consumer that only knows the contract ignores `report` and loses nothing.
- `report` holds whatever a rule passes to `reporter.report`. A rule that
  passes a class instance there causes a change event with every lint run,
  because the store compares such values by identity.
- Two reports with the same rule, element and message collapse into one
  finding, even if their `path` differs. The first one wins.
- The shape of `report` follows `@bpmn-io/lint-core`. A change there reaches
  consumers that read `report`.

## Alternatives considered

- **Resolve the entry in the source and report the scope `entry`.** Rejected.
  The source would depend on the properties panel. A report with several entry
  ids would need several findings for one cause.
- **Add `path` and `entryIds` as fields of `Finding`.** Rejected for now. It
  widens the contract for all producers because of one kind of source.
- **Keep a side table from finding key to report in the source service.**
  Rejected. The panel adapter would depend on the bpmnlint source service, and
  later on the dmnlint one. A shared store between dmn-js views would not carry
  the table.

<!--
Naming: docs/adr/NNNN-kebab-title.md (e.g. 0001-versioning-and-release-please.md).
Number sequentially. Never renumber a published ADR. Supersede it instead.
-->
