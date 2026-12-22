// The panel adapter in a bare diagram-js diagram. See `support.js`.
import { describe, expect, it, vi } from 'vitest';

import { CHANGED_EVENT, PANEL_EVENT_MARKER, createDiagnosticsStore } from '../../../src/core/index.js';

import {
  INTERCEPT_PRIORITY,
  PANEL_TEXTS,
  PanelAdapter,
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT
} from '../../../src/properties-panel/index.js';

import { createDiagram, elementFinding, entryFinding } from './support.js';

describe('panel adapter module', () => {

  it('registers the adapter and brings the core service along', () => {
    const { adapter, diagnostics } = createDiagram();

    expect(adapter).toBeInstanceOf(PanelAdapter);
    expect(diagnostics.getAll()).toEqual([]);
    expect(adapter.getMode()).toBe('owner');
    expect(adapter.getChannel()).toBe('auto');
    expect(adapter.isActive()).toBe(true);
  });

  it.each([
    [ { mode: 'boss' }, /mode/ ],
    [ { channel: 'smoke' }, /channel/ ],
    [ { fallbackEntryId: 7 }, /fallbackEntryId/ ],
    [ { fallbackEntryId: '' }, /fallbackEntryId/ ]
  ])('rejects the options %j', (panel, message) => {
    expect(() => createDiagram({ panel })).toThrow(message);
  });
});

