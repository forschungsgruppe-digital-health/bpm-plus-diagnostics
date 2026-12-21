import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

import { checkInstalled, installedVersion, loadMatrix } from './tools/peer-matrix.mjs';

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

const shared = {
  setupFiles: [ './test/helpers/setup.js' ],
  provide: { peerSet, peers }
};

export default defineConfig({
  test: {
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
            'dmn-js/lib/Modeler'
          ]
        },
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
