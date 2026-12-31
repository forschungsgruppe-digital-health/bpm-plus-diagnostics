// The core service in a bare diagram-js diagram (matrix case a).
//
// No bpmn-js, no dmn-js and no properties panel is loaded here.
import { afterEach, describe, expect, it, vi } from 'vitest';

import Diagram from 'diagram-js';

import BpmPlusDiagnosticsModule, {
  BpmPlusDiagnostics,
  CHANGED_EVENT,
  InvalidFindingError,
  NOTIFY_EVENT,
  SERVICE_NAME,
  createDiagnosticsStore
} from '../../../src/core/index.js';

import { createContainer } from '../../helpers/index.js';

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

function createDiagram(config = {}) {
  const container = createContainer();

  const diagram = new Diagram({
    canvas: { container },
    modules: [ BpmPlusDiagnosticsModule ],
    ...config
  });

  let destroyed = false;

  const destroy = () => {
    if (!destroyed) {
      destroyed = true;
      diagram.destroy();
      container.remove();
    }
  };

  cleanups.push(destroy);

  const eventBus = diagram.get('eventBus');

  const changes = [];
  const notifications = [];

  // A listener that returns a value stops the propagation. These return none.

  eventBus.on(CHANGED_EVENT, (event) => {
    changes.push(event);
  });
  eventBus.on(NOTIFY_EVENT, (event) => {
    notifications.push(event);
  });

  return {
    diagram,
    destroy,
    eventBus,
    diagnostics: diagram.get(SERVICE_NAME),
    changes,
    notifications
  };
}

function finding(key, overrides = {}) {
  return {
    key,
    severity: 'warning',
    scope: { type: 'element', elementId: 'Task_1' },
    message: `Synthetic finding ${key}.`,
    ...overrides
  };
}

function applicationFinding(key, overrides = {}) {
  return finding(key, { scope: { type: 'application' }, ...overrides });
}

const keysOf = (findings) => findings.map((entry) => `${entry.source}:${entry.key}`);

describe('core module', () => {

  it('loads with diagram-js alone', () => {
    const { diagram, diagnostics } = createDiagram();

    expect(diagnostics).toBeInstanceOf(BpmPlusDiagnostics);
    expect(diagram.get('bpmPlusDiagnostics')).toBe(diagnostics);
    expect(diagnostics.getAll()).toEqual([]);
  });

  it('registers exactly one service', () => {
    expect(Object.keys(BpmPlusDiagnosticsModule).sort()).toEqual([ '__init__', 'bpmPlusDiagnostics' ]);
    expect(BpmPlusDiagnosticsModule.__init__).toEqual([ 'bpmPlusDiagnostics' ]);
    expect(BpmPlusDiagnostics.$inject).toEqual([ 'eventBus', 'config' ]);
  });

  it('uses the event names of ADR-0004', () => {
    expect(SERVICE_NAME).toBe('bpmPlusDiagnostics');
    expect(CHANGED_EVENT).toBe('bpmPlusDiagnostics.changed');
    expect(NOTIFY_EVENT).toBe('bpmPlusDiagnostics.notify');
  });

  it('leaves the globals and the document as they are', () => {
    const globalsBefore = Object.getOwnPropertyNames(globalThis).sort();

    const { container } = (() => {
      const created = createDiagram();

      return { container: created.diagram.get('canvas').getContainer() };
    })();

    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(globalsBefore);
    expect(document.querySelectorAll('[class*="bpd-"]:not(.bpd-test-container)')).toHaveLength(0);
    expect(document.head.querySelectorAll('style, link')).toHaveLength(0);
    expect(container.querySelectorAll('[class*="bpd-"]')).toHaveLength(0);
  });
});

