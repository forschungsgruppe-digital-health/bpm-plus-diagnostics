// The own text of a mirror rule in a whole host, in bpmn-js and in dmn-js
// (issue #65).
//
// The rule comes from a JSON file. The entry shows the text of the rule. The
// store, the banner and the findings list keep the message of the finding.
//
// The panels of the `lowest` peer set show errors only. They show no hint at
// all. The tests then prove that neither text appears there as an error.
import { afterEach, describe, expect, it } from 'vitest';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import { SERVICES, createDiagnosticsStore } from '../../src/core/index.js';
import { createDmnDiagnostics, withDmnDiagnostics } from '../../src/dmn/index.js';
import FindingsListModule from '../../src/findings-list/index.js';
import { createBanner } from '../../src/host/index.js';
import PanelAdapterModule, { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../src/properties-panel/index.js';

import { bootstrapBpmnModeler, bootstrapDmnModeler, simpleBpmn, simpleDmn } from '../helpers/index.js';

import { createApp, hasSetDiagnostics, removeHosts, settle, waitFor } from './matrix/support/host.js';
import { createEchoingProvider } from './support/legacy-errors-hook.js';

const SERVER = 'Synthetic server is not reachable. Search is limited to bundled code systems.';
const HINT = 'Bundled code systems only.';
const FOREIGN = 'Synthetic error of a foreign plugin.';

const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }

  removeHosts();
});

const RULE = { source: 'synthetic-terminology', entryIds: [ 'name' ] };

/** The content of the configuration file. It passes through JSON. */
function readFile(panel = {}) {
  return JSON.parse(JSON.stringify({ propertiesPanel: { mirror: [ { ...RULE, message: HINT } ], ...panel } }));
}

async function createBpmnHost(file) {
  const app = createApp();

  const editor = await bootstrapBpmnModeler({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, FindingsListModule, PanelAdapterModule ],
    xml: simpleBpmn,
    config: { container: app.canvas, propertiesPanel: { parent: app.panel }, bpmPlusDiagnostics: file }
  });

  const diagnostics = editor.get(SERVICES.CORE);

  editor.get(SERVICES.FINDINGS_LIST).mount(app.findings);

  const banner = createBanner({ container: app.bannerSlot, diagnostics });

  cleanups.push(() => {
    banner.destroy();
    editor.destroy();
  });

  return { app, diagnostics, get: editor.get, elementId: 'Task_1', label: 'Synthetic task' };
}

async function createDmnHost(file) {
  const app = createApp();
  const store = createDiagnosticsStore();

  const editor = await bootstrapDmnModeler({
    xml: simpleDmn,
    config: withDmnDiagnostics({
      container: app.canvas,
      common: { bpmPlusDiagnostics: file },
      drd: {
        additionalModules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
        propertiesPanel: { parent: app.panel }
      }
    }, {
      store,
      modules: { drd: [ PanelAdapterModule ] }
    })
  });

  const coordinator = createDmnDiagnostics(editor.modeler, { store });

  coordinator.mountFindingsList(app.findings);

  const banner = createBanner({ container: app.bannerSlot, diagnostics: store });

  cleanups.push(() => {
    coordinator.destroy();
    banner.destroy();
    editor.destroy();
  });

  return {
    app,
    diagnostics: store,
    get: editor.get,
    elementId: 'Decision_Table',
    label: 'Synthetic table decision'
  };
}

/** Select the element of the host and report the finding about the server. */
async function prepare(host) {
  const { app, diagnostics, get, elementId, label } = host;

  const header = () => app.panel.querySelector('.bio-properties-panel-header-label');

  // The panels of the `lowest` set listen to the selection after their first
  // render only. Select again until the panel shows the element.
  await waitFor(() => {
    if (header() && header().textContent === label) {
      return true;
    }

    const selection = get('selection');

    selection.select(null);
    selection.select(get('elementRegistry').get(elementId));

    return false;
  });

  diagnostics.set('synthetic-terminology', [
    {
      key: 'network:terminology.example.test',
      severity: 'warning',
      scope: { type: 'application' },
      message: SERVER,
      action: { label: 'Retry', onClick() {} }
    }
  ]);

  await settle();

  return host;
}

/** What the entry `name` shows. */
function entryOf({ app }) {
  const text = (severity) => {
    const node = app.panel.querySelector(`[data-entry-id="name"] .bio-properties-panel-${severity}`);

    return node ? node.textContent : null;
  };

  return { error: text('error'), info: text('info') };
}

// The panels of the `lowest` set cannot show a hint.
const hint = (text) => ({ error: null, info: hasSetDiagnostics ? text : null });

