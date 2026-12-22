// Runs the samples of docs/integration-guide.md that need no properties panel
// and no layout. test/browser/docs-samples/integration.test.js runs the rest.
//
// The samples import the library by its package name, as a host does.
import { beforeAll, describe, expect, it } from 'vitest';

import BpmPlusDiagnosticsModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import CoreModule from '../../../src/core/index.js';

import { connectHostChannels } from '../../../examples/integration/own-channels.js';

import { bootstrapBpmnModeler, importWarningBpmn, simpleBpmn } from '../../helpers/index.js';

// Loading bpmn-js takes seconds on a busy machine.
beforeAll(async () => {
  await import('bpmn-js/lib/Modeler');
}, 60000);

describe('docs samples: integration guide (jsdom)', () => {

  it('resolves the package name to the sources of this repository', () => {
    expect(BpmPlusDiagnosticsModule).toBe(CoreModule);
  });

  describe('own-channels.js', () => {

    function record() {
      const calls = { status: [], banner: [], toast: [] };

      return {
        calls,
        channels: {
          showStatus: (findings) => calls.status.push(findings),
          showBanner: (finding) => calls.banner.push(finding),
          showToast: (summary) => calls.toast.push(summary)
        }
      };
    }

    it('hands every change and every new application finding to the host', async () => {
      const { modeler, get } = await bootstrapBpmnModeler({
        modules: [ BpmPlusDiagnosticsModule ],
        xml: simpleBpmn
      });

      const { calls, channels } = record();

      connectHostChannels(modeler, channels);

      const diagnostics = get('bpmPlusDiagnostics');

      const finding = {
        key: 'network:tx.example.test',
        severity: 'warning',
        scope: { type: 'application' },
        message: 'Synthetic server tx.example.test is unreachable.'
      };

      diagnostics.set('sample-source', [ finding ]);

      expect(calls.status).toHaveLength(1);
      expect(calls.status[0].map(({ key }) => key)).toEqual([ finding.key ]);
      expect(calls.banner.map(({ key }) => key)).toEqual([ finding.key ]);

      // The same cause again. No change and no second banner.
      diagnostics.set('sample-source', [ finding ]);

      expect(calls.status).toHaveLength(1);
      expect(calls.banner).toHaveLength(1);

      diagnostics.clear('sample-source');

      expect(calls.status).toHaveLength(2);
      expect(calls.status[1]).toEqual([]);
      expect(calls.toast).toEqual([]);
    });

    it('hands the summary of an import to the host', async () => {
      const { modeler } = await bootstrapBpmnModeler({ modules: [ ImportModule ] });

      const { calls, channels } = record();

      connectHostChannels(modeler, channels);

      await modeler.importXML(importWarningBpmn);

      expect(calls.toast).toHaveLength(1);
      expect(calls.toast[0].source).toBe('import');
      expect(calls.toast[0].warningCount).toBeGreaterThan(0);

      // The warnings of the import are findings too.
      expect(calls.status.at(-1).every(({ source }) => source === 'import')).toBe(true);
      expect(calls.status.at(-1).length).toBeGreaterThan(0);
    });
  });
});
