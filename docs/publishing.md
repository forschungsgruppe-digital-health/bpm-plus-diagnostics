# Publishing

For maintainers. A release goes to npmjs.com and to GitHub Packages. This page
says what turns each registry on, what is set up already and what a maintainer
does for each release. How to make a release is under [Releasing](releasing.md).

Two repository variables (*Settings → Secrets and variables → Actions →
Variables*) decide where a release goes:

| Variable | Value | A release |
|----------|-------|-----------|
| `NPM_PUBLISH` | `stage` | waits on npmjs.com until a person approves it with 2FA. This repository uses this value. |
| | `true` | goes to npmjs.com at once |
| `GH_PACKAGES_PUBLISH` | `true` | goes to GitHub Packages |

Unset or `false` means off. Any other value fails the checks. The second name
starts with `GH_`, because GitHub refuses a variable or secret whose name starts
with `GITHUB_`. With both variables unset a release exists on GitHub only, and
the job `publish-disabled` says so.

Both registries get the same tarball. The job `pack` packs it once and cannot
write anything. The two publish jobs check it against the hash of `pack` and run
no code of the repository.
[Continuous integration](continuous-integration.md#how-a-release-is-published)
has the order of the jobs.

## State of this repository

Checked on 2026-12-24. `npm run template:status -- --settings` reads the
variables, the environments and the rules of `main`. It changes nothing.

| Item | State |
|---|---|
| Package on npmjs.com | Exists. `0.1.0-rc.2` has the tag `rc`. The tag `latest` names the empty placeholder `0.0.0-stage` until `0.1.0` is approved. |
| Trusted publisher on npmjs.com | Exists, with the values of [step 3](#3-set-up-npmjscom). No npm token is stored anywhere. |
| Environment `npm` | Exists, for the branch `main` only. |
| Package on GitHub Packages | Exists, linked to this repository. It is private. |
| Environment `github-packages` | **Missing.** Create it before the variables are set. See [step 4](#4-set-up-github-packages). |
| `NPM_PUBLISH`, `GH_PACKAGES_PUBLISH` | **Not set.** Until then a release reaches no registry. |
| `NPM_STAGED_PUBLISH` | The switch of the earlier workflow. Nothing reads it. Delete it. |
| Merge settings and ruleset of `main` | **To change:** squash merges only, with the title of the pull request, and the one required check `validate`. See [Continuous integration](continuous-integration.md#settings-on-github). |

## 1. Choose the names

The name is `@forschungsgruppe-digital-health/bpm-plus-diagnostics`, and it
stays. GitHub Packages accepts only a name in the scope of the owner of the
repository. For npm, a renamed package is a new package.
[ADR-0004](adr/0004-name-scope-and-naming-conventions.md) records the name.

`package.json` has no `publishConfig`. The publish jobs set the registry, the
tag and the access themselves.

## 2. Run the publish check

Use the values of the variables:

```bash
npm run publish:check -- --npm stage --github-packages true --repository forschungsgruppe-digital-health/bpm-plus-diagnostics --private false
```

It fails on everything in the repository that would stop a release, and says how
to fix it. Once a variable is set, CI runs it on every pull request and before
each tag. It cannot see the accounts and settings on the registries.

## 3. Set up npmjs.com

Steps 1 and 2 are done. They stay here for the day the trusted publisher must be
created again. The repository must be public, and the npm account needs 2FA and
must belong to the organisation `forschungsgruppe-digital-health` on npmjs.com.

1. **The environment `npm`** (*Settings → Environments*) allows only the branch
   `main` to deploy. GitHub would create a missing environment by itself, without
   that limit.
2. **The trusted publisher** of the package on npmjs.com has these values:

   | Field | Value |
   |-------|-------|
   | Publisher | GitHub Actions |
   | Organization or user | `forschungsgruppe-digital-health` |
   | Repository | `bpm-plus-diagnostics` |
   | Workflow filename | `release-please.yml` |
   | Environment name | `npm` |
   | Allowed action | only `npm stage publish` |

   Upper and lower case matter, and npm does not check what you type. A new
   trusted publisher expires if no publish succeeds with it within 2 days. So
   never rename `release-please.yml` or the environment `npm`. npm cannot edit a
   trusted publisher. Delete it and add it again.
3. **Set `NPM_PUBLISH` to `stage`.** The value `true` would also need
   `npm publish` as an allowed action of the trusted publisher.
4. **Under *Publishing access* of the package,** choose *Require two-factor
   authentication and disallow tokens*. This is not confirmed yet.
5. **If `publish-npm` fails,** check the fields of step 2. Approve what was
   staged. Then [re-run the failed job](releasing.md#when-a-release-run-fails).

The workflow reads a secret `NPM_TOKEN` of the environment `npm` if there is
one. Only the first publish of a new package needs it. This package exists, so
never add that secret.

### Approve a staged version

The summary of the job `publish-npm` lists what waits. A published version is
final, so check first:

- The version is the one of the release pull request, and the tag is `rc` for a
  candidate and `latest` for a stable version.
- The `shasum` is the one in `publish-plan.json`, in the artifact `packages` of
  the run. `npm stage download <stage-id>` gets the package itself, to try it.

Then approve it on npmjs.com, under *Staged Packages* in the menu of your avatar,
or here. This needs npm 11.15 or later:

```bash
npm login --registry https://registry.npmjs.org
npm stage list @forschungsgruppe-digital-health/bpm-plus-diagnostics --registry https://registry.npmjs.org
npm stage view <stage-id> --registry https://registry.npmjs.org
npm stage approve <stage-id> --registry https://registry.npmjs.org
```

`npm stage reject <stage-id>` rejects it. Release the fix as the next version,
because the tag and the release on GitHub exist already.

The provenance statement goes to a public transparency log when the version is
staged. That is before the approval. The entry stays there after a rejection.

## 4. Set up GitHub Packages

1. Create the environment `github-packages`, for the branch `main` only and
   without a secret. Add *Required reviewers*. This job does not wait for the
   approval on npmjs.com. Without a reviewer the version is on GitHub Packages
   before anybody has looked at it.
2. Set `GH_PACKAGES_PUBLISH` to `true`.
3. Open the package on GitHub, then its *Package settings*:
   - It must be linked to this repository. If it is not, add the repository under
     *Manage Actions access* with the role *Write*.
   - It is private. You can change that under *Danger Zone*, but a public
     package can never become private again. As long as it is private, a host
     needs read access to it.

The [README](../README.md#install) says how a host installs from there.

## Good to know

- **To stop publishing,** delete the variable.
- **Never publish by hand,** not even to fix a mistake. Release the next
  version. A publish from a local machine carries no provenance statement.
- **While a release run waits for a reviewer,** merge nothing into `main`, as
  for any run that is [not finished](releasing.md#the-release-pull-request).
- **Approve in this order:** read the staged version on npmjs.com, approve the
  deployment to `github-packages`, check the package there, approve the version
  on npmjs.com last. An approval on npmjs.com is final.
- **Prereleases** get a tag of their own. `0.1.0-rc.3` is installed with
  `npm install <package>@rc`, never by a plain `npm install`. How to release one
  is under [Release candidates](releasing.md#release-candidates).
- **To check where a package comes from:**
  `gh attestation verify <file>.tgz --repo forschungsgruppe-digital-health/bpm-plus-diagnostics`.
  The job `attest` signs the tarball of each release.
