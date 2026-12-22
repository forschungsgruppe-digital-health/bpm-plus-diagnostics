// The option `precedence` of the panel adapter (issue #45). It decides what
// an entry shows that a foreign sender and this library both claim.
//
// The tests run every named strategy, the function form and the default, in
// both adapter modes and on both panel channels. See `support.js` for the
// stand-in panel. test/browser/panel-precedence.test.js runs the real panel.
import { describe, expect, it, vi } from 'vitest';

import { PANEL_EVENT_MARKER } from '../../../src/core/index.js';

import { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';

import { createDiagram, entryFinding } from './support.js';

const OWN = 'Own message.';
const FOREIGN = 'Foreign message.';

const STRATEGIES = [ 'foreign-first', 'own-first', 'most-severe', 'merge' ];

/**
 * A diagram whose entry `name` of Task_1 is claimed by both sides.
 *
 * @param {Object} options
 * @param {unknown} [options.precedence]
 * @param {string} options.own   the severity of the own finding
 * @param {string} options.foreign   the severity of the foreign message
 * @param {'diagnostics' | 'errors'} [options.panelKind]
 * @param {string} [options.channel]
 */
function createConflict({ precedence, own, foreign, panelKind, channel }) {
  const result = createDiagram({
    panel: { ...(precedence === undefined ? {} : { precedence }), ...(channel ? { channel } : {}) },
    panelKind
  });

  result.select('Task_1');

  result.diagnostics.set('sample', [ entryFinding('name', { severity: own, message: OWN }) ]);

  if (foreign === 'error') {
    result.eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN } });
  } else {
    result.eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { name: { severity: foreign, message: FOREIGN } } });
  }

  return result;
}

describe('panel adapter, option precedence', () => {

  it('adopts foreign results by default', () => {
    const { adapter } = createDiagram();

    expect(adapter.getPrecedence()).toBe('foreign-first');
  });

  it.each(STRATEGIES)('accepts the strategy %s', (precedence) => {
    const { adapter } = createDiagram({ panel: { precedence } });

    expect(adapter.getPrecedence()).toBe(precedence);
  });

  it('accepts a function and takes null for the default', () => {
    const rule = () => 'merge';

    expect(createDiagram({ panel: { precedence: rule } }).adapter.getPrecedence()).toBe(rule);
    expect(createDiagram({ panel: { precedence: null } }).adapter.getPrecedence()).toBe('foreign-first');
  });

  it.each([ 'severity', 7, {} ])('rejects the value %j', (precedence) => {
    expect(() => createDiagram({ panel: { precedence } }))
      .toThrow(/"config\.bpmPlusDiagnostics\.propertiesPanel\.precedence" must be a function or one of/);
  });
});

