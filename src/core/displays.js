/**
 * The display switches (issue #63) and their defaults (issue #72). The option
 * `displays` below `config.bpmPlusDiagnostics` says which displays may appear.
 *
 * This is the only place that knows the names, the defaults and the check of the
 * values. The core service reads the switches when the editor starts. So a wrong
 * name fails in every editor that has a module of this library.
 *
 * A switch hides a display. It never switches off a source. The library loads
 * no file. The host loads it and passes the object on.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { CONFIG_KEY } from './names.js';

/**
 * @typedef {'banner' | 'toast' | 'propertiesPanel' | 'markers' | 'findingsList' | 'counter'} DisplayName
 * @typedef {Readonly<Record<DisplayName, boolean>>} Displays
 */

/**
 * What a missing key means. The findings list shows every finding. The markers and
 * the properties panel show the place. A host turns the other three displays on.
 *
 * @type {Displays}
 */
const DEFAULT_DISPLAYS = Object.freeze({
  banner: false,
  toast: false,
  propertiesPanel: true,
  markers: true,
  findingsList: true,
  counter: false
});

/** @type {ReadonlyArray<DisplayName>} */
const DISPLAY_NAMES = Object.freeze(Object.keys(DEFAULT_DISPLAYS));

/**
 * Read the switches of the configuration.
 *
 * `config` is the object that the host passes as `bpmPlusDiagnostics`. It is
 * the content of the configuration file. It is neither the options of the
 * editor nor the object under `displays`.
 *
 * A missing key means the default. The markers, the properties panel and the
 * findings list are on. The banner, the toast and the counter are off. The
 * counter toggles the markers. It is therefore off when the markers are off,
 * whatever its own switch says.
 *
 * @param {{ displays?: Partial<Record<DisplayName, boolean>> } | null} [config]
 *
 * @return {Displays} a frozen object with all six switches
 *
 * @throws {TypeError} for an unknown name and for a value that is not a boolean
 */
export function readDisplays(config) {
  if (config === undefined || config === null) {
    return resolve(undefined, 'config');
  }

  if (!isObject(config)) {
    throw new TypeError(
      `readDisplays() needs the object that the editor gets as "${CONFIG_KEY}". Parse a JSON text first.`
    );
  }

  return resolve(config.displays, 'config');
}

/**
 * Read the switches from the options of a diagram. For the modules of this
 * library. No export names this function.
 *
 * @param {Object | null | undefined} config   the diagram options with the key `bpmPlusDiagnostics`
 * @param {string} [owner]   the name of these options, for the message
 *
 * @return {Displays}
 *
 * @throws {TypeError} see {@link readDisplays}
 */
export function displaysOf(config, owner = 'config') {
  const options = (config && config[CONFIG_KEY]) || {};

  return resolve(options.displays, owner);
}

function resolve(displays, owner) {
  const path = `${owner}.${CONFIG_KEY}.displays`;

  const known = `Known names: ${DISPLAY_NAMES.join(', ')}.`;

  if (displays !== undefined && !isObject(displays)) {
    throw new TypeError(`"${path}" must be an object with a boolean per display. ${known}`);
  }

  const given = displays || {};

  for (const name of Object.keys(given)) {
    if (!DISPLAY_NAMES.includes(name)) {
      throw new TypeError(`"${path}.${name}" is no display. ${known}`);
    }

    if (given[name] !== undefined && typeof given[name] !== 'boolean') {
      throw new TypeError(`"${path}.${name}" must be a boolean. ${known}`);
    }
  }

  const switches = Object.fromEntries(
    DISPLAY_NAMES.map((name) => [ name, given[name] ?? DEFAULT_DISPLAYS[name] ])
  );

  return Object.freeze({ ...switches, counter: switches.counter && switches.markers });
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
