# 7. Deployment view

The library has no deployment of its own. It runs inside the browser as part of
the host application. The host bundles it.

## Package

The package is `@forschungsgruppe-digital-health/bpm-plus-diagnostics`. It
ships ES modules without a build step.

| Part of the tarball | Content |
|---|---|
| `src/` | The library source and four stylesheets. One folder per subpath export, plus the internal folders `lint` and `shared`. |
| `types/` | The TypeScript declarations. One file per subpath export. |
| `package.json`, `README.md`, `LICENSE` | npm adds them on its own. |

Release Please writes `CHANGELOG.md` with the first release. npm 11 does not
pack it, because `files` does not name it. See question 21-5 in
[open-questions.md](../open-questions.md).

Tests, the demo, the examples, the documentation and the tools are not
published. `tools/check-package-contents.mjs` holds this policy as an
allow-list. `npm run pack:check` runs `npm pack --dry-run` against it. The
check is a step of `npm run verify`.

The package goes to two registries. GitHub Packages is the first.
`publishConfig.registry` and the job `publish-github-packages` name it.
npmjs.com is the second. The job `stage-npmjs` stages the version there with
public access and a provenance statement. A maintainer approves it with 2FA. The
job runs only when the repository variable `NPM_STAGED_PUBLISH` is `true`. It
signs in through trusted publishing with a short-lived OIDC token. No npm token
is stored. The package has no runtime dependencies. `diagram-js` is the only
required peer.

## Peer matrix

`test/matrix.json` defines the supported versions of each peer. The peer
ranges of `package.json` start at its `lowest` set. CI runs the unit and the
browser tests against the `lowest` and the `latest` set. See
[testing.md](../testing.md).

## Demo

`demo/` is a private npm workspace. It is never published as a package.
`pages.yml` deploys it to GitHub Pages on every push to `main` and on demand.
The site is
<https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/>. See
[demo.md](../demo.md).

The demo also runs as a local container. `docker compose up --build` in the
repository root builds it with Node 24 and serves the static build with nginx
on `http://localhost:8080/`. The container is reachable from the same computer
only. Nothing is deployed for it. See
[demo.md](../demo.md#run-it-in-docker).

## Release

Release Please owns the version, the changelog and the tag. See
[ADR-0001](../adr/0001-versioning-and-release-please.md).

1. A push to `main` starts `release-please.yml`. The job `verify` calls
   `validate.yml` and runs the whole gate. Every other job waits for it.
2. Release Please opens or updates the release PR.
3. A maintainer merges the release PR. The workflow runs again. After the gate
   Release Please tags the commit and creates the GitHub Release. It marks a
   release candidate and every version below 1.0.0 as a pre-release.
4. The job `pack` runs `npm run release:check` and `npm run pack:check`. It packs
   one tarball and hands it on with its hash and its tag. The job can read the
   repository only.
5. Two jobs start side by side. They do not depend on each other. Each one
   compares the tarball with the hash and passes it to npm. No code of the
   repository runs there.
   - `publish-github-packages` runs `npm publish`. GitHub Packages has the
     version at once.
   - `stage-npmjs` runs `npm stage publish`. It uses the GitHub environment
     `npm`. The provenance statement goes to a public transparency log in this
     step. The job `stage-summary` then shows the stage id in the job summary.
6. A maintainer reviews the staged version on npmjs.com and approves it with
   2FA. npmjs.com has the version only after that.

`tools/dist-tag.mjs` gives the job `pack` the tag for both registries. A stable version gets `latest`. A
release candidate such as `0.1.0-rc.2` gets `rc`.

Nothing is published before step 3.
[release-checklist.md](../release-checklist.md) lists what the maintainers
decide and do for the first candidate and for `0.1.0`.