describe('panel adapter, mode owner', () => {

  it('sends the map of the selected element on selection.changed', () => {
    const { diagnostics, events, panelState, select } = createDiagram();

    diagnostics.set('sample', [ entryFinding('name') ]);

    // The root element is shown. It has no findings.
    expect(panelState.diagnostics).toEqual({});

    events.length = 0;

    select('Task_1');

    expect(panelState.diagnostics).toEqual({
      name: { severity: 'error', message: 'Synthetic finding at name.' }
    });
    expect(events.every((event) => event.own)).toBe(true);

    select('Task_2');

    expect(panelState.diagnostics).toEqual({});
  });

  it('sends the map again on every change of the findings', () => {
    const { diagnostics, panelState, select } = createDiagram();

    select('Task_1');

    diagnostics.set('sample', [ entryFinding('name') ]);

    expect(Object.keys(panelState.diagnostics)).toEqual([ 'name' ]);

    diagnostics.set('other', [ entryFinding('id', { key: 'other:id', severity: 'warning' }) ]);

    expect(panelState.diagnostics).toEqual({
      id: { severity: 'warning', message: 'Synthetic finding at id.' },
      name: { severity: 'error', message: 'Synthetic finding at name.' }
    });

    diagnostics.clearAll();

    expect(panelState.diagnostics).toEqual({});
  });

  it('sends the map of the new element before the other listeners of the selection run', () => {
    const { diagnostics, eventBus, panelState, select } = createDiagram();

    diagnostics.set('sample', [ entryFinding('name') ]);

    const seen = [];

    // Above the default priority of the panel and below the one of the adapter.
    eventBus.on('selection.changed', 1100, () => {
      seen.push(Object.keys(panelState.diagnostics));
    });

    select('Task_1');

    expect(seen).toEqual([ [ 'name' ] ]);
  });

  it('is inactive and sends nothing after the diagram was destroyed', () => {
    const { adapter, destroy, eventBus } = createDiagram();

    expect(adapter.isActive()).toBe(true);

    destroy();

    const fire = vi.spyOn(eventBus, 'fire');

    adapter.refresh();

    expect(adapter.isActive()).toBe(false);
    expect(fire).not.toHaveBeenCalled();
  });

  it('does not send a map that the panel holds already', () => {
    const { diagnostics, events, select } = createDiagram();

    select('Task_1');
    diagnostics.set('sample', [ entryFinding('name') ]);

    events.length = 0;

    // A finding of another element does not change the map of the task.
    diagnostics.set('other', [ entryFinding('id', { key: 'other', scope: { type: 'element', elementId: 'Task_2' } }) ]);

    expect(events).toEqual([]);
  });

  it('maps the severities and the action', () => {
    const { diagnostics, panelState, select } = createDiagram();

    const onClick = vi.fn();

    select('Task_1');

    diagnostics.set('sample', [
      entryFinding('id', { severity: 'error' }),
      entryFinding('name', { severity: 'warning', action: { label: 'Check again', onClick } }),
      entryFinding('documentation', { severity: 'info' })
    ]);

    expect(panelState.diagnostics).toEqual({
      id: { severity: 'error', message: 'Synthetic finding at id.' },
      name: {
        severity: 'warning',
        message: 'Synthetic finding at name.',
        action: { label: 'Check again', onClick }
      },
      documentation: { severity: 'info', message: 'Synthetic finding at documentation.' }
    });
  });

  it('collapses several findings on one entry to the most severe one', () => {
    const { diagnostics, panelState, select } = createDiagram();

    select('Task_1');

    diagnostics.set('sample', [
      entryFinding('name', { key: 'a', severity: 'info', message: 'Hint.' }),
      entryFinding('name', { key: 'b', severity: 'error', message: 'First error.' }),
      entryFinding('name', { key: 'c', severity: 'warning', message: 'Warning.' }),
      entryFinding('name', { key: 'd', severity: 'error', message: 'Second error.' })
    ]);

    expect(panelState.diagnostics).toEqual({
      name: { severity: 'error', message: 'First error.' }
    });

    // The other findings stay in the store for the canvas and the list.
    expect(diagnostics.getByElement('Task_1')).toHaveLength(4);
  });

  it('shows a finding of a label at its target and nothing for several elements', () => {
    const { adapter, diagram, diagnostics, panelState, shapes } = createDiagram();

    diagnostics.set('sample', [ entryFinding('name') ]);

    const label = diagram.get('canvas').addShape(
      diagram.get('elementFactory').createLabel({
        id: 'Task_1_label',
        labelTarget: shapes.Task_1,
        x: 100,
        y: 200,
        width: 50,
        height: 20
      }),
      shapes.Task_1.parent
    );

    diagram.get('selection').select(label);

    expect(adapter.getPanelElement()).toBe(shapes.Task_1);
    expect(Object.keys(panelState.diagnostics)).toEqual([ 'name' ]);

    diagram.get('selection').select([ shapes.Task_1, shapes.Task_2 ]);

    expect(adapter.getPanelElement()).toBeNull();
    expect(panelState.diagnostics).toEqual({});
  });

  it('sends again when the panel attaches or renders', () => {
    const { diagnostics, eventBus, events, select } = createDiagram();

    select('Task_1');
    diagnostics.set('sample', [ entryFinding('name') ]);

    for (const lifecycle of [ 'propertiesPanel.attach', 'propertiesPanel.rendered' ]) {
      events.length = 0;

      eventBus.fire(lifecycle);

      expect(events.map((event) => event.type)).toEqual([ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ]);
      expect(events[1].diagnostics).toEqual({ name: { severity: 'error', message: 'Synthetic finding at name.' } });
    }
  });

  describe('entry resolution', () => {

    it('step 1: scope.entryId', () => {
      const { diagnostics, panelState, select } = createDiagram({ panel: { fallbackEntryId: 'fallback' } });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);

      expect(Object.keys(panelState.diagnostics)).toEqual([ 'name' ]);
    });

    it('step 2: report.propertiesPanel.entryIds', () => {
      const getEntryId = vi.fn(() => 'documentation');

      const { diagnostics, panelState, select } = createDiagram({
        propertiesPanel: { getEntryId },
        panel: { fallbackEntryId: 'fallback' }
      });

      select('Task_1');

      diagnostics.set('bpmnlint', [
        elementFinding({ report: { path: [ 'documentation' ], propertiesPanel: { entryIds: [ 'id', 'name' ] } } })
      ]);

      expect(Object.keys(panelState.diagnostics)).toEqual([ 'id', 'name' ]);
      expect(getEntryId).not.toHaveBeenCalled();
    });

    it('step 3: propertiesPanel.getEntryId(element, path)', () => {
      const getEntryId = vi.fn((element, path) => (path[0] === 'documentation' ? 'documentation' : null));

      const { diagnostics, panelState, select, shapes } = createDiagram({
        propertiesPanel: { getEntryId },
        panel: { fallbackEntryId: 'fallback' }
      });

      select('Task_1');

      diagnostics.set('bpmnlint', [ elementFinding({ report: { path: [ 'documentation', 0 ] } }) ]);

      expect(Object.keys(panelState.diagnostics)).toEqual([ 'documentation' ]);
      expect(getEntryId).toHaveBeenCalledWith(shapes.Task_1, [ 'documentation', 0 ]);
    });

    it('step 4: the fallback entry, also on a panel without getEntryId', () => {
      const { diagnostics, panelState, select } = createDiagram({ panel: { fallbackEntryId: 'id' } });

      select('Task_1');

      diagnostics.set('bpmnlint', [ elementFinding({ report: { path: [ 'documentation' ] } }) ]);

      expect(panelState.diagnostics).toEqual({
        id: { severity: 'error', message: 'Synthetic finding at the element.' }
      });
    });

    it('step 5: no entry, the finding stays for the canvas and the list', () => {
      const { diagnostics, events, panelState, select } = createDiagram();

      select('Task_1');

      events.length = 0;

      diagnostics.set('bpmnlint', [ elementFinding() ]);

      expect(panelState.diagnostics).toEqual({});
      expect(events).toEqual([]);
      expect(diagnostics.getByElement('Task_1')).toHaveLength(1);
    });
  });

  describe('channels', () => {

    it('auto sends the errors first and the full map second', () => {
      const { diagnostics, events, select } = createDiagram();

      select('Task_1');

      events.length = 0;

      diagnostics.set('sample', [ entryFinding('id'), entryFinding('name', { severity: 'warning' }) ]);

      expect(events).toEqual([
        { type: SET_ERRORS_EVENT, own: true, errors: { id: 'Synthetic finding at id.' } },
        {
          type: SET_DIAGNOSTICS_EVENT,
          own: true,
          diagnostics: {
            id: { severity: 'error', message: 'Synthetic finding at id.' },
            name: { severity: 'warning', message: 'Synthetic finding at name.' }
          }
        }
      ]);
    });

    it('auto shows the errors on a panel without setDiagnostics', () => {
      const { diagnostics, panelState, select } = createDiagram({ panelKind: 'errors' });

      select('Task_1');

      diagnostics.set('sample', [ entryFinding('id'), entryFinding('name', { severity: 'warning' }) ]);

      expect(panelState.diagnostics).toEqual({ id: { severity: 'error', message: 'Synthetic finding at id.' } });
    });

    it('auto drops the second event if a listener of the first one causes a newer map', () => {
      const { diagnostics, eventBus, events, select } = createDiagram();

      diagnostics.set('sample', [ entryFinding('name', { message: 'Early.' }) ]);

      eventBus.on(SET_ERRORS_EVENT, () => {
        diagnostics.set('late', [ entryFinding('id', { key: 'late', severity: 'warning', message: 'Late.' }) ]);
      });

      events.length = 0;

      select('Task_1');

      const name = { severity: 'error', message: 'Early.' };

      // The older map never reaches the panel as the full map.
      expect(events).toEqual([
        { type: SET_ERRORS_EVENT, own: true, errors: { name: 'Early.' } },
        { type: SET_ERRORS_EVENT, own: true, errors: { name: 'Early.' } },
        { type: SET_DIAGNOSTICS_EVENT, own: true, diagnostics: { id: { severity: 'warning', message: 'Late.' }, name } }
      ]);
    });

    it('diagnostics sends setDiagnostics only', () => {
      const { adapter, diagnostics, events, select } = createDiagram({ panel: { channel: 'diagnostics' } });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('id') ]);

      expect(adapter.getChannel()).toBe('diagnostics');
      expect(new Set(events.map((event) => event.type))).toEqual(new Set([ SET_DIAGNOSTICS_EVENT ]));
    });

    it('errors sends setErrors only', () => {
      const { diagnostics, events, select } = createDiagram({ panel: { channel: 'errors' } });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('id'), entryFinding('name', { severity: 'warning' }) ]);

      expect(new Set(events.map((event) => event.type))).toEqual(new Set([ SET_ERRORS_EVENT ]));
      expect(events.at(-1).errors).toEqual({ id: 'Synthetic finding at id.' });
    });
  });

  describe('foreign events (K2)', () => {

    it('keeps a foreign setErrors event next to the own findings', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

      expect(panelState.diagnostics).toEqual({
        id: { severity: 'error', message: 'Foreign error.' },
        name: { severity: 'error', message: 'Synthetic finding at name.' }
      });

      // The own findings change. The foreign error stays.
      diagnostics.set('sample', [ entryFinding('documentation', { severity: 'info' }) ]);

      expect(panelState.diagnostics).toEqual({
        id: { severity: 'error', message: 'Foreign error.' },
        documentation: { severity: 'info', message: 'Synthetic finding at documentation.' }
      });
    });

    it('keeps a foreign setDiagnostics event next to the own findings', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      const action = { label: 'Fix', ariaLabel: 'Fix the id', onClick: vi.fn() };

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);

      eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { id: [ { severity: 'warning', message: 'Foreign warning.', action } ] }
      });

      expect(panelState.diagnostics).toEqual({
        id: { severity: 'warning', message: 'Foreign warning.', action },
        name: { severity: 'error', message: 'Synthetic finding at name.' }
      });

      diagnostics.clear('sample');

      expect(panelState.diagnostics).toEqual({
        id: { severity: 'warning', message: 'Foreign warning.', action }
      });
    });

    it('keeps both foreign events next to each other', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });
      eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { documentation: { severity: 'info', message: 'Foreign hint.' } } });

      expect(panelState.diagnostics).toEqual({
        id: { severity: 'error', message: 'Foreign error.' },
        name: { severity: 'error', message: 'Synthetic finding at name.' },
        documentation: { severity: 'info', message: 'Foreign hint.' }
      });

      // An empty map removes the messages of that event only.
      eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: {} });

      expect(Object.keys(panelState.diagnostics)).toEqual([ 'id', 'name' ]);

      eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

      expect(Object.keys(panelState.diagnostics)).toEqual([ 'name' ]);
    });

    it('stores foreign messages as findings of the source external', () => {
      const { diagnostics, eventBus, select } = createDiagram();

      select('Task_1');

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });
      eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { name: [ { severity: 'warning', message: 'One.' }, { severity: 'info' } ] }
      });

      expect(diagnostics.getBySource('external')).toMatchObject([
        {
          key: 'external:propertiesPanel.setErrors:Task_1:id',
          source: 'external',
          severity: 'error',
          scope: { type: 'entry', elementId: 'Task_1', entryId: 'id' },
          message: 'Foreign error.'
        },
        { key: 'external:propertiesPanel.setDiagnostics:Task_1:name', severity: 'warning', message: 'One.' },
        {
          key: 'external:propertiesPanel.setDiagnostics:Task_1:name:1',
          severity: 'info',
          message: 'Issue without a message'
        }
      ]);
    });

    it('passes the text of a foreign diagnostic without a message through translate', () => {
      const translate = vi.fn((template) => `[${template}]`);

      const { diagnostics, eventBus, select } = createDiagram({ translate });

      select('Task_1');

      eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { name: [ { severity: 'info' } ] } });

      expect(diagnostics.getBySource('external')).toMatchObject([ { message: '[Issue without a message]' } ]);
      expect(translate).toHaveBeenCalledWith(PANEL_TEXTS.NO_MESSAGE);
    });

    it.each([
      [ 'returns an empty text', () => '' ],
      [ 'returns no text', () => undefined ],
      [ 'throws', () => { throw new Error('synthetic'); } ]
    ])('keeps the message of every entry if translate %s', (label, translate) => {
      const { diagnostics, eventBus, panelErrors, select } = createDiagram({ translate, panelKind: 'errors' });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('id', { checkedAt: 1 }) ]);

      eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { name: [ { severity: 'info' } ] } });

      expect(diagnostics.getBySource('external')).toMatchObject([ { message: 'Issue without a message' } ]);
      expect(panelErrors().id).toMatch(/^Synthetic finding at id\. \(checked at .+\)$/);
    });

    it('stops the foreign event and sends the merged map instead', () => {
      const { diagnostics, eventBus, events, select } = createDiagram();

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);

      events.length = 0;

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

      // A listener with the default priority, like the hook
      // `usePropertiesPanelErrors`, never sees the partial foreign map. It
      // sees the merged map of the adapter.
      expect(events.every((event) => event.own)).toBe(true);
      expect(events[0]).toEqual({
        type: SET_ERRORS_EVENT,
        own: true,
        errors: { id: 'Foreign error.', name: 'Synthetic finding at name.' }
      });
    });

    it('runs before listeners with a priority below the interception', () => {
      const { eventBus, select } = createDiagram();

      const seen = [];

      eventBus.on(SET_ERRORS_EVENT, INTERCEPT_PRIORITY - 1, (event) => {
        seen.push(event[PANEL_EVENT_MARKER] === true);
      });

      select('Task_1');

      seen.length = 0;

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

      expect(seen).toEqual([ true ]);
    });

    it('shows the most severe message if a foreign one and an own one share an entry', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name', { severity: 'warning' }) ]);

      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Foreign error.' } });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: 'Foreign error.' } });

      // Both stay in the store.
      expect(diagnostics.getByElement('Task_1')).toHaveLength(2);
    });

    it('drops a foreign map when the panel shows another element', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      select('Task_1');

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

      select('Task_2');

      expect(panelState.diagnostics).toEqual({});
      expect(diagnostics.getBySource('external')).toEqual([]);

      select('Task_1');

      expect(panelState.diagnostics).toEqual({});
    });

    it('binds a foreign map to the new element, whoever hears selection.changed first', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      // A foreign sender that sends a full map on every selection change. It
      // runs before the adapter.
      eventBus.on('selection.changed', 9000, (event) => {
        const [ element ] = event.newSelection;

        eventBus.fire(SET_DIAGNOSTICS_EVENT, {
          diagnostics: element ? { id: { severity: 'warning', message: `Lint of ${element.id}.` } } : {}
        });
      });

      select('Task_1');

      expect(panelState.diagnostics).toEqual({ id: { severity: 'warning', message: 'Lint of Task_1.' } });

      select('Task_2');

      expect(panelState.diagnostics).toEqual({ id: { severity: 'warning', message: 'Lint of Task_2.' } });
      expect(diagnostics.getBySource('external').map((finding) => finding.scope.elementId)).toEqual([ 'Task_2' ]);
    });

    it('lets a foreign event pass while several elements are selected', () => {
      const { diagram, diagnostics, eventBus, events, shapes } = createDiagram();

      diagram.get('selection').select([ shapes.Task_1, shapes.Task_2 ]);

      events.length = 0;

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

      expect(events).toEqual([ { type: SET_ERRORS_EVENT, own: false, errors: { id: 'Foreign error.' } } ]);
      expect(diagnostics.getBySource('external')).toEqual([]);
    });

    it('sends again after a foreign event passed, although its own map did not change', () => {
      const { diagram, eventBus, events, shapes } = createDiagram();

      diagram.get('selection').select([ shapes.Task_1, shapes.Task_2 ]);
      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

      events.length = 0;

      // Task_1 has no findings, so the map is empty like the last own one. The
      // panel shows the foreign error meanwhile.
      diagram.get('selection').select(shapes.Task_1);

      expect(events).toEqual([
        { type: SET_ERRORS_EVENT, own: true, errors: {} },
        { type: SET_DIAGNOSTICS_EVENT, own: true, diagnostics: {} }
      ]);
    });
  });

  describe('echoes and loops', () => {

    // The publishing logic of `usePropertiesPanelErrors` of
    // bpmn-extension-medical-terminology. It reads the complete error map of
    // the panel, puts its own errors on top and sends everything back.
    function createEchoingSender(eventBus, readPanelErrors) {
      let published = {};

      return {
        publish(localErrors) {
          const next = { ...readPanelErrors() };

          for (const id of Object.keys(published)) {
            if (!localErrors[id] && next[id] === published[id]) {
              delete next[id];
            }
          }

          Object.assign(next, localErrors);

          published = { ...localErrors };

          eventBus.fire(SET_ERRORS_EVENT, { errors: next });
        }
      };
    }

    it('does not take its own entries back as foreign ones', () => {
      const { diagnostics, eventBus, panelErrors, panelState, select } = createDiagram();

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);

      const sender = createEchoingSender(eventBus, panelErrors);

      sender.publish({ 'annotation-search': 'No server.' });

      expect(diagnostics.getBySource('external').map((finding) => finding.scope.entryId)).toEqual([ 'annotation-search' ]);

      // The own finding goes away. It must not survive as a foreign copy.
      diagnostics.clear('sample');

      expect(panelState.diagnostics).toEqual({
        'annotation-search': { severity: 'error', message: 'No server.' }
      });
    });

    it('keeps two errors that one echoing sender reports one after the other', () => {
      const { diagnostics, eventBus, panelErrors, panelState, select } = createDiagram();

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name') ]);

      const sender = createEchoingSender(eventBus, panelErrors);

      sender.publish({ 'annotation-search': 'No server.' });
      sender.publish({ 'annotation-search': 'No server.', 'annotation-id': 'Unknown code.' });

      expect(panelState.diagnostics).toEqual({
        'annotation-search': { severity: 'error', message: 'No server.' },
        'annotation-id': { severity: 'error', message: 'Unknown code.' },
        name: { severity: 'error', message: 'Synthetic finding at name.' }
      });

      // The sender removes one error by leaving it out.
      sender.publish({ 'annotation-id': 'Unknown code.' });

      expect(Object.keys(panelState.diagnostics).sort()).toEqual([ 'annotation-id', 'name' ]);

      sender.publish({});

      expect(Object.keys(panelState.diagnostics)).toEqual([ 'name' ]);
      expect(diagnostics.getBySource('external')).toEqual([]);
    });

    it('lets a foreign message win among findings of the same severity', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      select('Task_1');

      // `bpmnlint` sorts before the source `external`.
      diagnostics.set('bpmnlint', [ entryFinding('name', { message: 'Own error.' }) ]);

      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Foreign error.' } });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: 'Foreign error.' } });

      // The sender withdraws its message. The own finding shows again.
      eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: 'Own error.' } });
    });

    it('takes an own message as an echo that a sender restores later', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name', { message: 'Own error.' }) ]);

      // The sender displaces the own message and remembers it.
      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Foreign error.' } });

      diagnostics.clear('sample');

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: 'Foreign error.' } });

      // The sender puts the displaced message back. Its finding is gone.
      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Own error.' } });

      expect(panelState.diagnostics).toEqual({});
      expect(diagnostics.getAll()).toEqual([]);
    });

    it('forgets the sent messages when the panel shows another element', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram();

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name', { message: 'Own error.' }) ]);
      diagnostics.clear('sample');

      select('Task_2');
      select('Task_1');

      // The same text is a message of the sender now.
      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Own error.' } });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: 'Own error.' } });
      expect(diagnostics.getBySource('external')).toHaveLength(1);
    });

    it('remembers the last eight messages of an entry', () => {
      const { diagnostics, eventBus, select } = createDiagram();

      select('Task_1');

      for (let index = 1; index <= 9; index++) {
        diagnostics.set('sample', [ entryFinding('name', { message: `Own error ${index}.` }) ]);
      }

      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Own error 2.' } });

      expect(diagnostics.getBySource('external')).toEqual([]);

      // The ninth message pushed the first one out. It counts as foreign.
      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Own error 1.' } });

      expect(diagnostics.getBySource('external').map((finding) => finding.message)).toEqual([ 'Own error 1.' ]);
    });

    it.each([ 'auto', 'diagnostics', 'errors' ])('ends after one round with a sender that echoes every event (%s)', (channel) => {
      const { diagnostics, eventBus, events, panelState, select } = createDiagram({ panel: { channel } });

      let echoes = 0;

      // It sends every map it sees back, without the marker.
      eventBus.on(SET_ERRORS_EVENT, ({ errors }) => {
        if (++echoes > 50) {
          throw new Error('event loop');
        }

        eventBus.fire(SET_ERRORS_EVENT, { errors: { ...errors } });
      });

      eventBus.on(SET_DIAGNOSTICS_EVENT, ({ diagnostics: map }) => {
        if (++echoes > 50) {
          throw new Error('event loop');
        }

        eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { ...map } });
      });

      select('Task_1');

      events.length = 0;
      echoes = 0;

      diagnostics.set('sample', [ entryFinding('id'), entryFinding('name', { severity: 'warning' }) ]);

      const perSend = channel === 'auto' ? 2 : 1;

      // One send of the adapter. Each of its events is echoed once. No echo
      // causes a further event.
      expect(events).toHaveLength(perSend);
      expect(echoes).toBe(perSend);
      expect(events.every((event) => event.own)).toBe(true);
      expect(diagnostics.getBySource('external')).toEqual([]);

      // A foreign message in between does not start a loop either.
      echoes = 0;

      eventBus.fire(SET_ERRORS_EVENT, { errors: { documentation: 'Foreign error.' } });

      expect(echoes).toBeLessThanOrEqual(perSend);
      expect(diagnostics.getBySource('external')).toHaveLength(1);

      if (channel !== 'errors') {
        expect(Object.keys(panelState.diagnostics).sort()).toEqual([ 'documentation', 'id', 'name' ]);
      }
    });

    it('fires one change event and one send per foreign event', () => {
      const { eventBus, events, select } = createDiagram();

      const changes = [];

      eventBus.on(CHANGED_EVENT, (event) => {
        changes.push(event.sources);
      });

      select('Task_1');

      events.length = 0;

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

      expect(changes).toEqual([ [ 'external' ] ]);
      expect(events.map((event) => event.type)).toEqual([ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ]);

      // The same foreign map again changes nothing and sends nothing.
      events.length = 0;

      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

      expect(changes).toHaveLength(1);
      expect(events).toEqual([]);
    });

    it('ignores events that carry the marker, also of another copy of the library', () => {
      const { diagnostics, eventBus, events, select } = createDiagram();

      select('Task_1');

      events.length = 0;

      eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { id: { severity: 'error', message: 'Of the other copy.' } },
        [PANEL_EVENT_MARKER]: true
      });

      expect(events).toHaveLength(1);
      expect(diagnostics.getBySource('external')).toEqual([]);
    });
  });
});

