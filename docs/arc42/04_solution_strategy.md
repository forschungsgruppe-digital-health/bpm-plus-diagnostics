# 4. Solution strategy

The strategy follows from the quality goals in section 1.3.

| Goal | Approach | Decision |
|---|---|---|
| Compatibility | One layer sits between producers and displays. A source replaces only its own findings. | [ADR-0002](../adr/0002-finding-contract.md) |
| Compatibility | The panel adapter is the single sender of panel diagnostics. It takes over foreign events instead of overwriting them. A host can switch it to the mode `consumer`. | [ADR-0003](../adr/0003-panel-ownership-and-compatibility-modes.md) |
| Compatibility | Every public name carries the prefix `bpmPlusDiagnostics` or `bpd-`. A collision scan backs the names. | [ADR-0004](../adr/0004-name-scope-and-naming-conventions.md) |
| Compatibility | New upstream APIs are detected at runtime. Older panels get a reduced display instead of an error. | ADR-0003 |
| Accessibility | The findings list is the accessible alternative to the canvas markers. Markers are buttons with an accessible name. | issues #11 and #13 |
| Modularity | One subpath export per building block. Optional peers are resolved from the injector and are never imported at module load. | section 5 |
| Consistency | One contract with three severities and four scopes. Lint categories are mapped to it. | ADR-0002 |
| Testability | Unit tests for pure functions. Browser tests for canvas and panel. A peer matrix with the lowest and the latest versions. | issue #4 |

## 4.1 Key ideas

1. **Producers and displays do not know each other.** A producer calls
   `set(source, findings)`. A display listens to `bpmPlusDiagnostics.changed`.
2. **The scope decides the place.** `entry` goes to the panel. `element` goes to
   the canvas. `diagram` goes to the list. `application` goes to the host.
   The list shows all scopes. The banner of the host is off by default. The list is
   then the place of an `application` finding and of its action.
3. **The library renders only where it owns the surface.** The panel renders its
   diagnostics natively. Banner and toast belong to the host. The default
   renderers in `./host` are opt-in and are never registered automatically.
4. **Thin adapters.** Each adapter to an upstream API is small. An upstream
   change then touches one place.
5. **No hidden work at import time.** A module acts only after the host adds it
   to an editor.

## 4.2 Technology decisions

| Topic | Choice | Reason |
|---|---|---|
| Module format | ES modules, no build step | Same as the FGDH extensions. No build artefacts to keep in sync. |
| Integration | diagram-js modules with dependency injection | Works in bpmn-js and in every dmn-js view. |
| UI without the panel | Plain DOM, no UI framework | No runtime dependency. The panel renders its own part with its own stack. |
| Styling | Own stylesheet with `bpd-` classes and `--bio-*` tokens | Themes of the host take effect. |
| Types | JSDoc in the source and hand-written `.d.ts` files | No build step. TypeScript consumers get declarations through `./types`. |
