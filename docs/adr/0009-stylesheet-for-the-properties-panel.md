# ADR-0009: A stylesheet with selectors of the properties panel

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** the maintainer

## Context

The maintainer asked for icons that match the severity at the inputs of the
properties panel and in the findings list. Issue #73 records it. An error has a
circle with a cross. A warning has a triangle with `!`. An info has a circle
with `i`.

The maintainer then asked for a rectangle around a message below an input, in the colour
of the severity. Issue #85 records it. The maintainer approved a prototype on 2026-12-22.

The panel of bpmn.io renders the message of an entry itself. The library sends
data to it and adds no DOM ([ADR-0003](0003-panel-ownership-and-compatibility-modes.md)).

- `@bpmn-io/properties-panel` 3.62.0 draws an icon for an info only. An error and
  a warning are coloured text.
- The version 3.35.1 is the oldest one that the library supports. It shows errors
  only and draws no icon.
- Both versions put the message into an element with one class per severity, for
  example `bio-properties-panel-error`. The element lies inside
  `bio-properties-panel-entry`. No class of this library is on it or above it.
- The colour of the text comes from a rule with one class in 3.62.0. The rule of 3.35.1
  has two classes.

[ADR-0004](0004-name-scope-and-naming-conventions.md) and requirement K8 say that
every selector of a stylesheet needs a class with the prefix `bpd-`. Such a
selector cannot reach the message of the panel.

The library must work next to other bpmn.io extensions. A stylesheet that names
classes of the panel acts on every panel of the page. It also acts on the messages
of other extensions. The maintainer wants that. The severity decides about the
look, not the source.

## Decision

We will ship one more stylesheet, `./properties-panel/properties-panel.css`. The
maintainer approved the new subpath export on 2026-12-22. The host imports it. No
JavaScript of the library does. Without the import the panel looks as before.

### Selectors

We will allow this one file to name classes of the panel. Every selector names a message
inside an entry. It starts with
`.bio-properties-panel-entry .bio-properties-panel-<severity>`. Three selectors start with
`.bio-properties-panel-checkbox-entry` instead, see [Rules of the file](#rules-of-the-file).
`FOREIGN_SELECTORS` in `tools/check-styles.mjs` lists the fifteen selectors. The list
is exact. Another selector fails `npm run styles`. An entry of the list that no
rule uses fails as well. The rule of ADR-0004 stays for every other stylesheet.

- **The entry is part of the selector.** A tooltip, a dialog or a page outside an
  entry that uses the same class gets no icon and no box.
- **The message can lie deeper than one level.** An extension can wrap it in an
  element of its own. `bpmn-extension-fhir-mapping` does. The colour rule of the
  panel 3.35.1 has the same reach.
- **An element without any content gets no icon and no box.** The selectors carry
  `:not(:empty)`. A message without a text but with an action has content.
- **The specificity decides, not the order of the files.** A selector for a message has
  the specificity of three classes, because `:not(:empty)` counts as one. That is more than
  every rule of the panel for a message, in both supported versions. A host can load the
  stylesheets in any order.
- **The icon of the panel is hidden** in all three severities. So a message has
  one icon, also if a later panel draws one for an error and a warning.

### Rules of the file

We will draw a box around a message and an icon in front of its text. Font, order and
position stay with the panel.

- **Border.** One pixel on each side and three pixels at the start. The start is the right
  edge in a right-to-left panel. The file uses logical properties for every side.
- **Colours.** An error has `--bio-danger` on `--bio-danger-surface-subtle`. A warning has
  `--bio-warning-marker` on `--bio-warning-surface`. An info has `--bio-info` on
  `--bio-info-surface`.
- **Text.** The text of a message has the colour `--bio-text`. The colours of the panel
  reach 4.34:1 for an error and 4.09:1 for a warning on the new background. WCAG 2.2 AA asks
  for 4.5:1. The banner and the counter have the same text colour on the same backgrounds.
- **Action.** The panel draws the button. Its text gets `--bio-primary-hover`, because
  `--bio-primary` has less than 4.5:1 on every background of the box. The rule leaves a hovered
  button alone. There the panel has a light text on `--bio-primary`.
- **Size.** The box is as wide as the entry. The minimum height of the panel counts the
  content of the box, so a message keeps its height when its action comes or goes. A long word
  breaks.
- **Checkbox.** The panel gives a checkbox after another one a margin of minus 8 pixels. It
  would cover the lower edge of a box before it. A box at the end of a checkbox entry gets
  more margin, so that the usual 6 pixels stay. This needs three selectors of its own.

We will draw the icon with `clip-path: path()` on a pseudo-element. The glyph is a
hole in the shape. The file loads no image and no font. A content security policy
without `img-src data:` does not block it.

We will derive the paths from `src/shared/severity-icon.js`.
`node tools/panel-icons.mjs` prints them. A test compares them with the stylesheet.
The other rules of [ADR-0006](0006-theme-tokens-through-fallbacks.md) apply without
a change, for example the tokens with fallbacks.

## Consequences

- Every display and the panel show the same three icons.
- The panel shows a message as a box, like the banner and the counter. A message belongs to
  its input at a glance.
- A message with a box needs more room. It is 12 pixels higher and its lines are 20 pixels
  shorter than with the icon alone.
- The messages of other extensions get the box and the icon as soon as the host imports the
  file. The file sends no event and changes no DOM. So it cannot break their data.
- A host with two panels on one page gets the box and the icons in both.
- The file depends on class names of `@bpmn-io/properties-panel`. They are no
  documented API. If a later version renames them, the box and the icon go away and the
  panel looks as without the file. The browser tests on both peer sets then fail.
- A host with an own stylesheet for the same pseudo-element or the same box
  meets a specificity of three classes. There is no option for the box. A switch would need
  an adapter that marks the panel for the stylesheet, and a stylesheet of its own would be one
  more subpath export. The guide shows the rules that take the box away, and a browser test
  runs them.
- A dark theme has to keep the contrast of `--bio-text`, `--bio-primary-hover` and the marker
  tokens on the surfaces of the severities.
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
- **The text colour of the panel with a lighter background** — even white gives the warning
  text only 4.32:1. The box would then have no tint.
- **A text colour per severity** — the theme has `--bio-danger-text` with 6.50:1 for an error.
  Its text colour for a warning is the one of the panel and misses 4.5:1. A red text next to a
  dark one would look like a mistake.
- **An outline or a shadow instead of a border** — it needs no room, but a shadow goes away in
  forced colours, and an outline has no thick edge at one side.
- **`!important` for the text colour** — it wins as well. A host could then only override it
  with `!important`.
- **The child combinator `>`** — it is narrower. A message that an extension wraps in
  an element of its own would stay without an icon.