describe('set', () => {

  it('replaces the findings of the source only', () => {
    const { diagnostics } = createDiagram();

    diagnostics.set('b', [ finding('b1'), finding('b2') ]);

    const before = diagnostics.getBySource('b');

    diagnostics.set('a', [ finding('a1') ]);
    diagnostics.set('a', [ finding('a2'), finding('a3') ]);
    diagnostics.set('a', []);

    const after = diagnostics.getBySource('b');

    expect(keysOf(after)).toEqual([ 'b:b1', 'b:b2' ]);

    // The very same frozen objects.
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
    expect(diagnostics.getBySource('a')).toEqual([]);
  });

  it('keeps the other source even if both report the same key', () => {
    const { diagnostics } = createDiagram();

    diagnostics.set('b', [ finding('shared', { severity: 'error' }) ]);
    diagnostics.set('a', [ finding('shared', { severity: 'info' }) ]);
    diagnostics.clear('a');

    expect(diagnostics.getBySource('b')).toHaveLength(1);
    expect(diagnostics.getBySource('b')[0].severity).toBe('error');
  });

  it('fills in the source and freezes the findings', () => {
    const { diagnostics } = createDiagram();

    const input = finding('a1');

    diagnostics.set('a', [ input ]);

    const [ stored ] = diagnostics.getAll();

    expect(stored.source).toBe('a');
    expect(Object.isFrozen(stored)).toBe(true);
    expect(input.source).toBeUndefined();
  });

  it('accepts any iterable', () => {
    const { diagnostics } = createDiagram();

    diagnostics.set('a', new Set([ finding('a1'), finding('a2') ]));

    expect(keysOf(diagnostics.getAll())).toEqual([ 'a:a1', 'a:a2' ]);
  });

  it('keeps one finding per key inside a source', () => {
    const { diagnostics } = createDiagram();

    diagnostics.set('a', [ finding('a1', { severity: 'info' }), finding('a1', { severity: 'error' }) ]);

    expect(diagnostics.getBySource('a')).toHaveLength(1);
    expect(diagnostics.getBySource('a')[0].severity).toBe('error');
  });

  it('rejects an invalid finding and changes nothing', () => {
    const { diagnostics, changes } = createDiagram();

    diagnostics.set('a', [ finding('a1') ]);

    expect(() => diagnostics.set('a', [ finding('a2'), finding('a3', { severity: 'warn' }) ]))
      .toThrow(InvalidFindingError);

    expect(() => diagnostics.set('a', [ finding('a2', { source: 'b' }) ])).toThrow(InvalidFindingError);

    expect(keysOf(diagnostics.getAll())).toEqual([ 'a:a1' ]);
    expect(changes).toHaveLength(1);
  });

  it('rejects a missing source and a value that is no list', () => {
    const { diagnostics, changes } = createDiagram();

    expect(() => diagnostics.set('', [])).toThrow(TypeError);
    expect(() => diagnostics.set(undefined, [])).toThrow(TypeError);
    expect(() => diagnostics.set('a', finding('a1'))).toThrow(/must be a list/);
    expect(() => diagnostics.set('a', 'a1')).toThrow(/must be a list/);
    expect(() => diagnostics.clear()).toThrow(TypeError);

    expect(changes).toHaveLength(0);
  });
});

