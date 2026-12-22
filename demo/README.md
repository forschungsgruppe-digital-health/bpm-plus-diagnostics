# Demo

A host application with a BPMN tab and a DMN tab. It wires every module of the library. A "Scenario" control reproduces the states 1 to 9 of the editor sketch.

The guide is [`../docs/demo.md`](../docs/demo.md). The sketch is [`../docs/mockups/editor-mockup.html`](../docs/mockups/editor-mockup.html).

The workspace is private. It is not part of the published package. The workflow `pages.yml` deploys the built demo to GitHub Pages on a push to `main` and on demand. The guide names the address.

## Run it

From the repository root:

```bash
npm install     # installs this workspace too
npm run demo    # Vite dev server on http://localhost:5173
```

`npm run demo:build` creates a static build in `demo/dist`.

## Check it

```bash
npm --prefix demo test                # static checks, no browser
npx playwright install chromium       # once
npm --prefix demo run check           # every state in headless Chromium
npm --prefix demo run screenshots     # the same, and writes docs/screenshots/demo/*.png
```

## Rules

- Demo data is recognisably synthetic. Codes start with `DEMO-`. The server is `tx.example.org`. Names carry the word "synthetic". Never use real data.
- The demo imports the library from `../src`. It never copies library code.
- The demo loads nothing from another host. Fonts and styles are bundled.
- Dependencies of the demo belong in `demo/package.json`.
