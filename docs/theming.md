# Theming

The displays of the library take their colours from the design tokens of
[`@bpmn-io/theme`](https://github.com/bpmn-io/themes). A host with a theme
colours them like the rest of bpmn.io. A host without a theme gets the default
look of bpmn.io.

This guide covers requirement K8 and issue #16. The decision behind it is
[ADR-0006](adr/0006-theme-tokens-through-fallbacks.md).

## Rules

The three stylesheets follow the same rules. `npm run styles` checks them.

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
- **One foreign class.** `.djs-overlay:has(> .bpd-marker--open)` names the
  overlay box of diagram-js. The box needs the stacking order of the open
  marker list. The selector only matches a box that contains a marker of this
  library. `FOREIGN_CLASSES` in `tools/check-styles.mjs` lists the class with
  its reason.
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
| `--bio-danger` | `hsl(360, 100%, 45%)` | `canvas`, `findings-list`, `host` |
| `--bio-danger-marker` | `var(--bio-danger)` | `canvas`, `findings-list`, `host` |
| `--bio-danger-surface-subtle` | `hsl(360, 100%, 97%)` | `canvas`, `host` |
| `--bio-focus` | `hsl(205, 100%, 40%)` | `canvas`, `findings-list`, `host` |
| `--bio-info` | `hsl(205, 100%, 40%)` | `canvas`, `findings-list`, `host` |
| `--bio-info-marker` | `var(--bio-info)` | `canvas`, `findings-list`, `host` |
| `--bio-info-surface` | `hsl(205, 100%, 95%)` | `canvas`, `host` |
| `--bio-primary` | `hsl(205, 100%, 40%)` | `findings-list` |
| `--bio-primary-surface` | `hsl(205, 100%, 95%)` | `findings-list` |
| `--bio-radius-lg` | `4px` | `canvas`, `host` |
| `--bio-radius-sm` | `2px` | `findings-list` |
| `--bio-shadow` | `hsla(0, 0%, 0%, 30%)` | `canvas`, `host` |
| `--bio-surface` | `hsl(0, 0%, 100%)` | `canvas`, `findings-list`, `host` |
| `--bio-surface-medium` | `hsl(225, 10%, 95%)` | `findings-list` |
| `--bio-surface-overlay` | `hsl(0, 0%, 100%)` | `canvas`, `host` |
| `--bio-surface-strong` | `hsl(225, 10%, 90%)` | `findings-list` |
| `--bio-surface-subtle` | `hsl(225, 10%, 97%)` | `findings-list`, `host` |
| `--bio-text` | `hsl(225, 10%, 15%)` | `canvas`, `findings-list`, `host` |
| `--bio-text-on-primary` | `hsl(0, 0%, 100%)` | `canvas`, `findings-list`, `host` |
| `--bio-text-subtle` | `hsl(225, 10%, 35%)` | `canvas`, `findings-list`, `host` |
| `--bio-warning` | `hsl(35, 84%, 62%)` | `host` |
| `--bio-warning-marker` | `hsl(28, 100%, 45%)` | `canvas`, `findings-list`, `host` |
| `--bio-warning-surface` | `hsl(38, 100%, 96%)` | `canvas`, `host` |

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
declaration on a nearer element wins.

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

Notes:

- **Outlined.** The icon of the findings list has an outline in
  `--bio-surface`. The outline is the colour next to the icon. So the icon keeps
  the ratio of the row "marker outline on the canvas" on every background. The
  warning colour alone reaches only 2.55:1 to 2.89:1 on a hovered filter, a
  pressed filter and the selected row. The table keeps these numbers visible.
- **Decorative.** The bottom line of a banner repeats the severity. The icon,
  the hidden severity text and the role carry it. The line has no threshold.
- **Never colour alone.** Each severity has its own icon shape and glyph. A
  screen reader gets the severity as text.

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
| border of the idle filter, the toast and the marker list | `--bio-border` | `--bio-surface` | 1.89:1 | none (decorative) | n/a |
| border of the source filter | `--bio-border-input` | `--bio-surface` | 1.89:1 | none (decorative) | n/a |
| row lines of the list | `--bio-border-subtle` | `--bio-surface` | 1.43:1 | none (decorative) | n/a |

The focus outline is 2 pixels wide. It has at least 3:1 against the surfaces.

## Checks

| Command | What it does |
|---|---|
| `npm run styles` | Runs `tools/check-styles.mjs` on every stylesheet under `src/`. It also runs the upstream tool `bpmn-io-theme-validate` on the fallback values. |
| `npm run contrast` | Runs `tools/contrast.mjs`. `-- --markdown` prints the tables of this guide. |
| `node tools/check-styles.mjs path/to/file.css` | Checks other stylesheets. |

Both commands are steps of `npm run verify`.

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
