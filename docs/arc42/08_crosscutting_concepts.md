# 8. Crosscutting concepts

Each concept has one sentence here. The linked page holds the details.

| Concept | In short | Details |
|---|---|---|
| Finding contract | A finding has a key, a severity, a scope and a message. The service validates and freezes it. | [ADR-0002](../adr/0002-finding-contract.md), [finding-contract.md](../finding-contract.md) |
| Severity mapping | The lint categories `error` and `rule-error` become `error`. `warn` becomes `warning`. `info` stays `info`. | [finding-contract.md](../finding-contract.md#severity-helpers) |
| De-duplication | A `key` occurs once inside a source. Across sources `getAll()` keeps one finding per key, the more severe one. | [finding-contract.md](../finding-contract.md#de-duplication) |
| Naming | Services and events start with `bpmPlusDiagnostics`, CSS classes with `bpd-`. | [ADR-0004](../adr/0004-name-scope-and-naming-conventions.md) |
| Feature detection | A building block asks the injector with `injector.get(name, false)` and stays inert without the service. The markers tell an active lint plugin by its behaviour, not by its service name. | [canvas-markers.md](../canvas-markers.md#next-to-a-lint-plugin-k3), [properties-panel-adapter.md](../properties-panel-adapter.md#panels-without-setdiagnostics) |
| Accessibility | A message has an icon and a text. Every display works with the keyboard. A status message does not move the focus. Nothing moves with `prefers-reduced-motion: reduce`. | [findings-list.md](../findings-list.md#accessibility), [canvas-markers.md](../canvas-markers.md#accessibility), [host-renderers.md](../host-renderers.md#accessibility) |
| Error handling | One invalid finding rejects the whole `set` call, and the old findings stay. A linter that fails becomes one finding. A render hook that throws yields the default notice. | [diagnostics-service.md](../diagnostics-service.md#reporting-findings), [bpmnlint-source.md](../bpmnlint-source.md#failures), [host-renderers.md](../host-renderers.md#rules-of-the-hook) |
| Testing | Node tests, unit tests in jsdom, browser tests and the peer matrix with the sets `lowest` and `latest`. | [testing.md](../testing.md) |
| Theming | Colours are `--bio-*` tokens with fallbacks. | 8.1 |
| Internationalisation | Every text passes through `translate`. | 8.2 |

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
