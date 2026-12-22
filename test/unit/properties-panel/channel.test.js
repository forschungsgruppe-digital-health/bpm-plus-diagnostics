// The channel to the panel without a diagram. adapter.test.js checks it next
// to a stand-in panel.
import { describe, expect, it, vi } from 'vitest';

import { PANEL_EVENT_MARKER } from '../../../src/core/index.js';

import {
  PANEL_CHANNELS,
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT
} from '../../../src/properties-panel/index.js';

import { createChannel } from '../../../src/properties-panel/channel.js';

const ERROR = { diagnostics: { name: { severity: 'error', message: 'Own error.' } }, errors: { name: 'Own error.' } };
const EMPTY = { diagnostics: {}, errors: {} };

const errorsEvent = (errors) => [ SET_ERRORS_EVENT, { errors, [PANEL_EVENT_MARKER]: true } ];
const diagnosticsEvent = (diagnostics) => [ SET_DIAGNOSTICS_EVENT, { diagnostics, [PANEL_EVENT_MARKER]: true } ];

function create(name = PANEL_CHANNELS.AUTO) {
  const fire = vi.fn();

  return { fire, channel: createChannel({ fire }, name) };
}

describe('panel channel', () => {

  it.each([
    [ 'auto', [ errorsEvent(ERROR.errors), diagnosticsEvent(ERROR.diagnostics) ] ],
    [ 'diagnostics', [ diagnosticsEvent(ERROR.diagnostics) ] ],
    [ 'errors', [ errorsEvent(ERROR.errors) ] ]
  ])('sends the events of the channel %s, marked as own', (name, expected) => {
    const { fire, channel } = create(name);

    expect(channel.name).toBe(name);

    channel.send('Task_1', ERROR);

    expect(fire.mock.calls).toEqual(expected);
  });

  it('sends copies, so a listener cannot change what the channel knows', () => {
    const { fire, channel } = create();

    fire.mockImplementation((type, event) => {
      const map = event.errors || event.diagnostics;

      delete map.name;
    });

    channel.send('Task_1', ERROR);
    fire.mockClear();
    channel.send('Task_1', ERROR);

    expect(fire).not.toHaveBeenCalled();
    expect(Object.keys(ERROR.errors)).toEqual([ 'name' ]);
  });

  it('sends the same maps once, unless it is forced or was reset', () => {
    const { fire, channel } = create();

    // An empty map is sent as well. The panel may hold another one.
    channel.send('Task_1', EMPTY);

    expect(fire).toHaveBeenCalledTimes(2);

    channel.send('Task_1', { diagnostics: {}, errors: {} });

    expect(fire).toHaveBeenCalledTimes(2);

    channel.send('Task_1', EMPTY, true);

    expect(fire).toHaveBeenCalledTimes(4);

    channel.reset();
    channel.send('Task_1', EMPTY);

    expect(fire).toHaveBeenCalledTimes(6);
  });

  it('sends if one of the two maps differs', () => {
    const { fire, channel } = create();

    const warning = { name: { severity: 'warning', message: 'Foreign warning.' } };

    channel.send('Task_1', { diagnostics: warning, errors: {} });
    fire.mockClear();

    // The winner of the entry stays. The legacy map gets an own error.
    channel.send('Task_1', { diagnostics: warning, errors: { name: 'Own error.' } });

    expect(fire).toHaveBeenCalledTimes(2);
  });

  it('knows the element of the last maps, also if it sent nothing', () => {
    const { fire, channel } = create();

    expect(channel.shows('Task_1')).toBe(false);
    expect(channel.shows(null)).toBe(false);

    channel.send('Task_1', EMPTY);

    expect(channel.shows('Task_1')).toBe(true);
    expect(channel.shows('Task_2')).toBe(false);

    fire.mockClear();
    channel.send('Task_2', EMPTY);

    expect(fire).not.toHaveBeenCalled();
    expect(channel.shows('Task_1')).toBe(false);
    expect(channel.shows('Task_2')).toBe(true);

    // The panel shows no single element.
    channel.send(null, EMPTY);

    expect(channel.shows(null)).toBe(true);

    channel.reset();

    expect(channel.shows(null)).toBe(false);
  });

  it('drops the second event if a listener of the first one sends a newer map', () => {
    const { fire, channel } = create();

    fire.mockImplementationOnce(() => {
      channel.send('Task_1', ERROR);
    });

    channel.send('Task_1', EMPTY);

    expect(fire.mock.calls).toEqual([
      errorsEvent({}),
      errorsEvent(ERROR.errors),
      diagnosticsEvent(ERROR.diagnostics)
    ]);
  });

  it('sends the second event if a listener of the first one sends the same map', () => {
    const { fire, channel } = create();

    fire.mockImplementationOnce(() => {
      channel.send('Task_1', { ...ERROR });
    });

    channel.send('Task_1', ERROR);

    expect(fire.mock.calls).toEqual([ errorsEvent(ERROR.errors), diagnosticsEvent(ERROR.diagnostics) ]);
  });
});