describe('change event', () => {

  it('fires once per effective change with the added and removed findings', () => {
    const { diagnostics, changes } = createDiagram();

    expect(diagnostics.set('a', [ finding('a1'), finding('a2') ])).toBe(true);

    expect(changes).toHaveLength(1);
    expect(changes[0].sources).toEqual([ 'a' ]);
    expect(keysOf(changes[0].added)).toEqual([ 'a:a1', 'a:a2' ]);
    expect(changes[0].removed).toEqual([]);
    expect(keysOf(changes[0].findings)).toEqual([ 'a:a1', 'a:a2' ]);

    diagnostics.set('a', [ finding('a2'), finding('a3') ]);

    expect(changes).toHaveLength(2);
    expect(keysOf(changes[1].added)).toEqual([ 'a:a3' ]);
    expect(keysOf(changes[1].removed)).toEqual([ 'a:a1' ]);
    expect(keysOf(changes[1].findings)).toEqual([ 'a:a2', 'a:a3' ]);
  });

  it('reports a finding that changed under its key as removed and added', () => {
    const { diagnostics, changes } = createDiagram();

    diagnostics.set('a', [ finding('a1'), finding('a2') ]);
    diagnostics.set('a', [ finding('a1', { severity: 'error' }), finding('a2') ]);

    expect(changes).toHaveLength(2);
    expect(changes[1].added.map((entry) => entry.severity)).toEqual([ 'error' ]);
    expect(changes[1].removed.map((entry) => entry.severity)).toEqual([ 'warning' ]);
  });

  it('fires for a changed order without added or removed findings', () => {
    const { diagnostics, changes } = createDiagram();

    diagnostics.set('a', [ finding('a1'), finding('a2') ]);
    diagnostics.set('a', [ finding('a2'), finding('a1') ]);

    expect(changes).toHaveLength(2);
    expect(changes[1].added).toEqual([]);
    expect(changes[1].removed).toEqual([]);
    expect(keysOf(changes[1].findings)).toEqual([ 'a:a2', 'a:a1' ]);
  });

  it('does not fire for an identical list', () => {
    const { diagnostics, changes } = createDiagram();

    const onClick = () => {};

    const list = () => [
      finding('a1', { detail: 'tx.example.org', checkedAt: 1000, action: { label: 'Retry', onClick } }),
      finding('a2', { scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' }, sample: { rule: [ 'x' ] } })
    ];

    diagnostics.set('a', list());

    const stored = diagnostics.getBySource('a');

    // New objects with the same content.
    expect(diagnostics.set('a', list())).toBe(false);
    expect(diagnostics.set('a', stored)).toBe(false);

    expect(changes).toHaveLength(1);
    expect(diagnostics.getBySource('a')[0]).toBe(stored[0]);
  });

  // A producer may attach its own data. A model element refers to its parent.
  it('compares findings whose own data leads back to itself', () => {
    const { diagnostics, changes } = createDiagram();

    const cyclic = (name) => {
      const parent = { name };

      parent.child = { parent };

      return finding('a1', { sample: parent });
    };

    diagnostics.set('a', [ cyclic('x') ]);

    expect(diagnostics.set('a', [ cyclic('x') ])).toBe(false);
    expect(changes).toHaveLength(1);

    expect(diagnostics.set('a', [ cyclic('y') ])).toBe(true);
    expect(changes).toHaveLength(2);
  });

  it('does not fire if nothing is there to remove', () => {
    const { diagnostics, changes } = createDiagram();

    expect(diagnostics.set('a', [])).toBe(false);
    expect(diagnostics.set('a')).toBe(false);
    expect(diagnostics.clear('a')).toBe(false);
    expect(diagnostics.clearAll()).toBe(false);

    expect(changes).toHaveLength(0);
  });

  it('fires for every difference in content', () => {
    const { diagnostics, changes } = createDiagram();

    const base = () => finding('a1', { action: { label: 'Retry', onClick() {} }, sample: { rule: 'x' } });

    diagnostics.set('a', [ finding('a1') ]);

    const variants = [
      finding('a1', { message: 'Another synthetic text.' }),
      finding('a1', { detail: 'HTTP 503' }),
      finding('a1', { checkedAt: 2000 }),
      finding('a1', { scope: { type: 'element', elementId: 'Task_2' } }),
      finding('a1', { scope: { type: 'diagram' } }),

      // A new handler is a new action.
      base(),
      base(),
      finding('a1', { sample: { rule: 'y' } })
    ];

    for (const variant of variants) {
      expect(diagnostics.set('a', [ variant ])).toBe(true);
    }

    expect(changes).toHaveLength(1 + variants.length);
  });

  it('fires once for clear and carries the removed findings', () => {
    const { diagnostics, changes } = createDiagram();

    diagnostics.set('a', [ finding('a1') ]);
    diagnostics.set('b', [ finding('b1') ]);

    expect(diagnostics.clear('a')).toBe(true);

    expect(changes).toHaveLength(3);
    expect(keysOf(changes[2].removed)).toEqual([ 'a:a1' ]);
    expect(keysOf(changes[2].findings)).toEqual([ 'b:b1' ]);
  });

  it('fires once for clearAll', () => {
    const { diagnostics, changes } = createDiagram();

    diagnostics.set('a', [ finding('a1') ]);
    diagnostics.set('b', [ finding('b1') ]);
    diagnostics.clearAll();

    expect(changes).toHaveLength(3);
    expect(changes[2].sources).toEqual([ 'a', 'b' ]);
    expect(keysOf(changes[2].removed)).toEqual([ 'a:a1', 'b:b1' ]);
    expect(changes[2].findings).toEqual([]);
    expect(diagnostics.getSources()).toEqual([]);
  });

  it('shows the new state to a listener', () => {
    const { diagnostics, eventBus } = createDiagram();

    const seen = [];

    eventBus.on(CHANGED_EVENT, () => {
      seen.push(keysOf(diagnostics.getAll()));
    });

    diagnostics.set('a', [ finding('a1') ]);

    expect(seen).toEqual([ [ 'a:a1' ] ]);
  });

  it('allows a listener to report findings', () => {
    const { diagnostics, eventBus, changes } = createDiagram();

    eventBus.on(CHANGED_EVENT, (event) => {
      if (event.sources.includes('a')) {
        diagnostics.set('derived', [ finding('d1') ]);
      }
    });

    diagnostics.set('a', [ finding('a1') ]);

    expect(changes).toHaveLength(2);
    expect(keysOf(diagnostics.getAll())).toEqual([ 'a:a1', 'derived:d1' ]);
  });
});

describe('change inside a listener', () => {

  it('delivers the changes in order to every listener', () => {
    const { diagnostics, eventBus } = createDiagram();

    // This listener is registered first. It reports a derived finding.
    eventBus.on(CHANGED_EVENT, 2000, (event) => {
      if (event.sources.includes('a')) {
        diagnostics.set('derived', [ finding('d1') ]);
      }
    });

    const seen = [];

    eventBus.on([ CHANGED_EVENT, NOTIFY_EVENT ], (event) => {
      seen.push(event.finding ? `notify ${event.finding.key}` : `changed ${keysOf(event.findings).join(' ')}`);
    });

    diagnostics.set('a', [ applicationFinding('a1') ]);

    // The last change event carries the latest state.
    expect(seen).toEqual([
      'changed a:a1',
      'notify a1',
      'changed a:a1 derived:d1'
    ]);
    expect(keysOf(diagnostics.getAll())).toEqual([ 'a:a1', 'derived:d1' ]);
  });

  it('delivers the changes in order to every diagram of a shared store', () => {
    const store = createDiagnosticsStore();

    const first = createDiagram({ bpmPlusDiagnostics: { store } });
    const second = createDiagram({ bpmPlusDiagnostics: { store } });

    first.eventBus.on(CHANGED_EVENT, (event) => {
      if (event.sources.includes('a')) {
        first.diagnostics.set('derived', [ finding('d1') ]);
      }
    });

    first.diagnostics.set('a', [ finding('a1') ]);

    for (const { changes } of [ first, second ]) {
      expect(changes.map((event) => keysOf(event.findings))).toEqual([
        [ 'a:a1' ],
        [ 'a:a1', 'derived:d1' ]
      ]);
    }
  });

  it('keeps delivering after a listener threw', () => {
    const store = createDiagnosticsStore();

    const calls = [];

    const unsubscribe = store.subscribe(() => {
      unsubscribe();

      throw new Error('synthetic listener error');
    });

    store.subscribe((change) => calls.push(change.sources));

    expect(() => store.set('a', [ finding('a1') ])).toThrow('synthetic listener error');

    // The store delivers again. It is not stuck in the failed delivery.
    store.set('b', [ finding('b1') ]);

    expect(calls).toEqual([ [ 'a' ], [ 'b' ] ]);
  });

  it('stores the findings although a listener of the change event threw', () => {
    const { diagnostics, eventBus, changes, notifications } = createDiagram();

    // The event bus logs the synthetic error and throws it again.
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    cleanups.push(() => logged.mockRestore());

    eventBus.on(CHANGED_EVENT, 2000, () => {
      throw new Error('synthetic listener error');
    });

    const findings = [ finding('a1', { scope: { type: 'application' } }) ];

    expect(() => diagnostics.set('a', findings)).toThrow('synthetic listener error');

    expect(keysOf(diagnostics.getAll())).toEqual([ 'a:a1' ]);

    // The listeners behind the failing one did not run.
    expect(changes).toEqual([]);
    expect(notifications).toEqual([]);

    // Reporting the same list again changes nothing.
    expect(diagnostics.set('a', findings)).toBe(false);
  });

  it('skips a listener that was removed during the delivery', () => {
    const store = createDiagnosticsStore();

    const calls = [];

    let unsubscribeSecond = () => {};

    store.subscribe(() => unsubscribeSecond());

    unsubscribeSecond = store.subscribe(() => calls.push('second'));

    store.set('a', [ finding('a1') ]);

    expect(calls).toEqual([]);
  });
});

describe('notify event', () => {

  it('fires once per new application finding key', () => {
    const { diagnostics, notifications } = createDiagram();

    diagnostics.set('a', [ applicationFinding('network:tx.example.org'), finding('a1') ]);

    expect(notifications).toHaveLength(1);
    expect(notifications[0].finding.key).toBe('network:tx.example.org');
    expect(notifications[0].finding.source).toBe('a');

    // The same list again.
    diagnostics.set('a', [ applicationFinding('network:tx.example.org'), finding('a1') ]);

    // The same key with other content.
    diagnostics.set('a', [ applicationFinding('network:tx.example.org', { severity: 'error' }) ]);

    // The same key from another source.
    diagnostics.set('b', [ applicationFinding('network:tx.example.org') ]);

    expect(notifications).toHaveLength(1);

    diagnostics.set('a', [
      applicationFinding('network:tx.example.org', { severity: 'error' }),
      applicationFinding('timeout:tx.example.org')
    ]);

    expect(notifications).toHaveLength(2);
    expect(notifications[1].finding.key).toBe('timeout:tx.example.org');
  });

  it('does not fire for other scopes', () => {
    const { diagnostics, notifications } = createDiagram();

    diagnostics.set('a', [
      finding('a1'),
      finding('a2', { scope: { type: 'diagram' } }),
      finding('a3', { scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' } })
    ]);

    expect(notifications).toHaveLength(0);
  });

  it('does not fire while another source still holds the key', () => {
    const { diagnostics, notifications } = createDiagram();

    diagnostics.set('a', [ applicationFinding('k') ]);
    diagnostics.set('b', [ applicationFinding('k') ]);
    diagnostics.clear('a');
    diagnostics.set('a', [ applicationFinding('k') ]);

    expect(notifications).toHaveLength(1);
  });

  it('fires again after the key was gone', () => {
    const { diagnostics, notifications } = createDiagram();

    diagnostics.set('a', [ applicationFinding('k') ]);
    diagnostics.clear('a');
    diagnostics.set('a', [ applicationFinding('k') ]);

    expect(notifications).toHaveLength(2);
  });

  it('fires for a key that changes its scope to application', () => {
    const { diagnostics, notifications } = createDiagram();

    diagnostics.set('a', [ finding('k') ]);
    diagnostics.set('a', [ applicationFinding('k') ]);

    expect(notifications).toHaveLength(1);
  });

  it('fires after the change event', () => {
    const { diagnostics, eventBus } = createDiagram();

    const order = [];

    eventBus.on([ CHANGED_EVENT, NOTIFY_EVENT ], (event) => {
      order.push(event.type);
    });

    diagnostics.set('a', [ applicationFinding('k1'), applicationFinding('k2') ]);

    expect(order).toEqual([ CHANGED_EVENT, NOTIFY_EVENT, NOTIFY_EVENT ]);
  });
});

describe('getAll', () => {

  it('de-duplicates across sources', () => {
    const { diagnostics } = createDiagram();

    diagnostics.set('a', [ finding('shared', { severity: 'info' }), finding('a1') ]);
    diagnostics.set('b', [ finding('shared', { severity: 'error' }), finding('b1') ]);

    const all = diagnostics.getAll();

    expect(keysOf(all)).toEqual([ 'b:shared', 'a:a1', 'b:b1' ]);
    expect(all[0].severity).toBe('error');
    expect(new Set(all.map((entry) => entry.key)).size).toBe(all.length);

    // The sources keep their own findings.
    expect(keysOf(diagnostics.getBySource('a'))).toEqual([ 'a:shared', 'a:a1' ]);
  });

  it('returns the same order for every reporting order', () => {
    const first = createDiagram().diagnostics;
    const second = createDiagram().diagnostics;

    const lists = {
      zeta: [ finding('z2'), finding('z1'), finding('shared') ],
      alpha: [ finding('a2'), finding('shared'), finding('a1') ],
      Beta: [ finding('B1') ]
    };

    for (const source of [ 'zeta', 'alpha', 'Beta' ]) {
      first.set(source, lists[source]);
    }

    for (const source of [ 'Beta', 'alpha', 'zeta' ]) {
      second.set(source, lists[source]);
    }

    // A source that leaves and comes back keeps its place.
    second.clear('alpha');
    second.set('alpha', lists.alpha);

    const expected = [ 'Beta:B1', 'alpha:a2', 'alpha:shared', 'alpha:a1', 'zeta:z2', 'zeta:z1' ];

    expect(keysOf(first.getAll())).toEqual(expected);
    expect(keysOf(second.getAll())).toEqual(expected);
    expect(keysOf(first.getAll())).toEqual(keysOf(first.getAll()));
    expect(first.getSources()).toEqual([ 'Beta', 'alpha', 'zeta' ]);
  });

  it('returns a new list on every call', () => {
    const { diagnostics } = createDiagram();

    diagnostics.set('a', [ finding('a1') ]);

    const all = diagnostics.getAll();

    all.length = 0;
    diagnostics.getBySource('a').length = 0;

    expect(diagnostics.getAll()).toHaveLength(1);
    expect(diagnostics.getBySource('a')).toHaveLength(1);
  });
});

describe('queries', () => {

  it('getByElement returns element and entry findings of the element', () => {
    const { diagnostics } = createDiagram();

    diagnostics.set('a', [
      finding('a1'),
      finding('a2', { scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' } }),
      finding('a3', { scope: { type: 'element', elementId: 'Task_2' } }),
      finding('a4', { scope: { type: 'diagram' } }),
      applicationFinding('a5')
    ]);

    diagnostics.set('b', [ finding('a1', { severity: 'error' }) ]);

    expect(keysOf(diagnostics.getByElement('Task_1'))).toEqual([ 'b:a1', 'a:a2' ]);
    expect(keysOf(diagnostics.getByElement('Task_2'))).toEqual([ 'a:a3' ]);
    expect(diagnostics.getByElement('Task_3')).toEqual([]);
    expect(diagnostics.getByElement(undefined)).toEqual([]);
  });

  it('getBySource returns an empty list for an unknown source', () => {
    const { diagnostics } = createDiagram();

    expect(diagnostics.getBySource('unknown')).toEqual([]);
  });

  it('getCounts counts the de-duplicated findings per severity', () => {
    const { diagnostics } = createDiagram();

    expect(diagnostics.getCounts()).toEqual({ error: 0, warning: 0, info: 0 });

    diagnostics.set('a', [ finding('k1', { severity: 'error' }), finding('k2'), finding('k3', { severity: 'info' }) ]);
    diagnostics.set('b', [ finding('k2', { severity: 'error' }), finding('k4') ]);

    expect(diagnostics.getCounts()).toEqual({ error: 2, warning: 1, info: 1 });
  });
});

describe('diagram.destroy', () => {

  it('clears the findings without an event', () => {
    const { diagnostics, destroy, changes } = createDiagram();

    diagnostics.set('a', [ finding('a1') ]);
    diagnostics.set('b', [ applicationFinding('b1') ]);

    destroy();

    expect(diagnostics.getAll()).toEqual([]);
    expect(diagnostics.getSources()).toEqual([]);
    expect(changes).toHaveLength(2);
  });

  it('clears the findings on viewer.destroy', () => {
    const { diagnostics, eventBus, changes } = createDiagram();

    diagnostics.set('a', [ finding('a1') ]);

    // The literal expression and the boxed expression view of dmn-js fire this event.
    eventBus.fire('viewer.destroy');

    expect(diagnostics.getAll()).toEqual([]);
    expect(changes).toHaveLength(1);
  });

  it('detaches from a shared store on viewer.destroy', () => {
    const store = createDiagnosticsStore();

    const { eventBus, changes } = createDiagram({ bpmPlusDiagnostics: { store } });

    eventBus.fire('viewer.destroy');

    store.set('a', [ finding('a1') ]);

    expect(changes).toHaveLength(0);
    expect(store.getAll()).toHaveLength(1);
  });

  it('changes nothing after the diagram was destroyed', () => {
    const { diagnostics, destroy, changes } = createDiagram();

    expect(diagnostics.isDestroyed()).toBe(false);

    destroy();

    expect(diagnostics.isDestroyed()).toBe(true);
    expect(diagnostics.set('a', [ finding('a1') ])).toBe(false);
    expect(diagnostics.clear('a')).toBe(false);
    expect(diagnostics.clearAll()).toBe(false);
    expect(diagnostics.getAll()).toEqual([]);
    expect(changes).toHaveLength(0);
  });

  it('leaves a shared store alone after the diagram was destroyed', () => {
    const store = createDiagnosticsStore();

    const first = createDiagram({ bpmPlusDiagnostics: { store } });
    const second = createDiagram({ bpmPlusDiagnostics: { store } });

    first.diagnostics.set('a', [ finding('a1') ]);

    first.destroy();

    // A late producer of the destroyed diagram. The store outlives the diagram.
    expect(first.diagnostics.set('late', [ finding('late1') ])).toBe(false);
    expect(first.diagnostics.clear('a')).toBe(false);
    expect(first.diagnostics.clearAll()).toBe(false);

    expect(keysOf(store.getAll())).toEqual([ 'a:a1' ]);
    expect(second.changes).toHaveLength(1);

    // Reading still works. The other diagram still writes.
    expect(keysOf(first.diagnostics.getAll())).toEqual([ 'a:a1' ]);
    expect(second.diagnostics.set('b', [ finding('b1') ])).toBe(true);
  });

  for (const event of [ 'diagram.destroy', 'viewer.destroy' ]) {

    it(`accepts the clean-up of a producer in its own listener for ${event}`, () => {
      const store = createDiagnosticsStore();

      const first = createDiagram({ bpmPlusDiagnostics: { store } });
      const second = createDiagram({ bpmPlusDiagnostics: { store } });

      first.diagnostics.set('producer', [ finding('p1') ]);
      second.diagnostics.set('other', [ finding('o1') ]);

      second.changes.length = 0;

      const seen = [];

      // The service was created first. Its own listener is registered already.
      first.eventBus.on(event, () => {
        seen.push(first.diagnostics.isDestroyed(), first.diagnostics.clear('producer'));
      });

      first.eventBus.fire(event);

      expect(seen).toEqual([ false, true ]);
      expect(store.getSources()).toEqual([ 'other' ]);
      expect(second.changes).toHaveLength(1);

      // After the event the service is closed.
      expect(first.diagnostics.isDestroyed()).toBe(true);
      expect(first.diagnostics.set('producer', [ finding('p2') ])).toBe(false);
      expect(store.getSources()).toEqual([ 'other' ]);
    });
  }

  // A listener of diagram-js that returns a value or throws ends the event. The
  // listeners with a lower priority do not run.
  const ENDS_THE_EVENT = [
    [ 'returns a value', (diagnostics) => () => diagnostics.clear('producer') ],
    [ 'throws', (diagnostics) => () => {
      diagnostics.clear('producer');

      throw new Error('synthetic');
    } ]
  ];

  for (const event of [ 'diagram.destroy', 'viewer.destroy' ]) {

    it.each(ENDS_THE_EVENT)(`closes after ${event} if a listener %s`, async (label, createListener) => {
      const store = createDiagnosticsStore();

      const { diagnostics, eventBus } = createDiagram({ bpmPlusDiagnostics: { store } });

      diagnostics.set('producer', [ finding('p1') ]);
      store.set('other', [ finding('o1') ]);

      // The event bus logs the synthetic error and throws it again.
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});

      cleanups.push(() => log.mockRestore());

      const behind = vi.fn();

      const listener = createListener(diagnostics);

      eventBus.on(event, listener);
      eventBus.on(event, behind);

      const late = new Promise((resolve) => setTimeout(resolve)).then(() => (
        diagnostics.set('producer', [ finding('late') ])
      ));

      try {
        eventBus.fire(event);
      } catch (error) {
        expect(error.message).toBe('synthetic');
      }

      // The clean-up of the test destroys the diagram once more.
      eventBus.off(event, listener);

      expect(behind).not.toHaveBeenCalled();
      expect(store.getSources()).toEqual([ 'other' ]);

      expect(await late).toBe(false);
      expect(diagnostics.isDestroyed()).toBe(true);
      expect(store.getSources()).toEqual([ 'other' ]);
    });
  }

  it('closes once and leaves its own store alone afterwards', async () => {
    const { diagnostics, eventBus } = createDiagram();

    diagnostics.set('a', [ finding('a1') ]);

    eventBus.fire('diagram.destroy');

    expect(diagnostics.getAll()).toEqual([]);

    // The host may keep the store. The service has let go of it.
    diagnostics.getStore().set('host', [ finding('h1') ]);

    await Promise.resolve();
    await Promise.resolve();

    expect(diagnostics.getStore().getAll()).toHaveLength(1);
  });

  it('stops writing on viewer.destroy too', () => {
    const store = createDiagnosticsStore();

    const { diagnostics, eventBus } = createDiagram({ bpmPlusDiagnostics: { store } });

    eventBus.fire('viewer.destroy');

    expect(diagnostics.set('a', [ finding('a1') ])).toBe(false);
    expect(store.getAll()).toEqual([]);
  });

  it('keeps the findings on diagram.clear', () => {
    const { diagnostics, diagram } = createDiagram();

    diagnostics.set('a', [ finding('a1') ]);

    diagram.clear();

    expect(diagnostics.getAll()).toHaveLength(1);
  });
});

describe('shared store', () => {

  it('shares the findings between diagrams', () => {
    const store = createDiagnosticsStore();

    const first = createDiagram({ bpmPlusDiagnostics: { store } });
    const second = createDiagram({ bpmPlusDiagnostics: { store } });

    first.diagnostics.set('a', [ finding('a1'), applicationFinding('a2') ]);

    expect(first.diagnostics.getStore()).toBe(store);
    expect(keysOf(second.diagnostics.getAll())).toEqual([ 'a:a1', 'a:a2' ]);

    // Each diagram announces the change on its own event bus, once.
    expect(first.changes).toHaveLength(1);
    expect(second.changes).toHaveLength(1);
    expect(first.notifications).toHaveLength(1);
    expect(second.notifications).toHaveLength(1);
  });

  it('survives the destruction of one diagram', () => {
    const store = createDiagnosticsStore();

    const first = createDiagram({ bpmPlusDiagnostics: { store } });
    const second = createDiagram({ bpmPlusDiagnostics: { store } });

    first.diagnostics.set('a', [ finding('a1') ]);
    first.destroy();

    expect(keysOf(second.diagnostics.getAll())).toEqual([ 'a:a1' ]);

    second.diagnostics.set('b', [ finding('b1') ]);

    // The destroyed diagram no longer listens.
    expect(first.changes).toHaveLength(1);
    expect(second.changes).toHaveLength(2);
  });

  it('keeps separate diagrams apart without a shared store', () => {
    const first = createDiagram();
    const second = createDiagram();

    first.diagnostics.set('a', [ finding('a1') ]);

    expect(second.diagnostics.getAll()).toEqual([]);
    expect(second.changes).toHaveLength(0);
    expect(first.diagnostics.getStore()).not.toBe(second.diagnostics.getStore());
  });

  it('calls every listener even if one throws', () => {
    const store = createDiagnosticsStore();

    const calls = [];

    store.subscribe(() => {
      throw new Error('synthetic listener error');
    });

    const unsubscribe = store.subscribe((change) => calls.push(change));

    expect(() => store.set('a', [ finding('a1') ])).toThrow('synthetic listener error');
    expect(calls).toHaveLength(1);
    expect(store.getAll()).toHaveLength(1);

    unsubscribe();
    unsubscribe();

    expect(() => store.clear('a')).toThrow('synthetic listener error');
    expect(calls).toHaveLength(1);
  });

  it('rejects a listener that is no function at once, not at the next change', () => {
    const store = createDiagnosticsStore();

    expect(() => store.subscribe(undefined)).toThrow(/listener must be a function/);
    expect(() => store.subscribe({ handleEvent() {} })).toThrow(TypeError);
    expect(store.set('a', [ finding('a1') ])).toBe(true);
  });

  it('rejects a store that is none', () => {
    expect(() => createDiagram({ bpmPlusDiagnostics: { store: {} } })).toThrow(/must be a findings store/);
  });
});