describe('panel adapter, mode consumer', () => {

  it('sends no panel event and intercepts none', () => {
    const { adapter, diagnostics, eventBus, events, select } = createDiagram({ panel: { mode: 'consumer' } });

    select('Task_1');
    diagnostics.set('sample', [ entryFinding('name') ]);
    eventBus.fire('propertiesPanel.rendered');
    adapter.refresh();

    expect(adapter.getMode()).toBe('consumer');
    expect(adapter.isActive()).toBe(false);
    expect(events).toEqual([]);

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { id: 'Foreign error.' } });
    eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

    expect(events.map((event) => event.own)).toEqual([ false, false ]);
    expect(diagnostics.getBySource('external')).toEqual([]);
  });

  it('offers the map and the entry resolution to the owner', () => {
    const { adapter, diagnostics, select, shapes } = createDiagram({
      panel: { mode: 'consumer', fallbackEntryId: 'id' }
    });

    diagnostics.set('sample', [ entryFinding('name'), elementFinding({ severity: 'warning' }) ]);

    expect(adapter.getDiagnostics()).toEqual({});

    select('Task_1');

    const expected = {
      name: { severity: 'error', message: 'Synthetic finding at name.' },
      id: { severity: 'warning', message: 'Synthetic finding at the element.' }
    };

    expect(adapter.getDiagnostics()).toEqual(expected);
    expect(adapter.getDiagnostics(shapes.Task_1)).toEqual(expected);
    expect(adapter.getDiagnostics(shapes.Task_2)).toEqual({});
    expect(adapter.resolveEntryIds(diagnostics.getAll()[1], shapes.Task_1)).toEqual([ 'id' ]);
  });
});

