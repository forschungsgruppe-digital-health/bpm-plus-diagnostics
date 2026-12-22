# ADR-0009: A stylesheet with selectors of the properties panel

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** the maintainer

## Context

The maintainer asked for icons that match the severity at the inputs of the
properties panel and in the findings list. Issue #73 records it. An error has a
circle with a cross. A warning has a triangle with `!`. An info has a circle
with `i`.

The panel of bpmn.io renders the message of an entry itself. The library sends
data to it and adds no DOM ([ADR-0003](0003-panel-ownership-and-compatibility-modes.md)).

- `@bpmn-io/properties-panel` 3.62.0 draws an icon for an info only. An error and
  a warning are coloured text.
- The version 3.35.1 is the oldest one that the library supports. It shows errors
  only and draws no icon.
- Both versions put the message into an element with one class per severity, for
  example `bio-properties-panel-error`. The element lies inside
  `bio-properties-panel-entry`. No class of this library is on it or above it.

[ADR-0004](0004-name-scope-and-naming-conventions.md) and requirement K8 say that
every selector of a stylesheet needs a class with the prefix `bpd-`. Such a
selector cannot reach the message of the panel.

The library must work next to other bpmn.io extensions. A stylesheet that names
classes of the panel acts on every panel of the page. It also acts on the messages
of other extensions. The maintainer wants that. The severity decides about the
icon, not the source.

## Decision

We will ship one more stylesheet, `./properties-panel/properties-panel.css`. The
maintainer approved the new subpath export on 2026-12-22. The host imports it. No
JavaScript of the library does. Without the import the panel looks as before.

### Selectors

We will allow this one file to name classes of the panel. Every selector starts
with `.bio-properties-panel-entry .bio-properties-panel-<severity>`.
`FOREIGN_SELECTORS` in `tools/check-styles.mjs` lists the nine selectors. The list
is exact. Another selector fails `npm run styles`. An entry of the list that no
rule uses fails as well. The rule of ADR-0004 stays for every other stylesheet.

- **The entry is part of the selector.** A tooltip, a dialog or a page outside an
  entry that uses the same class gets no icon.
- **The message can lie deeper than one level.** An extension can wrap it in an
  element of its own. `bpmn-extension-fhir-mapping` does. The colour rule of the
  panel 3.35.1 has the same reach.
- **An element without any content gets no icon.** The selectors carry
  `:not(:empty)`. A message without a text but with an action has content.
- **The icon of the panel is hidden** in all three severities. So a message has
  one icon, also if a later panel draws one for an error and a warning.

### Rules of the file

We will change two things at a message. It gets a padding in front of the text and an
icon in it. The front is the right edge in a right-to-left panel. Colour, font, order
and position stay with the panel.

We will draw the icon with `clip-path: path()` on a pseudo-element. The glyph is a
hole in the shape. The file loads no image and no font. A content security policy
without `img-src data:` does not block it.

We will derive the paths from `src/shared/severity-icon.js`.
`node tools/panel-icons.mjs` prints them. A test compares them with the stylesheet.
The other rules of [ADR-0006](0006-theme-tokens-through-fallbacks.md) apply without
a change, for example the tokens with fallbacks.

## Consequences

- Every display and the panel show the same three icons.
- The messages of other extensions get the icon as soon as the host imports the
  file. The file sends no event and changes no DOM. So it cannot break their data.
- A host with two panels on one page gets the icons in both.
- The file depends on class names of `@bpmn-io/properties-panel`. They are no
  documented API. If a later version renames them, the icon goes away and the panel
  looks as without the file. The browser tests on both peer sets then fail.
- A host with an own stylesheet for the same pseudo-element or the same padding
  meets a specificity of three classes.
- An icon has no accessible name. The panel gives a message no name for its severity
  either. The text of the message has to say what is wrong.
- The severities differ by shape and glyph in the panel now, not by colour alone
  (WCAG 1.4.1).

## Alternatives considered

- **A mask or a background with a data URI** — it is an image load for a content
  security policy. A policy without `img-src data:` blocks it. The messages then have room
  for an icon and no icon.
- **An icon font** — `bpmn-font` has fitting glyphs, but the stylesheet would load
  or require a font. Issue #73 excludes that.
- **A class with the prefix `bpd-` on the container of the panel** — the selector
  would follow ADR-0004. The adapter reaches the container only through a private
  field of the renderer. K7 forbids that. The host could set the class, but then the
  import alone would have no effect.
- **Icon elements that the adapter inserts into the panel** — the panel renders with
  Preact and owns its DOM. A foreign node breaks its next render. K7 forbids it.
- **An icon as a character in the message text** — it changes the data. An echo of
  the message would carry the icon, and the findings list would show it twice.
- **The child combinator `>`** — it is narrower. A message that an extension wraps in
  an element of its own would stay without an icon.
