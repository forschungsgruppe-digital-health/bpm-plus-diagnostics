// The host shell of the demo. It owns the host bar, the banner slot, the
// findings slot and the panel slot. The editors of the two tabs fill them.
//
// All assets are bundled. The demo loads nothing from another host.
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import 'dmn-js/dist/assets/dmn-js-shared.css';
import 'dmn-js/dist/assets/dmn-js-drd.css';
import 'dmn-js/dist/assets/dmn-js-decision-table.css';
import 'dmn-js/dist/assets/dmn-js-decision-table-controls.css';
import 'dmn-js/dist/assets/dmn-js-literal-expression.css';
import 'dmn-js/dist/assets/dmn-js-boxed-expression.css';
import 'dmn-js/dist/assets/dmn-js-boxed-expression-controls.css';
import 'dmn-js/dist/assets/dmn-font/css/dmn-embedded.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';

// The stylesheets of the library. The host imports them itself.
import '../../src/canvas/canvas.css';
import '../../src/findings-list/findings-list.css';
import '../../src/host/host.css';
import '../../src/properties-panel/properties-panel.css';

import './style.css';

import { ELEMENTS, createBpmnXml, createDmnXml } from './data.js';
import { SWITCHES, configOf, describeDisplays, noChoices, readChoices } from './displays.js';
import {
  DEFAULT_PRECEDENCE,
  DEFAULT_RENDERING,
  PRECEDENCES,
  RENDERINGS,
  findPrecedence,
  findRendering
} from './options.js';
import { SCENARIOS, findScenario } from './scenarios.js';

const NOTATIONS = {
  bpmn: {
    createXml: createBpmnXml,
    mount: async (slots, options) => (await import('./bpmn-editor.js')).mountBpmnEditor(slots, options)
  },
  dmn: {
    createXml: createDmnXml,
    mount: async (slots, options) => (await import('./dmn-editor.js')).mountDmnEditor(slots, options)
  }
};

const slots = {
  banner: document.getElementById('demo-banner'),
  canvas: document.getElementById('demo-canvas'),
  list: document.getElementById('demo-findings'),
  panel: document.getElementById('demo-panel')
};

const tabs = [ ...document.querySelectorAll('[data-demo-tab]') ];
const scenarioSelect = document.getElementById('demo-scenario');
const precedenceSelect = document.getElementById('demo-precedence');
const renderSelect = document.getElementById('demo-render');
const listCollapsed = document.getElementById('demo-list-collapsed');
const hint = document.getElementById('demo-hint');
const main = document.getElementById('demo-main');

const params = new URLSearchParams(window.location.search);

const state = {
  tab: params.get('tab') === 'dmn' ? 'dmn' : 'bpmn',
  scenario: findScenario(params.get('scenario')).id,

  // The two options of the library that the shell switches.
  precedence: findPrecedence(params.get('precedence')).id,
  render: findRendering(params.get('render')).id,

  // The displays that the user switched. They win over those of the scenario.
  choices: readChoices(params)
};

// One control per display switch of the library.
const switches = SWITCHES.map(({ name, label }) => {
  const control = document.createElement('label');
  const text = document.createElement('span');
  const input = document.createElement('input');

  control.className = 'demo-switch';
  text.textContent = label;
  input.type = 'checkbox';
  input.id = `demo-display-${name}`;

  control.append(input, text);
  document.getElementById('demo-displays').append(control);

  input.addEventListener('change', () => {
    state.choices.displays[name] = input.checked;

    apply();
  });

  return { name, input };
});

listCollapsed.addEventListener('change', () => {
  state.choices.collapsed = listCollapsed.checked;

  apply();
});

let editor = null;
let run = 0;

// The canvas remembers its size. Tell it when the size changes, for example with
// the window. Otherwise a click on a finding leaves its element out of view.
new ResizeObserver(() => editor?.resized()).observe(slots.canvas);

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

async function waitFor(check, timeout = 3000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      return false;
    }

    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  return true;
}

