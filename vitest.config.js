import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ROOT, checkInstalled, installedVersion, loadMatrix } from './tools/peer-matrix.mjs';

// The peer set the tests are expected to run against. CI sets it per matrix
// job. Without it the tests run against whatever is installed.
const peerSet = process.env.BPD_PEER_SET || null;

const matrix = loadMatrix();

if (peerSet) {
  const mismatches = checkInstalled(matrix, peerSet);

  // Fail before any test runs. A matrix job must never test the wrong versions.
  if (mismatches.length) {
    throw new Error(`BPD_PEER_SET=${peerSet} but node_modules differs:\n - ${mismatches.join('\n - ')}`);
  }
}

// Installed peer versions. Tests read them through `inject('peers')`, because
// browser tests cannot read node_modules.
const peers = Object.fromEntries(
  Object.keys(matrix.peers).map((peer) => [ peer, installedVersion(peer) ])
);

// Opt-in: a local checkout of bpmn-extension-medical-terminology. The package
// is public on npm, but it is no devDependency: `npm audit` would fail on the
// name of one of its dependencies. With `BPD_MT_PATH` the matrix case c also
// runs against the real extension. Without it the import resolves to a stub
// and the suite is skipped. See docs/testing.md.
const MEDICAL_TERMINOLOGY_ALIAS = 'bpd-opt-in/medical-terminology';

function resolveMedicalTerminology(path) {
  if (!path) {
    return null;
  }

  const root = resolve(path);
  const entry = resolve(root, 'extension/src/index.js');

  // A path that was asked for and does not work must not look like a skip.
  if (!existsSync(entry)) {
    throw new Error(`BPD_MT_PATH=${path} holds no extension/src/index.js`);
  }

  const { version } = JSON.parse(readFileSync(resolve(root, 'extension/package.json'), 'utf8'));

  return { root, entry, version };
}

const medicalTerminology = resolveMedicalTerminology(process.env.BPD_MT_PATH);

// Opt-in: the editor plugin dmn-js-dmnlint. It cannot be a devDependency. It
// would bring a second diagram-js into the `lowest` peer set. A test double
// stands in for it. If the plugin is installed, the browser tests also run
// against it. Without it the import resolves to a stub and those tests are
// skipped. See docs/testing.md.
const DMN_JS_DMNLINT = 'dmn-js-dmnlint';
const DMN_JS_DMNLINT_ALIAS = 'bpd-opt-in/dmn-js-dmnlint';

const dmnJsDmnlint = installedVersion(DMN_JS_DMNLINT);

const shared = {
  setupFiles: [ './test/helpers/setup.js' ],
  provide: {
    peerSet,
    peers,
    medicalTerminology: medicalTerminology ? medicalTerminology.version : null,
    dmnJsDmnlint
  }
};

export default defineConfig({
  test: {

    // `npm run coverage` runs both projects once and merges their coverage. The
    // thresholds apply to the whole of `src`, not to a single file. They are a
    // floor and do not follow the measured values. See docs/testing.md.
    coverage: {
      provider: 'v8',
      include: [ 'src/**/*.js' ],
      reporter: [ 'text', 'html', 'json-summary' ],
      reportsDirectory: './coverage',
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 75
      }
    },
    projects: [
      {
        test: {
          ...shared,
          name: 'unit',
          environment: 'jsdom',
          include: [ 'test/unit/**/*.test.js' ]
        }
      },
      {

        // dmn-js ships CommonJS dependencies. Pre-bundling them up front keeps
        // Vite from reloading the page in the middle of a test run.
        // `force` rebuilds the bundle on every run. A switch of the peer set
        // must never be answered from a stale cache.
        optimizeDeps: {
          force: true,
          include: [
            'bpmn-js/lib/Modeler',
            'dmn-js/lib/Modeler',
            ...(dmnJsDmnlint ? [ DMN_JS_DMNLINT ] : [])
          ]
        },
        resolve: {
          alias: {
            [MEDICAL_TERMINOLOGY_ALIAS]: medicalTerminology
              ? medicalTerminology.entry
              : resolve(ROOT, 'test/browser/matrix/support/medical-terminology-absent.js'),
            [DMN_JS_DMNLINT_ALIAS]: dmnJsDmnlint
              ? DMN_JS_DMNLINT
              : resolve(ROOT, 'test/browser/support/dmn-js-dmnlint-absent.js')
          },

          // The checkout has its own node_modules. Its imports of the peers
          // must resolve to the peer set under test, not to its own copies.
          ...(medicalTerminology ? { dedupe: Object.keys(matrix.peers) } : {})
        },
        ...(medicalTerminology ? { server: { fs: { allow: [ ROOT, medicalTerminology.root ] } } } : {}),
        test: {
          ...shared,
          name: 'browser',
          include: [ 'test/browser/**/*.test.js' ],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [ { browser: 'chromium' } ],
            screenshotFailures: false
          }
        }
      }
    ]
  }
});
