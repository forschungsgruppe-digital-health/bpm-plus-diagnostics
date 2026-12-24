# Architecture documentation (arc42)

This folder documents the architecture of `bpm-plus-diagnostics`. It follows
the [arc42](https://arc42.org) template with its twelve sections.

The documentation is not complete. Sections 1 to 5, 7 and 9 have content. Sections
6, 8, 10, 11 and 12 are a skeleton. They hold what is written so far and name what is
left. An issue number there names the origin of a topic. Those issues are closed.

| No. | Section | State |
|---|---|---|
| 1 | [Introduction and goals](01_introduction_and_goals.md) | first content |
| 2 | [Architecture constraints](02_architecture_constraints.md) | first content |
| 3 | [Context and scope](03_context_and_scope.md) | first content |
| 4 | [Solution strategy](04_solution_strategy.md) | first content |
| 5 | [Building block view](05_building_block_view.md) | first content |
| 6 | [Runtime view](06_runtime_view.md) | skeleton |
| 7 | [Deployment view](07_deployment_view.md) | first content |
| 8 | [Crosscutting concepts](08_crosscutting_concepts.md) | skeleton |
| 9 | [Architecture decisions](09_architecture_decisions.md) | first content |
| 10 | [Quality requirements](10_quality_requirements.md) | skeleton |
| 11 | [Risks and technical debt](11_risks_and_technical_debt.md) | skeleton |
| 12 | [Glossary](12_glossary.md) | skeleton |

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