function render() {
  for (const tab of tabs) {
    const selected = tab.dataset.demoTab === state.tab;

    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }

  main.setAttribute('aria-labelledby', `demo-tab-${state.tab}`);

  const scenario = findScenario(state.scenario);

  scenarioSelect.value = state.scenario;
  precedenceSelect.value = state.precedence;
  renderSelect.value = state.render;

  // The scenario of an option control also says what the chosen value shows.
  const hints = [ scenario.hint ];

  if (scenario.option === 'precedence') {
    hints.push(findPrecedence(state.precedence).hint);
  }

  if (scenario.option === 'render') {
    hints.push(findRendering(state.render).hint);
  }

  const { displays, collapsed, parameters, switchedOn, switchedOff } = describeDisplays(scenario, state.choices);

  for (const { name, input } of switches) {
    input.checked = displays[name];
  }

  // The counter toggles the markers. Without them the library shows none. A
  // list that is off has no start state.
  switches.find(({ name }) => name === 'counter').input.disabled = !displays.markers;
  listCollapsed.disabled = !displays.findingsList;
  listCollapsed.checked = collapsed;

  if (switchedOn.length) {
    hints.push(`Switched on here: ${switchedOn.join(', ')}.`);
  }

  if (switchedOff.length) {
    hints.push(`Switched off here: ${switchedOff.join(', ')}.`);
  }

  hint.textContent = hints.join(' ');

  const url = new URL(window.location.href);

  url.searchParams.set('tab', state.tab);
  url.searchParams.set('scenario', state.scenario);

  // A default value keeps the address short.
  setOrDelete(url.searchParams, 'precedence', state.precedence, DEFAULT_PRECEDENCE);
  setOrDelete(url.searchParams, 'render', state.render, DEFAULT_RENDERING);

  for (const [ name, value ] of Object.entries(parameters)) {
    setOrDelete(url.searchParams, name, value, null);
  }

  window.history.replaceState(null, '', url);
}

function setOrDelete(searchParams, name, value, defaultValue) {
  if (value === defaultValue) {
    searchParams.delete(name);
  } else {
    searchParams.set(name, value);
  }
}

// A change of the tab, of the scenario or of an option must not take the
// focus away from the control that the user operates (WCAG 2.2, 3.2.2 On
// Input). A scenario moves the focus only when the shell controls do not hold
// it, for example after the page loaded with a state in the URL.
const controls = [
  scenarioSelect,
  precedenceSelect,
  renderSelect,
  ...switches.map(({ input }) => input),
  listCollapsed,
  ...tabs
];

function focusedControl() {
  const active = document.activeElement;

  return controls.includes(active) ? active : null;
}

// The host owns the room of the list. A collapsed list needs its header only.
function layoutList(collapsed) {
  slots.list.classList.toggle('demo-findings--collapsed', collapsed);
}

// The user opened or closed the list, or the toast opened it. The next editor
// starts the same way.
function onToggle({ collapsed }) {
  layoutList(collapsed);

  state.choices.collapsed = collapsed;

  render();
}

// Put the display of the scenario in front. Every step uses the editor like
// a user would.
async function present(scenario, isCurrent, moveFocus) {
  const elements = ELEMENTS[editor.notation];

  if (scenario.select) {
    editor.select(elements[scenario.select]);

    // The panel renders the entries of the selected element first.
    await waitFor(() => slots.panel.querySelector('.bio-properties-panel-group'));
  }

  if (scenario.showEntry && isCurrent()) {
    await nextTask();

    editor.showEntry(scenario.showEntry);
  }

  if (scenario.openMarker && isCurrent()) {
    const marker = editor.getMarker(elements[scenario.openMarker]);

    // The list of a marker opens on focus and on hover. Without the focus the
    // scenario opens it like a pointer does.
    if (marker && moveFocus) {
      marker.querySelector('button').focus();
    } else if (marker) {
      marker.dispatchEvent(new MouseEvent('mouseenter'));
    }
  }

  if (scenario.focusCounter && moveFocus && isCurrent()) {
    const counter = editor.getCounter();

    if (counter) {
      counter.querySelector('button').focus();
    }
  }

  if (scenario.activate && editor.list && isCurrent()) {
    const finding = editor.list.getVisibleFindings().find(scenario.activate[editor.notation]);

    const row = finding && [ ...editor.list.element.querySelectorAll('[data-finding-key]') ]
      .find((node) => node.getAttribute('data-finding-key') === finding.key);

    const button = row && row.querySelector('button');

    if (button) {
      if (moveFocus) {
        button.focus();
      }

      button.click();
    }
  }
}

