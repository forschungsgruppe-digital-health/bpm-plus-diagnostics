// The interception without an event bus, on a findings store. adapter.test.js
// checks it in a diagram, also with two panels.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createDiagnosticsStore } from '../../../src/core/index.js';

import {
  PANEL_TEXTS,
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT,
  isInterceptedFinding
} from '../../../src/properties-panel/index.js';

import { createInterception } from '../../../src/properties-panel/interception.js';

describe('interception', () => {

  let store, interception, translate;

  const messages = () => store.getBySource('external').map((finding) => finding.message);

  beforeEach(() => {
    store = createDiagnosticsStore();
    translate = vi.fn((template) => `[${template}]`);
    interception = createInterception(store, { shared: false, translate });
  });

  it('reads a foreign map as findings and stores nothing', () => {
    const onClick = () => {};
    const warning = { severity: 'warning', message: 'Foreign warning.', action: { label: 'Open', onClick }, tooltip: 'x' };

    const findings = interception.read(SET_DIAGNOSTICS_EVENT, { name: [ warning, 'Second.' ] }, 'Task_1');

    expect(findings).toEqual([
      {
        key: 'external:propertiesPanel.setDiagnostics:Task_1:name',
        source: 'external',
        severity: 'warning',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
        message: 'Foreign warning.',
        action: warning.action,
        panelEvent: SET_DIAGNOSTICS_EVENT,
        panelOwner: '',
        diagnostic: warning
      },
      {
        key: 'external:propertiesPanel.setDiagnostics:Task_1:name:1',
        source: 'external',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
        message: 'Second.',
        panelEvent: SET_DIAGNOSTICS_EVENT,
        panelOwner: '',
        diagnostic: { severity: 'error', message: 'Second.' },
        panelIndex: 1
      }
    ]);
    expect(findings.every(isInterceptedFinding)).toBe(true);
    expect(store.getAll()).toEqual([]);
  });

  it('reads a map without an element, and nothing from an invalid payload', () => {
    expect(interception.read(SET_ERRORS_EVENT, { name: 'Foreign error.' }, null)).toMatchObject([
      { key: 'external:propertiesPanel.setErrors::name', scope: { type: 'entry', elementId: '', entryId: 'name' } }
    ]);
    expect(interception.read(SET_ERRORS_EVENT, null, 'Task_1')).toEqual([]);
    expect(interception.read(SET_ERRORS_EVENT, [ 'text' ], 'Task_1')).toEqual([]);
  });

  it('names a diagnostic without a message by its action, else by a text', () => {
    const [ byAction, byText ] = interception.read(SET_DIAGNOSTICS_EVENT, {
      name: [ { severity: 'info', action: { label: 'Open' } }, { severity: 'info' } ]
    }, 'Task_1');

    expect(byAction.message).toBe('Open');

    // The contract wants a handler. The diagnostic keeps the action as it came.
    expect(byAction).not.toHaveProperty('action');
    expect(byAction.diagnostic.action).toEqual({ label: 'Open' });

    expect(byText.message).toBe(`[${PANEL_TEXTS.NO_MESSAGE}]`);
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it('leaves an echo out and keeps what remains of it', () => {
    const part = { severity: 'error', message: 'Foreign part.' };

    const resolveEcho = vi.fn((entryId) => ({ name: [], id: [ part ] })[entryId] || null);

    interception.take(SET_ERRORS_EVENT, { name: 'Echo.', id: 'Merged.', documentation: 'Foreign.' }, 'Task_1', resolveEcho);

    expect(messages()).toEqual([ 'Foreign part.', 'Foreign.' ]);
    expect(resolveEcho.mock.calls[0]).toEqual([ 'name', { severity: 'error', message: 'Echo.' } ]);
  });

  it('keeps one snapshot per event', () => {
    interception.take(SET_ERRORS_EVENT, { name: 'First.' }, 'Task_1');
    interception.take(SET_DIAGNOSTICS_EVENT, { name: { severity: 'info', message: 'Second.' } }, 'Task_1');

    expect(messages()).toEqual([ 'First.', 'Second.' ]);

    interception.take(SET_ERRORS_EVENT, { id: 'Third.' }, 'Task_1');

    expect(messages()).toEqual([ 'Second.', 'Third.' ]);

    interception.take(SET_DIAGNOSTICS_EVENT, {}, 'Task_1');

    expect(messages()).toEqual([ 'Third.' ]);
  });

  it('stores one message of several entries once and keeps its entries (issue #84)', () => {
    interception.take(SET_ERRORS_EVENT, { group: 'No answer.', search: 'No answer.', id: 'Not valid.' }, 'Task_1');

    const [ merged, other, ...rest ] = store.getBySource('external');

    expect(rest).toEqual([]);
    expect(merged.panelEntries.map((part) => part.scope.entryId)).toEqual([ 'group', 'search' ]);
    expect(interception.owns(merged)).toBe(true);

    // A message of one entry looks like before.
    expect(other).toEqual({
      key: 'external:propertiesPanel.setErrors:Task_1:id',
      source: 'external',
      severity: 'error',
      scope: { type: 'entry', elementId: 'Task_1', entryId: 'id' },
      message: 'Not valid.',
      panelEvent: SET_ERRORS_EVENT,
      panelOwner: '',
      diagnostic: { severity: 'error', message: 'Not valid.' }
    });

    interception.keepOnly('Task_2');

    expect(messages()).toEqual([]);
  });

  it('merges nothing across two events, two panels and the findings of a producer (issue #84)', () => {
    const TEXT = 'No answer.';

    const other = createInterception(store, { shared: true, translate });

    store.set('external', [
      { key: 'host', severity: 'error', scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' }, message: TEXT }
    ]);

    interception.take(SET_ERRORS_EVENT, { name: TEXT }, 'Task_1');
    interception.take(SET_DIAGNOSTICS_EVENT, { name: TEXT }, 'Task_1');
    other.take(SET_ERRORS_EVENT, { name: TEXT }, 'Task_1');

    expect(messages()).toEqual([ TEXT, TEXT, TEXT, TEXT ]);
  });

  it('drops the snapshots of other elements and keeps the findings of a producer', () => {
    store.set('external', [
      { key: 'host', severity: 'info', scope: { type: 'element', elementId: 'Task_2' }, message: 'Of the host.' }
    ]);

    interception.take(SET_ERRORS_EVENT, { name: 'Foreign.' }, 'Task_1');

    const listener = vi.fn();

    store.subscribe(listener);

    interception.keepOnly('Task_1');

    // Nothing to drop. The store is not touched.
    expect(listener).not.toHaveBeenCalled();
    expect(messages()).toEqual([ 'Of the host.', 'Foreign.' ]);

    interception.keepOnly('Task_2');

    expect(messages()).toEqual([ 'Of the host.' ]);

    interception.take(SET_ERRORS_EVENT, { name: 'Again.' }, 'Task_1');
    interception.withdraw();

    expect(messages()).toEqual([ 'Of the host.' ]);
  });

  it('touches the snapshots of its own panel only in a shared store', () => {
    const first = createInterception(store, { shared: true, translate });
    const second = createInterception(store, { shared: true, translate });

    first.take(SET_ERRORS_EVENT, { name: 'First.' }, 'Task_1');
    second.take(SET_ERRORS_EVENT, { name: 'Second.' }, 'Task_1');

    const [ a, b ] = store.getBySource('external');

    // Same event, same element, same entry. The keys still differ.
    expect(a.key).not.toBe(b.key);
    expect([ first.owns(a), first.owns(b), second.owns(a), second.owns(b) ]).toEqual([ true, false, false, true ]);

    first.keepOnly('Task_2');

    expect(messages()).toEqual([ 'Second.' ]);

    first.withdraw();

    expect(messages()).toEqual([ 'Second.' ]);
  });

  it('owns no finding of a producer', () => {
    expect(interception.owns({ source: 'external', key: 'host' })).toBe(false);
    expect(interception.owns({ source: 'sample', panelEvent: SET_ERRORS_EVENT, diagnostic: {} })).toBe(false);
  });

  it('says that it is storing while it changes the findings', () => {
    const seen = [];

    store.subscribe(() => seen.push(interception.isStoring()));

    interception.take(SET_ERRORS_EVENT, { name: 'Foreign.' }, 'Task_1');
    store.set('sample', [ { key: 'a', severity: 'info', scope: { type: 'diagram' }, message: 'Own.' } ]);
    interception.withdraw();

    expect(seen).toEqual([ true, false, true ]);
    expect(interception.isStoring()).toBe(false);

    // Also after a listener that throws.
    store.subscribe(() => {
      throw new Error('synthetic');
    });

    expect(() => interception.take(SET_ERRORS_EVENT, { name: 'Foreign.' }, 'Task_1')).toThrow('synthetic');
    expect(interception.isStoring()).toBe(false);
  });
});
