// A real bpmn-js or dmn-js panel with messages, for the tests of the stylesheet
// `src/properties-panel/properties-panel.css` (issues #73 and #85).
//
// The stylesheets are loaded per test. So the same panel can show what it looks
// like without the stylesheet of the library, and in every order of the files.
import { expect } from 'vitest';
import { page } from 'vitest/browser';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import bpmnPanelStyles from '@bpmn-io/properties-panel/dist/assets/properties-panel.css?inline';
import dmnPanelStyles from 'dmn-js-properties-panel/dist/assets/properties-panel.css?inline';

import libraryStyles from '../../../src/properties-panel/properties-panel.css?inline';

import PanelAdapterModule, { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';

import { bootstrapBpmnModeler, bootstrapDmnModeler, simpleBpmn, simpleDmn } from '../../helpers/index.js';

import { hasSetDiagnostics, settle, waitFor } from '../matrix/support/host.js';

import { MESSAGES } from './panel-icons.js';

export { bpmnPanelStyles, dmnPanelStyles, libraryStyles };

export const SEVERITIES = [ 'error', 'warning', 'info' ];

/** The severities that the panel of the installed peer set can show. */
export const SHOWN_SEVERITIES = hasSetDiagnostics ? SEVERITIES : [ 'error' ];

export const LONG_MESSAGE =
  'Synthetic message that is long enough to need several lines in the narrow column of the properties panel.';

const cleanups = [];

/** Undo everything that a test added to the page. Call it in `afterEach`. */
export function cleanUp() {
  while (cleanups.length) {
    cleanups.pop()();
  }
}

export function onCleanUp(callback) {
  cleanups.push(callback);
}

export function addStyles(css) {
  const style = document.createElement('style');

  style.textContent = css;
  document.head.append(style);
  onCleanUp(() => style.remove());

  return style;
}

export function createSlot(style) {
  const slot = document.createElement('div');

  slot.style.cssText = style;
  document.body.append(slot);
  onCleanUp(() => slot.remove());

  return slot;
}

const slotStyle = (width) => `position: relative; width: ${width}px; height: 460px; overflow: auto;`;

async function createBpmnPanel(modules, config, width) {
  const parent = createSlot(slotStyle(width));

  const { get } = await bootstrapBpmnModeler({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, ...modules ],
    xml: simpleBpmn,
    config: { propertiesPanel: { parent }, bpmPlusDiagnostics: config }
  });

  return { get, parent, elementId: 'Task_1', label: 'Synthetic task' };
}

async function createDmnPanel(modules, config, width) {
  const parent = createSlot(slotStyle(width));

  const { get } = await bootstrapDmnModeler({
    modules: { drd: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule, ...modules ] },
    xml: simpleDmn,
    config: { drd: { propertiesPanel: { parent }, bpmPlusDiagnostics: config } }
  });

  return { get, parent, elementId: 'Decision_Table', label: 'Synthetic table decision' };
}

export const NOTATIONS = {
  BPMN: { create: createBpmnPanel, styles: bpmnPanelStyles },
  DMN: { create: createDmnPanel, styles: dmnPanelStyles }
};

/**
 * A panel that shows its element.
 *
 * @param {'BPMN' | 'DMN'} notation
 * @param {Object} [options]
 * @param {boolean} [options.library]   load the stylesheet of the library
 * @param {boolean} [options.libraryFirst]   load it before the stylesheet of the panel
 * @param {string} [options.styles]   the stylesheet of the panel. The default is the one of the notation.
 * @param {boolean} [options.adapter]   add the panel adapter. Without it only foreign messages arrive.
 * @param {Object[]} [options.modules]   more diagram-js modules
 * @param {Object} [options.config]   `config.bpmPlusDiagnostics`
 * @param {number} [options.width]   the width of the panel in pixels
 */
