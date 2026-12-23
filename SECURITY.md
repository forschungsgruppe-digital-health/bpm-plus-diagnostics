# Security policy

## Supported versions

Security fixes go into the newest release only. Older versions get no fix.
A release candidate counts as a release until the next version replaces it.

| Version | Supported |
|---------|-----------|
| The newest release of `@forschungsgruppe-digital-health/bpm-plus-diagnostics` | Yes |
| Every older version | No |

A fix ships with the next version. The normal release workflow publishes it. See
[CONTRIBUTING.md](CONTRIBUTING.md#how-a-release-happens). Upgrade to the newest
version to receive it. This policy will be revised with version `1.0.0`.

## Scope

In scope:

- The npm package `@forschungsgruppe-digital-health/bpm-plus-diagnostics`. It
  holds the folders `src/` and `types/`.
- The examples under `examples/`, because hosts copy them.
- The workflows under `.github/workflows/`, the dev container and the scripts in
  `tools/`.
- The demo in `demo/`, both the hosted one on GitHub Pages and the container of
  `compose.yaml`.
- A secret that this repository leaked.

Out of scope:

- Vulnerabilities in other packages, for example `bpmn-js`, `diagram-js`,
  `dmn-js`, `bpmnlint` or `dmnlint`. Report them to their maintainers. Report
  them here as well if this library needs a change because of them.
- Applications that use the library. Report to their maintainers.

The library is experimental. It is not for production use, see the
[README](README.md).

## Reporting a vulnerability

Do **not** open a public issue, a pull request or a discussion for a suspected
vulnerability that is not public yet.

Report it privately through GitHub. Open the tab **Security** of the repository
and choose **Report a vulnerability**, or go directly to
<https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/security/advisories/new>.

Please include:

- the affected version and the affected part, for example a subpath export, a
  workflow or the demo
- the steps or a minimal diagram that shows the problem. Use synthetic data only.
- the impact that you expect, and a fix if you have one

If you cannot use this way, open a public issue that asks for a private contact.
Put no detail of the vulnerability into it.

An advisory that is already published for a dependency is public knowledge. A
normal issue or a normal pull request is fine for it.

## What to expect

We are a small research group. We handle reports as well as our time allows. We
aim to:

- confirm your report within **5 working days**
- send a first assessment within **10 working days**. It says whether we accept
  the report and how severe we think it is.
- release a fix for a confirmed issue with a high or critical severity within
  **30 days** after the assessment. Other confirmed issues get their fix in a
  later regular release.

We keep you informed in the private advisory. After the release of the fix we
publish the advisory and name you, unless you want to stay anonymous. Please keep
the details private until then.
