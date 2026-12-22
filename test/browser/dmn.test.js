// The findings layer in dmn-js (issue #17, matrix case e).
//
// dmn-js runs one editor per view. These tests run the coordinator against
// the real manager, the real DRD and the real dmn-js-properties-panel. They
// run on both peer sets. The `lowest` set has dmn-js 17, a panel without
// `propertiesPanel.setDiagnostics` and dmnlint 0.2.0.
import { afterEach, describe, expect, inject, it } from 'vitest';

import { userEvent } from 'vitest/browser';

import { Linter } from 'dmnlint';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import { SERVICES, createDiagnosticsStore } from '../../src/core/index.js';

import CanvasModule from '../../src/canvas/index.js';
import PanelAdapterModule, { SET_ERRORS_EVENT } from '../../src/properties-panel/index.js';

import { createDmnDiagnostics, withDmnDiagnostics } from '../../src/dmn/index.js';
import { DMNLINT_FAILED_KEY, DMNLINT_SOURCE } from '../../src/dmnlint/index.js';

import 'dmn-js/dist/assets/diagram-js.css';
import 'dmn-js/dist/assets/dmn-js-shared.css';
import 'dmn-js/dist/assets/dmn-js-drd.css';

import '../../src/canvas/canvas.css';
import '../../src/findings-list/findings-list.css';

import { bootstrapDmnModeler, simpleDmn } from '../helpers/index.js';

import {
  EMPTY_ENTRY_MESSAGE,
  LITERAL_MESSAGE,
  UNCHECKED_MESSAGE,
  dmnlintConfig,
  dmnlintResolver
} from '../fixtures/dmnlint.js';

// `setDiagnostics` arrived in @bpmn-io/properties-panel 3.56.0. Library code
// never reads a version. The test does, to know what the panel can render.
const [ major, minor ] = inject('peers')['@bpmn-io/properties-panel'].split('.').map(Number);

const hasDiagnostics = major > 3 || (major === 3 && minor >= 56);

const hosts = [];

// The hosts of a test never leak into the next one.
afterEach(() => {
  while (hosts.length) {
    hosts.pop().remove();
  }
});