const NOTATIONS = { BPMN: createBpmnHost, DMN: createDmnHost };

for (const [ notation, createHost ] of Object.entries(NOTATIONS)) {

  describe(`own text of a mirrored hint in ${notation}`, () => {

    it('shows at the entry only', async () => {
      const host = await prepare(await createHost(readFile()));

      expect(entryOf(host)).toEqual(hint(HINT));
      expect(host.app.panel.textContent).not.toContain(SERVER);

      // The store, the banner and the list keep the message of the finding.
      expect(host.diagnostics.getAll()).toMatchObject([ { severity: 'warning', message: SERVER } ]);

      expect(host.app.bannerSlot.textContent).toContain(SERVER);
      expect(host.app.bannerSlot.textContent).not.toContain(HINT);

      expect(host.app.findings.querySelectorAll('tbody tr')).toHaveLength(1);
      expect(host.app.findings.querySelector('tbody tr').textContent).toContain(SERVER);
      expect(host.app.findings.textContent).not.toContain(HINT);

      host.diagnostics.clear('synthetic-terminology');

      await waitFor(() => entryOf(host).info === null);
    });

    it('shows the message of the finding for a rule without a text', async () => {
      const host = await prepare(await createHost(readFile({ mirror: [ RULE ] })));

      expect(entryOf(host)).toEqual(hint(SERVER));
    });

    it('gives way to a foreign error and comes back', async () => {
      const host = await prepare(await createHost(readFile({ precedence: 'merge' })));

      const eventBus = host.get('eventBus');

      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN } });

      await waitFor(() => entryOf(host).error === FOREIGN);

      expect(entryOf(host)).toEqual({ error: FOREIGN, info: null });

      eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

      await waitFor(() => entryOf(host).error === null);

      expect(entryOf(host)).toEqual(hint(HINT));
      expect(host.diagnostics.getBySource('external')).toEqual([]);
    });

    it.runIf(hasSetDiagnostics)('is recognised when a sender sends the panel map back', async () => {
      const host = await prepare(await createHost(readFile()));

      const eventBus = host.get('eventBus');

      let map = {};

      eventBus.on(SET_DIAGNOSTICS_EVENT, (event) => {
        map = event.diagnostics;
      });

      host.get(SERVICES.PANEL_ADAPTER).refresh();

      expect(map.name).toEqual({ severity: 'info', message: HINT });

      eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { ...map, id: { severity: 'error', message: FOREIGN } }
      });

      expect(host.diagnostics.getBySource('external')).toMatchObject([ { scope: { entryId: 'id' }, message: FOREIGN } ]);

      host.diagnostics.clear('synthetic-terminology');

      await waitFor(() => entryOf(host).info === null);
    });

    it('goes through the owner of the panel map in the mode consumer', async () => {
      const host = await prepare(await createHost(readFile({ mode: 'consumer' })));

      const adapter = host.get(SERVICES.PANEL_ADAPTER);

      // The adapter sends nothing itself.
      expect(entryOf(host)).toEqual({ error: null, info: null });

      const diagnostics = adapter.mergeDiagnostics({ id: { severity: 'error', message: FOREIGN } });

      expect(diagnostics).toEqual({
        id: { severity: 'error', message: FOREIGN },
        name: { severity: 'info', message: HINT }
      });
      expect(adapter.mergeErrors({ id: FOREIGN })).toEqual({ id: FOREIGN });

      host.get('eventBus').fire(SET_DIAGNOSTICS_EVENT, { diagnostics });

      if (hasSetDiagnostics) {
        await waitFor(() => entryOf(host).info === HINT);
      }
    });
  });
}

describe('own text next to the hook usePropertiesPanelErrors', () => {

  it('gives way to the error of the hook and leaves no copy behind', async () => {
    const host = await createBpmnHost(readFile());

    const sender = createEchoingProvider(host.get('eventBus'));

    host.get('propertiesPanel').registerProvider(500, sender.provider);

    await prepare(host);
    await waitFor(() => sender.isMounted());

    // The hook claims the entry of the hint and one more.
    sender.setLocalErrors({ name: FOREIGN, id: FOREIGN });

    await waitFor(() => entryOf(host).error === FOREIGN);

    expect(entryOf(host).info).toBeNull();

    sender.setLocalErrors({});

    await waitFor(() => entryOf(host).error === null);
    await settle();

    expect(entryOf(host)).toEqual(hint(HINT));
    expect(host.diagnostics.getAll()).toMatchObject([ { source: 'synthetic-terminology', message: SERVER } ]);
  });
});
