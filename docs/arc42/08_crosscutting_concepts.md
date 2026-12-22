# 8. Crosscutting concepts

This section is a skeleton. Each concept gets its content with the issue that
implements it. Theming and internationalisation are written, see 8.1 and 8.2.

| Concept | Content to add | Issue |
|---|---|---|
| Finding contract | Summary and link to [ADR-0002](../adr/0002-finding-contract.md) | #5 |
| Severity mapping | Lint categories to the three severities | #5 |
| De-duplication | The role of `key` across sources and displays | #5, #6 |
| Naming | Prefixes for services, events, overlays, CSS and actions. See [ADR-0004](../adr/0004-name-scope-and-naming-conventions.md). | #2 |
| Feature detection | How optional peers and new upstream APIs are detected at runtime | #7 |
| Accessibility | Roles, accessible names, keyboard use, focus rules, reduced motion | #11, #13, #14 |
| Error handling | What happens when a source or a display throws | #6 |
| Testing | Unit tests, browser tests and the peer matrix | #4, #18 |

## 8.1 Theming

Every colour of a stylesheet is a `--bio-*` token of `@bpmn-io/theme` with the
value of version 0.3.0 as its fallback. Every selector is scoped by a class
with the prefix `bpd-`. The stylesheet for the properties panel is the one exception.
It names classes of the panel to draw a box and an icon at a message
([ADR-0009](../adr/0009-stylesheet-for-the-properties-panel.md)). The geometry of the
severity icons has one source, `src/shared/severity-icon.js`. The stylesheets declare no token and ship no
`.bio-theme-parent` block. The library sets no class besides its own. A display
takes a token from its nearest ancestor that declares it. A host with a theme
for `@bpmn-io/theme` marks its containers with `bio-theme-parent`. The library
has no dark values. [ADR-0006](../adr/0006-theme-tokens-through-fallbacks.md) records
the decision.

`npm run styles` checks the rules. `npm run contrast` measures every colour
pair against WCAG 2.2 AA. [theming.md](../theming.md) is the guide. It holds the
measured numbers.

## 8.2 Internationalisation

Every user-facing text passes through the `translate` service of diagram-js.
The English text is the key. Each module keeps its templates in a `texts.js`
catalogue. A count has two templates and passes `count`, so a `translate` can
choose more plural forms. A German translation ships as an example under
`examples/i18n/`.

One internal helper, `src/core/safe-translate.js`, wraps the function of the
host. Every building block uses it. A `translate` that throws or returns no text
yields the English text.

The lint rule `bpd/translated-text` and a rendering test fail when a text
bypasses `translate`. `npm run i18n` fails when the German example misses a
key. [i18n.md](../i18n.md) is the guide.
