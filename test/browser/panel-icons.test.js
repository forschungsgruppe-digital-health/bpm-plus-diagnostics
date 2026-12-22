// The severity icons of the properties panel, in the real bpmn-js and dmn-js
// panels (issue #73).
//
// The stylesheet of the library is loaded per test. So the same panel can show
// what it looks like without the import. The tests run on both peer sets. The
// panels of the `lowest` set render errors only and have no wrapper around the
// text of a message.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cdp, page } from 'vitest/browser';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';

import bpmnPanelStyles from '@bpmn-io/properties-panel/dist/assets/properties-panel.css?inline';
import dmnPanelStyles from 'dmn-js-properties-panel/dist/assets/properties-panel.css?inline';

import canvasStyles from '../../src/canvas/canvas.css?inline';
import listStyles from '../../src/findings-list/findings-list.css?inline';
import hostStyles from '../../src/host/host.css?inline';
import iconStyles from '../../src/properties-panel/properties-panel.css?inline';

import * as canvasIcons from '../../src/canvas/icons.js';
import * as listIcons from '../../src/findings-list/icons.js';
import * as hostIcons from '../../src/host/icons.js';

import { SERVICES } from '../../src/core/index.js';
import PanelAdapterModule, { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../src/properties-panel/index.js';

import { bootstrapBpmnModeler, bootstrapDmnModeler, simpleBpmn, simpleDmn } from '../helpers/index.js';

import { applicationFinding, entryFinding, hasSetDiagnostics, settle, waitFor } from './matrix/support/host.js';
import { ICON_COLOURS, MESSAGES, iconsOf, messagesOf } from './support/panel-icons.js';

const SEVERITIES = [ 'error', 'warning', 'info' ];

const LONG = 'Synthetic message that is long enough to need several lines in the narrow column of the properties panel.';

const cleanups = [];

afterEach(async () => {
  while (cleanups.length) {
    cleanups.pop()();
  }

  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

function addStyles(css) {
  const style = document.createElement('style');

  style.textContent = css;
  document.head.append(style);
  cleanups.push(() => style.remove());

  return style;
}

function createSlot(style) {
  const slot = document.createElement('div');

  slot.style.cssText = style;
  document.body.append(slot);
  cleanups.push(() => slot.remove());

  return slot;
}

const PANEL = 'position: relative; width: 300px; height: 460px; overflow: auto;';

async function createBpmnPanel(modules, config) {
  const parent = createSlot(PANEL);

  const { get } = await bootstrapBpmnModeler({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, ...modules ],
    xml: simpleBpmn,
    config: { propertiesPanel: { parent }, bpmPlusDiagnostics: config }
  });

  return { get, parent, elementId: 'Task_1', label: 'Synthetic task' };
}

async function createDmnPanel(modules, config) {
  const parent = createSlot(PANEL);

  const { get } = await bootstrapDmnModeler({
    modules: { drd: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule, ...modules ] },
    xml: simpleDmn,
    config: { drd: { propertiesPanel: { parent }, bpmPlusDiagnostics: config } }
  });

  return { get, parent, elementId: 'Decision_Table', label: 'Synthetic table decision' };
}

const NOTATIONS = {
  BPMN: { create: createBpmnPanel, styles: bpmnPanelStyles },
  DMN: { create: createDmnPanel, styles: dmnPanelStyles }
};

/**
 * A panel that shows its element.
 *
 * @param {'BPMN' | 'DMN'} notation
 * @param {Object} [options]
 * @param {boolean} [options.icons]   load the stylesheet of the library
 * @param {boolean} [options.adapter]   add the panel adapter. Without it only foreign messages arrive.
 * @param {Object} [options.config]   `config.bpmPlusDiagnostics`
 */
async function bootstrap(notation, { icons = true, adapter = true, config = {} } = {}) {
  const { create, styles } = NOTATIONS[notation];

  addStyles(styles);

  if (icons) {
    addStyles(iconStyles);
  }

  const panel = await create(adapter ? [ PanelAdapterModule ] : [], config);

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

/**
 * Open every group. An entry in a closed group has no box.
 *
 * One click per step. The panel 3.35.1 loses a click that follows another one
 * before it rendered.
 */
async function openGroups(parent) {
  await waitFor(() => {
    const closed = parent.querySelector('.bio-properties-panel-group-entries:not(.open)');

    if (closed) {
      closed.parentNode.querySelector('.bio-properties-panel-group-header').click();
    }

    return !closed;
  });
}

/** The boxes of the lines of the text in a message, without the action. */
function linesOf(message) {
  const text = message.querySelector('.bio-properties-panel-diagnostic-message') || message;
  const range = document.createRange();

  range.selectNodeContents(text);

  return [ ...range.getClientRects() ].filter((box) => box.width > 0);
}

/** The box of the icon. Generated content has no node, so this computes it. */
function iconBoxOf(message) {
  const style = getComputedStyle(message);
  const before = getComputedStyle(message, '::before');
  const box = message.getBoundingClientRect();

  const left = box.left + parseFloat(style.paddingLeft) + parseFloat(before.marginLeft);
  const top = box.top + parseFloat(style.paddingTop) + parseFloat(before.marginTop);

  return { left, top, right: left + parseFloat(before.width), bottom: top + parseFloat(before.height) };
}

/** The first opaque background behind a node. */
function backgroundBehind(node) {
  for (let current = node; current; current = current.parentElement) {
    const { backgroundColor } = getComputedStyle(current);

    if (!/^rgba\(.*, 0\)$/.test(backgroundColor)) {
      return backgroundColor;
    }
  }

  return 'rgb(255, 255, 255)';
}

const channelsOf = (colour) => colour.match(/[\d.]+/g).slice(0, 3).map(Number);

function luminance(channels) {
  const [ r, g, b ] = channels.map((value) => {
    const channel = value / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [ lighter, darker ] = [ luminance(a), luminance(b) ].sort((x, y) => y - x);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * The pixels of an element as the browser paints them at 100 percent zoom.
 *
 * @param {HTMLElement} element
 *
 * @return {Promise<{ width: number, height: number, at: (x: number, y: number) => number[] }>}
 */
async function pixelsOf(element) {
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

for (const notation of Object.keys(NOTATIONS)) {

  describe(`severity icons in the ${notation} panel`, () => {

    it('shows exactly one icon per message, for own findings and for messages of another extension', async () => {
      const panel = await bootstrap(notation);

      panel.get(SERVICES.CORE).set('sample', [ entryFinding('own', panel.elementId, 'name') ]);

      await panel.send({ id: { severity: hasSetDiagnostics ? 'warning' : 'error', message: 'Synthetic foreign message.' } });

      const messages = messagesOf(panel.parent);

      expect(messages.map(({ severity, text }) => [ severity, text ]).sort()).toEqual([
        [ 'error', 'Synthetic error own.' ],
        [ hasSetDiagnostics ? 'warning' : 'error', 'Synthetic foreign message.' ]
      ].sort());

      for (const { severity, icons } of messages) {
        expect(icons).toHaveLength(1);
        expect(icons[0]).toMatchObject({ from: 'library', colour: ICON_COLOURS[severity] });
        expect(icons[0].path).toMatch(/^path\(evenodd, "/);
      }
    });

    // The icon of the panel for an info gives way.
    it.skipIf(!hasSetDiagnostics)('shows exactly one icon at a mirrored hint', async () => {
      const panel = await bootstrap(notation, {
        config: { propertiesPanel: { mirror: [ { source: 'sample', entryIds: [ 'name' ] } ] } }
      });

      panel.get(SERVICES.CORE).set('sample', [ applicationFinding('server') ]);

      await waitFor(() => panel.messageOf('name'));

      await openGroups(panel.parent);

      await settle();

      const [ svg, ...others ] = panel.messageOf('name').querySelectorAll('svg');

      expect(panel.messageOf('name').getBoundingClientRect().width).toBeGreaterThan(100);
      expect(others).toEqual([]);
      expect(svg.getBoundingClientRect().width).toBe(0);
      expect(messagesOf(panel.parent)).toMatchObject([
        { severity: 'info', icons: [ { from: 'library', colour: ICON_COLOURS.info } ] }
      ]);
    });

    it.skipIf(!hasSetDiagnostics)('gives each severity its own shape', async () => {
      const panel = await bootstrap(notation, { adapter: false });
      const paths = [];

      for (const severity of SEVERITIES) {
        await panel.send({ name: { severity, message: 'Synthetic message.' } });

        paths.push(iconsOf(panel.messageOf('name')).map((icon) => icon.path).join());
      }

      expect(new Set(paths).size).toBe(3);
    });

    it('draws no icon anywhere else', async () => {
      const panel = await bootstrap(notation);

      panel.get(SERVICES.CORE).set('sample', [ entryFinding('own', panel.elementId, 'name') ]);

      await waitFor(() => panel.messageOf('name'));

      await openGroups(panel.parent);

      await settle();

      const nodes = [ ...document.querySelectorAll('*') ];

      const withIcon = nodes.filter((node) => [ '::before', '::after' ].some(
        (pseudo) => getComputedStyle(node, pseudo).clipPath.startsWith('path(')
      ));

      expect(nodes.length).toBeGreaterThan(100);
      expect(withIcon).toEqual([ panel.messageOf('name') ]);
    });

    it('leaves the panel as it is without the import', async () => {
      const panel = await bootstrap(notation, { icons: false });

      panel.get(SERVICES.CORE).set('sample', [ entryFinding('own', panel.elementId, 'name') ]);

      await panel.send({ id: { severity: hasSetDiagnostics ? 'info' : 'error', message: 'Synthetic foreign message.' } });

      expect(iconsOf(panel.messageOf('name'))).toEqual([]);
      expect(getComputedStyle(panel.messageOf('name')).paddingLeft).toBe('0px');

      // The panel draws its own icon at an info.
      expect(iconsOf(panel.messageOf('id'))).toEqual(hasSetDiagnostics ? [ { from: 'panel' } ] : []);
    });

    it('changes nothing of the panel but the messages', async () => {
      const panel = await bootstrap(notation, { icons: false });

      panel.get(SERVICES.CORE).set('sample', [ entryFinding('own', panel.elementId, 'name') ]);

      await waitFor(() => panel.messageOf('name'));

      await openGroups(panel.parent);

      await settle();

      const snapshot = () => [ ...panel.parent.querySelectorAll('*') ]
        .filter((node) => !node.closest(MESSAGES))
        .map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          const { color, backgroundColor, display } = getComputedStyle(node);

          return [ node.className, x, y, width, height, color, backgroundColor, display ].join();
        });

      const before = snapshot();

      addStyles(iconStyles);

      expect(iconsOf(panel.messageOf('name'))).toHaveLength(1);
      expect(snapshot()).toEqual(before);
    });

    describe('layout', () => {

      it('keeps every line of a long message clear of the icon', async () => {
        const panel = await bootstrap(notation, { adapter: false });

        await panel.send({ name: { severity: 'error', message: LONG } });

        const message = panel.messageOf('name');
        const lines = linesOf(message);
        const icon = iconBoxOf(message);

        expect(lines.length).toBeGreaterThan(2);

        // One left edge for all lines, to the right of the icon.
        expect(new Set(lines.map((line) => Math.round(line.left))).size).toBe(1);
        expect(lines[0].left).toBeGreaterThanOrEqual(icon.right + 2);

        // The icon starts at the edge of the field and sits at the first line.
        expect(icon.left).toBeCloseTo(message.getBoundingClientRect().left, 1);
        expect(Math.abs((icon.top + icon.bottom) / 2 - (lines[0].top + lines[0].bottom) / 2)).toBeLessThanOrEqual(2);
        expect(icon.bottom).toBeLessThanOrEqual(message.getBoundingClientRect().bottom);

        expect(message.scrollWidth).toBeLessThanOrEqual(message.clientWidth);
      });

      // The displays of the library put their icon at the start of the text too.
      it('stands at the right edge in a right-to-left panel', async () => {
        const panel = await bootstrap(notation, { adapter: false });

        panel.parent.dir = 'rtl';

        await panel.send({ name: { severity: 'error', message: LONG } });

        const message = panel.messageOf('name');
        const box = message.getBoundingClientRect();
        const lines = linesOf(message);

        expect(lines.length).toBeGreaterThan(2);

        for (const line of lines) {
          expect(line.right).toBeLessThanOrEqual(box.right - 18);
        }

        // The rest are the pixels of the icon.
        message.style.color = 'transparent';

        const pixels = await pixelsOf(message);
        const columns = [];

        for (let x = 0; x < pixels.width; x++) {
          for (let y = 0; y < pixels.height; y++) {
            const [ red, green ] = pixels.at(x, y);

            if (red > 200 && green < 60) {
              columns.push(x);
            }
          }
        }

        expect(columns.length).toBeGreaterThan(60);
        expect(Math.min(...columns)).toBeGreaterThanOrEqual(pixels.width - 17);
      });

      it('gives a short message no other height than without the icon', async () => {
        const panel = await bootstrap(notation, { icons: false, adapter: false });

        await panel.send({ name: { severity: 'error', message: 'Synthetic message.' } });

        const message = panel.messageOf('name');
        const { height } = message.getBoundingClientRect();

        addStyles(iconStyles);

        expect(iconsOf(message)).toHaveLength(1);
        expect(message.getBoundingClientRect().height).toBe(height);
      });

      it.skipIf(!hasSetDiagnostics)('starts an action below the message at the edge of the text', async () => {
        const panel = await bootstrap(notation, { adapter: false });

        await panel.send({
          name: {
            severity: 'warning',
            message: LONG,
            action: { label: 'Synthetic action with a long label', onClick() {} }
          }
        });

        const message = panel.messageOf('name');
        const lines = linesOf(message);
        const action = message.querySelector('button').getBoundingClientRect();

        expect(action.top).toBeGreaterThanOrEqual(lines.at(-1).top);
        expect(action.left).toBeGreaterThanOrEqual(lines[0].left);
        expect(action.left).toBeLessThanOrEqual(lines[0].left + 4);
        expect(action.right).toBeLessThanOrEqual(message.getBoundingClientRect().right);
      });

      it.skipIf(!hasSetDiagnostics)('puts the icon and the action of a message without a text in one row', async () => {
        const panel = await bootstrap(notation, { adapter: false });

        await panel.send({ name: { severity: 'info', message: '', action: { label: 'Retry', onClick() {} } } });

        const message = panel.messageOf('name');
        const icon = iconBoxOf(message);
        const action = message.querySelector('button').getBoundingClientRect();

        expect(iconsOf(message)).toHaveLength(1);
        expect(action.left).toBeGreaterThanOrEqual(icon.right + 2);
        expect(icon.top).toBeGreaterThanOrEqual(action.top);
        expect(icon.bottom).toBeLessThanOrEqual(action.bottom);
      });

      // Without a text and without an action there is nothing to mark.
      it.skipIf(!hasSetDiagnostics)('draws no icon at an empty message', async () => {
        const panel = await bootstrap(notation, { adapter: false });

        await panel.send({ name: { severity: 'error', message: '' } });

        const message = panel.messageOf('name');

        expect(message.textContent).toBe('');
        expect(iconsOf(message)).toEqual([]);
        expect(getComputedStyle(message).paddingLeft).toBe('0px');
      });
    });

    it('keeps 3:1 against the background of the panel', async () => {
      const panel = await bootstrap(notation, { adapter: false });

      for (const severity of hasSetDiagnostics ? SEVERITIES : [ 'error' ]) {
        await panel.send({ name: { severity, message: 'Synthetic message.' } });

        const message = panel.messageOf('name');
        const [ { colour } ] = iconsOf(message);

        expect(contrast(channelsOf(colour), channelsOf(backgroundBehind(message)))).toBeGreaterThanOrEqual(3);
      }
    });

    it('takes the marker tokens of a theme', async () => {
      const panel = await bootstrap(notation, { adapter: false });

      // The contract of `@bpmn-io/theme`. The host marks the container, because
      // an old panel does not set the class itself. See docs/theming.md.
      panel.parent.classList.add('bio-theme-parent');
      addStyles('.synthetic-theme .bio-theme-parent { --bio-danger-marker: rgb(1, 2, 3); }');
      document.body.classList.add('synthetic-theme');
      cleanups.push(() => document.body.classList.remove('synthetic-theme'));

      await panel.send({ name: { severity: 'error', message: 'Synthetic message.' } });

      expect(iconsOf(panel.messageOf('name'))[0].colour).toBe('rgb(1, 2, 3)');
    });

    it('stays visible in the forced colours mode', async () => {
      const panel = await bootstrap(notation, { adapter: false });

      await cdp().send('Emulation.setEmulatedMedia', { features: [ { name: 'forced-colors', value: 'active' } ] });

      expect(matchMedia('(forced-colors: active)').matches).toBe(true);

      for (const severity of hasSetDiagnostics ? SEVERITIES : [ 'error' ]) {
        await panel.send({ name: { severity, message: 'Synthetic message.' } });

        const message = panel.messageOf('name');
        const [ { colour } ] = iconsOf(message);

        expect(colour).not.toBe(ICON_COLOURS[severity]);
        expect(contrast(channelsOf(colour), channelsOf(backgroundBehind(message)))).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
}

// The classes on synthetic nodes, for cases that no installed panel renders.
describe('messages that the panel does not render itself', () => {

  function render(html) {
    addStyles(bpmnPanelStyles);
    addStyles(iconStyles);

    const slot = createSlot('width: 280px;');

    slot.innerHTML = html;

    return slot;
  }

  it('covers a message that another extension wraps inside its entry', () => {
    const slot = render(`
      <div class="bio-properties-panel-entry">
        <div class="synthetic-details"><div class="bio-properties-panel-error">Synthetic message.</div></div>
      </div>
    `);

    expect(messagesOf(slot)).toMatchObject([ { severity: 'error', icons: [ { from: 'library' } ] } ]);
  });

  // An entry of a list holds entries of its own.
  it('draws one icon at a message in a nested entry', () => {
    const slot = render(`
      <div class="bio-properties-panel-entry bio-properties-panel-list-entry">
        <div class="bio-properties-panel-entry">
          <div class="bio-properties-panel-error">Synthetic message.</div>
        </div>
      </div>
    `);

    expect(messagesOf(slot)).toMatchObject([ { icons: [ { from: 'library' } ] } ]);
  });

  it('leaves the same classes outside of an entry alone', () => {
    const slot = render(SEVERITIES.map((severity) => (
      `<div class="bio-properties-panel-popup"><p class="bio-properties-panel-${severity}">Synthetic text.</p></div>`
    )).join(''));

    expect(messagesOf(slot).map(({ icons }) => icons)).toEqual([ [], [], [] ]);
  });

  it('leaves the icon of another part of an entry alone', () => {
    const slot = render(`
      <div class="bio-properties-panel-entry">
        <svg class="bio-properties-panel-diagnostic-icon" viewBox="0 0 24 24"></svg>
      </div>
    `);

    expect(getComputedStyle(slot.querySelector('svg')).display).not.toBe('none');
  });

  it('shows one icon if a later panel draws its own for every severity', () => {
    const slot = render(SEVERITIES.map((severity) => `
      <div class="bio-properties-panel-entry">
        <div class="bio-properties-panel-${severity}">
          <span class="bio-properties-panel-diagnostic-message">
            <svg class="bio-properties-panel-diagnostic-icon" viewBox="0 0 24 24"></svg>Synthetic message.
          </span>
        </div>
      </div>
    `).join(''));

    expect(messagesOf(slot).map(({ icons }) => icons.map(({ from }) => from))).toEqual(
      [ [ 'library' ], [ 'library' ], [ 'library' ] ]
    );
  });
});

describe('icons at 100 percent zoom', () => {

  // The icons of the displays with their smallest size. The panel shows 16
  // pixels as well.
  const DISPLAYS = {
    'severity filter of the findings list': [ listStyles, listIcons, 14, 'bpd-list__filter' ],
    'row of the findings list': [ listStyles, listIcons, 16, 'bpd-list__finding' ],
    'counter': [ canvasStyles, canvasIcons, 16, 'bpd-counter__button' ],
    'banner and toast': [ hostStyles, hostIcons, 20, 'bpd-notice' ]
  };

  // The box of the icon alone, on the surface colour.
  function frame(size) {
    const slot = createSlot(`display: block; width: ${size}px; height: ${size}px; overflow: hidden; background: #fff;`);

    return slot;
  }

  /**
   * The glyph and the shape of the error icon, measured in the painted pixels.
   * The cross covers the centre and both diagonals. The shape covers the places
   * between the arms.
   */
  function measureCross({ width, at }) {
    const middle = Math.floor(width / 2);
    const arm = Math.round(width * 0.14);
    const gap = Math.round(width * 0.27);

    const around = (x, y) => [ at(x - 1, y - 1), at(x, y - 1), at(x - 1, y), at(x, y) ];
    const average = (pixels) => [ 0, 1, 2 ].map(
      (channel) => pixels.reduce((sum, pixel) => sum + pixel[channel], 0) / pixels.length
    );

    const place = (x, y) => average(around(middle + x, middle + y));

    return {
      centre: place(0, 0),
      arms: [ place(-arm, -arm), place(arm, -arm), place(-arm, arm), place(arm, arm) ],
      gaps: [ place(0, -gap), place(gap, 0), place(0, gap), place(-gap, 0) ]
    };
  }

  function expectReadable({ centre, arms, gaps }) {
    for (const light of [ centre, ...arms ]) {
      for (const dark of gaps) {
        expect(contrast(light, dark)).toBeGreaterThanOrEqual(3);
      }
    }
  }

  beforeEach(() => {
    expect(window.devicePixelRatio).toBe(1);
  });

  it.each(Object.entries(DISPLAYS))('keeps the cross of an error readable: %s', async (name, definition) => {
    const [ styles, { createSeverityIcon }, size, className ] = definition;

    addStyles(styles);

    const slot = frame(size);
    const parent = document.createElement('div');

    parent.className = className;
    parent.style.cssText = 'all: unset; display: block;';

    const icon = createSeverityIcon(document, 'error');

    parent.append(icon);
    slot.append(parent);

    icon.style.margin = '0';

    expect(icon.getBoundingClientRect().width).toBe(size);

    expectReadable(measureCross(await pixelsOf(slot)));
  });

  it('keeps the cross of an error readable: message in the properties panel', async () => {
    addStyles(iconStyles);

    const slot = frame(16);

    slot.innerHTML = '<div class="bio-properties-panel-entry"><div class="bio-properties-panel-error">x</div></div>';
    slot.querySelector('.bio-properties-panel-error').style.marginTop = '-2px';

    expect(iconsOf(slot.querySelector('.bio-properties-panel-error'))).toHaveLength(1);

    expectReadable(measureCross(await pixelsOf(slot)));
  });

  // The CSS path and the SVG elements are two drawings of one geometry.
  it.each(SEVERITIES)('paints the same icon in the panel and in the other displays: %s', async (severity) => {
    addStyles(iconStyles);
    addStyles(hostStyles);

    const inPanel = frame(16);

    inPanel.innerHTML =
      `<div class="bio-properties-panel-entry"><div class="bio-properties-panel-${severity}">x</div></div>`;
    inPanel.querySelector(`.bio-properties-panel-${severity}`).style.cssText = 'margin-top: -2px; color: transparent;';

    const inHost = frame(16);
    const icon = hostIcons.createSeverityIcon(document, severity);

    icon.style.cssText = 'width: 16px; height: 16px; margin: 0;';
    inHost.append(icon);

    const [ a, b ] = [ await pixelsOf(inPanel), await pixelsOf(inHost) ];

    expect([ a.width, a.height ]).toEqual([ b.width, b.height ]);

    let painted = 0;

    for (let x = 0; x < a.width; x++) {
      for (let y = 0; y < a.height; y++) {
        const distance = Math.max(...a.at(x, y).map((value, channel) => Math.abs(value - b.at(x, y)[channel])));

        // The edges are smoothed in two ways.
        expect(distance, `pixel ${x}/${y}`).toBeLessThanOrEqual(64);

        painted += Math.min(...a.at(x, y)) < 128 ? 1 : 0;
      }
    }

    expect(painted).toBeGreaterThan(60);
  });
});
