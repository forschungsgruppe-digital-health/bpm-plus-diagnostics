// A synthetic host application for the integration matrix (issue #18).
//
// Every matrix case composes the complete library the way a host would. The
// host has a banner slot, a canvas, a properties panel and a findings list.
// The canvas also holds the import toast.
import { inject } from 'vitest';

import 'bpmn-js/dist/assets/diagram-js.css';

import '../../../../src/canvas/canvas.css';
import '../../../../src/findings-list/findings-list.css';
import '../../../../src/host/host.css';

import { PANEL_EVENT_MARKER, SERVICES } from '../../../../src/core/index.js';

import CanvasModule from '../../../../src/canvas/index.js';
import FindingsListModule from '../../../../src/findings-list/index.js';
import ImportModule from '../../../../src/import/index.js';
import PanelAdapterModule, {
  SET_DIAGNOSTICS_EVENT,
  SET_ERRORS_EVENT
} from '../../../../src/properties-panel/index.js';

import { createBanner, createImportToast } from '../../../../src/host/index.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../../../helpers/index.js';

import { messagesOf } from '../../support/panel-icons.js';

/**
 * Every module of the library that is a diagram-js module and needs no
 * further option. The lint sources are added per case.
 */
export const LIBRARY_MODULES = [ CanvasModule, FindingsListModule, ImportModule, PanelAdapterModule ];

/**
 * The switches of the host. The matrix covers every display next to other
 * extensions. The banner, the toast and the counter are off by default.
 */
export const EVERY_DISPLAY = Object.freeze({ banner: true, toast: true, counter: true });

const peers = inject('peers');

/** The name of the installed peer set, or `null` outside of a matrix job. */
export const peerSet = inject('peerSet');

const [ panelMajor, panelMinor ] = peers['@bpmn-io/properties-panel'].split('.').map(Number);

/**
 * `propertiesPanel.setDiagnostics` arrived in @bpmn-io/properties-panel
 * 3.56.0. Library code never reads a version. The tests do, to know what the
 * installed panel can render.
 */
export const hasSetDiagnostics = panelMajor > 3 || (panelMajor === 3 && panelMinor >= 56);