describe('precedence in the mode owner', () => {

  describe.each([ undefined, 'foreign-first' ])('foreign-first (option: %s)', (precedence) => {

    it('keeps the foreign message at its entry, also below an own error', () => {
      const { diagnostics, panelState } = createConflict({ precedence, own: 'error', foreign: 'warning' });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'warning', message: FOREIGN } });

      // Nothing is lost. Both are findings for the canvas and the list.
      expect(diagnostics.getByElement('Task_1').map((finding) => finding.source)).toEqual([ 'external', 'sample' ]);
    });

    it('shows the own finding again when the sender withdraws its message', () => {
      const { eventBus, panelState } = createConflict({ precedence, own: 'error', foreign: 'error' });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: FOREIGN } });

      eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: OWN } });
    });

    it('decides the legacy error map among the errors', () => {
      const { events, panelState } = createConflict({ precedence, own: 'error', foreign: 'warning', panelKind: 'errors' });

      // The legacy event cannot carry the foreign warning. The own error
      // must not vanish with it on a panel that renders errors only.
      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: OWN } });

      expect(events.at(-2)).toMatchObject({ type: SET_ERRORS_EVENT, errors: { name: OWN } });
      expect(events.at(-1)).toMatchObject({
        type: SET_DIAGNOSTICS_EVENT,
        diagnostics: { name: { severity: 'warning', message: FOREIGN } }
      });
    });

    it('keeps a foreign error on the legacy channel', () => {
      const { panelState } = createConflict({ precedence, own: 'error', foreign: 'error', panelKind: 'errors' });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: FOREIGN } });
    });
  });

  describe('own-first', () => {

    it('shows the own finding, also below a foreign error', () => {
      const { diagnostics, panelState } = createConflict({ precedence: 'own-first', own: 'warning', foreign: 'error' });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'warning', message: OWN } });

      // The foreign message stays a finding of the source `external`.
      expect(diagnostics.getBySource('external')).toMatchObject([ { severity: 'error', message: FOREIGN } ]);
    });

    it('shows the foreign message when the own finding goes away', () => {
      const { diagnostics, panelState } = createConflict({ precedence: 'own-first', own: 'error', foreign: 'error' });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: OWN } });

      diagnostics.clear('sample');

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: FOREIGN } });
    });

    it('decides the legacy error map among the errors', () => {
      const { panelState } = createConflict({
        precedence: 'own-first',
        own: 'warning',
        foreign: 'error',
        panelKind: 'errors'
      });

      // The own warning cannot show on that panel. The foreign error can.
      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: FOREIGN } });
    });

    it('lets a foreign message cover a mirrored hint', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram({
        panel: { precedence: 'own-first', mirror: { source: 'network', entryIds: 'name' } }
      });

      select('Task_1');

      diagnostics.set('network', [
        { key: 'network:down', severity: 'error', scope: { type: 'application' }, message: 'No server.' }
      ]);

      expect(panelState.diagnostics).toEqual({ name: { severity: 'info', message: 'No server.' } });

      // The hint is no finding of the entry. It is the weakest candidate.
      eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { name: { severity: 'info', message: FOREIGN } } });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'info', message: FOREIGN } });
    });
  });

  describe('most-severe', () => {

    it('shows the more severe one', () => {
      const { panelState } = createConflict({ precedence: 'most-severe', own: 'error', foreign: 'warning' });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: OWN } });
    });

    it('gives a tie to the foreign message', () => {
      const { panelState } = createConflict({ precedence: 'most-severe', own: 'warning', foreign: 'warning' });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'warning', message: FOREIGN } });
    });

    it.each([ 'diagnostics', 'errors' ])('shows the same error on a panel that understands %s', (panelKind) => {
      const { panelState } = createConflict({ precedence: 'most-severe', own: 'error', foreign: 'error', panelKind });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: FOREIGN } });
    });
  });

  describe('merge', () => {

    it.each([ 'diagnostics', 'errors' ])('shows both errors as one message on a panel that understands %s', (panelKind) => {
      const { diagnostics, panelState } = createConflict({ precedence: 'merge', own: 'error', foreign: 'error', panelKind });

      expect(panelState.diagnostics).toEqual({
        name: { severity: 'error', message: `${FOREIGN} · ${OWN}` }
      });

      // The merged message is no finding. The store holds the two parts.
      expect(diagnostics.getByElement('Task_1').map((finding) => finding.message)).toEqual([ FOREIGN, OWN ]);
    });

    it('takes the higher severity and joins only the errors for the legacy event', () => {
      const { events, panelState } = createConflict({ precedence: 'merge', own: 'error', foreign: 'warning' });

      expect(panelState.diagnostics).toEqual({
        name: { severity: 'error', message: `${FOREIGN} · ${OWN}` }
      });

      expect(events.at(-2)).toMatchObject({ type: SET_ERRORS_EVENT, errors: { name: OWN } });
    });

    it('passes the template through translate', () => {
      const translate = vi.fn((template, replacements) => {
        return template === '{first} · {second}' ? `${replacements.first} und ${replacements.second}` : template;
      });

      const { diagnostics, eventBus, panelState, select } = createDiagram({ panel: { precedence: 'merge' }, translate });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name', { message: OWN }) ]);
      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN } });

      expect(panelState.diagnostics.name.message).toBe(`${FOREIGN} und ${OWN}`);
    });

    it('carries the action of the foreign message first, else the own one', () => {
      const foreignAction = { label: 'Foreign fix', onClick() {}, ariaLabel: 'Fix it' };
      const ownAction = { label: 'Own fix', onClick() {} };

      const { diagnostics, eventBus, panelState, select } = createDiagram({ panel: { precedence: 'merge' } });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name', { message: OWN, action: ownAction }) ]);

      eventBus.fire(SET_DIAGNOSTICS_EVENT, {
        diagnostics: { name: { severity: 'warning', message: FOREIGN, action: foreignAction } }
      });

      expect(panelState.diagnostics.name).toEqual({
        severity: 'error',
        message: `${FOREIGN} · ${OWN}`,
        action: foreignAction
      });

      eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { name: { severity: 'warning', message: FOREIGN } } });

      expect(panelState.diagnostics.name.action).toEqual(ownAction);
    });

    it('shows one message if both sides say the same', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram({ panel: { precedence: 'merge' } });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name', { message: 'Same.' }) ]);
      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: 'Same.' } });

      // The identical foreign text counts as an echo of the own message.
      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: 'Same.' } });
    });

    it('leaves entries alone that only one side claims', () => {
      const { diagnostics, eventBus, panelState, select } = createDiagram({ panel: { precedence: 'merge' } });

      select('Task_1');
      diagnostics.set('sample', [ entryFinding('name', { message: OWN }) ]);
      eventBus.fire(SET_ERRORS_EVENT, { errors: { id: FOREIGN } });

      expect(panelState.diagnostics).toEqual({
        id: { severity: 'error', message: FOREIGN },
        name: { severity: 'error', message: OWN }
      });
    });
  });

  describe('a rule function', () => {

    it('decides per entry and sees the element', () => {
      const rule = vi.fn(({ entryId }) => (entryId === 'name' ? 'own-first' : undefined));

      const { diagnostics, eventBus, panelState, select, shapes } = createDiagram({ panel: { precedence: rule } });

      select('Task_1');

      diagnostics.set('sample', [
        entryFinding('name', { message: OWN }),
        entryFinding('id', { message: 'Own at id.' }),
        entryFinding('documentation', { message: 'Own alone.' })
      ]);

      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN, id: 'Foreign at id.' } });

      expect(panelState.diagnostics).toEqual({
        name: { severity: 'error', message: OWN },

        // No answer for this entry. The default decides.
        id: { severity: 'error', message: 'Foreign at id.' },
        documentation: { severity: 'error', message: 'Own alone.' }
      });

      // The rule runs for conflicts only.
      expect(rule.mock.calls.map(([ context ]) => context.entryId)).not.toContain('documentation');
      expect(rule.mock.calls.every(([ context ]) => context.element === shapes.Task_1)).toBe(true);
      expect(rule.mock.calls[0][0].foreign).toMatchObject([ { source: 'external', message: FOREIGN } ]);
      expect(rule.mock.calls[0][0].own).toMatchObject([ { source: 'sample', message: OWN } ]);
    });

    it('can pick a finding or a list of findings', () => {
      let answer = ({ own }) => own[0];

      const { adapter, panelState } = createConflict({
        precedence: (context) => answer(context),
        own: 'warning',
        foreign: 'error'
      });

      expect(panelState.diagnostics).toEqual({ name: { severity: 'warning', message: OWN } });

      answer = ({ foreign, own }) => [ own[0], foreign[0] ];

      adapter.refresh();

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: `${OWN} · ${FOREIGN}` } });
    });

    it('does not catch an error of the rule, and loses no foreign message', () => {
      let broken = false;

      const { adapter, diagnostics, eventBus, panelState, select } = createDiagram({
        panel: {
          precedence() {
            if (broken) {
              throw new Error('Synthetic error of the host rule.');
            }
          }
        }
      });

      select('Task_1');

      diagnostics.set('sample', [ entryFinding('name', { message: OWN }) ]);

      broken = true;

      // diagram-js logs an error of a listener before it throws it again.
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});

      try {
        expect(() => eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN } }))
          .toThrow('Synthetic error of the host rule.');
      } finally {
        log.mockRestore();
      }

      // The panel map was not sent. The foreign message is a finding already.
      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: OWN } });
      expect(diagnostics.getBySource('external')).toMatchObject([ { message: FOREIGN } ]);

      broken = false;

      adapter.refresh();

      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: FOREIGN } });
    });
  });

  describe('echoes of a merged message', () => {

    it('keeps one foreign message when its sender repeats it', () => {
      const { diagnostics, eventBus, events, panelState } = createConflict({
        precedence: 'merge',
        own: 'error',
        foreign: 'error'
      });

      events.length = 0;

      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN } });

      expect(events).toEqual([]);
      expect(diagnostics.getBySource('external')).toHaveLength(1);
      expect(panelState.diagnostics.name.message).toBe(`${FOREIGN} · ${OWN}`);
    });

    it('gives a sender its own part back when it echoes the merged message', () => {
      const { diagnostics, eventBus, panelErrors, panelState } = createConflict({
        precedence: 'merge',
        own: 'error',
        foreign: 'error'
      });

      // A second entry of the same sender reads the panel and sends the map
      // back with its own error on top.
      eventBus.fire(SET_ERRORS_EVENT, { errors: { ...panelErrors(), id: 'Another foreign message.' } });

      expect(diagnostics.getBySource('external').map((finding) => [ finding.scope.entryId, finding.message ])).toEqual([
        [ 'name', FOREIGN ],
        [ 'id', 'Another foreign message.' ]
      ]);

      // The merged message did not grow.
      expect(panelState.diagnostics).toEqual({
        name: { severity: 'error', message: `${FOREIGN} · ${OWN}` },
        id: { severity: 'error', message: 'Another foreign message.' }
      });
    });

    it('drops a merged message that comes back on the other event', () => {
      const { diagnostics, eventBus, panelErrors, panelState } = createConflict({
        precedence: 'merge',
        own: 'error',
        foreign: 'warning'
      });

      // The merged message is an error, so a reader of the error map sees it.
      expect(panelErrors()).toEqual({ name: `${FOREIGN} · ${OWN}` });

      eventBus.fire(SET_ERRORS_EVENT, { errors: { ...panelErrors() } });

      expect(diagnostics.getBySource('external')).toMatchObject([
        { panelEvent: SET_DIAGNOSTICS_EVENT, severity: 'warning', message: FOREIGN }
      ]);
      expect(panelState.diagnostics.name.message).toBe(`${FOREIGN} · ${OWN}`);
    });

    it('removes the foreign part when its sender leaves it out', () => {
      const { diagnostics, eventBus, panelState } = createConflict({ precedence: 'merge', own: 'error', foreign: 'error' });

      eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

      expect(diagnostics.getBySource('external')).toEqual([]);
      expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: OWN } });
    });

    it.each(
      STRATEGIES.flatMap((precedence) => [ 'auto', 'diagnostics', 'errors' ].map((channel) => [ precedence, channel ]))
    )('ends after one round with a sender that echoes every event (%s, %s)', (precedence, channel) => {
      const { diagnostics, eventBus, events, select } = createDiagram({ panel: { precedence, channel } });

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

      diagnostics.set('sample', [ entryFinding('name', { message: OWN }) ]);

      echoes = 0;

      // A foreign message at the entry of the own finding.
      eventBus.fire(SET_ERRORS_EVENT, { errors: { name: FOREIGN } });

      const perSend = channel === 'auto' ? 2 : 1;

      expect(echoes).toBeLessThanOrEqual(2 * perSend);
      expect(events.filter((event) => event.own).length).toBeLessThanOrEqual(2 * perSend);

      // The exchange is over. One foreign message remains.
      expect(diagnostics.getBySource('external')).toMatchObject([ { message: FOREIGN } ]);

      events.length = 0;
      echoes = 0;

      diagnostics.set('sample', [ entryFinding('name', { message: OWN }) ]);

      expect(events).toEqual([]);
      expect(echoes).toBe(0);
    });
  });
});