async function waitFor(check, timeout = 3000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function createHost(className, style = {}) {
  const host = document.createElement('div');

  host.className = className;

  Object.assign(host.style, style);

  document.body.append(host);

  hosts.push(host);

  return host;
}

/**
 * A dmn-js modeler with the findings layer in every view.
 *
 * @param {Object} [options]
 * @param {boolean} [options.panel]   add dmn-js-properties-panel and the panel adapter to the DRD
 * @param {Object} [options.dmnlint]   the linter options. `false` turns the linter off.
 */
async function bootstrap({ panel = false, dmnlint } = {}) {
  const store = createDiagnosticsStore();

  const parent = panel ? createHost('bpd-test-panel', { width: '300px', height: '400px', overflow: 'auto' }) : null;

  const config = withDmnDiagnostics(
    panel
      ? {
        drd: {
          additionalModules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
          propertiesPanel: { parent },

          // dmn-js-properties-panel has no `getEntryId`. A lint finding
          // names no entry. The fallback shows it at the name.
          bpmPlusDiagnostics: { propertiesPanel: { fallbackEntryId: 'name' } }
        }
      }
      : {},
    { store, modules: { drd: panel ? [ CanvasModule, PanelAdapterModule ] : [ CanvasModule ] } }
  );

  const editor = await bootstrapDmnModeler({ config });

  const diagnostics = createDmnDiagnostics(editor.modeler, {
    store,
    dmnlint: dmnlint === false
      ? undefined
      : { Linter, config: dmnlintConfig, resolver: dmnlintResolver, debounce: 20, ...dmnlint }
  });

  await editor.modeler.importXML(simpleDmn);

  if (dmnlint !== false) {
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length);
  }

  const markers = () => [ ...editor.container.querySelectorAll('.bpd-marker') ];

  const panelMessage = (entryId, kind = 'error') => {
    const node = parent.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-${kind}`);

    return node ? node.textContent : null;
  };

  // The panels of the `lowest` set listen to the selection after their first
  // render only. Select again until the panel shows the element.
  const showInPanel = async (elementId, label) => {
    const header = () => parent.querySelector('.bio-properties-panel-header-label');

    await waitFor(() => {
      if (header() && header().textContent === label) {
        return true;
      }

      const selection = editor.get('selection');

      selection.select(null);
      selection.select(editor.get('elementRegistry').get(elementId));

      return false;
    });
  };

  return { ...editor, store, diagnostics, parent, markers, panelMessage, showInPanel };
}

function keysOf(findings) {
  return findings.map((finding) => finding.key).sort();
}

const KEYS = [
  `bpd-empty-entry:InputEntry_2:${EMPTY_ENTRY_MESSAGE}`,
  `bpd-literal:LiteralExpression_1:${LITERAL_MESSAGE}`,
  `bpd-unchecked:Decision_Literal:${UNCHECKED_MESSAGE}`,
  `bpd-unchecked:Decision_Table:${UNCHECKED_MESSAGE}`
];

function rowOf(host, message, elementLabel) {
  return [ ...host.querySelectorAll('tbody tr') ].find(
    (row) => row.textContent.includes(message) && row.children[1].textContent === elementLabel
  );
}

describe('dmnlint findings in dmn-js', () => {

  it('reports the lint results as findings of the source dmnlint', async () => {
    const { store, get } = await bootstrap();

    const findings = store.getBySource(DMNLINT_SOURCE);

    expect(keysOf(findings)).toEqual(KEYS);
    expect(store.getSources()).toEqual([ DMNLINT_SOURCE ]);

    // The view reads the same store.
    expect(get('bpmPlusDiagnostics').getStore()).toBe(store);

    const byKey = Object.fromEntries(findings.map((finding) => [ finding.key, finding ]));

    expect(byKey[KEYS[3]]).toMatchObject({
      source: 'dmnlint',
      severity: 'error',
      scope: { type: 'element', elementId: 'Decision_Table' },
      message: UNCHECKED_MESSAGE,
      report: { rule: 'bpd-unchecked', id: 'Decision_Table', category: 'error' }
    });

    // A part of a decision table is shown at its decision.
    expect(byKey[KEYS[0]]).toMatchObject({
      severity: 'warning',
      scope: { type: 'element', elementId: 'Decision_Table' },
      report: { id: 'InputEntry_2', category: 'warn' }
    });

    expect(byKey[KEYS[1]]).toMatchObject({
      scope: { type: 'element', elementId: 'Decision_Literal' },
      report: { id: 'LiteralExpression_1' }
    });
  });

  it('lints again after a change in the DRD', async () => {
    const { store, get } = await bootstrap();

    get('modeling').updateProperties(get('elementRegistry').get('Decision_Table'), { name: 'Checked synthetic decision' });

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 3);

    expect(keysOf(store.getAll())).toEqual(KEYS.slice(0, 3));
  });

  it('lints again after a change in the literal expression view', async () => {
    const { store, openView, modeler } = await bootstrap();

    const viewer = await openView('Decision_Literal');

    const decision = modeler.getActiveView().element;

    viewer.get('modeling').editDecisionName('Checked synthetic literal');

    expect(decision.name).toBe('Checked synthetic literal');

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 3);

    expect(keysOf(store.getAll())).toEqual([ KEYS[0], KEYS[1], KEYS[3] ]);
  });

  it('reports a linter that fails as a finding', async () => {
    const { store } = await bootstrap({
      dmnlint: {
        config: { rules: { 'bpd-unknown': 'error' } }
      }
    });

    expect(store.getBySource(DMNLINT_SOURCE)).toMatchObject([
      {
        key: DMNLINT_FAILED_KEY,
        severity: 'error',
        scope: { type: 'diagram' },
        message: 'The diagram could not be linted.'
      }
    ]);
  });
});

describe('markers in the DRD', () => {

  it('marks the DRD elements with findings', async () => {
    const { get, markers } = await bootstrap();

    expect(markers()).toHaveLength(2);

    const markersService = get(SERVICES.MARKERS);

    const table = markersService.getMarker('Decision_Table');
    const literal = markersService.getMarker('Decision_Literal');

    expect(table.dataset.severity).toBe('error');
    expect(table.querySelector('button').getAttribute('aria-label')).toBe('1 error, 1 warning');
    expect(literal.querySelector('button').getAttribute('aria-label')).toBe('1 error, 1 warning');
    expect(markersService.getMarker('InputData_1')).toBeNull();

    const shape = get('elementRegistry').getGraphics('Decision_Table').querySelector('.djs-visual > rect')
      .getBoundingClientRect();

    const box = table.getBoundingClientRect();

    expect(box.width).toBeGreaterThan(0);
    expect(Math.abs(box.left + box.width / 2 - shape.right)).toBeLessThanOrEqual(2);
    expect(Math.abs(box.top + box.height / 2 - shape.top)).toBeLessThanOrEqual(2);
  });

  it('keeps the findings and shows the markers again after a view switch', async () => {
    const { store, openView, markers } = await bootstrap();

    const before = store.getAll();

    expect(markers()).toHaveLength(2);

    const table = await openView('decisionTable');

    // Decision tables and expressions get no highlight.
    expect(markers()).toHaveLength(0);
    expect(document.querySelectorAll('[class*="bpd-"]:not(.bpd-test-container)')).toHaveLength(0);

    expect(table.get('bpmPlusDiagnostics').getAll()).toEqual(before);
    expect(table.get('bpmPlusDiagnostics').getByElement('Decision_Table')).toHaveLength(2);

    const literal = await openView('Decision_Literal');

    expect(literal.get('bpmPlusDiagnostics').getAll()).toEqual(before);

    const drd = await openView('drd');

    expect(store.getAll()).toEqual(before);
    expect(markers()).toHaveLength(2);
    expect(drd.get(SERVICES.MARKERS).getMarker('Decision_Table').dataset.severity).toBe('error');
  });

  it('shows a finding that arrives while another view is open', async () => {
    const { store, openView, markers } = await bootstrap({ dmnlint: false });

    await openView('decisionTable');

    store.set('synthetic', [
      {
        key: 'synthetic:input',
        severity: 'info',
        scope: { type: 'element', elementId: 'InputData_1' },
        message: 'Synthetic hint at the input data.'
      }
    ]);

    expect(markers()).toHaveLength(0);

    const drd = await openView('drd');

    expect(markers()).toHaveLength(1);
    expect(drd.get(SERVICES.MARKERS).getMarker('InputData_1').dataset.severity).toBe('info');
  });
});

describe('findings list across the views', () => {

  it('opens the view of the affected decision before it selects', async () => {
    const host = createHost('bpd-test-list', { width: '880px', height: '220px' });

    const { modeler, diagnostics, get } = await bootstrap();

    const activated = [];

    diagnostics.mountFindingsList(host, {
      onActivate: (finding, result) => activated.push(result)
    });

    // The labels come from the model. They do not depend on the open view.
    expect([ ...host.querySelectorAll('tbody tr') ].map((row) => row.children[1].textContent)).toEqual([
      'Synthetic table decision',
      'Synthetic literal decision',
      'Synthetic table decision',
      'Synthetic literal decision'
    ]);

    // A rule of the decision table. The DRD has no shape for it.
    rowOf(host, EMPTY_ENTRY_MESSAGE, 'Synthetic table decision').querySelector('button').focus();

    await userEvent.keyboard('{Enter}');

    await waitFor(() => activated.length === 1);

    expect(modeler.getActiveView()).toMatchObject({ type: 'decisionTable', id: 'Decision_Table' });
    expect(activated[0]).toMatchObject({ opened: true, selected: false, element: null });

    // The list belongs to no view. It stays.
    expect(host.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(rowOf(host, EMPTY_ENTRY_MESSAGE, 'Synthetic table decision').getAttribute('aria-current')).toBe('true');

    // The expression of the other decision.
    await userEvent.click(rowOf(host, LITERAL_MESSAGE, 'Synthetic literal decision').querySelector('button'));

    await waitFor(() => activated.length === 2);

    expect(modeler.getActiveView()).toMatchObject({ type: 'literalExpression', id: 'Decision_Literal' });

    // A decision itself. The DRD draws it.
    await userEvent.click(rowOf(host, UNCHECKED_MESSAGE, 'Synthetic literal decision').querySelector('button'));

    await waitFor(() => activated.length === 3);

    expect(modeler.getActiveView().type).toBe('drd');
    expect(activated[2]).toMatchObject({ opened: true, selected: true, scrolled: true });
    expect(get('selection').get()).toEqual([ get('elementRegistry').get('Decision_Literal') ]);
    expect(activated[2].element).toBe(get('elementRegistry').get('Decision_Literal'));

    // The same view again. Nothing is opened.
    await userEvent.click(rowOf(host, UNCHECKED_MESSAGE, 'Synthetic table decision').querySelector('button'));

    await waitFor(() => activated.length === 4);

    expect(activated[3]).toMatchObject({ opened: false, selected: true });
    expect(get('selection').get()).toEqual([ get('elementRegistry').get('Decision_Table') ]);
  });

  it('opens the entry of dmn-js-properties-panel after it opened the DRD', async () => {
    const host = createHost('bpd-test-list', { width: '880px', height: '220px' });

    const { modeler, diagnostics, openView, parent } = await bootstrap({ panel: true });

    diagnostics.mountFindingsList(host);

    await openView('decisionTable');

    await userEvent.click(rowOf(host, UNCHECKED_MESSAGE, 'Synthetic table decision').querySelector('button'));

    await waitFor(() => modeler.getActiveView().type === 'drd');

    const entry = () => parent.querySelector('[data-entry-id="name"]');

    await waitFor(() => entry() && entry().contains(document.activeElement));
  });
});

describe('collapsible findings list across the views', () => {

  it('stays collapsed in every view and shows a DRG element inside the canvas after a switch', async () => {
    const host = createHost('bpd-test-list', { width: '880px', height: '220px' });

    const editor = await bootstrap();
    const { diagnostics, modeler, container, get, openView } = editor;

    const list = diagnostics.mountFindingsList(host, {
      collapsible: true,

      // The host gives the space of the list to dmn-js.
      onToggle({ collapsed }) {
        container.style.height = collapsed ? '600px' : '300px';
      }
    });

    const body = host.querySelector('.bpd-list__body');

    list.setCollapsed(true);

    // The decision lies at the bottom of the high canvas.
    const decision = get('elementRegistry').get('Decision_Table');

    get('canvas').viewbox({ x: decision.x - 100, y: decision.y - 450, width: 900, height: 600 });

    // The decision table has no canvas. The list expands while it is open.
    await openView('decisionTable');

    expect(list.isCollapsed()).toBe(true);
    expect(getComputedStyle(body).display).toBe('none');

    list.setCollapsed(false);

    await userEvent.click(rowOf(host, UNCHECKED_MESSAGE, 'Synthetic table decision').querySelector('button'));

    await waitFor(() => modeler.getActiveView().type === 'drd' && get('selection').get().length === 1);

    const inside = () => {
      const canvas = get('canvas');
      const box = canvas.getGraphics(get('elementRegistry').get('Decision_Table')).getBoundingClientRect();
      const frame = container.getBoundingClientRect();

      return box.top >= frame.top && box.bottom <= frame.bottom;
    };

    await waitFor(inside);

    expect(list.isCollapsed()).toBe(false);
  });

  it('lets the DRD read its size after a toggle', async () => {
    const host = createHost('bpd-test-list', { width: '880px', height: '220px' });

    const { diagnostics, container, get } = await bootstrap({ dmnlint: false });

    container.style.height = '300px';
    get('canvas').resized();

    const list = diagnostics.mountFindingsList(host, {
      collapsible: true,
      onToggle({ collapsed }) {
        container.style.height = collapsed ? '600px' : '300px';
      }
    });

    const before = get('canvas').viewbox().outer.height;

    list.toggle();

    expect(get('canvas').viewbox().outer.height).toBe(before + 300);

    list.toggle();

    expect(get('canvas').viewbox().outer.height).toBe(before);
  });
});

describe('panel adapter with dmn-js-properties-panel', () => {

  it('shows a lint error at the fallback entry without getEntryId', async () => {
    const { get, panelMessage, showInPanel } = await bootstrap({ panel: true });

    // No version of dmn-js-properties-panel resolves a path to an entry.
    expect(get('propertiesPanel').getEntryId).toBeUndefined();

    await showInPanel('Decision_Table', 'Synthetic table decision');

    // The entry shows the most severe finding of the decision. On the `lowest`
    // set it arrives through `propertiesPanel.setErrors`.
    await waitFor(() => panelMessage('name') === UNCHECKED_MESSAGE);
  });

  it('shows a warning where the panel knows setDiagnostics', async () => {
    const { store, panelMessage, showInPanel } = await bootstrap({ panel: true, dmnlint: false });

    store.set('synthetic', [
      {
        key: 'synthetic:id',
        severity: 'warning',
        scope: { type: 'entry', elementId: 'Decision_Table', entryId: 'id' },
        message: 'Synthetic warning at the id.'
      },
      {
        key: 'synthetic:name',
        severity: 'error',
        scope: { type: 'entry', elementId: 'Decision_Table', entryId: 'name' },
        message: 'Synthetic error at the name.'
      }
    ]);

    await showInPanel('Decision_Table', 'Synthetic table decision');

    await waitFor(() => panelMessage('name') === 'Synthetic error at the name.');

    if (hasDiagnostics) {
      await waitFor(() => panelMessage('id', 'warning') === 'Synthetic warning at the id.');
    } else {

      // The legacy channel carries errors only. The warning stays in the
      // store, in the canvas and in the list.
      expect(panelMessage('id', 'warning')).toBeNull();
      expect(panelMessage('id')).toBeNull();
      expect(store.getAll()).toHaveLength(2);
    }
  });

  it('shows the findings again after a view switch', async () => {
    const { openView, panelMessage, showInPanel, parent } = await bootstrap({ panel: true });

    await showInPanel('Decision_Table', 'Synthetic table decision');
    await waitFor(() => panelMessage('name') === UNCHECKED_MESSAGE);

    await openView('decisionTable');
    await openView('drd');

    await showInPanel('Decision_Literal', 'Synthetic literal decision');
    await waitFor(() => panelMessage('name') === UNCHECKED_MESSAGE);

    expect(parent.querySelectorAll('[data-entry-id="name"] .bio-properties-panel-error')).toHaveLength(1);
  });

  it('keeps a foreign panel message in its own view', async () => {
    const { store, get, openView, panelMessage, showInPanel } = await bootstrap({ panel: true, dmnlint: false });

    await showInPanel('Decision_Table', 'Synthetic table decision');

    get('eventBus').fire(SET_ERRORS_EVENT, { errors: { id: 'Foreign error at the id.' } });

    await waitFor(() => panelMessage('id') === 'Foreign error at the id.');

    expect(store.getBySource('external')).toHaveLength(1);

    // The message describes the panel of the DRD. It leaves with that view.
    const table = await openView('decisionTable');

    expect(store.getBySource('external')).toEqual([]);
    expect(table.get('bpmPlusDiagnostics').getByElement('Decision_Table')).toEqual([]);
  });
});

describe('destroy', () => {

  it('stops every source when dmn-js is destroyed', async () => {
    const { store, diagnostics, get, destroy } = await bootstrap();

    const service = get('bpmPlusDiagnostics');

    expect(store.getAll()).toHaveLength(4);

    destroy();

    expect(diagnostics.isDestroyed()).toBe(true);

    // The store belongs to the host. It keeps the findings.
    expect(store.getAll()).toHaveLength(4);

    // A late producer of a destroyed view changes nothing.
    expect(service.set('late', [ { key: 'late', severity: 'info', scope: { type: 'diagram' }, message: 'Late.' } ]))
      .toBe(false);
    expect(service.clearAll()).toBe(false);
    expect(store.getAll()).toHaveLength(4);

    await expect(diagnostics.dmnlint.lint()).resolves.toBeDefined();

    expect(store.getAll()).toHaveLength(4);
  });
});
