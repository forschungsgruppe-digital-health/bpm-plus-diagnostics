// The own text of a mirror rule in the panel adapter (issue #65).
//
// The text at the entry is not the text of the finding then. So the tests run
// what compares texts: the precedence rules, the echo detection and the
// channels, in both adapter modes. See `support.js` for the stand-in panel.
// test/browser/panel-mirror-message.test.js runs the real panels.
import { describe, expect, it, vi } from 'vitest';

import { PANEL_CHANNELS, SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';

import { createDiagram, entryFinding } from './support.js';

const SERVER = 'Synthetic server is not reachable. Search is limited to bundled code systems.';
const HINT = 'Bundled code systems only.';
const FOREIGN = 'Foreign message.';

const STRATEGIES = [ 'foreign-first', 'own-first', 'most-severe', 'merge' ];

const RULE = Object.freeze({ source: 'synthetic-terminology', entryIds: 'code' });

const mirror = { ...RULE, message: HINT };

const info = (message) => ({ severity: 'info', message });

function serverFinding(extra = {}) {
  return {
    key: 'network:terminology.example.test',
    severity: 'warning',
    scope: { type: 'application' },
    message: SERVER,
    action: { label: 'Retry', onClick() {} },
    ...extra
  };
}

/** A diagram that shows Task_1 with the hint at the entry `code`. */
function createHint(panel = {}, options = {}) {
  const result = createDiagram({ ...options, panel: { mirror, ...panel } });

  result.select('Task_1');
  result.diagnostics.set('synthetic-terminology', [ serverFinding() ]);

  return result;
}

describe('own text of a mirrored hint', () => {

  it('shows at the entry. The finding keeps its message, its severity and its action.', () => {
    const { diagnostics, panelState, select } = createHint();

    expect(panelState.diagnostics).toEqual({ code: info(HINT) });

    // What the banner, the findings list and the counter read.
    expect(diagnostics.getAll()).toMatchObject([ { severity: 'warning', message: SERVER, action: { label: 'Retry' } } ]);
    expect(diagnostics.getCounts()).toEqual({ error: 0, warning: 1, info: 0 });

    select('Task_2');

    expect(panelState.diagnostics).toEqual({ code: info(HINT) });

    diagnostics.clear('synthetic-terminology');

    expect(panelState.diagnostics).toEqual({});
  });

  it('comes from a JSON file', () => {
    const file = JSON.parse(`{
      "mirror": [ { "source": "synthetic-terminology", "entryIds": [ "code" ], "message": "${HINT}" } ]
    }`);

    expect(createHint(file).panelState.diagnostics).toEqual({ code: info(HINT) });
  });

  it('sends the same events as before for a rule without a text', () => {
    const { events, panelState } = createHint({ mirror: RULE });

    expect(panelState.diagnostics).toEqual({ code: info(SERVER) });

    expect(events.slice(-2)).toEqual([
      { type: SET_ERRORS_EVENT, own: true, errors: {} },
      { type: SET_DIAGNOSTICS_EVENT, own: true, diagnostics: { code: info(SERVER) } }
    ]);
  });

  it('rejects an invalid text when the editor starts and names the rule', () => {
    const start = () => createDiagram({ panel: { mirror: [ mirror, { ...RULE, message: '' } ] } });

    expect(start).toThrow(TypeError);
    expect(start).toThrow(
      '"config.bpmPlusDiagnostics.propertiesPanel.mirror[1]".message must be a non-empty string.'
    );
  });

  it('is no template. The host translates it itself.', () => {
    const translate = vi.fn((template, replacements = {}) => (
      template.replace(/{(\w+)}/g, (match, name) => (name in replacements ? `<${replacements[name]}>` : match))
    ));

    const message = 'Nur mitgelieferte Codesysteme {time}.';

    const { diagnostics, panelState } = createHint(
      { mirror: { ...RULE, message }, formatCheckedAt: () => '14:05' },
      { translate }
    );

    expect(panelState.diagnostics).toEqual({ code: info(message) });

    diagnostics.set('synthetic-terminology', [ serverFinding({ checkedAt: 1000 }) ]);

    expect(panelState.diagnostics).toEqual({ code: info(`<${message}> (checked at <14:05>)`) });
    expect(translate.mock.calls.map(([ template ]) => template)).not.toContain(message);
  });

  it('ends with the check time of the finding', () => {
    const formatCheckedAt = vi.fn(() => '14:05');

    const { diagnostics, panelState } = createHint({ formatCheckedAt });

    diagnostics.set('synthetic-terminology', [ serverFinding({ checkedAt: 1000 }) ]);

    expect(panelState.diagnostics).toEqual({ code: info(`${HINT} (checked at 14:05)`) });

    // The formatter gets the hint. The key and the source lead to the finding.
    expect(formatCheckedAt).toHaveBeenLastCalledWith(1000, expect.objectContaining({
      key: 'network:terminology.example.test',
      source: 'synthetic-terminology',
      message: HINT
    }));
  });

  it('does not send again when only the message of the finding changes', () => {
    const { diagnostics, events } = createHint();

    events.length = 0;

    diagnostics.set('synthetic-terminology', [ serverFinding({ message: 'Another synthetic text.' }) ]);

    expect(events).toEqual([]);
  });
});

describe('precedence in the mode owner', () => {

  it.each([ ...STRATEGIES, () => 'merge' ])('gives the entry to a foreign message with %s', (precedence) => {
    const { diagnostics, eventBus, panelState } = createHint({ precedence });

    // Both channels. The hint is the weakest candidate and no part of a merged message.
    eventBus.fire(SET_ERRORS_EVENT, { errors: { code: FOREIGN } });

    expect(panelState.diagnostics).toEqual({ code: { severity: 'error', message: FOREIGN } });

    eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

    expect(panelState.diagnostics).toEqual({ code: info(HINT) });

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { code: info(FOREIGN) } });

    expect(panelState.diagnostics).toEqual({ code: info(FOREIGN) });

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: {} });

    expect(panelState.diagnostics).toEqual({ code: info(HINT) });
    expect(diagnostics.getBySource('external')).toEqual([]);
  });

  it.each([ ...STRATEGIES, () => 'merge' ])('gives the entry to a finding of the entry with %s', (precedence) => {
    const { diagnostics, eventBus, panelState } = createHint({ precedence });

    diagnostics.set('sample', [ entryFinding('code', { severity: 'info', message: 'Own message.' }) ]);

    expect(panelState.diagnostics).toEqual({ code: info('Own message.') });

    // With both sides at the entry the strategy decides. The hint takes no part.
    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { code: info(FOREIGN) } });

    expect(panelState.diagnostics.code.message).not.toContain(HINT);
    expect(panelState.diagnostics.code.message).not.toContain(SERVER);

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: {} });
    diagnostics.clear('sample');

    expect(panelState.diagnostics).toEqual({ code: info(HINT) });
  });

  it('does not ask a rule function about a hint', () => {
    const precedence = vi.fn(() => 'own-first');

    const { eventBus } = createHint({ precedence });

    eventBus.fire(SET_ERRORS_EVENT, { errors: { code: FOREIGN } });

    expect(precedence).not.toHaveBeenCalled();
  });
});

