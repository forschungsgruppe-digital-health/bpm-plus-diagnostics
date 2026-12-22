# ADR-0006: Theme tokens through fallbacks, without a `.bio-theme-parent` block

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** the maintainer

## Context

Requirement K8 asks for two things. Colours come from the `--bio-*` tokens of
`@bpmn-io/theme` with a fallback to the values of version 0.3.0. The
stylesheets have no global selector. Every class carries the prefix `bpd-`
([ADR-0004](0004-name-scope-and-naming-conventions.md)).

`@bpmn-io/theme` 0.3.0 describes another convention for libraries. See
deviation D12 in [upstream-verification.md](../upstream-verification.md).

- A library copies the tokens it reads into its own stylesheet, inside a
  `.bio-theme-parent { ... }` block.
- A library puts the class `bio-theme-parent` on every root it renders.
- A theme declares its tokens on `.my-theme .bio-theme-parent`.
- The tool `bpmn-io-theme-validate` compares the block with the theme. It
  rejects a stylesheet without such a block.

The block is a selector without the prefix `bpd-`. It acts on every element
with that class on the page, also on roots of other libraries. That is the
global selector that K8 excludes.

The theme has one set of values. It has no dark values.

The library must also work with bpmn.io versions that are one year old.
`@bpmn-io/theme` first appeared on 2026-09-10. Older versions of diagram-js do
not set `bio-theme-parent` on the canvas container.

## Decision

We will read every colour as `var(--bio-token, fallback)`. The fallback is the
value of `@bpmn-io/theme` 0.3.0. An alias of the theme stays an alias:
`var(--bio-danger-marker, var(--bio-danger, hsl(360, 100%, 45%)))`.

We will not ship a `.bio-theme-parent` block. The stylesheets declare no
`--bio-*` token and have no selector for that class.

We will set no class besides the own `bpd-` classes. The roots of the library
do not carry `bio-theme-parent`. A display takes a token from its nearest
ancestor that declares it. A host that uses a theme for `@bpmn-io/theme` marks
the containers that it passes to the library with `bio-theme-parent`.

We will add no dark values. A dark look is the task of the host theme.

We will check the stylesheets with our own tool, `tools/check-styles.mjs`. It
compares each fallback with the installed `@bpmn-io/theme`, a devDependency. It
also writes the fallbacks into a temporary `.bio-theme-parent` block and runs
`bpmn-io-theme-validate` on it. So the upstream tool still confirms names and
values.

## Consequences

- The stylesheets work without the theme, with any version of diagram-js and
  next to any other library. They change nothing outside the `bpd-` classes. The
  stylesheet for the properties panel came later. It names classes of the panel. See
  [ADR-0009](0009-stylesheet-for-the-properties-panel.md).
- A token that the host sets on an ancestor reaches the banner, the toast and
  the findings list. A browser test of issue #14 relies on this.
- A theme that follows the contract of `@bpmn-io/theme` reaches the markers
  and the counter through the canvas container of a current diagram-js. For the
  displays outside the canvas the host marks its containers with
  `bio-theme-parent`. [docs/theming.md](../theming.md) shows the setup.
- The stylesheet of a current diagram-js declares the default tokens on its
  canvas container. A token on a plain ancestor does not reach the markers and
  the counter there. This is the rule of `@bpmn-io/theme` for every bpmn.io
  component.
- `bpmn-io-theme-validate` cannot run on the shipped stylesheets directly. The
  check of this repository replaces that call.
- A new version of `@bpmn-io/theme` with other values makes the check fail.
  The fallbacks then need an update, or the devDependency stays pinned.
- A fallback repeats at every use. The check keeps the copies equal.
- [docs/theming.md](../theming.md) records the measured contrast of the default
  values. A host theme has to measure its own values.

## Alternatives considered

- **Ship the `.bio-theme-parent` block as upstream describes** — it is a
  global selector without the prefix `bpd-`. It would set tokens on roots of
  other libraries. K8 excludes it. The maintainers can still choose it, see
  [open question 16-2](../open-questions.md).
- **Declare the defaults on the own roots, such as `.bpd-list { --bio-text: ... }`**
  — a declaration on the element beats an inherited value. A token that the
  host sets on an ancestor would no longer arrive.
- **Own tokens such as `--bpd-danger` that default to the theme tokens** — it
  adds a second layer of names for no benefit in version 0.1.
- **The class `bio-theme-parent` on every root of the library** — an upstream
  theme would reach every display without help of the host. But the stylesheet
  of diagram-js declares the default tokens on that class. A root with the
  class would take those defaults instead of a token that the host set on an
  ancestor. That breaks hosts that theme through a plain ancestor. It is also a
  class without the prefix `bpd-`. See
  [open question 16-3](../open-questions.md).
- **Own dark values behind `prefers-color-scheme`** — the editor of the host
  stays light without a host theme. A dark display inside a light editor would
  be wrong.
