// The display switches in dmn-js (issue #63) and their defaults (issue #72).
//
// dmn-js has no options for all views together. Every view gets the switches
// through its own `bpmPlusDiagnostics`. test/browser/displays.test.js runs
// every switch in a whole DMN host.
import { beforeAll, describe, expect, it } from 'vitest';

import CanvasModule from '../../../src/canvas/index.js';
import { SERVICES, TOGGLE_MARKERS_ACTION, createDiagnosticsStore } from '../../../src/core/index.js';
import { DMN_VIEW_TYPES, withDmnDiagnostics } from '../../../src/dmn/index.js';
import PanelAdapterModule from '../../../src/properties-panel/index.js';

import { bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';

const FINDING = {
  key: 'sample:decision',
  severity: 'error',
  scope: { type: 'element', elementId: 'Decision_Table' },
  message: 'Synthetic error at the decision.'
};

function prepare(config, options) {
  return withDmnDiagnostics(config, { store: createDiagnosticsStore(), ...options });
}

// Loading dmn-js takes seconds on a busy machine.
beforeAll(async () => {
  await import('dmn-js/lib/Modeler');
}, 60000);

describe('withDmnDiagnostics', () => {

  it('adds no switch to a host that sets none', () => {
    const config = prepare({ drd: { bpmPlusDiagnostics: { markers: { visible: true } } } });

    for (const type of DMN_VIEW_TYPES) {
      expect(config[type].bpmPlusDiagnostics).not.toHaveProperty('displays');
    }
  });

  it('hands the switches of "common" to every view', () => {
    const displays = { counter: true };

    const config = prepare({ common: { bpmPlusDiagnostics: { displays } } });

    for (const type of DMN_VIEW_TYPES) {
      expect(config[type].bpmPlusDiagnostics.displays).toBe(displays);
    }
  });

  it('lets a view replace the switches of "common"', () => {
    const config = prepare({
      common: { bpmPlusDiagnostics: { displays: { counter: true } } },
      drd: { bpmPlusDiagnostics: { displays: { propertiesPanel: false } } }
    });

    // The option is replaced as a whole, like every other option of the key.
    expect(config.drd.bpmPlusDiagnostics.displays).toEqual({ propertiesPanel: false });
    expect(config.decisionTable.bpmPlusDiagnostics.displays).toEqual({ counter: true });
  });

  it('does not read the top level of the options, which dmn-js hands to no view', () => {
    const config = prepare({ bpmPlusDiagnostics: { displays: { markers: false } } });

    for (const type of DMN_VIEW_TYPES) {
      expect(config[type].bpmPlusDiagnostics).not.toHaveProperty('displays');
    }
  });

  it('reports a wrong name before dmn-js creates a view, with the place of the mistake', () => {
    for (const owner of [ 'common', ...DMN_VIEW_TYPES ]) {
      const wrongName = { [owner]: { bpmPlusDiagnostics: { displays: { marker: false } } } };

      expect(() => prepare(wrongName)).toThrow(TypeError);
      expect(() => prepare(wrongName)).toThrow(
        `"config.${owner}.bpmPlusDiagnostics.displays.marker" is no display. ` +
        'Known names: banner, toast, propertiesPanel, markers, findingsList, counter.'
      );

      expect(() => prepare({ [owner]: { bpmPlusDiagnostics: { displays: { markers: 1 } } } }))
        .toThrow(`"config.${owner}.bpmPlusDiagnostics.displays.markers" must be a boolean.`);
    }
  });

  it('reports a wrong name in "common" also if every view replaces it', () => {
    const views = Object.fromEntries(DMN_VIEW_TYPES.map((type) => [ type, { bpmPlusDiagnostics: { displays: {} } } ]));

    expect(() => prepare({ common: { bpmPlusDiagnostics: { displays: { marker: false } } }, ...views }))
      .toThrow(/config\.common\.bpmPlusDiagnostics\.displays\.marker" is no display/);
  });
});

describe('a view of dmn-js', () => {

  it('reads its switches in the DRD and in every other view', async () => {
    const store = createDiagnosticsStore();

    store.set('sample', [ FINDING ]);

    const { modeler, container, openView } = await bootstrapDmnModeler({
      xml: simpleDmn,
      config: withDmnDiagnostics({ common: { bpmPlusDiagnostics: { displays: { markers: false, counter: true } } } }, {
        store,
        modules: [ CanvasModule, PanelAdapterModule ]
      })
    });

    for (const view of modeler.getViews()) {
      const viewer = await openView((candidate) => candidate === view);

      expect(viewer.get(SERVICES.MARKERS).isVisible()).toBe(false);
      expect(viewer.get(SERVICES.MARKERS).toggle()).toBe(false);
      expect(viewer.get(SERVICES.COUNTER).getElement()).toBeNull();
      expect(viewer.get(SERVICES.CORE).getAll()).toHaveLength(1);
      expect(container.querySelector('.bpd-marker, .bpd-counter')).toBeNull();
    }
  });

  it('shows the markers and no counter in the DRD without a switch', async () => {
    const store = createDiagnosticsStore();

    store.set('sample', [ FINDING ]);

    const { container, get } = await bootstrapDmnModeler({
      xml: simpleDmn,
      config: withDmnDiagnostics({}, { store, modules: { drd: [ CanvasModule, PanelAdapterModule ] } })
    });

    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(1);
    expect(container.querySelectorAll('.bpd-counter')).toHaveLength(0);
    expect(get(SERVICES.COUNTER).getElement()).toBeNull();

    // The editor action works without the counter.
    expect(get('editorActions').trigger(TOGGLE_MARKERS_ACTION)).toBe(false);
    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(0);
  });

  it('shows the counter in the DRD when "common" turns it on', async () => {
    const store = createDiagnosticsStore();

    store.set('sample', [ FINDING ]);

    const { container } = await bootstrapDmnModeler({
      xml: simpleDmn,
      config: withDmnDiagnostics({ common: { bpmPlusDiagnostics: { displays: { counter: true } } } }, {
        store,
        modules: { drd: [ CanvasModule ] }
      })
    });

    expect(container.querySelectorAll('.bpd-marker')).toHaveLength(1);
    expect(container.querySelectorAll('.bpd-counter')).toHaveLength(1);
    expect(container.querySelector('.bpd-counter').textContent).toBe('1 error');
  });

  it('reports a wrong name also without withDmnDiagnostics', async () => {
    await expect(bootstrapDmnModeler({
      xml: simpleDmn,
      modules: { drd: [ CanvasModule ] },
      config: { drd: { bpmPlusDiagnostics: { displays: { marker: false } } } }
    })).rejects.toThrow(/"config\.bpmPlusDiagnostics\.displays\.marker" is no display/);
  });
});
