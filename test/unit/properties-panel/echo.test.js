// The echo memory without an event bus. adapter.test.js and
// adapter-precedence.test.js check it through the adapter.
import { beforeEach, describe, expect, it } from 'vitest';

import { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';
import { ECHO_MEMORY, createEchoMemory } from '../../../src/properties-panel/echo.js';

const EVENTS = [ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ];

const OWN = { severity: 'error', message: 'Own error.' };

function own(diagnostic) {
  return { source: 'sample', ...diagnostic };
}

function foreign(diagnostic, panelEvent = SET_ERRORS_EVENT) {
  return { source: 'external', panelEvent, diagnostic, ...diagnostic };
}

/** The maps of a panel that shows one diagnostic at the entry `name`. */
function mapsOf(diagnostic, findings = [ own(diagnostic) ]) {
  const isError = diagnostic.severity === 'error';

  return {
    diagnostics: { name: diagnostic },
    parts: { name: findings },
    errors: isError ? { name: diagnostic.message } : {},
    errorParts: isError ? { name: findings } : {}
  };
}

describe('echo memory', () => {

  let echo;

  beforeEach(() => {
    echo = createEchoMemory();
  });

  it('knows nothing at the start', () => {
    for (const eventName of EVENTS) {
      expect(echo.resolve(eventName, 'Task_1', 'name', OWN)).toBeNull();
      expect(echo.resolve(eventName, null, 'name', OWN)).toBeNull();
    }
  });

  it('recognises an own message on both events, at its entry only', () => {
    echo.remember('Task_1', mapsOf(OWN));

    for (const eventName of EVENTS) {
      expect(echo.resolve(eventName, 'Task_1', 'name', { ...OWN })).toEqual([]);
      expect(echo.resolve(eventName, 'Task_1', 'id', OWN)).toBeNull();
      expect(echo.resolve(eventName, 'Task_1', 'name', { ...OWN, message: 'Other.' })).toBeNull();
    }
  });

  it('keeps the last messages of an entry, eight by default', () => {
    expect(ECHO_MEMORY).toBe(8);

    const message = (index) => ({ severity: 'error', message: `Own error ${index}.` });

    for (let index = 1; index <= 9; index++) {
      echo.remember('Task_1', mapsOf(message(index)));
    }

    for (const eventName of EVENTS) {
      expect(echo.resolve(eventName, 'Task_1', 'name', message(1))).toBeNull();
      expect(echo.resolve(eventName, 'Task_1', 'name', message(2))).toEqual([]);
      expect(echo.resolve(eventName, 'Task_1', 'name', message(9))).toEqual([]);
    }
  });

  it('counts a repeated message once and moves it to the end', () => {
    const small = createEchoMemory(2);

    for (const message of [ 'A', 'B', 'A', 'A', 'C' ]) {
      small.remember('Task_1', mapsOf({ severity: 'error', message }));
    }

    const known = (message) => small.resolve(SET_ERRORS_EVENT, 'Task_1', 'name', { severity: 'error', message });

    expect(known('A')).toEqual([]);
    expect(known('B')).toBeNull();
    expect(known('C')).toEqual([]);
  });

  it('compares the message only for setErrors, and only with errors', () => {
    const action = { label: 'Check again', onClick() {} };

    echo.remember('Task_1', mapsOf({ ...OWN, action }));

    // `setErrors` cannot carry the action.
    expect(echo.resolve(SET_ERRORS_EVENT, 'Task_1', 'name', OWN)).toEqual([]);

    echo.reset();
    echo.remember('Task_1', { ...mapsOf({ ...OWN, action }), errors: {}, errorParts: {} });

    expect(echo.resolve(SET_ERRORS_EVENT, 'Task_1', 'name', OWN)).toEqual([]);
    expect(echo.resolve(SET_DIAGNOSTICS_EVENT, 'Task_1', 'name', OWN)).toBeNull();
    expect(echo.resolve(SET_DIAGNOSTICS_EVENT, 'Task_1', 'name', { ...OWN, action })).toEqual([]);

    // A warning never went out as an error.
    echo.remember('Task_1', mapsOf({ severity: 'warning', message: 'Own warning.' }));

    expect(echo.resolve(SET_ERRORS_EVENT, 'Task_1', 'name', { severity: 'error', message: 'Own warning.' })).toBeNull();
  });

  it('does not remember the message of a sender for its own event', () => {
    echo.remember('Task_1', mapsOf(OWN, [ foreign(OWN, SET_ERRORS_EVENT) ]));

    // The sender repeats its message to keep it.
    expect(echo.resolve(SET_ERRORS_EVENT, 'Task_1', 'name', OWN)).toBeNull();

    // On the other event the same message is an echo.
    expect(echo.resolve(SET_DIAGNOSTICS_EVENT, 'Task_1', 'name', OWN)).toEqual([]);
  });

  it('gives a sender its part of a merged message back', () => {
    const part = { severity: 'error', message: 'Foreign error.' };
    const merged = { severity: 'error', message: 'Foreign error. · Own error.' };

    echo.remember('Task_1', mapsOf(merged, [ foreign(part, SET_DIAGNOSTICS_EVENT), own(OWN) ]));

    expect(echo.resolve(SET_DIAGNOSTICS_EVENT, 'Task_1', 'name', merged)).toEqual([ part ]);

    // The other event did not bring the part.
    expect(echo.resolve(SET_ERRORS_EVENT, 'Task_1', 'name', merged)).toEqual([]);
  });

  it('starts again with another element and after a reset', () => {
    echo.remember('Task_1', mapsOf(OWN));

    expect(echo.resolve(SET_ERRORS_EVENT, 'Task_2', 'name', OWN)).toBeNull();

    echo.remember('Task_2', { diagnostics: {}, errors: {}, parts: {}, errorParts: {} });
    echo.remember('Task_1', { diagnostics: {}, errors: {}, parts: {}, errorParts: {} });

    expect(echo.resolve(SET_ERRORS_EVENT, 'Task_1', 'name', OWN)).toBeNull();

    echo.remember('Task_1', mapsOf(OWN));
    echo.reset();

    expect(echo.resolve(SET_ERRORS_EVENT, 'Task_1', 'name', OWN)).toBeNull();
  });

  it('keeps the memory of two panels apart', () => {
    echo.remember('Task_1', mapsOf(OWN));

    expect(createEchoMemory().resolve(SET_ERRORS_EVENT, 'Task_1', 'name', OWN)).toBeNull();
  });
});
