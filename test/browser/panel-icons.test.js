// The severity icons of the properties panel, in the real bpmn-js and dmn-js
// panels (issue #73). `panel-box.test.js` covers the box around them.
//
// The stylesheet of the library is loaded per test. So the same panel can show
// what it looks like without the import. The tests run on both peer sets. The
// panels of the `lowest` set render errors only and have no wrapper around the
// text of a message.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';

import canvasStyles from '../../src/canvas/canvas.css?inline';
import listStyles from '../../src/findings-list/findings-list.css?inline';
import hostStyles from '../../src/host/host.css?inline';

import * as canvasIcons from '../../src/canvas/icons.js';
import * as listIcons from '../../src/findings-list/icons.js';
import * as hostIcons from '../../src/host/icons.js';

import { SERVICES } from '../../src/core/index.js';

import { applicationFinding, entryFinding, hasSetDiagnostics, settle, waitFor } from './matrix/support/host.js';
import {
  LONG_MESSAGE,
  NOTATIONS,
  SEVERITIES,
  SHOWN_SEVERITIES,
  addStyles,
  backgroundBehind,
  bootstrapPanel,
  bpmnPanelStyles,
  cleanUp,
  contrast,
  contrastOf,
  createSlot,
  iconBoxOf,
  libraryStyles,
  linesOf,
  onCleanUp,
  openGroups,
  pixelsOf
} from './support/message-panel.js';
import { ICON_COLOURS, MESSAGES, iconsOf, messagesOf } from './support/panel-icons.js';