export async function waitFor(check, timeout = 3000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

// Long enough for the panel to render an event that it received.
export function settle(milliseconds = 150) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

const cleanups = [];

/**
 * Remove every host of a test. Call it in `afterEach`.
 */
export function removeHosts() {
  while (cleanups.length) {
    cleanups.pop()();
  }
}

/**
 * Create the DOM of the host application.
 *
 * @return {{ app: HTMLElement, bannerSlot: HTMLElement, canvas: HTMLElement, panel: HTMLElement, findings: HTMLElement }}
 */
export function createApp() {
  const app = document.createElement('div');

  app.className = 'bpd-test-app';
  app.style.cssText = 'width: 1200px; font-family: sans-serif;';

  const bannerSlot = document.createElement('div');

  const main = document.createElement('div');

  main.style.cssText = 'display: flex; height: 480px;';

  const canvas = document.createElement('div');

  canvas.style.cssText = 'position: relative; flex: 1 1 auto; height: 480px;';

  const panel = document.createElement('div');

  panel.style.cssText = 'flex: 0 0 300px; height: 480px; overflow: auto;';

  const findings = document.createElement('div');

  findings.style.cssText = 'height: 200px; overflow: auto;';

  main.append(canvas, panel);
  app.append(bannerSlot, main, findings);

  document.body.appendChild(app);

  cleanups.push(() => app.remove());

  return { app, bannerSlot, canvas, panel, findings };
}

/**
 * Bootstrap bpmn-js inside the host with the complete library and every display.
 *
 * @param {Object} [options]
 * @param {Object[]} [options.modules]   modules of other extensions, and the lint source of the case
 * @param {Object} [options.config]   further bpmn-js options
 * @param {string | false} [options.xml]   the diagram. `false` leaves the modeler empty.
 * @param {boolean} [options.withPanel]   whether `options.modules` holds a properties panel
 */
export async function bootstrapBpmnHost({ modules = [], config = {}, xml = simpleBpmn, withPanel = false } = {}) {
  const app = createApp();

  const editor = await bootstrapBpmnModeler({
    modules: [ ...modules, ...LIBRARY_MODULES ],
    config: {
      ...config,
      container: app.canvas,
      bpmPlusDiagnostics: { displays: EVERY_DISPLAY, ...config.bpmPlusDiagnostics },
      ...(withPanel ? { propertiesPanel: { parent: app.panel, ...config.propertiesPanel } } : {})
    }
  });

  const { get, modeler } = editor;

  const eventBus = get('eventBus');
  const diagnostics = get(SERVICES.CORE);

  // Every panel event that reaches the default priority, the one of the panel.
  const panelEvents = [];

  eventBus.on([ SET_ERRORS_EVENT, SET_DIAGNOSTICS_EVENT ], (event) => {
    panelEvents.push({ type: event.type, own: event[PANEL_EVENT_MARKER] === true });
  });

  const banner = createBanner({ container: app.bannerSlot, diagnostics, translate: get('translate') });

  const toast = createImportToast({ container: app.canvas, eventBus, translate: get('translate') });

  get(SERVICES.FINDINGS_LIST).mount(app.findings);

  cleanups.push(() => {
    banner.destroy();
    toast.destroy();
    editor.destroy();
  });

  if (xml) {
    await modeler.importXML(xml);
  }

  // The record starts with the imported diagram. While a diagram is being
  // imported the panel shows no element. A foreign sender that reacts to the
  // cleared selection then passes, as docs/properties-panel-adapter.md says.
  panelEvents.length = 0;

  const header = () => app.panel.querySelector('.bio-properties-panel-header-label');

  return {
    ...editor,
    ...app,
    eventBus,
    diagnostics,
    banner,
    toast,
    panelEvents,

    /** The markers of this library. */
    markers: () => [ ...app.canvas.querySelectorAll('.bpd-marker') ],

    markerOf: (elementId) => app.canvas.querySelector(
      `.djs-overlays[data-container-id="${elementId}"] .bpd-marker`
    ),

    /** Every overlay at an element, whoever drew it. */
    overlaysOf: (elementId) => [ ...app.canvas.querySelectorAll(
      `.djs-overlays[data-container-id="${elementId}"] .djs-overlay`
    ) ],

    counter: () => app.canvas.querySelector('.bpd-counter'),

    rows: () => [ ...app.findings.querySelectorAll('tbody tr') ],

    row: (key) => app.findings.querySelector(`tr[data-finding-key="${key}"]`),

    panelEntry: (entryId) => app.panel.querySelector(`[data-entry-id="${entryId}"]`),

    /** The message that the panel shows at an entry, or `null`. */
    panelMessage(entryId, severity = 'error') {
      const node = app.panel.querySelector(`[data-entry-id="${entryId}"] .bio-properties-panel-${severity}`);

      return node ? node.textContent : null;
    },

    // The panels of the `lowest` set register their `selection.changed`
    // listener after the first render. Select again until the panel follows.
    async select(elementId, name) {
      const selection = get('selection');
      const element = get('elementRegistry').get(elementId);

      await waitFor(() => {
        if (header() && header().textContent === name) {
          return true;
        }

        selection.select(null);
        selection.select(element);

        return false;
      });
    }
  };
}

/**
 * The severity and the icon of every message in a panel. A test that asks for it
 * imports the stylesheet `src/properties-panel/properties-panel.css`. This file does
 * not, because `test/browser/panel-icons.test.js` also needs a panel without it.
 *
 * @param {Element} panel
 *
 * @return {string[]}   for example `[ 'error: library' ]`
 */
export const panelIcons = (panel) => messagesOf(panel).map(({ severity, icons }) => (
  `${severity}: ${icons.map((icon) => icon.from).join(', ') || 'no icon'}`
));

/** Every button of the page with this text, in the order of the document. */
export const buttonsNamed = (text) => [ ...document.querySelectorAll('button') ].filter(
  (button) => button.textContent.trim() === text
);

export const elementFinding = (key, elementId, severity = 'error', extra = {}) => ({
  key,
  severity,
  scope: { type: 'element', elementId },
  message: `Synthetic ${severity} ${key}.`,
  ...extra
});

export const entryFinding = (key, elementId, entryId, severity = 'error', extra = {}) => ({
  key,
  severity,
  scope: { type: 'entry', elementId, entryId },
  message: `Synthetic ${severity} ${key}.`,
  ...extra
});

export const applicationFinding = (key, severity = 'warning', extra = {}) => ({
  key,
  severity,
  scope: { type: 'application' },
  message: `Synthetic ${severity} ${key}.`,
  ...extra
});
