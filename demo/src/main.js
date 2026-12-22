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

import './style.css';

import { ELEMENTS, createBpmnXml, createDmnXml } from './data.js';
import { SCENARIOS, findScenario } from './scenarios.js';

const NOTATIONS = {
  bpmn: {
    createXml: createBpmnXml,
    mount: async (slots) => (await import('./bpmn-editor.js')).mountBpmnEditor(slots)
  },
  dmn: {
    createXml: createDmnXml,
    mount: async (slots) => (await import('./dmn-editor.js')).mountDmnEditor(slots)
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
const hint = document.getElementById('demo-hint');
const main = document.getElementById('demo-main');

const params = new URLSearchParams(window.location.search);

const state = {
  tab: params.get('tab') === 'dmn' ? 'dmn' : 'bpmn',
  scenario: findScenario(params.get('scenario')).id
};

let editor = null;
let run = 0;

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

  scenarioSelect.value = state.scenario;
  hint.textContent = findScenario(state.scenario).hint;

  const url = new URL(window.location.href);

  url.searchParams.set('tab', state.tab);
  url.searchParams.set('scenario', state.scenario);

  window.history.replaceState(null, '', url);
}

// Put the display of the scenario in front. Every step uses the editor like
// a user would.
async function present(scenario, isCurrent) {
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

    if (marker) {
      marker.querySelector('button').focus();
    }
  }

  if (scenario.focusCounter && isCurrent()) {
    const counter = editor.getCounter();

    if (counter) {
      counter.querySelector('button').focus();
    }
  }

  if (scenario.activate && isCurrent()) {
    const finding = editor.list.getVisibleFindings().find(scenario.activate[editor.notation]);

    const row = finding && [ ...editor.list.element.querySelectorAll('[data-finding-key]') ]
      .find((node) => node.getAttribute('data-finding-key') === finding.key);

    const button = row && row.querySelector('button');

    if (button) {
      button.focus();
      button.click();
    }
  }
}

async function apply() {
  const token = ++run;
  const isCurrent = () => token === run;

  const scenario = findScenario(state.scenario);
  const notation = NOTATIONS[state.tab];

  document.body.removeAttribute('data-demo-ready');

  render();

  if (editor) {
    editor.destroy();
    editor = null;
  }

  for (const slot of Object.values(slots)) {
    slot.replaceChildren();
  }

  slots.panel.classList.remove('demo-panel--empty');

  const mounted = await notation.mount(slots);

  if (!isCurrent()) {
    mounted.destroy();

    return;
  }

  editor = mounted;

  try {
    editor.setServerReachable(!scenario.serverUnreachable);

    await editor.importXML(notation.createXml(scenario.diagram));

    if (!isCurrent()) {
      return;
    }

    await editor.lint();

    if (!isCurrent()) {
      return;
    }

    await present(scenario, isCurrent);

    // Let the panel and the overlays settle before the state counts as shown.
    await new Promise((resolve) => setTimeout(resolve, 150));
    await nextFrame();
  } catch (error) {
    console.error('The demo could not show the scenario.', error);
  }

  if (isCurrent()) {
    document.body.setAttribute('data-demo-ready', `${state.tab}:${scenario.id}`);
  }
}

for (const scenario of SCENARIOS) {
  const option = document.createElement('option');

  option.value = scenario.id;
  option.textContent = scenario.label;

  scenarioSelect.append(option);
}

scenarioSelect.addEventListener('change', () => {
  state.scenario = scenarioSelect.value;

  apply();
});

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
