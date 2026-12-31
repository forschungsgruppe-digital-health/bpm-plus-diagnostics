# Architecture documentation (arc42)

This folder documents the architecture of `bpm-plus-diagnostics`. It follows
the [arc42](https://arc42.org) template with its twelve sections.

Every section is written. A section links the guide or the ADR that holds the
details and does not repeat it.

| No. | Section | Content |
|---|---|---|
| 1 | [Introduction and goals](01_introduction_and_goals.md) | Task, features, quality goals, stakeholders |
| 2 | [Architecture constraints](02_architecture_constraints.md) | Technical and organisational constraints |
| 3 | [Context and scope](03_context_and_scope.md) | Neighbours and their channels |
| 4 | [Solution strategy](04_solution_strategy.md) | The main decisions in short |
| 5 | [Building block view](05_building_block_view.md) | Building blocks, dependency rules, level 2 of three blocks |
| 6 | [Runtime view](06_runtime_view.md) | Eight scenarios as steps |
| 7 | [Deployment view](07_deployment_view.md) | Package, peer matrix, demo, release |
| 8 | [Crosscutting concepts](08_crosscutting_concepts.md) | Ten concepts with their guides |
| 9 | [Architecture decisions](09_architecture_decisions.md) | Index of the ADRs |
| 10 | [Quality requirements](10_quality_requirements.md) | Quality scenarios and their proofs |
| 11 | [Risks and technical debt](11_risks_and_technical_debt.md) | Known risks |
| 12 | [Glossary](12_glossary.md) | The one glossary |

## Rules for this folder

- One file per section. The file name starts with the two-digit section number.
- The text describes the design of the library. Every subpath export is
  implemented.
- A binding decision belongs in an ADR under [`../adr/`](../adr/). The arc42
  sections link to the ADR and do not repeat it.
- Facts about upstream packages are verified in the package source. The report
  is `docs/upstream-verification.md` (issue #3).
- Sentences are short and stand alone.

## Related documents

- [`../concepts.md`](../concepts.md) explains the idea for newcomers.
- [`../solid-review.md`](../solid-review.md) holds the inspection of `src/`
  against the SOLID principles. It backs the dependency rules of section 5.2.
- [`../mockups/editor-mockup.html`](../mockups/editor-mockup.html) shows the
  target editor with the display spots 1 to 9.