describe('panel adapter without a properties panel (K4)', () => {

  it('is inert', () => {
    const { adapter, diagnostics, eventBus, events, select } = createDiagram({ propertiesPanel: false });

    select('Task_1');
    diagnostics.set('sample', [ entryFinding('name') ]);
    adapter.refresh();

    expect(adapter.isActive()).toBe(false);
    expect(events).toEqual([]);

    // Nothing is intercepted either.
    eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

    expect(events).toEqual([ { type: SET_ERRORS_EVENT, own: false, errors: { id: 'Foreign error.' } } ]);
    expect(diagnostics.getBySource('external')).toEqual([]);
  });

  it('registers no listener', () => {
    const on = vi.fn();
    const fire = vi.fn();

    const adapter = new PanelAdapter(
      { on, fire },
      { get: () => null },
      { getByElement: () => [], getBySource: () => [], set: () => false },
      {}
    );

    expect(on).not.toHaveBeenCalled();
    expect(adapter.getDiagnostics({ id: 'Task_1' })).toEqual({});
  });
});

// dmn-js runs one diagram per view. Its views share one store. Two bpmn-js
// instances can do the same.
describe('two adapters on a shared store', () => {

  function createPair() {
    const store = createDiagnosticsStore();

    return { store, first: createDiagram({ store }), second: createDiagram({ store }) };
  }

  it('keeps the foreign snapshots of both panels', () => {
    const { store, first, second } = createPair();

    first.select('Task_1');
    second.select('Task_1');

    first.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error of the first panel.' } });
    second.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error of the second panel.' } });

    // Same event, same element, same entry. The keys still differ.
    const external = store.getBySource('external');

    expect(external.map((finding) => finding.message)).toEqual([
      'Foreign error of the first panel.',
      'Foreign error of the second panel.'
    ]);
    expect(new Set(external.map((finding) => finding.key)).size).toBe(2);
    expect(external.every((finding) => /^external:panel-\d+-[a-z0-9]+:propertiesPanel\.setErrors:Task_1:id$/.test(finding.key)))
      .toBe(true);

    // Each panel shows its own message only.
    expect(first.panelErrors()).toEqual({ id: 'Foreign error of the first panel.' });
    expect(second.panelErrors()).toEqual({ id: 'Foreign error of the second panel.' });
    expect(first.adapter.getDiagnostics()).toEqual({
      id: { severity: 'error', message: 'Foreign error of the first panel.' }
    });
  });

  it('drops only its own snapshot when the panel shows another element', () => {
    const { store, first, second } = createPair();

    first.select('Task_1');
    second.select('Task_1');

    first.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'First.' } });
    second.eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { name: [ { severity: 'warning', message: 'Second.' } ] } });

    first.select('Task_2');

    expect(store.getBySource('external').map((finding) => finding.message)).toEqual([ 'Second.' ]);
    expect(second.panelState.diagnostics).toEqual({ name: { severity: 'warning', message: 'Second.' } });

    // An empty map of the sender removes its own snapshot only.
    first.select('Task_1');
    first.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'First again.' } });
    second.eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: {} });

    expect(store.getBySource('external').map((finding) => finding.message)).toEqual([ 'First again.' ]);
  });

  it('keeps what another producer holds in the source external', () => {
    const { store, first } = createPair();

    store.set('external', [
      {
        key: 'host:external',
        severity: 'info',
        scope: { type: 'element', elementId: 'Task_2' },
        message: 'A finding of the host in the same source.'
      }
    ]);

    first.select('Task_1');
    first.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'First.' } });
    first.select('Task_2');

    expect(store.getBySource('external').map((finding) => finding.key)).toEqual([ 'host:external' ]);
  });

  it('withdraws its snapshot when its diagram is cleared or destroyed', () => {
    const { store, first, second } = createPair();

    first.select('Task_1');
    second.select('Task_1');

    first.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'First.' } });
    second.eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Second.' } });

    // dmn-js clears the editor of a view when another view opens.
    first.diagram.clear();

    expect(store.getBySource('external').map((finding) => finding.message)).toEqual([ 'Second.' ]);

    second.destroy();

    // The store outlives the diagram. Nothing of its panel stays behind.
    expect(store.getBySource('external')).toEqual([]);
  });

  it('keeps the plain keys in a diagram with a store of its own', () => {
    const { diagnostics, eventBus, select } = createDiagram();

    select('Task_1');

    eventBus.fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error.' } });

    expect(diagnostics.getBySource('external')).toMatchObject([
      { key: 'external:propertiesPanel.setErrors:Task_1:id', panelOwner: '' }
    ]);
  });
});
