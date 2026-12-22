// The display switches (issue #63): the function `readDisplays`, the defaults
// (issue #72) and the check that every module of the library shares.
//
// test/unit/canvas/displays.test.js, test/unit/properties-panel/
// adapter-displays.test.js and test/unit/dmn/displays.test.js cover the
// displays. test/browser/displays.test.js runs every switch in a whole host.
import { describe, expect, it } from 'vitest';

import Diagram from 'diagram-js';

import BpmnlintSourceModule from '../../../src/bpmnlint/index.js';
import CanvasModule, { CounterModule, MarkersModule } from '../../../src/canvas/index.js';
import BpmPlusDiagnosticsModule, {
  BpmPlusDiagnostics,
  createDiagnosticsStore,
  readDisplays
} from '../../../src/core/index.js';
import FindingsListModule from '../../../src/findings-list/index.js';
import ImportModule from '../../../src/import/index.js';
import PanelAdapterModule from '../../../src/properties-panel/index.js';

import { createContainer } from '../../helpers/index.js';

const NAMES = [ 'banner', 'toast', 'propertiesPanel', 'markers', 'findingsList', 'counter' ];

const KNOWN = 'Known names: banner, toast, propertiesPanel, markers, findingsList, counter.';

// What a missing name means. This is the table of issue #72.
const DEFAULTS = {
  banner: false,
  toast: false,
  propertiesPanel: true,
  markers: true,
  findingsList: true,
  counter: false
};

function errorOf(callback) {
  try {
    callback();
  } catch (error) {
    return error;
  }

  throw new Error('nothing was thrown');
}

describe('readDisplays', () => {

  it('returns all six switches. Markers, panel and list are on by default, the others are off', () => {
    for (const config of [ undefined, null, {}, { displays: undefined }, { displays: {} } ]) {
      expect(readDisplays(config)).toEqual(DEFAULTS);
    }

    expect(Object.keys(readDisplays())).toEqual(NAMES);
  });

  it('returns a frozen object that does not share the one of the host', () => {
    const displays = { banner: true };

    const result = readDisplays({ displays });

    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(displays)).toBe(false);

    displays.banner = false;

    expect(result.banner).toBe(true);
    expect(readDisplays()).toEqual(DEFAULTS);
  });

  it('reads the content of the configuration file and ignores its other options', () => {
    const file = JSON.parse(`{
      "displays": {
        "banner": true,
        "toast": false,
        "propertiesPanel": false,
        "markers": true,
        "findingsList": true,
        "counter": true
      },
      "markers": { "visible": false },
      "propertiesPanel": { "mode": "consumer" }
    }`);

    const expected = { ...DEFAULTS, banner: true, propertiesPanel: false, counter: true };

    expect(readDisplays(file)).toEqual(expected);
    expect(readDisplays({ ...file, store: createDiagnosticsStore() })).toEqual(expected);
  });

  for (const name of NAMES) {

    it(`switches "${name}" on and off and keeps the default of the missing names`, () => {
      expect(readDisplays({ displays: { [name]: true } })).toEqual({ ...DEFAULTS, [name]: true });
      expect(readDisplays({ displays: { [name]: false } })).toEqual({ ...DEFAULTS, [name]: false });
      expect(readDisplays({ displays: { [name]: undefined } })).toEqual(DEFAULTS);
    });
  }

  it('switches the counter off together with the markers, whatever the counter says', () => {
    expect(readDisplays({ displays: { markers: false, counter: true } }).counter).toBe(false);
    expect(readDisplays({ displays: { markers: true, counter: false } })).toMatchObject({ markers: true, counter: false });
  });

  it('resolves each of the 64 combinations on its own', () => {
    for (let bits = 0; bits < 2 ** NAMES.length; bits++) {
      const displays = Object.fromEntries(NAMES.map((name, index) => [ name, Boolean(bits & (1 << index)) ]));

      expect(readDisplays({ displays })).toEqual({ ...displays, counter: displays.counter && displays.markers });
    }
  });

  it('throws a TypeError with the known names for an unknown name', () => {
    for (const name of [ 'marker', 'Counter', '', 'constructor', 'hasOwnProperty' ]) {
      const error = errorOf(() => readDisplays({ displays: { [name]: false } }));

      expect(error).toBeInstanceOf(TypeError);
      expect(error.message).toBe(`"config.bpmPlusDiagnostics.displays.${name}" is no display. ${KNOWN}`);
    }

    // JSON.parse creates an own property for this name.
    expect(() => readDisplays(JSON.parse('{ "displays": { "__proto__": false } }'))).toThrow(/is no display/);
  });

  it('throws a TypeError with the known names for a value that is not a boolean', () => {
    for (const value of [ null, 0, 1, 'false', {}, [] ]) {
      const error = errorOf(() => readDisplays({ displays: { toast: value } }));

      expect(error).toBeInstanceOf(TypeError);
      expect(error.message).toBe(`"config.bpmPlusDiagnostics.displays.toast" must be a boolean. ${KNOWN}`);
    }
  });

  it('throws a TypeError if "displays" is no object', () => {
    for (const displays of [ null, true, false, 'all', [ 'banner' ] ]) {
      const error = errorOf(() => readDisplays({ displays }));

      expect(error).toBeInstanceOf(TypeError);
      expect(error.message)
        .toBe(`"config.bpmPlusDiagnostics.displays" must be an object with a boolean per display. ${KNOWN}`);
    }
  });

  it('throws a TypeError for a text and for a list, for example a file that nobody parsed', () => {
    for (const config of [ '{ "displays": {} }', [], true, 1 ]) {
      expect(() => readDisplays(config)).toThrow(TypeError);
      expect(() => readDisplays(config)).toThrow(/"bpmPlusDiagnostics".*Parse a JSON text first/);
    }
  });
});

describe('the check of the switches when an editor starts', () => {

  const MODULES = {
    core: BpmPlusDiagnosticsModule,
    canvas: CanvasModule,
    markers: MarkersModule,
    counter: CounterModule,
    'panel adapter': PanelAdapterModule,
    'findings list': FindingsListModule,
    'import source': ImportModule,
    'bpmnlint source': BpmnlintSourceModule
  };

  function start(modules, displays) {
    const container = createContainer();

    try {
      const diagram = new Diagram({ canvas: { container }, modules, bpmPlusDiagnostics: { displays } });

      diagram.destroy();
    } finally {
      container.remove();
    }
  }

  for (const [ name, module ] of Object.entries(MODULES)) {

    it(`reports a wrong name with the module "${name}" alone`, () => {
      const error = errorOf(() => start([ module ], { marker: false }));

      expect(error).toBeInstanceOf(TypeError);
      expect(error.message).toBe(`"config.bpmPlusDiagnostics.displays.marker" is no display. ${KNOWN}`);

      expect(() => start([ module ], { markers: 'no' })).toThrow(/displays\.markers" must be a boolean/);
      expect(() => start([ module ], { markers: false })).not.toThrow();
    });
  }

  it('reports the same error whatever the order of the modules is', () => {
    const modules = Object.values(MODULES);

    const messages = [ modules, [ ...modules ].reverse() ]
      .map((order) => errorOf(() => start(order, { list: true })).message);

    expect(new Set(messages).size).toBe(1);
  });

  it('accepts what the core service accepted before the switches existed', () => {
    const eventBus = { on() {}, fire() {} };

    for (const config of [ undefined, null, {}, { bpmPlusDiagnostics: null }, { bpmPlusDiagnostics: true } ]) {
      expect(() => new BpmPlusDiagnostics(eventBus, config)).not.toThrow();
    }
  });
});
