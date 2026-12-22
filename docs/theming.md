# Theming

The displays of the library take their colours from the design tokens of
[`@bpmn-io/theme`](https://github.com/bpmn-io/themes). A host with a theme
colours them like the rest of bpmn.io. A host without a theme gets the default
look of bpmn.io.

This guide covers requirement K8 and issue #16. The decision behind it is
[ADR-0006](adr/0006-theme-tokens-through-fallbacks.md). Issue #73 added the icons in
the properties panel. Issue #85 added the box around a message there. Their decision is
[ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md).

## Rules

The four stylesheets follow the same rules. `npm run styles` checks them.

| Rule | Check |
|---|---|
| Every class starts with `bpd-`. | A selector without a `bpd-` class fails. A foreign class fails. |
| No global selector. | A type selector, `*`, `:root` or an ID without a `bpd-` class fails. `@import`, `@font-face` and `@property` fail. |
| A `bpd-` class must scope the selector. | A `bpd-` class that only appears inside `:not()` or `:has()` fails, for example `div:not(.bpd-a)`. `:is()` and `:where()` fail if one alternative has no `bpd-` class. A sibling after `~` or `+` without a `bpd-` class fails. |
| No text in a stylesheet. | A `content` declaration with a text fails. A text must pass through `translate`. |
| A colour is a `--bio-*` token. | A hex value, a colour function or a colour name outside a `var()` fallback fails. |
| Every token has a fallback. | `var(--bio-x)` without a second argument fails. |
| A fallback is the value of `@bpmn-io/theme` 0.3.0. | A value that differs from the installed theme fails. A token that the theme does not define fails. |
| The stylesheet declares no token. | A declaration of a custom property without the prefix `--bpd-` fails. |
| Motion respects the user. | `animation` and `transition` outside `@media (prefers-reduced-motion: no-preference)` fail. |
| Keyframes carry the prefix. | `@keyframes` without the prefix `bpd-` fails. |

A colour looks like this in a stylesheet:

```css
.bpd-notice {
  color: var(--bio-text, hsl(225, 10%, 15%));
}

.bpd-icon--error .bpd-icon__shape {
  fill: var(--bio-danger-marker, var(--bio-danger, hsl(360, 100%, 45%)));
}
```

The second example follows the theme. There `--bio-danger-marker` is an alias
of `--bio-danger`.

### Exceptions

- **System colours.** Inside `@media (forced-colors: active)` the stylesheets
  use system colours such as `CanvasText` and `Highlight`. They are the right
  values in the high contrast mode of the operating system. Outside that block
  a system colour fails the check.
- **Five foreign classes.** They set the stacking order while a marker list is open.
  Every selector needs `:has(.bpd-marker--open)`. So nothing changes while no list is
  open. The rules set `z-index` and nothing else. `FOREIGN_CLASSES` in
  `tools/check-styles.mjs` lists the classes with their reasons.

  | Class | Role | `z-index` while a list is open |
  |---|---|---|
  | `djs-overlay` | the box of one overlay | 600, under the pointer 700. Both only count inside of the box of all overlays. |
  | `djs-overlay-container` | the box of all overlays | 2 |
  | `djs-container` | the canvas. It only scopes the rules of the next two. | none |
  | `djs-context-pad` | the context pad | 1 instead of 100 |
  | `djs-direct-editing-parent` | the box for direct editing | 3 |

  The values 1 to 3 stay below the search pad (10), the logo of bpmn.io (100) and a popup
  menu (200). The values 600 and 700 only count between overlays. They lie above a
  badge of bpmn-js-bpmnlint (500) and below a badge under the pointer (1000). See
  [What an open list covers](canvas-markers.md#what-an-open-list-covers).
- **One stylesheet for foreign elements.** `properties-panel/properties-panel.css`
  draws a box and an icon at the messages that the panel renders. They have no `bpd-`
  class. `FOREIGN_SELECTORS` in `tools/check-styles.mjs` lists the fifteen selectors of the
  file. Another selector fails, also in this file. An entry of the list without a
  rule fails too. [ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md) holds
  the reason.
- **Keywords.** `currentColor`, `transparent`, `inherit` and `none` name no
  colour of their own. They are allowed.

## Tokens

The stylesheets read these tokens. The fallback is the value of
`@bpmn-io/theme` 0.3.0.

| Token | Fallback | Read by |
|---|---|---|
| `--bio-border` | `hsl(225, 10%, 75%)` | `canvas`, `findings-list`, `host` |
| `--bio-border-input` | `hsl(225, 10%, 75%)` | `findings-list` |
| `--bio-border-subtle` | `hsl(225, 10%, 85%)` | `findings-list` |
| `--bio-danger` | `hsl(360, 100%, 45%)` | `canvas`, `findings-list`, `host`, `properties-panel` |
| `--bio-danger-marker` | `var(--bio-danger)` | `canvas`, `findings-list`, `host`, `properties-panel` |
| `--bio-danger-surface-subtle` | `hsl(360, 100%, 97%)` | `canvas`, `host`, `properties-panel` |
| `--bio-focus` | `hsl(205, 100%, 40%)` | `canvas`, `findings-list`, `host` |
| `--bio-info` | `hsl(205, 100%, 40%)` | `canvas`, `findings-list`, `host`, `properties-panel` |
| `--bio-info-marker` | `var(--bio-info)` | `canvas`, `findings-list`, `host`, `properties-panel` |
| `--bio-info-surface` | `hsl(205, 100%, 95%)` | `canvas`, `host`, `properties-panel` |
| `--bio-primary` | `hsl(205, 100%, 40%)` | `findings-list` |
| `--bio-primary-hover` | `hsl(205, 100%, 35%)` | `properties-panel` |
| `--bio-primary-surface` | `hsl(205, 100%, 95%)` | `findings-list` |
| `--bio-radius-lg` | `4px` | `canvas`, `host` |
| `--bio-radius-md` | `3px` | `properties-panel` |
| `--bio-radius-sm` | `2px` | `findings-list` |
| `--bio-shadow` | `hsla(0, 0%, 0%, 30%)` | `canvas`, `host` |
| `--bio-surface` | `hsl(0, 0%, 100%)` | `canvas`, `findings-list`, `host` |
| `--bio-surface-medium` | `hsl(225, 10%, 95%)` | `findings-list` |
| `--bio-surface-overlay` | `hsl(0, 0%, 100%)` | `canvas`, `host` |
| `--bio-surface-strong` | `hsl(225, 10%, 90%)` | `findings-list` |
| `--bio-surface-subtle` | `hsl(225, 10%, 97%)` | `findings-list`, `host` |
| `--bio-text` | `hsl(225, 10%, 15%)` | `canvas`, `findings-list`, `host`, `properties-panel` |
| `--bio-text-on-primary` | `hsl(0, 0%, 100%)` | `canvas`, `findings-list`, `host` |
| `--bio-text-subtle` | `hsl(225, 10%, 35%)` | `canvas`, `findings-list`, `host` |
| `--bio-warning` | `hsl(35, 84%, 62%)` | `host` |
| `--bio-warning-marker` | `hsl(28, 100%, 45%)` | `canvas`, `findings-list`, `host`, `properties-panel` |
| `--bio-warning-surface` | `hsl(38, 100%, 96%)` | `canvas`, `host`, `properties-panel` |

## Severity icons

Every display and the properties panel show the same icon for a severity.

| Severity | Shape | Glyph | Token |
|---|---|---|---|
| `error` | circle | cross | `--bio-danger-marker` |
| `warning` | triangle | `!` | `--bio-warning-marker` |
| `info` | circle | `i` | `--bio-info-marker` |

- `src/shared/severity-icon.js` holds the geometry. The markers, the counter, the
  findings list, the banner and the toast draw it as inline SVG.
- The panel renders its messages itself. The stylesheet
  `properties-panel/properties-panel.css` draws the icon there with
  `clip-path: path()`. `node tools/panel-icons.mjs` prints the paths from the same
  geometry. A test compares them.
- No icon needs an image, a font or a request. A content security policy needs no
  `img-src` for them. The stylesheets of bpmn.io have needs of their own.
- An icon is decorative. A display of the library also names the severity as text for
  a screen reader.
- In forced colours the icons in the panel and in the findings list take the text
  colour of the system. The markers, the counter, the banner and the toast keep the
  token of the severity and the light glyph. They all stay visible.

[Icons in the panel](properties-panel-adapter.md#severity-icons) describes the
stylesheet for the panel.

## Message box in the properties panel

The same stylesheet draws a box around a message of the panel. The box has the colours
of the severity.

| Severity | Border | Background |
|---|---|---|
| `error` | `--bio-danger` | `--bio-danger-surface-subtle` |
| `warning` | `--bio-warning-marker` | `--bio-warning-surface` |
| `info` | `--bio-info` | `--bio-info-surface` |

- **The text is dark.** It has the colour `--bio-text` in every severity, like the text of
  the banner and of the counter. The colours of the panel are too light for the background.
  An error would have 4.34:1 and a warning 4.09:1. The theme has no darker text colour for a
  warning.
- **The text of the action is darker as well.** It has the colour `--bio-primary-hover`.
  The colour of the panel is `--bio-primary`. It has 4.65:1 on white, but only 4.14:1 on the
  background of an info. A hovered action keeps the colours of the panel.
- The warning border is `--bio-warning-marker`. A field with a warning has the border
  `--bio-warning`. That token has only 1.86:1 on the background of the box.
- In forced colours the browser replaces the border, the text and the background with system
  colours. The box stays visible.

[Message box](properties-panel-adapter.md#message-box) describes the layout.

## How a host applies a theme

The library does not load `@bpmn-io/theme`. It is not a peer. A theme works
through CSS inheritance. A display takes a token from its nearest ancestor that
declares it.

The library sets no class besides its own `bpd-` classes. It does not put
`bio-theme-parent` on its roots. The stylesheets have no selector for that
class.

### Tokens on an ancestor

A host can set the tokens on any ancestor of the displays:

```css
.my-app {
  --bio-danger-marker: hsl(350, 80%, 40%);
}
```

This reaches the banner, the toast and the findings list, because the host
mounts them into its own containers. It does not reach the markers and the
counter in a current diagram-js. The stylesheet of diagram-js declares the
default tokens on its canvas container, which carries `bio-theme-parent`. A
declaration on a nearer element wins. The same holds for the box and the icons in a
current properties panel. Its stylesheet declares the defaults on the root of the
panel.

### A theme for `@bpmn-io/theme`

A theme for bpmn.io declares its tokens on elements with the class
`bio-theme-parent`. This is the contract of `@bpmn-io/theme`:

```css
.my-theme .bio-theme-parent,
.my-theme.bio-theme-parent {
  --bio-surface: hsl(225, 10%, 15%);
  --bio-text: hsl(225, 10%, 92%);
}
```

Such a theme reaches the markers and the counter through the canvas container
of diagram-js. The banner, the toast and the findings list live in containers
of the host. The host marks these containers itself:

```html
<body class="my-theme">
  <div id="banner" class="bio-theme-parent"></div>
  <div id="canvas" class="bio-theme-parent"></div>
  <div id="findings" class="bio-theme-parent"></div>
</body>
```

```js
createBanner({ container: document.querySelector('#banner'), diagnostics });
createImportToast({ container: document.querySelector('#canvas'), eventBus });
```

The box and the icons in the properties panel take their tokens from the panel. A current
`@bpmn-io/properties-panel` puts `bio-theme-parent` on its root. So a theme for
bpmn.io reaches the box, the icons and the panel together. A panel without that class takes the
tokens from an ancestor. The host can put the class on the element that it gives to the
panel as `parent`.

The class on the canvas container of the host also covers an old diagram-js
that does not set the class itself. A browser test proves this setup.

The [hosted demo](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/) shows the displays with the default values. The
browser test renders them with a synthetic dark theme and the German texts.
The diagram itself keeps the look of bpmn-js. Its colours are not part of this
library.

### Dark themes

`@bpmn-io/theme` 0.3.0 has one set of values. It has no dark values and no
`prefers-color-scheme` block. The library adds none of its own. A dark look is
the task of the host theme.

Every colour of the displays is a token. A dark theme that sets the tokens of
the table above colours every display. No display keeps a light colour.

The glyph of a severity icon uses `--bio-text-on-primary`. The outline of a
marker and of a list icon uses `--bio-surface`. A dark theme must keep 3:1
between these two and the three marker tokens.

The box of a message in the properties panel uses `--bio-text` and `--bio-primary-hover` on
the surface of the severity. A dark theme must keep 4.5:1 for both. The glyph of the icon
is a hole. It shows the background of the box. So the marker token must keep 3:1 there.

The stylesheet of `@bpmn-io/properties-panel` 3.62.0 declares no `--bio-info-surface`. A
dark theme that sets only the tokens of the panel keeps the light background of an info.
The light text then has about 1.1:1. Set this token as well.

## Contrast

The target is WCAG 2.2 AA. Text needs 4.5:1 (success criterion 1.4.3). An icon
and the border of a control need 3:1 (1.4.11). `npm run contrast` measures
every pair that the stylesheets combine. It fails when a pair misses its
threshold. The numbers are rounded down.

The numbers hold for the values of `@bpmn-io/theme` 0.3.0. These are the
fallbacks. A host theme that overrides tokens has to measure its own values.

### Severity colours

| Use | Foreground | Background | Ratio | Required | Result |
|---|---|---|---|---|---|
| glyph on the error icon | `--bio-text-on-primary` | `--bio-danger-marker` | 4.81:1 | 3:1 | pass |
| error icon: marker outline on the canvas, list row, list icon outline, toast, counter without colour | `--bio-danger-marker` | `--bio-surface` | 4.81:1 | 3:1 | pass |
| error icon: hovered list row | `--bio-danger-marker` | `--bio-surface-subtle` | 4.49:1 | 3:1 | pass |
| error icon: hovered severity filter | `--bio-danger-marker` | `--bio-surface-medium` | 4.29:1 | none (outlined) | n/a |
| error icon: pressed severity filter | `--bio-danger-marker` | `--bio-surface-strong` | 3.78:1 | none (outlined) | n/a |
| error icon: list row of the selected element | `--bio-danger-marker` | `--bio-primary-surface` | 4.28:1 | none (outlined) | n/a |
| error icon and border: banner, counter | `--bio-danger-marker` | `--bio-danger-surface-subtle` | 4.34:1 | 3:1 | pass |
| error banner and counter: text | `--bio-text` | `--bio-danger-surface-subtle` | 14.01:1 | 4.5:1 | pass |
| error banner: detail and close button | `--bio-text-subtle` | `--bio-danger-surface-subtle` | 6.73:1 | 4.5:1 | pass |
| error banner: bottom line | `--bio-danger` | `--bio-danger-surface-subtle` | 4.34:1 | none (decorative) | n/a |
| error box in the properties panel: border next to the panel | `--bio-danger` | `--bio-surface` | 4.81:1 | 3:1 | pass |
| error box in the properties panel: border next to the background | `--bio-danger` | `--bio-danger-surface-subtle` | 4.34:1 | 3:1 | pass |
| error box in the properties panel: icon next to the panel | `--bio-danger-marker` | `--bio-surface` | 4.81:1 | 3:1 | pass |
| error box in the properties panel: icon and its glyph | `--bio-danger-marker` | `--bio-danger-surface-subtle` | 4.34:1 | 3:1 | pass |
| error box in the properties panel: text | `--bio-text` | `--bio-danger-surface-subtle` | 14.01:1 | 4.5:1 | pass |
| error box in the properties panel: text of the action | `--bio-primary-hover` | `--bio-danger-surface-subtle` | 5.22:1 | 4.5:1 | pass |
| error box in the properties panel: border of the action | `--bio-primary` | `--bio-danger-surface-subtle` | 4.20:1 | 3:1 | pass |
| error box in the properties panel: focus outline of the action | `--bio-focus` | `--bio-danger-surface-subtle` | 4.20:1 | 3:1 | pass |
| glyph on the warning icon | `--bio-text-on-primary` | `--bio-warning-marker` | 3.24:1 | 3:1 | pass |
| warning icon: marker outline on the canvas, list row, list icon outline, toast, counter without colour | `--bio-warning-marker` | `--bio-surface` | 3.24:1 | 3:1 | pass |
| warning icon: hovered list row | `--bio-warning-marker` | `--bio-surface-subtle` | 3.03:1 | 3:1 | pass |
| warning icon: hovered severity filter | `--bio-warning-marker` | `--bio-surface-medium` | 2.89:1 | none (outlined) | n/a |
| warning icon: pressed severity filter | `--bio-warning-marker` | `--bio-surface-strong` | 2.55:1 | none (outlined) | n/a |
| warning icon: list row of the selected element | `--bio-warning-marker` | `--bio-primary-surface` | 2.89:1 | none (outlined) | n/a |
| warning icon and border: banner, counter | `--bio-warning-marker` | `--bio-warning-surface` | 3.07:1 | 3:1 | pass |
| warning banner and counter: text | `--bio-text` | `--bio-warning-surface` | 14.68:1 | 4.5:1 | pass |
| warning banner: detail and close button | `--bio-text-subtle` | `--bio-warning-surface` | 7.05:1 | 4.5:1 | pass |
| warning banner: bottom line | `--bio-warning` | `--bio-warning-surface` | 1.86:1 | none (decorative) | n/a |
| warning box in the properties panel: border next to the panel | `--bio-warning-marker` | `--bio-surface` | 3.24:1 | 3:1 | pass |
| warning box in the properties panel: border next to the background | `--bio-warning-marker` | `--bio-warning-surface` | 3.07:1 | 3:1 | pass |
| warning box in the properties panel: icon next to the panel | `--bio-warning-marker` | `--bio-surface` | 3.24:1 | 3:1 | pass |
| warning box in the properties panel: icon and its glyph | `--bio-warning-marker` | `--bio-warning-surface` | 3.07:1 | 3:1 | pass |
| warning box in the properties panel: text | `--bio-text` | `--bio-warning-surface` | 14.68:1 | 4.5:1 | pass |
| warning box in the properties panel: text of the action | `--bio-primary-hover` | `--bio-warning-surface` | 5.47:1 | 4.5:1 | pass |
| warning box in the properties panel: border of the action | `--bio-primary` | `--bio-warning-surface` | 4.40:1 | 3:1 | pass |
| warning box in the properties panel: focus outline of the action | `--bio-focus` | `--bio-warning-surface` | 4.40:1 | 3:1 | pass |
| glyph on the info icon | `--bio-text-on-primary` | `--bio-info-marker` | 4.65:1 | 3:1 | pass |
| info icon: marker outline on the canvas, list row, list icon outline, toast, counter without colour | `--bio-info-marker` | `--bio-surface` | 4.65:1 | 3:1 | pass |
| info icon: hovered list row | `--bio-info-marker` | `--bio-surface-subtle` | 4.34:1 | 3:1 | pass |
| info icon: hovered severity filter | `--bio-info-marker` | `--bio-surface-medium` | 4.15:1 | none (outlined) | n/a |
| info icon: pressed severity filter | `--bio-info-marker` | `--bio-surface-strong` | 3.66:1 | none (outlined) | n/a |
| info icon: list row of the selected element | `--bio-info-marker` | `--bio-primary-surface` | 4.14:1 | none (outlined) | n/a |
| info icon and border: banner, counter | `--bio-info-marker` | `--bio-info-surface` | 4.14:1 | 3:1 | pass |
| info banner and counter: text | `--bio-text` | `--bio-info-surface` | 13.82:1 | 4.5:1 | pass |
| info banner: detail and close button | `--bio-text-subtle` | `--bio-info-surface` | 6.64:1 | 4.5:1 | pass |
| info banner: bottom line | `--bio-info` | `--bio-info-surface` | 4.14:1 | none (decorative) | n/a |
| info box in the properties panel: border next to the panel | `--bio-info` | `--bio-surface` | 4.65:1 | 3:1 | pass |
| info box in the properties panel: border next to the background | `--bio-info` | `--bio-info-surface` | 4.14:1 | 3:1 | pass |
| info box in the properties panel: icon next to the panel | `--bio-info-marker` | `--bio-surface` | 4.65:1 | 3:1 | pass |
| info box in the properties panel: icon and its glyph | `--bio-info-marker` | `--bio-info-surface` | 4.14:1 | 3:1 | pass |
| info box in the properties panel: text | `--bio-text` | `--bio-info-surface` | 13.82:1 | 4.5:1 | pass |
| info box in the properties panel: text of the action | `--bio-primary-hover` | `--bio-info-surface` | 5.15:1 | 4.5:1 | pass |
| info box in the properties panel: border of the action | `--bio-primary` | `--bio-info-surface` | 4.14:1 | 3:1 | pass |
| info box in the properties panel: focus outline of the action | `--bio-focus` | `--bio-info-surface` | 4.14:1 | 3:1 | pass |

Notes:

- **Outlined.** The icon of the findings list has an outline in
  `--bio-surface`. The outline is the colour next to the icon. So the icon keeps
  the ratio of the row "marker outline on the canvas" on every background. The
  warning colour alone reaches only 2.55:1 to 2.89:1 on a hovered filter, a
  pressed filter and the selected row. The table keeps these numbers visible.
- **Decorative.** The bottom line of a banner repeats the severity. The icon,
  the hidden severity text and the role carry it. The line has no threshold.
- **Panel.** The background of the panel is `--bio-surface`. The panel 3.35.1 has the same
  white without the token. The border of the box stands between the panel and the background
  of the box, so the table has a row for each side. The glyph is a hole in the icon, so one
  number covers the icon and its glyph. The panel draws the border and the focus outline of
  the action. The table measures them on the new background.
- **Never colour alone.** Each severity has its own icon shape and glyph. A
  screen reader gets the severity as text in every display of the library. The panel
  has no such text.

### Neutral colours

| Use | Foreground | Background | Ratio | Required | Result |
|---|---|---|---|---|---|
| text of the list, the counter and the notices | `--bio-text` | `--bio-surface` | 15.51:1 | 4.5:1 | pass |
| text of the marker list and the toast | `--bio-text` | `--bio-surface-overlay` | 15.51:1 | 4.5:1 | pass |
| list header, hovered row, hovered action button | `--bio-text` | `--bio-surface-subtle` | 14.48:1 | 4.5:1 | pass |
| hovered severity filter | `--bio-text` | `--bio-surface-medium` | 13.84:1 | 4.5:1 | pass |
| pressed severity filter | `--bio-text` | `--bio-surface-strong` | 12.20:1 | 4.5:1 | pass |
| list row of the selected element | `--bio-text` | `--bio-primary-surface` | 13.82:1 | 4.5:1 | pass |
| source, detail and check time | `--bio-text-subtle` | `--bio-surface` | 7.45:1 | 4.5:1 | pass |
| detail in the marker list and the toast | `--bio-text-subtle` | `--bio-surface-overlay` | 7.45:1 | 4.5:1 | pass |
| status of the list, hovered row | `--bio-text-subtle` | `--bio-surface-subtle` | 6.96:1 | 4.5:1 | pass |
| source and detail in the selected row | `--bio-text-subtle` | `--bio-primary-surface` | 6.64:1 | 4.5:1 | pass |
| border of the counter and of the action button | `--bio-text-subtle` | `--bio-surface` | 7.45:1 | 3:1 | pass |
| border of the pressed severity filter | `--bio-text` | `--bio-surface-strong` | 12.20:1 | 3:1 | pass |
| bar of the selected row | `--bio-primary` | `--bio-primary-surface` | 4.14:1 | 3:1 | pass |
| focus outline | `--bio-focus` | `--bio-surface` | 4.65:1 | 3:1 | pass |
| focus outline in the list header | `--bio-focus` | `--bio-surface-subtle` | 4.34:1 | 3:1 | pass |
| hovered action in the properties panel | `--bio-text-on-primary` | `--bio-primary` | 4.65:1 | 4.5:1 | pass |
| border of the idle filter, the toast and the marker list | `--bio-border` | `--bio-surface` | 1.89:1 | none (decorative) | n/a |
| border of the source filter | `--bio-border-input` | `--bio-surface` | 1.89:1 | none (decorative) | n/a |
| row lines of the list | `--bio-border-subtle` | `--bio-surface` | 1.43:1 | none (decorative) | n/a |

The focus outline is 2 pixels wide. It has at least 3:1 against the surfaces.

## Checks

| Command | What it does |
|---|---|
| `npm run styles` | Runs `tools/check-styles.mjs` on every stylesheet under `src/`. It also runs the upstream tool `bpmn-io-theme-validate` on the fallback values. |
| `npm run contrast` | Runs `tools/contrast.mjs`. `-- --markdown` prints the tables of this guide. |
| `node tools/panel-icons.mjs` | Prints the paths for the icons in the properties panel. Run it after a change of an icon and copy the lines into the stylesheet. |
| `node tools/check-styles.mjs path/to/file.css` | Checks other stylesheets. |

`npm run styles` and `npm run contrast` are steps of `npm run verify`.

The browser test also writes two screenshots, one with the default values and
one with the synthetic dark theme. This command writes them to the git-ignored
folder `docs/screenshots/`. CI uploads them as an artifact. The repository holds no screenshots. See [testing.md](testing.md#screenshots).

```sh
VITE_BPD_SCREENSHOTS=1 npm run test:browser -- theming
```

| Test | Covers |
|---|---|
| `test/styles.test.mjs` | Each rule of the checker with a failing example. The stylesheets of the library pass. The fallbacks pass `bpmn-io-theme-validate`. |
| `test/contrast.test.mjs` | Every pair meets its threshold. The tables of this guide match the measured numbers. |
| `test/browser/theming.test.js` | A theme on `.bio-theme-parent` recolours every display in a marked container. A token on a plain ancestor arrives. No display keeps a default colour under a full theme. The list icon has its outline. The German example renders in an editor. |
| `test/panel-icons.test.mjs` | The paths of the stylesheet for the panel equal the geometry of the icons. The stylesheet changes only the properties of the box. It loads nothing. |
| `test/browser/panel-icons.test.js` | The icons in the real panels of bpmn-js and dmn-js: one per message, the contrast of the rendered pixels, a theme, forced colours, and the panel without the stylesheet. |
| `test/browser/panel-box.test.js` | The box in the same panels: the computed colours and their contrast, the order of the stylesheets, the geometry at every kind of entry, a narrow and a right-to-left panel, a theme and forced colours. |
