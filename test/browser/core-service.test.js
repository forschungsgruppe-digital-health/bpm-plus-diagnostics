// The core service inside real editors. bpmn-js and every dmn-js view load it.
import { describe, expect, it } from 'vitest';

import BpmPlusDiagnosticsModule, {
  CHANGED_EVENT,
  NOTIFY_EVENT,
  createDiagnosticsStore
} from '../../src/core/index.js';

import {
  DMN_VIEWS,
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

const taskFinding = {
  key: 'synthetic:Task_1',
  severity: 'error',
  scope: { type: 'element', elementId: 'Task_1' },
  message: 'Synthetic finding for the task.'
};

const applicationFinding = {
  key: 'network:tx.example.org',
  severity: 'warning',
  scope: { type: 'application' },
  message: 'The sample server is not reachable.'
};

describe('core service in bpmn-js', () => {

  it('aggregates findings and fires both events', async () => {
    const { get } = await bootstrapBpmnModeler({ modules: [ BpmPlusDiagnosticsModule ], xml: simpleBpmn });

    const diagnostics = get('bpmPlusDiagnostics');
    const events = [];

    // The event bus resets `event.type` after the delivery.
    get('eventBus').on([ CHANGED_EVENT, NOTIFY_EVENT ], (event) => {
      events.push({ type: event.type, removed: event.removed });
    });

    diagnostics.set('sample-a', [ taskFinding ]);
    diagnostics.set('sample-b', [ applicationFinding ]);
    diagnostics.set('sample-b', [ applicationFinding ]);
    diagnostics.set('sample-a', []);

    expect(events.map((event) => event.type)).toEqual([ CHANGED_EVENT, CHANGED_EVENT, NOTIFY_EVENT, CHANGED_EVENT ]);
    expect(events[3].removed.map((finding) => finding.key)).toEqual([ 'synthetic:Task_1' ]);
    expect(diagnostics.getBySource('sample-b')).toHaveLength(1);
    expect(diagnostics.getCounts()).toEqual({ error: 0, warning: 1, info: 0 });
  });

  it('renders nothing and keeps the element untouched', async () => {
    const { get, container } = await bootstrapBpmnModeler({ modules: [ BpmPlusDiagnosticsModule ], xml: simpleBpmn });

    const before = container.innerHTML;

    get('bpmPlusDiagnostics').set('sample-a', [ taskFinding, applicationFinding ]);

    expect(get('bpmPlusDiagnostics').getByElement('Task_1')).toHaveLength(1);
    expect(container.innerHTML).toBe(before);
    expect(document.querySelectorAll('[class*="bpd-"]:not(.bpd-test-container)')).toHaveLength(0);
  });

  it('keeps the findings across an import and drops them on destroy', async () => {
    const { get, modeler, destroy } = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsModule ],
      xml: simpleBpmn
    });

    const diagnostics = get('bpmPlusDiagnostics');

    diagnostics.set('sample-a', [ taskFinding ]);

    await modeler.importXML(simpleBpmn);

    // Sources decide what an import means for their findings.
    expect(diagnostics.getAll()).toHaveLength(1);

    destroy();

    expect(diagnostics.getAll()).toEqual([]);
  });
});

describe('core service in dmn-js', () => {

  const modules = Object.fromEntries(DMN_VIEWS.map((view) => [ view, [ BpmPlusDiagnosticsModule ] ]));

  it('loads in every view', async () => {
    const { modeler, openView } = await bootstrapDmnModeler({ modules, xml: simpleDmn });

    const opened = [];

    for (const view of modeler.getViews()) {
      const viewer = await openView((candidate) => candidate === view);
      const diagnostics = viewer.get('bpmPlusDiagnostics');

      const events = [];

      viewer.get('eventBus').on(CHANGED_EVENT, (event) => {
        events.push(event);
      });

      diagnostics.set(`sample-${view.type}`, [ applicationFinding ]);

      expect(events).toHaveLength(1);
      expect(diagnostics.getAll()).toHaveLength(1);

      opened.push(view.type);
    }

    expect(opened).toContain('drd');
    expect(opened).toContain('decisionTable');
    expect(opened).toContain('literalExpression');
  });

  it('shares the findings between the views through one store', async () => {
    const store = createDiagnosticsStore();

    const config = Object.fromEntries(DMN_VIEWS.map((view) => [ view, { bpmPlusDiagnostics: { store } } ]));

    const { get, openView } = await bootstrapDmnModeler({ modules, config, xml: simpleDmn });

    get('bpmPlusDiagnostics').set('sample-a', [ applicationFinding ]);

    const table = await openView('decisionTable');

    expect(table.get('bpmPlusDiagnostics').getStore()).toBe(store);
    expect(table.get('bpmPlusDiagnostics').getAll()).toHaveLength(1);

    const events = [];

    table.get('eventBus').on(CHANGED_EVENT, (event) => {
      events.push(event);
    });

    store.clear('sample-a');

    expect(events).toHaveLength(1);
    expect(table.get('bpmPlusDiagnostics').getAll()).toEqual([]);
  });

  it('detaches every view from a shared store on destroy', async () => {
    const store = createDiagnosticsStore();

    const config = Object.fromEntries(DMN_VIEWS.map((view) => [ view, { bpmPlusDiagnostics: { store } } ]));

    const { modeler, openView, destroy } = await bootstrapDmnModeler({ modules, config, xml: simpleDmn });

    const events = [];
    const opened = [];

    for (const view of modeler.getViews()) {
      const viewer = await openView((candidate) => candidate === view);

      viewer.get('eventBus').on(CHANGED_EVENT, () => {
        events.push(view.type);
      });

      opened.push(view.type);
    }

    // This view fires `viewer.destroy` and no `diagram.destroy`.
    expect(opened).toContain('literalExpression');

    destroy();

    // The store outlives the editor. No destroyed view may hear from it.
    store.set('sample-a', [ applicationFinding ]);

    expect(events).toEqual([]);
    expect(store.getAll()).toHaveLength(1);
  });
});