describe('channels', () => {

  // The legacy event carries errors only. Neither text belongs there.
  it.each(Object.values(PANEL_CHANNELS))('never puts the text into the error map, channel %s', (channel) => {
    const { diagnostics, eventBus, events } = createHint({ channel });

    diagnostics.set('sample', [ entryFinding('name') ]);
    eventBus.fire(SET_ERRORS_EVENT, { errors: { id: FOREIGN } });

    const maps = (type, key) => events.filter((event) => event.type === type).map((event) => event[key]);

    const errors = maps(SET_ERRORS_EVENT, 'errors');
    const full = maps(SET_DIAGNOSTICS_EVENT, 'diagnostics');

    expect(errors.length > 0).toBe(channel !== PANEL_CHANNELS.DIAGNOSTICS);
    expect(full.length > 0).toBe(channel !== PANEL_CHANNELS.ERRORS);

    expect(errors.filter((map) => 'code' in map)).toEqual([]);

    if (full.length) {
      expect(full.at(-1)).toEqual({
        code: info(HINT),
        id: { severity: 'error', message: FOREIGN },
        name: { severity: 'error', message: 'Synthetic finding at name.' }
      });
    }
  });

  it('shows an error at the entry of the hint on a panel that renders errors only', () => {
    const { diagnostics, eventBus, panelState } = createHint({}, { panelKind: 'errors' });

    expect(panelState.diagnostics).toEqual({});

    eventBus.fire(SET_ERRORS_EVENT, { errors: { code: FOREIGN } });

    expect(panelState.diagnostics).toEqual({ code: { severity: 'error', message: FOREIGN } });

    eventBus.fire(SET_ERRORS_EVENT, { errors: {} });

    expect(panelState.diagnostics).toEqual({});
    expect(diagnostics.getBySource('external')).toEqual([]);
  });
});

