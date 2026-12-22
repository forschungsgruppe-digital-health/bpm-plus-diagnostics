# ADR-0007: DMN coordinator on manager level

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** the maintainer

## Context

dmn-js is a manager with one editor per view type. Each editor has its own
injector and event bus. [ADR-0002](0002-finding-contract.md) left open which
identifier a finding in a decision table uses. Earlier reviews left two points
to issue #17.

- Diagrams that share a store share the source `external`. One panel adapter
  could drop the snapshot of another one
  ([ADR-0003](0003-panel-ownership-and-compatibility-modes.md)).
- The service of a destroyed diagram still wrote to a shared store.

Facts from the dmn-js source, checked for 17.5.0 and 18.2.0
(`dmn-js-shared/lib/base/Manager.js`):

- The manager reads `options[viewType]` when it creates an editor. It creates
  each editor once.
- `import.done` and `views.changed` fire on the manager. `viewer.created`
  announces a new editor.
- A view switch calls `clear` and `detach` on the old editor.
- The manager has no destroy event.
- The DRD fires `import.done` on its own event bus each time it opens.

dmnlint checks the whole model. The DRD is the only view with overlays and
with a properties panel.

## Decision

We will add a coordinator above the views. It lives in the export `./dmn`.

The maintainer decided the subpath on 2026-12-22 (issue #57,
[question 17-1](../open-questions.md#17-1-subpath-of-the-dmn-coordinator)). The
first version of this ADR placed the coordinator in `./dmnlint`. `./dmnlint` now
holds the lint source only. It keeps no alias, because nothing is published.

1. **One store for all views.** `withDmnDiagnostics(config, { store, modules })`
   returns dmn-js options in which every view type has the core module, the
   findings list module and `bpmPlusDiagnostics.store`. The host passes the
   result to the constructor of dmn-js.
2. **Sources on the manager.** `createDmnDiagnostics(dmnModeler, { store })`
   binds the import source and the dmnlint source to the manager. They write to
   the store. `bindDmnlint` is no service of a view.
3. **The scope names the DRD element.** A finding of dmnlint has the id of the
   element that the DRD draws in `scope.elementId`. A part of a decision maps
   to the decision. `finding.report.id` keeps the reported element. The finding
   contract does not change.
4. **Navigation opens the view first.** The coordinator finds the view of a
   finding in the moddle tree. It calls `dmnModeler.open(view)` and then lets
   the findings list service of the DRD select the element. Decision tables
   and expressions are opened only.
5. **Foreign panel snapshots have an owner.** Each panel adapter marks its
   snapshots in the source `external` and touches only its own. With a shared
   store the owner is part of the key. An adapter withdraws its snapshots on
   `diagram.clear` and `diagram.destroy`.
6. **A destroyed service writes nothing.** `set`, `clear` and `clearAll` return
   `false` after `diagram.destroy` and `viewer.destroy`.
7. **No patching.** The coordinator uses the public API of the manager only. It
   never writes to `dmnModeler._options` or `dmnModeler._viewers` (K7).

## Consequences

- A host needs two steps: the options before the constructor and the binding
  after it. dmn-js offers no way to add a module to an existing editor.
- The marker of a decision counts the findings of its decision table.
- Two findings in different rules of one table share `scope.elementId`. The
  list tells them apart by message. Cell highlighting would need a contract
  extension and an ADR.
- A list that spans the views is mounted through the coordinator. A list that a
  view mounts still belongs to that view.
- The key of a foreign snapshot differs between a shared store and a store of
  its own. The key is no public contract. Nothing but the adapter reads it.
- The reserved service name `bpmPlusDiagnosticsDmnlintSource` of
  [ADR-0004](0004-name-scope-and-naming-conventions.md) stays unused.
- `./dmn` is the one building block that depends on sources and on a display.
  Nothing imports it. `./dmnlint` loads neither the findings list nor the import
  source. `test/layering.test.mjs` guards both rules.
- `findNavigationTarget` and `sameView` belong to `./dmn`. The index of the DMN
  model stays in `./dmnlint`, because the source needs it.
- The view types of dmn-js are defined in `./dmnlint` and exported by both. A
  host that binds the source without the coordinator needs them to configure
  each view.

## Alternatives considered

- **The coordinator in `./dmnlint`** — a host that wants the lint source only
  would load the findings list and the import source as well. A move after the
  first release would be a breaking change.
- **A dmnlint service per view** — each view would lint the whole model. Four
  editors would run four linters and write the same source.
- **One call `createDmnDiagnostics(dmnModeler)` that adds the modules itself**
  — it would have to write to the private options of the manager before the
  first editor exists. That is patching and breaks with an upstream change.
- **The reported element as `scope.elementId`** — a finding on a rule would
  show nowhere in the DRD. No marker and no panel entry could reach it.
- **A new scope type for table cells** — it changes the contract. Cell
  highlighting is not part of v0.1.
- **One source name per diagram for foreign snapshots** — every display that
  filters by source would see changing names.
- **Extend the findings list service of each view instead** — `navigate` is
  synchronous. Opening a view is not. The element registry of an inactive view
  is empty.
