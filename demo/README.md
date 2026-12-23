# Demo

A host application with a BPMN tab and a DMN tab. It wires every module of the library. A "Scenario" control reproduces the states 1 to 9 of the [editor mockup](../docs/mockups/editor-mockup.html). The controls "Precedence" and "Host rendering" switch two options of the library. The checkboxes "Displays" switch each display on and off. The scenario "Recommended set" starts with the displays of `src/diagnostics.json`. They are the defaults of the library: markers, panel and findings list. The checkboxes turn on the banner, the counter and the toast.

Open the hosted demo: <https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/>. The guide is [`../docs/demo.md`](../docs/demo.md).

The workspace is private. It is not part of the published package. The workflow `pages.yml` deploys the built demo to GitHub Pages on a push to `main` and on demand.

## Run it

From the repository root:

```bash
npm install     # installs this workspace too
npm run demo    # Vite dev server on http://localhost:5173
```

`npm run demo:build` creates a static build in `demo/dist`.

## Run it in Docker

From the repository root. The compose file is `compose.yaml` in the repository root.

```bash
docker compose up --build    # serves http://localhost:8080/
docker compose down          # stops and removes the container
```

`DEMO_PORT=8081 docker compose up --build` uses another host port. The guide describes the image.

## Check it

```bash
npm --prefix demo test                # static checks, no browser
npx playwright install chromium       # once
npm --prefix demo run check           # every state in headless Chromium
npm --prefix demo run check -- --url http://localhost:8080/   # the same against a served demo
npm --prefix demo run screenshots     # the same, and writes docs/screenshots/demo/*.png
```

## Rules

- Demo data is recognisably synthetic. Codes start with `DEMO-`. The server is `tx.example.org`. Names carry the word "synthetic". Never use real data.
- The demo imports the library from `../src`. It never copies library code.
- `src/diagnostics.json` and `src/import-toast.js` are the samples of [`../examples/integration`](../examples/integration). Change both places. The static check compares them.
- The demo loads nothing from another host. Fonts and styles are bundled. The container sends a content security policy that forbids it.
- The foreign plugin in `src/foreign-sender.js` imports nothing from the library.
- Dependencies of the demo belong in `demo/package.json`.
