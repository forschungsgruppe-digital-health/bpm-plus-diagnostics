// The display switches in a whole host, in bpmn-js and in dmn-js (issue #63), and
// their defaults (issue #72).
//
// Both hosts read one configuration object, the way a host reads its JSON file.
// They ask `readDisplays` for the banner, the toast and the findings list. The
// markers, the counter and the panel adapter read their switch themselves.
//
// The diagram of each notation reports import warnings. So every display has
// something to show. The panel message is an error, because the panels of the
// `lowest` peer set show errors only.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import CanvasModule from '../../src/canvas/index.js';
import { SERVICES, createDiagnosticsStore, readDisplays } from '../../src/core/index.js';
import { createDmnDiagnostics, withDmnDiagnostics } from '../../src/dmn/index.js';
import FindingsListModule from '../../src/findings-list/index.js';
import { createBanner, createImportToast } from '../../src/host/index.js';
import ImportModule from '../../src/import/index.js';
import PanelAdapterModule, { SET_ERRORS_EVENT } from '../../src/properties-panel/index.js';

import { bootstrapBpmnModeler, bootstrapDmnModeler, importWarningBpmn } from '../helpers/index.js';

import importWarningDmn from '../fixtures/import/import-warning.dmn?raw';

import { buttonsNamed, createApp, removeHosts, settle, waitFor } from './matrix/support/host.js';

const OWN = 'Synthetic error at the name.';
const FOREIGN = 'Synthetic error of a foreign plugin.';

const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }

  removeHosts();
});

/** A host for bpmn-js. `file` is the content of its configuration file. */
async function createBpmnHost(file, { reverse = false } = {}) {
  const app = createApp();
  const displays = readDisplays(file);

  const modules = [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    CanvasModule,
    FindingsListModule,
    ImportModule,
    PanelAdapterModule
  ];

  const editor = await bootstrapBpmnModeler({
    modules: reverse ? modules.reverse() : modules,
    config: { container: app.canvas, propertiesPanel: { parent: app.panel }, bpmPlusDiagnostics: file }
  });

  const { get } = editor;

  const diagnostics = get(SERVICES.CORE);

  const banner = displays.banner && createBanner({ container: app.bannerSlot, diagnostics });

  const list = displays.findingsList && get(SERVICES.FINDINGS_LIST).mount(app.findings);

  const toast = displays.toast && createImportToast({ container: app.canvas, eventBus: get('eventBus') });

  cleanups.push(() => {
    banner && banner.destroy();
    toast && toast.destroy();
    editor.destroy();
  });

  await editor.modeler.importXML(importWarningBpmn);

  return { app, list, diagnostics, get, elementId: 'Task_1', label: 'Synthetic task' };
}

/** A host for dmn-js. The switches go into the options of the DRD. */
async function createDmnHost(file) {
  const app = createApp();
  const displays = readDisplays(file);

  const store = createDiagnosticsStore();

  const editor = await bootstrapDmnModeler({
    config: withDmnDiagnostics({
      container: app.canvas,
      drd: {
        additionalModules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
        propertiesPanel: { parent: app.panel },
        bpmPlusDiagnostics: file
      }
    }, {
      store,
      modules: { drd: [ CanvasModule, PanelAdapterModule ] }
    })
  });

  const banner = displays.banner && createBanner({ container: app.bannerSlot, diagnostics: store });

  const toast = displays.toast && createImportToast({ container: app.canvas });

  const coordinator = createDmnDiagnostics(editor.modeler, {
    store,
    import: { onSummary: toast ? toast.show : undefined }
  });

  const list = displays.findingsList && coordinator.mountFindingsList(app.findings);

  cleanups.push(() => {
    coordinator.destroy();
    banner && banner.destroy();
    toast && toast.destroy();
    editor.destroy();
  });

  await editor.modeler.importXML(importWarningDmn);

  return {
    app,
    list,
    diagnostics: store,
    get: editor.get,
    elementId: 'Decision_Warning',
    label: 'Synthetic decision'
  };
}