export async function bootstrapPanel(notation, options = {}) {
  const { library = true, libraryFirst = false, adapter = true, modules = [], config = {}, width = 300 } = options;
  const { create, styles } = NOTATIONS[notation];

  const files = [ options.styles || styles, ...(library ? [ libraryStyles ] : []) ];

  (libraryFirst ? files.reverse() : files).forEach(addStyles);

  const panel = await create([ ...(adapter ? [ PanelAdapterModule ] : []), ...modules ], config, width);

  const { get, parent, elementId, label } = panel;

  const header = () => parent.querySelector('.bio-properties-panel-header-label');

  // The panels of the `lowest` set listen to the selection after their first
  // render only. Select again until the panel shows the element.
  await waitFor(() => {
    if (header() && header().textContent === label) {
      return true;
    }

    get('selection').select(null);
    get('selection').select(get('elementRegistry').get(elementId));

    return false;
  });

  const entry = (entryId) => parent.querySelector(`[data-entry-id="${entryId}"]`);

  return {
    ...panel,
    entry,

    messageOf: (entryId) => entry(entryId).querySelector(MESSAGES),

    /** Send a foreign map, the way another extension does. */
    async send(diagnostics) {
      if (hasSetDiagnostics) {
        get('eventBus').fire(SET_DIAGNOSTICS_EVENT, {
          diagnostics: Object.fromEntries(Object.entries(diagnostics).map(([ id, value ]) => [ id, [ value ] ]))
        });
      } else {
        get('eventBus').fire(SET_ERRORS_EVENT, {
          errors: Object.fromEntries(Object.entries(diagnostics).map(([ id, { message } ]) => [ id, message ]))
        });
      }

      await settle();
      await openGroups(parent);
      await settle();

      for (const message of parent.querySelectorAll(MESSAGES)) {
        expect(message.getBoundingClientRect().width).toBeGreaterThan(100);
      }
    }
  };
}

// A closed group, a closed list group and a closed item, each with its header.
const CLOSED = {
  '.bio-properties-panel-group-entries:not(.open)': '.bio-properties-panel-group-header',
  '.bio-properties-panel-list:not(.open)': '.bio-properties-panel-group-header',
  '.bio-properties-panel-collapsible-entry-entries:not(.open)': '.bio-properties-panel-collapsible-entry-header'
};

/**
 * Open every group and every item. An entry in a closed one takes no room.
 *
 * One click per step. The panel 3.35.1 loses a click that follows another one
 * before it rendered.
 */
export async function openGroups(parent) {
  await waitFor(() => {
    for (const [ closed, header ] of Object.entries(CLOSED)) {
      const node = [ ...parent.querySelectorAll(closed) ].find((candidate) => candidate.childElementCount);

      if (node) {
        node.parentNode.querySelector(header).click();

        return false;
      }
    }

    return true;
  });
}

/** The rectangles of the lines of the text in a message, without the action. */
export function linesOf(message) {
  const text = message.querySelector('.bio-properties-panel-diagnostic-message') || message;
  const range = document.createRange();

  range.selectNodeContents(text);

  return [ ...range.getClientRects() ].filter((box) => box.width > 0);
}

/**
 * The rectangle of the icon in a left-to-right panel. Generated content has no
 * node, so this computes it.
 */
export function iconBoxOf(message) {
  const style = getComputedStyle(message);
  const before = getComputedStyle(message, '::before');
  const box = message.getBoundingClientRect();

  const sum = (...values) => values.reduce((total, value) => total + parseFloat(value), 0);

  const left = box.left + sum(style.borderLeftWidth, style.paddingLeft, before.marginLeft);
  const top = box.top + sum(style.borderTopWidth, style.paddingTop, before.marginTop);

  return { left, top, right: left + parseFloat(before.width), bottom: top + parseFloat(before.height) };
}

/** The first opaque background of a node or behind it. */
export function backgroundBehind(node) {
  for (let current = node; current; current = current.parentElement) {
    const { backgroundColor } = getComputedStyle(current);

    if (!/^rgba\(.*, 0\)$/.test(backgroundColor)) {
      return backgroundColor;
    }
  }

  return 'rgb(255, 255, 255)';
}

export const channelsOf = (colour) => colour.match(/[\d.]+/g).slice(0, 3).map(Number);

function luminance(channels) {
  const [ r, g, b ] = channels.map((value) => {
    const channel = value / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio of WCAG 2.2 between two lists of channels from 0 to 255. */
export function contrast(a, b) {
  const [ lighter, darker ] = [ luminance(a), luminance(b) ].sort((x, y) => y - x);

  return (lighter + 0.05) / (darker + 0.05);
}

/** The contrast ratio between two computed colours. */
export const contrastOf = (a, b) => contrast(channelsOf(a), channelsOf(b));

/**
 * The pixels of an element as the browser paints them at 100 percent zoom.
 *
 * @param {HTMLElement} element
 *
 * @return {Promise<{ width: number, height: number, at: (x: number, y: number) => number[] }>}
 */
export async function pixelsOf(element) {
  const base64 = await page.screenshot({ element, save: false });
  const image = new Image();

  image.src = `data:image/png;base64,${base64}`;
  await image.decode();

  const canvas = document.createElement('canvas');

  canvas.width = image.width;
  canvas.height = image.height;

  const context = canvas.getContext('2d');

  context.drawImage(image, 0, 0);

  return {
    width: image.width,
    height: image.height,
    at: (x, y) => [ ...context.getImageData(x, y, 1, 1).data ].slice(0, 3)
  };
}