describe('echoes', () => {

  it.each([ PANEL_CHANNELS.AUTO, PANEL_CHANNELS.DIAGNOSTICS ])('takes no echo of the text over, channel %s', (channel) => {
    const { diagnostics, eventBus, panelState } = createHint({ channel });

    // A sender that reads the map of the panel and sends it back with its own entry.
    eventBus.fire(SET_DIAGNOSTICS_EVENT, {
      diagnostics: { ...panelState.diagnostics, name: { severity: 'error', message: FOREIGN } }
    });

    expect(panelState.diagnostics).toEqual({ code: info(HINT), name: { severity: 'error', message: FOREIGN } });
    expect(diagnostics.getBySource('external')).toMatchObject([ { scope: { entryId: 'name' }, message: FOREIGN } ]);

    // An echo that became a finding would stay at the entry now.
    diagnostics.clear('synthetic-terminology');

    expect(panelState.diagnostics).toEqual({ name: { severity: 'error', message: FOREIGN } });
  });

  it('recognises the text after the finding is gone', () => {
    const { diagnostics, eventBus, panelState } = createHint();

    const stale = panelState.diagnostics;

    diagnostics.clear('synthetic-terminology');

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { ...stale } });

    expect(panelState.diagnostics).toEqual({});
    expect(diagnostics.getBySource('external')).toEqual([]);
  });

  it('recognises the text after another message took the entry', () => {
    const { diagnostics, eventBus, panelState } = createHint();

    const stale = panelState.diagnostics;

    diagnostics.set('sample', [ entryFinding('code', { message: 'Own message.' }) ]);

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { ...stale } });

    expect(panelState.diagnostics).toEqual({ code: { severity: 'error', message: 'Own message.' } });
    expect(diagnostics.getBySource('external')).toEqual([]);
  });

  it('recognises the text with a check time', () => {
    const { diagnostics, eventBus, panelState } = createHint({ formatCheckedAt: () => '14:05' });

    diagnostics.set('synthetic-terminology', [ serverFinding({ checkedAt: 1000 }) ]);

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { ...panelState.diagnostics } });

    expect(diagnostics.getBySource('external')).toEqual([]);
  });

  // The adapter never sent the message of the finding to this entry. So a
  // foreign sender that says the same is no echo. It covers the hint.
  it('takes a foreign message over that equals the message of the finding', () => {
    const { diagnostics, eventBus, panelState } = createHint();

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { code: info(SERVER) } });

    expect(panelState.diagnostics).toEqual({ code: info(SERVER) });
    expect(diagnostics.getBySource('external')).toMatchObject([ { scope: { entryId: 'code' }, message: SERVER } ]);

    eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: {} });

    expect(panelState.diagnostics).toEqual({ code: info(HINT) });
  });

  it('keeps an error with the same text on the legacy event', () => {
    const { diagnostics, eventBus, panelState } = createHint();

    // A hint never goes out as an error, so this is no echo.
    eventBus.fire(SET_ERRORS_EVENT, { errors: { code: HINT } });

    expect(panelState.diagnostics).toEqual({ code: { severity: 'error', message: HINT } });
    expect(diagnostics.getBySource('external')).toHaveLength(1);
  });

  it.each(
    STRATEGIES.flatMap((precedence) => Object.values(PANEL_CHANNELS).map((channel) => [ precedence, channel ]))
  )('ends after one round with a sender that echoes every event (%s, %s)', (precedence, channel) => {
    const { diagnostics, eventBus, events, select } = createDiagram({ panel: { mirror, precedence, channel } });

    let echoes = 0;

    const count = () => {
      if (++echoes > 50) {
        throw new Error('event loop');
      }
    };

    // It sends every map it sees back, without the marker.
    eventBus.on(SET_ERRORS_EVENT, ({ errors }) => {
      count();
      eventBus.fire(SET_ERRORS_EVENT, { errors: { ...errors } });
    });

    eventBus.on(SET_DIAGNOSTICS_EVENT, ({ diagnostics: map }) => {
      count();
      eventBus.fire(SET_DIAGNOSTICS_EVENT, { diagnostics: { ...map } });
    });

    select('Task_1');

    echoes = 0;

    diagnostics.set('synthetic-terminology', [ serverFinding() ]);

    expect(echoes).toBeLessThanOrEqual(2);
    expect(diagnostics.getBySource('external')).toEqual([]);

    events.length = 0;

    diagnostics.set('synthetic-terminology', [ serverFinding() ]);

    expect(events).toEqual([]);
  });
});

describe('mode consumer', () => {

  const consumer = (precedence) => createHint({ mode: 'consumer', precedence });

  it.each(STRATEGIES)('offers the text in the maps of the owner with %s', (precedence) => {
    const { adapter, diagnostics, events } = consumer(precedence);

    expect(adapter.getDiagnostics()).toEqual({ code: info(HINT) });

    // Another entry keeps the hint. The same entry covers it.
    expect(adapter.mergeDiagnostics({ name: info(FOREIGN) })).toEqual({ code: info(HINT), name: info(FOREIGN) });
    expect(adapter.mergeDiagnostics({ code: info(FOREIGN) })).toEqual({ code: info(FOREIGN) });
    expect(adapter.mergeDiagnostics({ code: info(SERVER) })).toEqual({ code: info(SERVER) });

    // The error map holds no hint.
    expect(adapter.mergeErrors({})).toEqual({});
    expect(adapter.mergeErrors({ code: FOREIGN, name: FOREIGN })).toEqual({ code: FOREIGN, name: FOREIGN });

    expect(events).toEqual([]);
    expect(diagnostics.getAll()).toMatchObject([ { message: SERVER } ]);
  });

  it.each(STRATEGIES)('does not grow when the owner merges its own result again with %s', (precedence) => {
    const { adapter } = consumer(precedence);

    const once = adapter.mergeDiagnostics({});

    expect(adapter.mergeDiagnostics(once)).toEqual(once);
  });
});