/** Report the findings of the test and select the element that has them. */
async function prepare(host) {
  const { app, diagnostics, get, elementId, label } = host;

  diagnostics.set('sample', [
    {
      key: 'sample:name',
      severity: 'error',
      scope: { type: 'entry', elementId, entryId: 'name' },
      message: OWN
    },
    {
      key: 'sample:server',
      severity: 'warning',
      scope: { type: 'application' },
      message: 'The sample server is not reachable.'
    }
  ]);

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

  await settle();

  return host;
}

const panelMessage = ({ app }, entryId) => {
  const node = app.panel.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-error`);

  return node ? node.textContent : null;
};

/** What each display shows, by the name of its switch. */
function shown(host) {
  const { app, diagnostics } = host;

  return {
    banner: app.bannerSlot.querySelectorAll('.bpd-notice--banner').length > 0,
    toast: app.canvas.querySelectorAll('.bpd-notice--toast').length > 0,

    // Sketch numbers 4 and 5: the badge of the group and the error at the field.
    propertiesPanel: panelMessage(host, 'name') === OWN
      || app.panel.querySelector('.bio-properties-panel-dot--error') !== null,
    markers: app.canvas.querySelectorAll('.bpd-marker').length > 0,
    findingsList: app.findings.querySelectorAll('tbody tr').length === diagnostics.getAll().length,
    counter: app.canvas.querySelectorAll('.bpd-counter').length > 0
  };
}

const ALL_ON = {
  banner: true,
  toast: true,
  propertiesPanel: true,
  markers: true,
  findingsList: true,
  counter: true
};

// What a host without any switch gets.
const DEFAULTS = {
  banner: false,
  toast: false,
  propertiesPanel: true,
  markers: true,
  findingsList: true,
  counter: false
};

const NOTATIONS = { BPMN: createBpmnHost, DMN: createDmnHost };

for (const [ notation, createHost ] of Object.entries(NOTATIONS)) {

  describe(`display switches in ${notation}`, () => {

    it('shows the markers, the panel messages and the list to a host that sets no switch', async () => {
      const host = await prepare(await createHost(undefined));

      expect(shown(host)).toEqual(DEFAULTS);
      expect(panelMessage(host, 'name')).toBe(OWN);
      expect(host.diagnostics.getBySource('import').length).toBeGreaterThan(0);
    });

    it('shows all displays to a host that turns the other three on', async () => {
      const host = await prepare(await createHost({ displays: { banner: true, toast: true, counter: true } }));

      expect(shown(host)).toEqual(ALL_ON);
    });

    for (const name of [ 'banner', 'toast', 'counter' ]) {

      it(`turns "${name}" on and keeps the default of the other names`, async () => {
        const host = await prepare(await createHost({ displays: { [name]: true } }));

        expect(shown(host)).toEqual({ ...DEFAULTS, [name]: true });
      });
    }

    // Issue #72. Nothing else on the page shows these two in the default set.
    it('shows an application finding with its action and the import warnings in the list by default', async () => {
      const host = await prepare(await createHost(undefined));

      const retry = vi.fn();

      host.diagnostics.set('sample-request', [ {
        key: 'sample:retry',
        severity: 'warning',
        scope: { type: 'application' },
        message: 'The synthetic server is not reachable.',
        action: { label: 'Retry', onClick: retry }
      } ]);

      const row = (key) => host.app.findings.querySelector(`tr[data-finding-key="${CSS.escape(key)}"]`);

      expect(row('sample:retry').textContent).toContain('The synthetic server is not reachable.');
      expect(row('sample:retry').getBoundingClientRect().height).toBeGreaterThan(0);

      // One button on the whole page. No banner repeats it.
      expect(document.querySelector('.bpd-notice')).toBeNull();
      expect(buttonsNamed('Retry')).toHaveLength(1);
      expect(row('sample:retry').contains(buttonsNamed('Retry')[0])).toBe(true);

      buttonsNamed('Retry')[0].click();

      expect(retry).toHaveBeenCalledTimes(1);

      const imported = host.diagnostics.getBySource('import');

      expect(imported.length).toBeGreaterThan(0);

      for (const finding of imported) {
        expect(row(finding.key).textContent).toContain(finding.message);
        expect(row(finding.key).getBoundingClientRect().height).toBeGreaterThan(0);
      }
    });

    for (const name of Object.keys(ALL_ON)) {

      it(`hides "${name}" and nothing else`, async () => {
        const file = JSON.parse(JSON.stringify({ displays: { ...ALL_ON, [name]: false } }));

        const host = await prepare(await createHost(file));

        // The counter toggles the markers. It goes with them.
        const expected = { ...ALL_ON, [name]: false, ...(name === 'markers' ? { counter: false } : {}) };

        expect(shown(host)).toEqual(expected);
        expect(readDisplays(file)).toEqual(expected);

        // A switch hides a display. It never switches off a source.
        const reference = await prepare(await createHost({}));

        expect(host.diagnostics.getAll().map((finding) => finding.key))
          .toEqual(reference.diagnostics.getAll().map((finding) => finding.key));
        expect(host.diagnostics.getCounts()).toEqual(reference.diagnostics.getCounts());
      });
    }

    it('keeps the import findings in the list and in the counts without the toast', async () => {
      const host = await prepare(await createHost({ displays: { ...ALL_ON, toast: false } }));

      const imported = host.diagnostics.getBySource('import');

      expect(imported.length).toBeGreaterThan(0);
      expect(host.app.canvas.querySelector('.bpd-notice')).toBeNull();

      for (const finding of imported) {
        expect(host.app.findings.querySelector(`tr[data-finding-key="${CSS.escape(finding.key)}"]`)).not.toBeNull();
      }

      const warnings = imported.length + 1;

      expect(host.diagnostics.getCounts()).toEqual({ error: 1, warning: warnings, info: 0 });
      expect(host.app.canvas.querySelector('.bpd-counter').textContent).toBe(`1 error, ${warnings} warnings`);
    });

    for (const mode of [ 'owner', 'consumer' ]) {

      it(`leaves the messages of a foreign plugin in the panel, mode ${mode}`, async () => {
        const host = await prepare(await createHost({
          displays: { propertiesPanel: false },
          propertiesPanel: { mode }
        }));

        const eventBus = host.get('eventBus');

        // The foreign plugin claims the entry of the own finding as well.
        eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN, id: FOREIGN } });

        await waitFor(() => panelMessage(host, 'name') === FOREIGN && panelMessage(host, 'id') === FOREIGN);

        // Neither a change of the findings nor a refresh overwrites it.
        host.diagnostics.set('other', [ {
          key: 'other:id',
          severity: 'error',
          scope: { type: 'entry', elementId: host.elementId, entryId: 'id' },
          message: 'Synthetic error at the id.'
        } ]);
        host.get(SERVICES.PANEL_ADAPTER).refresh();

        await settle();

        expect(panelMessage(host, 'name')).toBe(FOREIGN);
        expect(panelMessage(host, 'id')).toBe(FOREIGN);

        // The owner of the panel map gets its own map back.
        expect(host.get(SERVICES.PANEL_ADAPTER).mergeErrors({ name: FOREIGN })).toEqual({ name: FOREIGN });
        expect(host.get(SERVICES.PANEL_ADAPTER).getDiagnostics()).toEqual({});

        expect(host.diagnostics.getBySource('external')).toEqual([]);

        // The plugin takes its messages back. The panel is empty then.
        eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

        await waitFor(() => panelMessage(host, 'name') === null && panelMessage(host, 'id') === null);
      });
    }

    it('still opens the entry of a finding from the list without the panel display', async () => {
      const host = await prepare(await createHost({ displays: { propertiesPanel: false } }));

      const ids = [];

      host.get('eventBus').on('propertiesPanel.showEntry', (event) => {
        ids.push(event.id);
      });

      host.app.findings.querySelector('tr[data-finding-key="sample:name"] button').click();

      await waitFor(() => ids.length > 0);

      expect(ids).toEqual([ 'name' ]);
    });
  });
}

describe('order of the modules', () => {

  it('does not change what a switch does', async () => {
    const file = { displays: { ...ALL_ON, counter: false, propertiesPanel: false } };

    const host = await prepare(await createBpmnHost(file, { reverse: true }));

    expect(shown(host)).toEqual({ ...ALL_ON, counter: false, propertiesPanel: false });
  });
});