// Show the scenario of the current state in a fresh editor.
async function show(isCurrent) {
  const scenario = findScenario(state.scenario);
  const precedence = findPrecedence(state.precedence);
  const rendering = findRendering(state.render);
  const tab = state.tab;
  const notation = NOTATIONS[tab];

  if (editor) {
    editor.destroy();
    editor = null;
  }

  for (const slot of Object.values(slots)) {
    slot.replaceChildren();
  }

  slots.panel.classList.remove('demo-panel--empty');

  const config = configOf(scenario, state.choices);

  layoutList(config.findingsList.collapsed);

  // The options are read when the editor starts.
  editor = await notation.mount(slots, {
    precedence: precedence.value,
    renderHook: rendering.hook,
    foreignSender: Boolean(scenario.foreignSender),
    config,
    onToggle
  });

  try {
    editor.setServerReachable(!scenario.serverUnreachable);

    await editor.importXML(notation.createXml(scenario.diagram));
    await editor.lint();

    // A newer request waits. Its editor replaces this one right away.
    if (!isCurrent()) {
      return;
    }

    const control = focusedControl();

    await present(scenario, isCurrent, !control);

    // Let the panel and the overlays settle before the state counts as shown.
    await new Promise((resolve) => setTimeout(resolve, 150));
    await nextFrame();

    // An activated row of the findings list opens an entry of the panel. The
    // panel focuses its field. Hand the focus back to the control.
    if (control && document.activeElement !== control && focusedControl() === null) {
      control.focus();
    }
  } catch (error) {
    console.error('The demo could not show the scenario.', error);
  }

  if (isCurrent()) {
    document.body.setAttribute('data-demo-precedence', precedence.id);
    document.body.setAttribute('data-demo-render', rendering.id);
    document.body.setAttribute('data-demo-ready', `${tab}:${scenario.id}`);
  }
}

// One scenario runs at a time. An editor is never destroyed in the middle of
// its import, and its scheduled updates never run on a destroyed editor. A
// request that arrives during a run starts after it. Only the latest request
// counts.
let running = null;

function apply() {
  run++;

  document.body.removeAttribute('data-demo-ready');

  render();

  if (running) {
    return running;
  }

  running = (async () => {
    let shown = 0;

    try {
      while (shown !== run) {
        shown = run;

        await show(() => shown === run);
      }
    } finally {
      running = null;
    }
  })();

  return running;
}

for (const scenario of SCENARIOS) {
  const option = document.createElement('option');

  option.value = scenario.id;
  option.textContent = scenario.label;

  scenarioSelect.append(option);
}

scenarioSelect.addEventListener('change', () => {
  state.scenario = scenarioSelect.value;

  // The recommended set starts as the file says.
  if (findScenario(state.scenario).recommended) {
    state.choices = noChoices();
  }

  apply();
});

function fillOptions(select, options, key) {
  for (const { id, label } of options) {
    const option = document.createElement('option');

    option.value = id;
    option.textContent = label;

    select.append(option);
  }

  select.addEventListener('change', () => {
    state[key] = select.value;

    apply();
  });
}

fillOptions(precedenceSelect, PRECEDENCES, 'precedence');
fillOptions(renderSelect, RENDERINGS, 'render');

function selectTab(tab) {
  state.tab = tab;

  apply();
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab.dataset.demoTab));

  // The tabs follow the tab pattern of the WAI-ARIA Authoring Practices.
  tab.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }

    const other = tabs.find((candidate) => candidate !== tab);

    other.focus();
    selectTab(other.dataset.demoTab);
  });
}

apply();
