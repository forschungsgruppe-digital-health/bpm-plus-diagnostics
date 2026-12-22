// The display switches of the demo.
//
// Every scenario has a base. The scenario "Recommended set" starts with the
// file `diagnostics.json`. The file holds the defaults of the library: markers,
// panel and list. Every other scenario names all six displays, because the
// banner, the toast and the counter are off by default (issue #72). So the
// numbered scenarios show their state of the sketch.
//
// The controls of the shell keep the choices of the user. A choice wins over
// the base and survives a change of the scenario. The scenario "Recommended
// set" is the exception. It loads the file and forgets the earlier choices.
//
// Pure functions. `main.js` holds the state.
import { readDisplays } from '../../src/core/index.js';

import recommended from './diagnostics.json' with { type: 'json' };

/**
 * @typedef {Object} DisplaySwitch
 * @property {string} name   the name in the configuration. It is the URL parameter too.
 * @property {string} label   the label of the control, with the numbers of the sketch
 */

/** @type {ReadonlyArray<DisplaySwitch>} */
export const SWITCHES = Object.freeze([
  { name: 'banner', label: '1 Banner' },
  { name: 'markers', label: '2 Markers' },
  { name: 'counter', label: '3 Counter' },
  { name: 'propertiesPanel', label: '4–7 Panel' },
  { name: 'findingsList', label: '8 List' },
  { name: 'toast', label: '9 Toast' }
]);

/** The URL parameter of the start state of the list. */
export const LIST_PARAMETER = 'list';

/**
 * @typedef {Object} Choices   what the user has set. A missing key means the base.
 * @property {Record<string, boolean>} displays
 * @property {boolean} [collapsed]
 */

/** @return {Choices} no choice at all */
export const noChoices = () => ({ displays: {} });

// The base of every scenario but the recommended one.
const EVERY_DISPLAY = Object.freeze({
  displays: Object.freeze({
    banner: true,
    toast: true,
    propertiesPanel: true,
    markers: true,
    findingsList: true,
    counter: true
  }),
  findingsList: Object.freeze({ collapsed: false })
});

/**
 * The configuration of the editor: the base of the scenario with the choices of
 * the user. The list always has its button, so every state can be reached.
 *
 * @param {import('./scenarios.js').Scenario} scenario
 * @param {Choices} [choices]
 *
 * @return {{ displays: Object, findingsList: { collapsible: true, collapsed: boolean } }}
 */
export function configOf(scenario, choices = noChoices()) {
  const base = scenario.recommended ? recommended : EVERY_DISPLAY;

  return {
    ...base,
    displays: { ...readDisplays(base), ...choices.displays },
    findingsList: {
      ...base.findingsList,
      collapsible: true,
      collapsed: choices.collapsed ?? base.findingsList.collapsed
    }
  };
}

/**
 * What the shell shows and what the address carries.
 *
 * @param {import('./scenarios.js').Scenario} scenario
 * @param {Choices} choices
 *
 * @return {{
 *   displays: Object,
 *   collapsed: boolean,
 *   parameters: Record<string, string | null>,
 *   switchedOn: string[],
 *   switchedOff: string[]
 * }}
 *   `parameters` holds `null` for a value that equals the base. `switchedOn`
 *   and `switchedOff` hold the labels of the displays that differ from the base.
 */
export function describeDisplays(scenario, choices) {
  const base = configOf(scenario);
  const config = configOf(scenario, choices);

  const before = readDisplays(base);
  const displays = readDisplays(config);

  const parameters = Object.fromEntries(SWITCHES.map(({ name }) => [
    name,
    config.displays[name] === base.displays[name] ? null : (config.displays[name] ? 'on' : 'off')
  ]));

  const { collapsed } = config.findingsList;

  parameters[LIST_PARAMETER] = collapsed === base.findingsList.collapsed ? null : (collapsed ? 'collapsed' : 'expanded');

  return {
    displays,
    collapsed,
    parameters,
    switchedOn: SWITCHES.filter(({ name }) => !before[name] && displays[name]).map(({ label }) => label),
    switchedOff: SWITCHES.filter(({ name }) => before[name] && !displays[name]).map(({ label }) => label)
  };
}

/**
 * Read the choices from the address. An unknown value counts as no choice.
 *
 * @param {URLSearchParams} searchParams
 *
 * @return {Choices}
 */
export function readChoices(searchParams) {
  const choices = noChoices();

  for (const { name } of SWITCHES) {
    const value = searchParams.get(name);

    if (value === 'on' || value === 'off') {
      choices.displays[name] = value === 'on';
    }
  }

  const list = searchParams.get(LIST_PARAMETER);

  if (list === 'collapsed' || list === 'expanded') {
    choices.collapsed = list === 'collapsed';
  }

  return choices;
}
