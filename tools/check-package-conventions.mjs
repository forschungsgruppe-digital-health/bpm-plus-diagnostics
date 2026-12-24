#!/usr/bin/env node
//
// Enforce packaging and publishing conventions on a package.json.
//
// With --publish it also fails on what is left of bpmn-extension-template, the
// template of this repository: its names, addresses and texts in package.json,
// LICENSE, README.md and SECURITY.md (tools/lib/template-leftovers.mjs). It
// then reads these files from the current directory. `npm run publish:check`
// runs the check in this mode.
//
// Usage: node tools/check-package-conventions.mjs [--publish] [path/to/package.json]
// The exit code is the decision. 0 means conformant, 1 means violations.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { checkCandidateOrder, checkLicense, checkVersionFormat } from './check-release-blockers.mjs';
import { templateLeftovers } from './lib/template-leftovers.mjs';

// bpmn.io naming: bpmn-js-* for modules, bpmnlint-plugin-* for lint plugins.
// Scoped names like @org/bpmn-js-foo are allowed.
export const NAME_RE = /^(@[^/]+\/)?(bpmn-js-|bpmnlint-plugin-)/;

// Explicit exceptions to the bpmn.io naming rule. Each entry needs an ADR.
// This library covers BPMN and DMN, so a bpmn-js- prefix would be misleading.
// The decision is recorded in ADR-0004 (docs/adr/, see issue #2).
export const ALLOWED_NAMES = Object.freeze([
  '@forschungsgruppe-digital-health/bpm-plus-diagnostics'
]);

// The only peer a consumer must install. Every other peer is optional.
export const REQUIRED_PEERS = Object.freeze([ 'diagram-js' ]);

// The oldest Node major that a host may use. The CI runs `verify` on it.
export const MIN_NODE_MAJOR = 22;

// The only entry of `publishConfig` that agrees with the publish jobs. The
// repository variables choose the registries. The version chooses the dist-tag.
export const PUBLISH_CONFIG = Object.freeze({ access: 'public' });

/**
 * Check a parsed package.json.
 *
 * @param {Record<string, any>} pkg
 * @return {string[]} violations, empty if the package is conformant
 */
export function checkConventions(pkg) {
  const errors = [];
  const name = pkg.name || '';

  const allowListed = ALLOWED_NAMES.includes(name);

  if (!allowListed && !NAME_RE.test(name)) {
    errors.push(
      `name "${pkg.name}" should start with "bpmn-js-" or "bpmnlint-plugin-", ` +
      'or be listed in ALLOWED_NAMES (requires an ADR)'
    );
  }

  if (!pkg.license) {
    errors.push('missing "license" field');
  }

  if (pkg.type !== 'module') {
    errors.push('"type" should be "module" (the package ships ES modules)');
  }

  const dependencies = Object.keys(pkg.dependencies || {});
  if (dependencies.length) {
    errors.push(
      `runtime "dependencies" are not allowed (found: ${dependencies.join(', ')}). ` +
      'Use peerDependencies or devDependencies'
    );
  }

  const peers = pkg.peerDependencies || {};
  const peersMeta = pkg.peerDependenciesMeta || {};
  const isOptional = (peer) => Boolean(peersMeta[peer] && peersMeta[peer].optional);

  if (allowListed) {
    for (const peer of REQUIRED_PEERS) {
      if (!peers[peer]) {
        errors.push(`"${peer}" must be declared as a peerDependency`);
      } else if (isOptional(peer)) {
        errors.push(`"${peer}" must be a required peer, not an optional one`);
      }
    }

    for (const peer of Object.keys(peers)) {
      if (!REQUIRED_PEERS.includes(peer) && !isOptional(peer)) {
        errors.push(`peer "${peer}" must be optional through "peerDependenciesMeta"`);
      }
    }

    for (const peer of Object.keys(peersMeta)) {
      if (!peers[peer]) {
        errors.push(`"peerDependenciesMeta" lists "${peer}" which is not a peerDependency`);
      }
    }

    const node = (pkg.engines && pkg.engines.node) || '';
    const match = /^>=\s*(\d+)/.exec(node);
    if (!match || Number(match[1]) < MIN_NODE_MAJOR) {
      errors.push(`"engines.node" should be ">=${MIN_NODE_MAJOR}" or higher (found: "${node}")`);
    }

    // A registry here would send the package past the registry of a publish
    // job. A tag would also apply to a stable version.
    const overrides = Object.entries(pkg.publishConfig || {})
      .filter(([ key, value ]) => PUBLISH_CONFIG[key] !== value)
      .map(([ key ]) => key);
    if (overrides.length) {
      errors.push(
        `"publishConfig" must not set ${overrides.map((key) => `"${key}"`).join(', ')}. ` +
        'The publish jobs set the registry, the tag and the access'
      );
    }

    const url = pkg.repository && pkg.repository.url;
    if (typeof url !== 'string' || !url.trim()) {
      errors.push('missing "repository.url". npm provenance rejects a package without it');
    }
  } else if (name.includes('bpmn-js-') && !peers['bpmn-js']) {

    // bpmn-js modules must declare bpmn-js as a peer.
    errors.push('a bpmn-js extension must declare "bpmn-js" as a peerDependency');
  }

  return errors;
}

/**
 * What still describes the template, read from the current directory.
 *
 * @param {Record<string, any>} pkg
 * @param {string | null} license text of LICENSE, or null if there is none
 * @param {string | null} [changelog] text of CHANGELOG.md, or null if there is none
 * @return {string[]} violations, empty if nothing of the template is left
 */
export function checkPublish(pkg, license, changelog = null) {
  const errors = templateLeftovers({ pkg, plugins: [] }).map(([ file, message ]) => `${file}: ${message}`);

  if (license === null) {
    errors.push('LICENSE is missing. npm packs the licence of the package directory');
  } else {
    errors.push(...checkLicense(license));
  }

  // The job `pack` of the release runs this mode. So a version in another form
  // than X.Y.Z or X.Y.Z-rc.N stops there, before anything is packed. So does a
  // candidate that Release Please counted by itself.
  errors.push(...checkVersionFormat(pkg.version), ...checkCandidateOrder(pkg.version, changelog));

  return errors;
}

function main(argv) {
  const args = argv.slice(2);
  const publish = args.includes('--publish');
  const [ path, ...rest ] = args.filter((arg) => arg !== '--publish');

  if (rest.length || (path || '').startsWith('--')) {
    console.error('usage: node tools/check-package-conventions.mjs [--publish] [path/to/package.json]');
    return 2;
  }

  const file = resolve(path || 'package.json');

  let pkg;
  try {
    pkg = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`cannot read ${file}: ${error.message}`);
    return 1;
  }

  const errors = checkConventions(pkg);

  if (publish) {
    const text = (name) => {
      try {
        return readFileSync(name, 'utf8');
      } catch {
        return null;
      }
    };

    // A missing LICENSE is reported by checkPublish().
    errors.push(...checkPublish(pkg, text('LICENSE'), text('CHANGELOG.md')));
  }

  if (errors.length) {
    console.error('package.json convention violations:');
    errors.forEach((e) => console.error(' - ' + e));
    return 1;
  }

  console.log('package.json conventions OK');
  if (publish) {
    console.log('publish mode: nothing of the template is left');
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv);
}
