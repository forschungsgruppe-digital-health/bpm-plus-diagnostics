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

With the pull request #96 on 2026-12-22 `npm pack --dry-run` listed 98 files with
about 470 kB unpacked.

| Part | Files |
|---|---|
| `package.json`, `README.md`, `LICENSE` | 3 |
| `src/` | 81 JavaScript files and 4 stylesheets |
| `types/` | 10 declaration files |

Release Please writes `CHANGELOG.md`. npm 11 does not pack it, because `files`
does not name it. The policy tolerates the file, so that the gate does not
depend on the npm version. See question 21-5 in
[open-questions.md](../open-questions.md).

Tests, the demo, the examples, the documentation, the tools and `.cache/` are
not published. `tools/check-package-contents.mjs` holds this policy as an
allow-list. `npm run pack:check` runs `npm pack --dry-run` against it. The
check is a step of `npm run verify`. The README of the package links pages under
`docs/`. Those links work in the repository only.

The package goes to two registries, npmjs.com and GitHub Packages. Both get the
same tarball. `package.json` names no registry. The publish jobs do. On npmjs.com
the version is staged with public access and a provenance statement, and a
maintainer approves it with 2FA. The job signs in through trusted publishing
with a short-lived OIDC token. No npm token is stored. Two repository variables
turn the registries on. See [publishing.md](../publishing.md). The package has
no runtime dependencies. `diagram-js` is the only required peer.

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

1. A maintainer brings `dev` into `main` with one squash-merged pull request.
   Its description lists every change.
2. The push to `main` starts `release-please.yml`. The job `verify` calls
   `validate.yml` and runs the whole gate. Every other job waits for it.
3. Release Please opens or updates the release PR.
4. A maintainer merges the release PR. The workflow runs again. After the gate
   Release Please tags the commit and creates the GitHub Release. It marks a
   release candidate and every version below 1.0.0 as a pre-release.
5. The job `pack` runs the publish check and packs one tarball. It hands the
   tarball on with its hash, its tag and a plan. The job can read the repository
   only. The job `attest` signs the tarball.
6. Two jobs start side by side. Each one compares the tarball with the hash and
   passes it to npm. No code of the repository runs there.
   - `publish-npm` runs `npm stage publish` in the GitHub environment `npm`.
   - `publish-github-packages` runs `npm publish` in the GitHub environment
     `github-packages`.
7. A maintainer reviews the staged version on npmjs.com and approves it with
   2FA. npmjs.com has the version only after that.

A stable version gets the tag `latest` on both registries. A release candidate
such as `0.1.0-rc.3` gets `rc`. Nothing is published before step 4.
[releasing.md](../releasing.md) has the steps for a maintainer.