describe('precedence in the mode consumer', () => {

  const foreign = {
    name: { severity: 'warning', message: FOREIGN },
    id: { severity: 'error', message: 'Foreign alone.' }
  };

  function createConsumer(precedence) {
    const result = createDiagram({
      panel: { mode: 'consumer', ...(precedence === undefined ? {} : { precedence }) }
    });

    result.select('Task_1');

    result.diagnostics.set('sample', [
      entryFinding('name', { message: OWN }),
      entryFinding('documentation', { severity: 'info', message: 'Own alone.' })
    ]);

    return result;
  }

  const alone = {
    id: { severity: 'error', message: 'Foreign alone.' },
    documentation: { severity: 'info', message: 'Own alone.' }
  };

  it.each([
    [ undefined, { severity: 'warning', message: FOREIGN } ],
    [ 'foreign-first', { severity: 'warning', message: FOREIGN } ],
    [ 'own-first', { severity: 'error', message: OWN } ],
    [ 'most-severe', { severity: 'error', message: OWN } ],
    [ 'merge', { severity: 'error', message: `${FOREIGN} · ${OWN}` } ],
    [ () => 'own-first', { severity: 'error', message: OWN } ]
  ])('mergeDiagnostics applies the precedence %s to the map of the owner', (precedence, name) => {
    const { adapter, diagnostics, events } = createConsumer(precedence);

    expect(adapter.mergeDiagnostics(foreign)).toEqual({ ...alone, name });

    // The call stores nothing and sends nothing.
    expect(diagnostics.getBySource('external')).toEqual([]);
    expect(events).toEqual([]);
  });

  it.each([
    [ undefined, FOREIGN ],
    [ 'foreign-first', FOREIGN ],
    [ 'own-first', OWN ],
    [ 'most-severe', FOREIGN ],
    [ 'merge', `${FOREIGN} · ${OWN}` ],
    [ () => 'own-first', OWN ]
  ])('mergeErrors applies the precedence %s to the error map of the owner', (precedence, name) => {
    const { adapter, diagnostics, events } = createConsumer(precedence);

    // The info finding at `documentation` is no error. It stays out.
    expect(adapter.mergeErrors({ name: FOREIGN, id: 'Foreign alone.' })).toEqual({ id: 'Foreign alone.', name });

    expect(diagnostics.getBySource('external')).toEqual([]);
    expect(events).toEqual([]);
  });

  it('reads a foreign map the way the panel reads it', () => {
    const { adapter } = createConsumer('foreign-first');

    expect(adapter.mergeDiagnostics({
      name: [ { severity: 'info', message: 'Weak.' }, { severity: 'warning', message: 'Strong.' } ],
      id: 'A text is an error.',
      documentation: null
    })).toEqual({
      name: { severity: 'warning', message: 'Strong.' },
      id: { severity: 'error', message: 'A text is an error.' },
      documentation: { severity: 'info', message: 'Own alone.' }
    });

    expect(adapter.mergeDiagnostics(null)).toEqual(adapter.getDiagnostics());
    expect(adapter.mergeErrors(undefined)).toEqual({ name: OWN });
  });

  it('takes an element and returns the foreign map alone without one', () => {
    const { adapter, select, shapes } = createConsumer('own-first');

    expect(adapter.mergeDiagnostics(foreign, shapes.Task_2)).toEqual(foreign);
    expect(adapter.mergeDiagnostics(foreign, shapes.Task_1).name).toEqual({ severity: 'error', message: OWN });

    // Several selected elements: the panel shows no entry of this library.
    select(null);

    expect(adapter.mergeDiagnostics(foreign, null)).toEqual(foreign);
    expect(adapter.mergeErrors({ name: FOREIGN }, null)).toEqual({ name: FOREIGN });
  });

  it('works in the mode owner too, without touching the panel', () => {
    const { adapter, diagnostics, events, select } = createDiagram({ panel: { precedence: 'merge' } });

    select('Task_1');
    diagnostics.set('sample', [ entryFinding('name', { message: OWN }) ]);

    events.length = 0;

    expect(adapter.mergeDiagnostics({ name: { severity: 'info', message: FOREIGN } })).toEqual({
      name: { severity: 'error', message: `${FOREIGN} · ${OWN}` }
    });
    expect(events).toEqual([]);
    expect(diagnostics.getBySource('external')).toEqual([]);
  });

  it('marks nothing as its own event', () => {
    const { adapter } = createConsumer('merge');

    expect(adapter.mergeDiagnostics(foreign)[PANEL_EVENT_MARKER]).toBeUndefined();
  });
});