afterEach(async () => {
  cleanUp();

  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

for (const notation of Object.keys(NOTATIONS)) {

  describe(`severity icons in the ${notation} panel`, () => {

    it('shows exactly one icon per message, for own findings and for messages of another extension', async () => {
      const panel = await bootstrapPanel(notation);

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
      const panel = await bootstrapPanel(notation, {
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
      const panel = await bootstrapPanel(notation, { adapter: false });
      const paths = [];

      for (const severity of SEVERITIES) {
        await panel.send({ name: { severity, message: 'Synthetic message.' } });

        paths.push(iconsOf(panel.messageOf('name')).map((icon) => icon.path).join());
      }

      expect(new Set(paths).size).toBe(3);
    });

    it('draws no icon anywhere else', async () => {
      const panel = await bootstrapPanel(notation);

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
      const panel = await bootstrapPanel(notation, { library: false });

      panel.get(SERVICES.CORE).set('sample', [ entryFinding('own', panel.elementId, 'name') ]);

      await panel.send({ id: { severity: hasSetDiagnostics ? 'info' : 'error', message: 'Synthetic foreign message.' } });

      expect(iconsOf(panel.messageOf('name'))).toEqual([]);
      expect(getComputedStyle(panel.messageOf('name')).paddingLeft).toBe('0px');

      // The panel draws its own icon at an info.
      expect(iconsOf(panel.messageOf('id'))).toEqual(hasSetDiagnostics ? [ { from: 'panel' } ] : []);
    });

    describe('layout', () => {

      it('keeps every line of a long message clear of the icon', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        await panel.send({ name: { severity: 'error', message: LONG_MESSAGE } });

        const message = panel.messageOf('name');
        const lines = linesOf(message);
        const icon = iconBoxOf(message);

        expect(lines.length).toBeGreaterThan(2);

        // One left edge for all lines, to the right of the icon.
        expect(new Set(lines.map((line) => Math.round(line.left))).size).toBe(1);
        expect(lines[0].left).toBeGreaterThanOrEqual(icon.right + 2);

        // The icon starts inside the box and sits at the first line.
        expect(icon.left).toBeCloseTo(message.getBoundingClientRect().left + 11, 1);
        expect(Math.abs((icon.top + icon.bottom) / 2 - (lines[0].top + lines[0].bottom) / 2)).toBeLessThanOrEqual(2);
        expect(icon.bottom).toBeLessThanOrEqual(message.getBoundingClientRect().bottom);

        expect(message.scrollWidth).toBeLessThanOrEqual(message.clientWidth);
      });

      // The displays of the library put their icon at the start of the text too.
      it('stands at the right edge in a right-to-left panel', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        panel.parent.dir = 'rtl';

        await panel.send({ name: { severity: 'error', message: LONG_MESSAGE } });

        const message = panel.messageOf('name');
        const box = message.getBoundingClientRect();
        const lines = linesOf(message);

        expect(lines.length).toBeGreaterThan(2);

        for (const line of lines) {
          expect(line.right).toBeLessThanOrEqual(box.right - 29);
        }

        // Without the text and the border the red pixels are those of the icon.
        message.style.color = 'transparent';
        message.style.borderColor = 'transparent';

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
        expect(Math.min(...columns)).toBeGreaterThanOrEqual(pixels.width - 28);
        expect(Math.max(...columns)).toBeLessThan(pixels.width - 11);
      });

      it.skipIf(!hasSetDiagnostics)('starts an action below the message at the edge of the text', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        await panel.send({
          name: {
            severity: 'warning',
            message: LONG_MESSAGE,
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
        const panel = await bootstrapPanel(notation, { adapter: false });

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
        const panel = await bootstrapPanel(notation, { adapter: false });

        await panel.send({ name: { severity: 'error', message: '' } });

        const message = panel.messageOf('name');

        expect(message.textContent).toBe('');
        expect(iconsOf(message)).toEqual([]);
        expect(getComputedStyle(message).paddingLeft).toBe('0px');
      });
    });

    // The glyph is a hole in the shape. So the background of the box is the
    // colour of the glyph.
    it('keeps 3:1 against the background of the box and of the panel', async () => {
      const panel = await bootstrapPanel(notation, { adapter: false });

      for (const severity of SHOWN_SEVERITIES) {
        await panel.send({ name: { severity, message: 'Synthetic message.' } });

        const message = panel.messageOf('name');
        const [ { colour } ] = iconsOf(message);

        expect(contrastOf(colour, backgroundBehind(message))).toBeGreaterThanOrEqual(3);
        expect(contrastOf(colour, backgroundBehind(message.parentElement))).toBeGreaterThanOrEqual(3);
      }
    });

    it('takes the marker tokens of a theme', async () => {
      const panel = await bootstrapPanel(notation, { adapter: false });

      // The contract of `@bpmn-io/theme`. The host marks the container, because
      // an old panel does not set the class itself. See docs/theming.md.
      panel.parent.classList.add('bio-theme-parent');
      addStyles('.synthetic-theme .bio-theme-parent { --bio-danger-marker: rgb(1, 2, 3); }');
      document.body.classList.add('synthetic-theme');
      onCleanUp(() => document.body.classList.remove('synthetic-theme'));

      await panel.send({ name: { severity: 'error', message: 'Synthetic message.' } });

      expect(iconsOf(panel.messageOf('name'))[0].colour).toBe('rgb(1, 2, 3)');
    });

    it('stays visible in the forced colours mode', async () => {
      const panel = await bootstrapPanel(notation, { adapter: false });

      await cdp().send('Emulation.setEmulatedMedia', { features: [ { name: 'forced-colors', value: 'active' } ] });

      expect(matchMedia('(forced-colors: active)').matches).toBe(true);

      for (const severity of SHOWN_SEVERITIES) {
        await panel.send({ name: { severity, message: 'Synthetic message.' } });

        const message = panel.messageOf('name');
        const [ { colour } ] = iconsOf(message);

        expect(colour).not.toBe(ICON_COLOURS[severity]);
        expect(contrastOf(colour, backgroundBehind(message))).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
}

// The classes on synthetic nodes, for cases that no installed panel renders.
describe('messages that the panel does not render itself', () => {

  function render(html) {
    addStyles(bpmnPanelStyles);
    addStyles(libraryStyles);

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

  // The square of the icon alone, on the surface colour.
  function frame(size) {
    const slot = createSlot(`display: block; width: ${size}px; height: ${size}px; overflow: hidden; background: #fff;`);

    return slot;
  }

  // A message of the panel in such a frame. The frame shows the icon only, not
  // the edges of the box.
  function framedMessage(severity) {
    const slot = frame(16);

    slot.innerHTML =
      `<div class="bio-properties-panel-entry"><div class="bio-properties-panel-${severity}">x</div></div>`;

    const message = slot.querySelector(MESSAGES);
    const { left, top } = iconBoxOf(message);
    const edge = slot.getBoundingClientRect();

    slot.firstElementChild.style.cssText =
      `position: relative; width: 100px; left: ${edge.left - left}px; top: ${edge.top - top}px;`;
    message.style.color = 'transparent';

    expect(iconsOf(message)).toHaveLength(1);
    expect(iconBoxOf(message)).toMatchObject({ left: edge.left, top: edge.top });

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
    addStyles(libraryStyles);

    expectReadable(measureCross(await pixelsOf(framedMessage('error'))));
  });

  // The CSS path and the SVG elements are two drawings of one geometry.
  it.each(SEVERITIES)('paints the same icon in the panel and in the other displays: %s', async (severity) => {
    addStyles(libraryStyles);
    addStyles(hostStyles);

    const inPanel = framedMessage(severity);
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

        // The edges are smoothed in two ways. The glyph in the panel shows the
        // light background of the box.
        expect(distance, `pixel ${x}/${y}`).toBeLessThanOrEqual(64);

        painted += Math.min(...a.at(x, y)) < 128 ? 1 : 0;
      }
    }

    expect(painted).toBeGreaterThan(60);
  });
});
