# Demo

This workspace is a placeholder. It is a minimal Vite page that bundles the library sources.

The real demo follows in issue #19. It will show a BPMN and a DMN editor with the states 1 to 9 of the editor sketch. The sketch is available as [`../docs/mockups/editor-mockup.html`](../docs/mockups/editor-mockup.html).

The workspace is private. It is not part of the published package. It is not a pass/fail gate.

## Run it

From the repository root:

```bash
npm install     # installs this workspace too
npm run demo    # Vite dev server on http://localhost:5173
```

`npm run demo:build` creates a static build in `demo/dist`.

## Rules

- Demo data is recognisably synthetic. Never use real data.
- The demo imports the library from `../src`. It never copies library code.
