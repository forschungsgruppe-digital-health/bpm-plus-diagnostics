#!/usr/bin/env node
//
// Enforce packaging and publishing conventions on a package.json.
//
// Usage: node tools/check-package-conventions.mjs [path/to/package.json]
// The exit code is the decision. 0 means conformant, 1 means violations.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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

export const GITHUB_PACKAGES_REGISTRY = 'https://npm.pkg.github.com';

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

    const registry = pkg.publishConfig && pkg.publishConfig.registry;
    if (registry !== GITHUB_PACKAGES_REGISTRY) {
      errors.push(`"publishConfig.registry" should be "${GITHUB_PACKAGES_REGISTRY}"`);
    }
  } else if (name.includes('bpmn-js-') && !peers['bpmn-js']) {

    // bpmn-js modules must declare bpmn-js as a peer.
    errors.push('a bpmn-js extension must declare "bpmn-js" as a peerDependency');
  }

  return errors;
}

function main(argv) {
  const file = resolve(argv[2] || 'package.json');

  let pkg;
  try {
    pkg = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`cannot read ${file}: ${error.message}`);
    return 1;
  }

  const errors = checkConventions(pkg);

  if (errors.length) {
    console.error('package.json convention violations:');
    errors.forEach((e) => console.error(' - ' + e));
    return 1;
  }

  console.log('package.json conventions OK');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv);
}
