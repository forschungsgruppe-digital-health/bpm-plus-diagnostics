// The bootstrap helpers also work in jsdom, as long as a test needs no geometry.
import { describe, expect, it, vi } from 'vitest';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  createContainer,
  destroyAll,
  importWarningBpmn,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

import { settleFeelFields } from '../helpers/bootstrap.js';

describe('bootstrapBpmnModeler (jsdom)', () => {

  it('imports a diagram and exposes services', async () => {
    const { modeler, warnings, get, container } = await bootstrapBpmnModeler({ xml: simpleBpmn });

    expect(warnings).toEqual([]);
    expect(get('elementRegistry').get('Task_1').businessObject.name).toBe('Synthetic task');
    expect(get('eventBus')).toBe(modeler.get('eventBus'));
    expect(document.body.contains(container)).toBe(true);
  });

  it('registers additional modules', async () => {
    const calls = [];

    function Probe(eventBus) {
      eventBus.on('import.done', (event) => calls.push(event));
    }

    Probe.$inject = [ 'eventBus' ];

    const { get } = await bootstrapBpmnModeler({
      modules: [ { __init__: [ 'bpdProbe' ], bpdProbe: [ 'type', Probe ] } ],
      xml: simpleBpmn
    });

    expect(get('bpdProbe')).toBeInstanceOf(Probe);
    expect(calls).toHaveLength(1);
    expect(calls[0].warnings).toEqual([]);
  });

  it('keeps additionalModules of the config and passes other options on', async () => {
    const first = { bpdFirst: [ 'value', 'first' ] };
    const second = { bpdSecond: [ 'value', 'second' ] };

    const { get } = await bootstrapBpmnModeler({
      modules: [ second ],
      config: { additionalModules: [ first ], bpdOption: { enabled: true } }
    });

    expect(get('bpdFirst')).toBe('first');
    expect(get('bpdSecond')).toBe('second');
    expect(get('config').bpdOption).toEqual({ enabled: true });
  });

  it('returns the import warnings', async () => {
    const { warnings } = await bootstrapBpmnModeler({ xml: importWarningBpmn });

    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings[0].message).toMatch(/Flow_Missing/);
  });

  it('stays empty without a diagram', async () => {
    const { get, warnings } = await bootstrapBpmnModeler();

    expect(warnings).toEqual([]);
    expect(get('elementRegistry').getAll()).toHaveLength(0);
  });

  it('rejects and cleans up if the import fails', async () => {
    await expect(bootstrapBpmnModeler({ xml: '<not-bpmn />' })).rejects.toThrow();

    expect(document.querySelectorAll('.bpd-test-container')).toHaveLength(0);
  });

  it('uses a given container', async () => {
    const own = createContainer({ width: 300, height: 200 });

    const { container } = await bootstrapBpmnModeler({ config: { container: own } });

    expect(container).toBe(own);
    expect(own.style.width).toBe('300px');
  });
});

describe('bootstrapDmnModeler (jsdom)', () => {

  it('imports a diagram and opens the DRD', async () => {
    const { modeler, warnings, get } = await bootstrapDmnModeler({ xml: simpleDmn });

    expect(warnings).toEqual([]);
    expect(modeler.getActiveView().type).toBe('drd');
    expect(get('elementRegistry').get('Decision_Table')).toBeDefined();
  });

  it('treats a module array as DRD modules', async () => {
    const { get } = await bootstrapDmnModeler({
      modules: [ { bpdProbe: [ 'value', 'drd' ] } ],
      xml: simpleDmn
    });

    expect(get('bpdProbe')).toBe('drd');
  });

  it('registers modules per view and opens other views', async () => {
    const { openView, get, modeler } = await bootstrapDmnModeler({
      modules: {
        drd: [ { bpdProbe: [ 'value', 'drd' ] } ],
        decisionTable: [ { bpdProbe: [ 'value', 'decisionTable' ] } ],
        literalExpression: [ { bpdProbe: [ 'value', 'literalExpression' ] } ]
      },
      xml: simpleDmn
    });

    expect(get('bpdProbe')).toBe('drd');

    const table = await openView('decisionTable');

    expect(table.get('bpdProbe')).toBe('decisionTable');
    expect(modeler.getActiveView().element.id).toBe('Decision_Table');

    await openView('Decision_Literal');

    expect(get('bpdProbe')).toBe('literalExpression');
  });

  it('reports import.done on the manager, not on a view', async () => {
    const { modeler } = await bootstrapDmnModeler();

    const events = [];
    modeler.on('import.done', (event) => events.push(event));

    await modeler.importXML(simpleDmn);

    expect(events).toHaveLength(1);
    expect(events[0].warnings).toEqual([]);
  });

  it('rejects unknown views', async () => {
    await expect(bootstrapDmnModeler({ modules: { unknown: [] } })).rejects.toThrow(/unknown dmn-js view/);
  });

  it('fails for a view that does not exist', async () => {
    const { openView } = await bootstrapDmnModeler({ xml: simpleDmn });

    await expect(openView('Decision_Missing')).rejects.toThrow(/no dmn-js view matches/);
  });
});

describe('cleanup', () => {

  it('destroy removes the container and is idempotent', async () => {
    const { container, destroy } = await bootstrapBpmnModeler({ xml: simpleBpmn });

    destroy();
    destroy();

    expect(document.body.contains(container)).toBe(false);
  });

  it('destroyAll removes every editor', async () => {
    await bootstrapBpmnModeler({ xml: simpleBpmn });
    await bootstrapDmnModeler({ xml: simpleDmn });

    expect(document.querySelectorAll('.bpd-test-container')).toHaveLength(2);

    destroyAll();

    expect(document.querySelectorAll('.bpd-test-container')).toHaveLength(0);
  });

  // The view of a FEEL field outlives `destroy()`. It asks for one more frame.
  it('settleFeelFields waits until a FEEL field has done its last check', async () => {
    const { openView, destroy } = await bootstrapDmnModeler({ xml: simpleDmn });

    await openView('literalExpression');

    destroy();

    const frames = vi.spyOn(globalThis, 'requestAnimationFrame');

    try {
      await settleFeelFields();

      expect(frames).toHaveBeenCalled();

      // Nothing is left to wait for.
      const start = performance.now();

      await settleFeelFields();

      expect(performance.now() - start).toBeLessThan(500);
    } finally {
      frames.mockRestore();
    }
  });

  it('starts every test without editors of the previous test', () => {
    expect(document.querySelectorAll('.bpd-test-container')).toHaveLength(0);
  });
});
