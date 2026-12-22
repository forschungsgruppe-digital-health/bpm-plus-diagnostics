# 7. Deployment view

The library has no deployment of its own. It runs inside the browser as part of
the host application. The host bundles it.

## Package

The package is `@forschungsgruppe-digital-health/bpm-plus-diagnostics`. It
ships ES modules without a build step.

| Part of the tarball | Content |
|---|---|
| `src/` | The library source and three stylesheets. One folder per subpath export. |
| `types/` | The TypeScript declarations. One file per subpath export. |
| `package.json`, `README.md`, `LICENSE` | npm adds them on its own. |

Release Please writes `CHANGELOG.md` with the first release. npm 11 does not
pack it, because `files` does not name it. See question 21-5 in
[open-questions.md](../open-questions.md).

Tests, the demo, the examples, the documentation and the tools are not
published. `tools/check-package-contents.mjs` holds this policy as an
allow-list. `npm run pack:check` runs `npm pack --dry-run` against it. The
check is a step of `npm run verify`.

The registry is GitHub Packages. `publishConfig.registry` and the publish job
name it. The package has no runtime dependencies. `diagram-js` is the only
required peer.

## Peer matrix

`test/matrix.json` defines the supported versions of each peer. The peer
ranges of `package.json` start at its `lowest` set. CI runs the unit and the
browser tests against the `lowest` and the `latest` set. See
[testing.md](../testing.md).

## Demo

`demo/` is a private npm workspace. It is never published as a package.
`pages.yml` can build it for GitHub Pages on demand. Pages is not enabled. See
[demo.md](../demo.md).

## Release

Release Please owns the version, the changelog and the tag. See
[ADR-0001](../adr/0001-versioning-and-release-please.md).

1. A push to `main` starts `release-please.yml`.
2. Release Please opens or updates the release PR.
3. A maintainer merges the release PR. Release Please tags the commit and
   creates the GitHub Release.
4. The job `publish` of the same workflow runs `npm run verify` and
   `npm publish`.

Nothing is published before step 3.
[release-checklist.md](../release-checklist.md) lists what the maintainers
decide and do before the first release.
