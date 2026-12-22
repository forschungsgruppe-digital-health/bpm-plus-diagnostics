// The box around a message of the properties panel, in the real bpmn-js and
// dmn-js panels (issue #85). `panel-icons.test.js` covers the icon inside it.
//
// The tests read the geometry and the computed colours of the rendered panel.
// They run on both peer sets. The panels of the `lowest` set render errors only
// and have no actions.
import { afterEach, describe, expect, it } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';

import guide from '../../docs/properties-panel-adapter.md?raw';

import { SERVICES } from '../../src/core/index.js';

import EntryKindsModule, { ENTRY_IDS, GROUP_ENTRY_IDS, NESTED_ENTRY_IDS, TOGGLE_ID } from './support/entry-kinds.js';
import { entryFinding, hasSetDiagnostics, settle, waitFor } from './matrix/support/host.js';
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
  contrastOf,
  createSlot,
  iconBoxOf,
  libraryStyles,
  linesOf,
  onCleanUp,
  openGroups,
  pixelsOf
} from './support/message-panel.js';
import { ICON_COLOURS, MESSAGES, iconsOf } from './support/panel-icons.js';

/** The colours of a box with the values of `@bpmn-io/theme` 0.3.0. */
const BOX_COLOURS = {
  error: { border: 'rgb(230, 0, 0)', background: 'rgb(255, 240, 240)' },
  warning: { border: 'rgb(230, 107, 0)', background: 'rgb(255, 248, 235)' },
  info: { border: 'rgb(0, 119, 204)', background: 'rgb(230, 244, 255)' }
};

const TEXT_COLOUR = 'rgb(34, 36, 42)';

const LONG_WORD = `https://tx.example.org/${'synthetic'.repeat(12)}`;

const SIDES = [ 'top', 'right', 'bottom', 'left' ];

afterEach(async () => {
  cleanUp();

  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

/** What the stylesheet of the library decides about a message. */
function boxOf(message) {
  const style = getComputedStyle(message);
  const each = (property) => SIDES.map((side) => style.getPropertyValue(property.replace('*', side)));

  return {
    widths: each('border-*-width').map(parseFloat),
    styles: each('border-*-style'),
    borders: each('border-*-color'),
    background: style.backgroundColor,
    radius: style.borderTopLeftRadius,
    text: style.color
  };
}

const NO_BOX = {
  widths: [ 0, 0, 0, 0 ],
  background: 'rgba(0, 0, 0, 0)',
  radius: '0px'
};

const boundsOf = (node) => node.getBoundingClientRect();

/** The inner edge of the border of a box. Everything in the box lies within. */
function innerEdgeOf(message) {
  const { left, right, top, bottom } = boundsOf(message);
  const [ above, end, below, start ] = boxOf(message).widths;

  return { left: left + start, right: right - end, top: top + above, bottom: bottom - below };
}

function expectInside(inner, outer) {
  expect(inner.left).toBeGreaterThanOrEqual(outer.left);
  expect(inner.right).toBeLessThanOrEqual(outer.right);
  expect(inner.top).toBeGreaterThanOrEqual(outer.top);
  expect(inner.bottom).toBeLessThanOrEqual(outer.bottom);
}

const action = (label = 'Synthetic action', options = {}) => ({ label, onClick() {}, ...options });

/** No part of the panel scrolls to the side. */
function expectNoSideScroll(parent) {
  for (const node of [ parent, ...parent.querySelectorAll('.bio-properties-panel, .bio-properties-panel-scroll-container') ]) {
    expect(node.scrollWidth).toBeLessThanOrEqual(node.clientWidth);
  }
}

for (const notation of Object.keys(NOTATIONS)) {

  describe(`message box in the ${notation} panel`, () => {

    it('has the colours of the severity and a thick edge at the start', async () => {
      const panel = await bootstrapPanel(notation, { adapter: false });

      for (const severity of SHOWN_SEVERITIES) {
        await panel.send({ name: { severity, message: 'Synthetic message.' } });

        const { border, background } = BOX_COLOURS[severity];

        expect(boxOf(panel.messageOf('name'))).toEqual({
          widths: [ 1, 1, 1, 3 ],
          styles: [ 'solid', 'solid', 'solid', 'solid' ],
          borders: [ border, border, border, border ],
          background,
          radius: '3px',
          text: TEXT_COLOUR
        });
      }
    });

    it('surrounds the finding of an own source and the message of another extension', async () => {
      const panel = await bootstrapPanel(notation);

      panel.get(SERVICES.CORE).set('sample', [ entryFinding('own', panel.elementId, 'name') ]);

      await panel.send({ id: { severity: 'error', message: 'Synthetic foreign message.' } });

      for (const id of [ 'name', 'id' ]) {
        expect(boxOf(panel.messageOf(id))).toMatchObject({ widths: [ 1, 1, 1, 3 ], background: BOX_COLOURS.error.background });
      }
    });

    // The rule of the panel for the text colour has one class in the `latest`
    // set and two in the `lowest` set. A host can load the files in any order.
    it('looks the same when the host loads the stylesheets in the other order', async () => {
      const looks = [];

      for (const libraryFirst of [ false, true ]) {
        const panel = await bootstrapPanel(notation, { adapter: false, libraryFirst });

        await panel.send({ name: { severity: 'error', message: LONG_MESSAGE } });

        const message = panel.messageOf('name');
        const { width, height } = boundsOf(message);
        const { marginTop, marginBottom, padding } = getComputedStyle(message);

        looks.push({ ...boxOf(message), width, height, marginTop, marginBottom, padding });

        cleanUp();
      }

      expect(looks[0]).toMatchObject({ text: TEXT_COLOUR, widths: [ 1, 1, 1, 3 ] });
      expect(looks[1]).toEqual(looks[0]);
    });

    it('draws no box without the import', async () => {
      const panel = await bootstrapPanel(notation, { library: false });

      panel.get(SERVICES.CORE).set('sample', [ entryFinding('own', panel.elementId, 'name') ]);

      await panel.send({ id: { severity: 'error', message: 'Synthetic foreign message.' } });

      for (const id of [ 'name', 'id' ]) {
        expect(boxOf(panel.messageOf(id))).toMatchObject(NO_BOX);
        expect(boxOf(panel.messageOf(id)).text).not.toBe(TEXT_COLOUR);
      }
    });

    it.skipIf(!hasSetDiagnostics)('draws no box at a message without any content', async () => {
      const panel = await bootstrapPanel(notation, { adapter: false });

      await panel.send({ name: { severity: 'error', message: '' } });

      expect(panel.messageOf('name').textContent).toBe('');
      expect(boxOf(panel.messageOf('name'))).toMatchObject(NO_BOX);
    });

    it('changes nothing of the panel but the messages and the room for them', async () => {
      const panel = await bootstrapPanel(notation, { library: false });

      panel.get(SERVICES.CORE).set('sample', [ entryFinding('own', panel.elementId, 'name') ]);

      await waitFor(() => panel.messageOf('name'));
      await openGroups(panel.parent);
      await settle();

      const message = panel.messageOf('name');

      // The nodes around the message grow with it. The nodes below it move down.
      const snapshot = () => [ ...panel.parent.querySelectorAll('*') ]
        .filter((node) => !node.closest(MESSAGES))
        .map((node) => {
          const { x, width, height } = boundsOf(node);
          const { color, backgroundColor, display, borderWidth, margin, padding } = getComputedStyle(node);

          return [
            node.className, x, width, node.contains(message) ? '' : height, color, backgroundColor, display, borderWidth, margin, padding
          ].join();
        });

      const before = snapshot();

      expect(before.length).toBeGreaterThan(20);

      addStyles(libraryStyles);

      expect(boxOf(message).widths).toEqual([ 1, 1, 1, 3 ]);
      expect(snapshot()).toEqual(before);
    });

    describe('layout', () => {

      it('is as wide as the input and leaves a small gap to it', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        await panel.send({ name: { severity: 'error', message: LONG_MESSAGE } });

        const input = boundsOf(panel.entry('name').querySelector('.bio-properties-panel-input'));
        const box = boundsOf(panel.messageOf('name'));

        expect(box.left).toBeCloseTo(input.left, 1);
        expect(box.right).toBeCloseTo(input.right, 1);
        expect(box.top - input.bottom).toBeCloseTo(4, 1);
      });

      it('holds the icon and every line of a long message', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        await panel.send({ name: { severity: 'error', message: LONG_MESSAGE } });

        const message = panel.messageOf('name');
        const edge = innerEdgeOf(message);
        const lines = linesOf(message);

        expect(lines.length).toBeGreaterThan(2);

        lines.forEach((line) => expectInside(line, edge));
        expectInside(iconBoxOf(message), edge);

        // The same room at the start of the icon and at the end of the text.
        expect(iconBoxOf(message).left - edge.left).toBeCloseTo(8, 1);
        expectNoSideScroll(panel.parent);
      });

      it('breaks a long word at the edge of the text, also in a narrow panel', async () => {
        for (const width of [ 300, 250 ]) {
          const panel = await bootstrapPanel(notation, { adapter: false, width });

          await panel.send({ name: { severity: 'error', message: `Synthetic ${LONG_WORD} message.` } });

          const message = panel.messageOf('name');
          const lines = linesOf(message);

          expect(lines.length).toBeGreaterThan(3);

          for (const line of lines) {
            expect(line.right).toBeLessThanOrEqual(innerEdgeOf(message).right - 8);
          }

          expect(message.scrollWidth).toBeLessThanOrEqual(message.clientWidth);
          expectNoSideScroll(panel.parent);

          cleanUp();
        }
      });

      it('has the thick edge at the right in a right-to-left panel', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        panel.parent.dir = 'rtl';

        await panel.send({
          name: { severity: 'error', message: LONG_MESSAGE, action: action('Synthetic action with a long label') }
        });

        const message = panel.messageOf('name');
        const edge = innerEdgeOf(message);

        expect(boxOf(message).widths).toEqual([ 1, 3, 1, 1 ]);

        for (const line of linesOf(message)) {
          expectInside(line, { ...edge, left: edge.left + 8, right: edge.right - 28 });
        }

        if (hasSetDiagnostics) {
          expectInside(boundsOf(message.querySelector('button')), edge);
        }
      });

      it.skipIf(!hasSetDiagnostics)('holds the action, also one with a long word and with a tooltip', async () => {
        for (const width of [ 300, 250 ]) {
          const panel = await bootstrapPanel(notation, { adapter: false, width });

          for (const label of [ 'Retry', 'Synthetic action with a very long label of many words', 'Synthetic'.repeat(8) ]) {
            for (const tooltip of [ undefined, 'Synthetic tooltip.' ]) {
              await panel.send({ name: { severity: 'warning', message: LONG_MESSAGE, action: action(label, { tooltip }) } });

              const message = panel.messageOf('name');

              expectInside(boundsOf(message.querySelector('button')), innerEdgeOf(message));
              expectNoSideScroll(panel.parent);
            }
          }

          cleanUp();
        }
      });

      // The panel reserves the height of an action. The dmn-js-properties-panel
      // ships an older stylesheet that does not.
      it.runIf(hasSetDiagnostics && notation === 'BPMN')('keeps the height when an action comes', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });
        const heights = [];

        for (const options of [ {}, { action: action('Retry') } ]) {
          await panel.send({ name: { severity: 'warning', message: 'Synthetic.', ...options } });

          heights.push(boundsOf(panel.messageOf('name')).height);
        }

        expect(heights).toEqual([ 34, 34 ]);
      });
    });

    describe('contrast', () => {

      it('keeps 4.5:1 for the text and 3:1 for the border and the icon', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        for (const severity of SHOWN_SEVERITIES) {
          await panel.send({ name: { severity, message: 'Synthetic message.' } });

          const message = panel.messageOf('name');
          const { background, borders, text } = boxOf(message);
          const around = backgroundBehind(message.parentElement);
          const [ icon ] = iconsOf(message);

          // The text can sit in an element of its own.
          for (const node of [ message, ...message.querySelectorAll('span') ]) {
            expect(getComputedStyle(node).color).toBe(text);
          }

          expect(background).not.toBe(around);
          expect(contrastOf(text, background)).toBeGreaterThanOrEqual(4.5);
          expect(icon.colour).toBe(ICON_COLOURS[severity]);

          for (const colour of [ ...borders, icon.colour ]) {
            expect(contrastOf(colour, background)).toBeGreaterThanOrEqual(3);
            expect(contrastOf(colour, around)).toBeGreaterThanOrEqual(3);
          }
        }
      });

      it.skipIf(!hasSetDiagnostics)('keeps 4.5:1 for the action, also under the pointer', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        for (const severity of SEVERITIES) {
          await panel.send({ name: { severity, message: 'Synthetic message.', action: action() } });

          const message = panel.messageOf('name');
          const button = message.querySelector('button');
          const ratio = () => contrastOf(getComputedStyle(button).color, backgroundBehind(button));

          await userEvent.unhover(button);

          const idle = getComputedStyle(button).color;

          expect(ratio()).toBeGreaterThanOrEqual(4.5);
          expect(contrastOf(getComputedStyle(button).borderTopColor, boxOf(message).background)).toBeGreaterThanOrEqual(3);

          await userEvent.hover(button);
          await waitFor(() => button.matches(':hover'));

          expect(ratio()).toBeGreaterThanOrEqual(4.5);

          // A hovered button keeps the colours of the panel.
          expect(getComputedStyle(button).color).not.toBe(idle);

          await userEvent.unhover(button);
        }
      });

      it.skipIf(!hasSetDiagnostics)('shows a focus ring at the action', async () => {
        const panel = await bootstrapPanel(notation, { adapter: false });

        for (const severity of SEVERITIES) {
          await panel.send({ name: { severity, message: LONG_MESSAGE, action: action() } });

          const message = panel.messageOf('name');
          const button = message.querySelector('button');

          panel.entry('name').querySelector('.bio-properties-panel-input').focus();

          const before = await pixelsOf(message);

          // A text area has one more button in front of the action.
          for (let steps = 0; steps < 3 && document.activeElement !== button; steps++) {
            await userEvent.tab();
          }

          expect(document.activeElement).toBe(button);
          expect(button.matches(':focus-visible')).toBe(true);

          const after = await pixelsOf(message);
          const { background } = boxOf(message);

          // The pixels that the focus changes and that stand out from the box.
          let ring = 0;

          for (let x = 0; x < after.width; x++) {
            for (let y = 0; y < after.height; y++) {
              const [ old, now ] = [ before.at(x, y), after.at(x, y) ].map((channels) => `rgb(${channels.join()})`);

              ring += old !== now && contrastOf(now, background) >= 3 ? 1 : 0;
            }
          }

          const { width, height } = boundsOf(button);

          expect(ring).toBeGreaterThan(2 * (width + height) * 0.8);
        }
      });
    });

    it('takes the colours of a theme', async () => {
      const panel = await bootstrapPanel(notation, { adapter: false });

      panel.parent.classList.add('bio-theme-parent');
      addStyles(`.synthetic-theme .bio-theme-parent {
        --bio-danger: rgb(1, 2, 3);
        --bio-danger-surface-subtle: rgb(4, 5, 6);
        --bio-text: rgb(7, 8, 9);
        --bio-radius-md: 1px;
      }`);
      document.body.classList.add('synthetic-theme');
      onCleanUp(() => document.body.classList.remove('synthetic-theme'));

      await panel.send({ name: { severity: 'error', message: 'Synthetic message.' } });

      expect(boxOf(panel.messageOf('name'))).toMatchObject({
        borders: SIDES.map(() => 'rgb(1, 2, 3)'),
        background: 'rgb(4, 5, 6)',
        text: 'rgb(7, 8, 9)',
        radius: '1px'
      });
    });

    it('keeps the border visible in the forced colours mode', async () => {
      const panel = await bootstrapPanel(notation, { adapter: false });

      await cdp().send('Emulation.setEmulatedMedia', { features: [ { name: 'forced-colors', value: 'active' } ] });

      expect(matchMedia('(forced-colors: active)').matches).toBe(true);

      for (const severity of SHOWN_SEVERITIES) {
        await panel.send({ name: { severity, message: 'Synthetic message.' } });

        const { borders, background, text, widths } = boxOf(panel.messageOf('name'));

        expect(widths).toEqual([ 1, 1, 1, 3 ]);
        expect(background).not.toBe(BOX_COLOURS[severity].background);

        for (const colour of [ ...borders, text ]) {
          expect(colour).not.toBe(BOX_COLOURS[severity].border);
          expect(contrastOf(colour, background)).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    describe('entry kinds', () => {

      const boxesOf = async (options) => {
        const panel = await bootstrapPanel(notation, { adapter: false, modules: [ EntryKindsModule ], ...options });
        const ids = [ ...ENTRY_IDS, ...GROUP_ENTRY_IDS, ...NESTED_ENTRY_IDS ];

        await panel.send(Object.fromEntries([ ...ids, TOGGLE_ID ].map((id) => [
          id, { severity: SHOWN_SEVERITIES.at(-1), message: LONG_MESSAGE, action: action() }
        ])));

        return { panel, ids };
      };

      it('fits below every kind of entry, at the usual width and in a narrow panel', async () => {
        for (const width of [ 300, 250 ]) {
          const { panel, ids } = await boxesOf({ width });

          for (const id of ids) {
            const entry = panel.entry(id);
            const message = panel.messageOf(id);
            const box = boundsOf(message);
            const { left, right } = boundsOf(entry);

            expect(boxOf(message).widths, id).toEqual([ 1, 1, 1, 3 ]);

            // The entry is as wide as its input.
            expect([ box.left, box.right ], id).toEqual([ left, right ]);
            expect(box.top - boundsOf(message.previousElementSibling).bottom, id).toBeCloseTo(4, 1);

            linesOf(message).forEach((line) => expectInside(line, innerEdgeOf(message)));

            if (hasSetDiagnostics) {
              expectInside(boundsOf(message.querySelector('button')), innerEdgeOf(message));
            }
          }

          expectNoSideScroll(panel.parent);

          cleanUp();
        }
      });

      // A description can follow in the same entry. The panel pulls a checkbox up
      // to the one before it.
      it('stays clear of what follows', async () => {
        const { panel, ids } = await boxesOf();

        for (const id of ids) {
          const next = panel.messageOf(id).nextElementSibling || panel.entry(id).nextElementSibling;

          if (next) {
            expect(boundsOf(next).top - boundsOf(panel.messageOf(id)).bottom, id).toBeGreaterThanOrEqual(4);
          }
        }

        expect(boundsOf(panel.entry('kind-checkbox-2')).top - boundsOf(panel.messageOf('kind-checkbox-1')).bottom)
          .toBeCloseTo(6, 1);
      });

      it('finds no message at a toggle switch, because the panel renders none', async () => {
        const { panel } = await boxesOf();

        expect(panel.entry(TOGGLE_ID)).toBeTruthy();
        expect(panel.messageOf(TOGGLE_ID)).toBeNull();
      });
    });
  });
}

// Synthetic nodes, for messages that no installed panel renders.
describe('box at messages that the panel does not render itself', () => {

  function render(html) {
    addStyles(bpmnPanelStyles);
    addStyles(libraryStyles);

    const slot = createSlot('width: 280px;');

    slot.innerHTML = html;

    return [ ...slot.querySelectorAll(MESSAGES) ];
  }

  it('covers a message that another extension wraps inside its entry', () => {
    const [ message ] = render(`
      <div class="bio-properties-panel-entry">
        <div class="synthetic-details"><div class="bio-properties-panel-error">Synthetic message.</div></div>
      </div>
    `);

    expect(boxOf(message)).toMatchObject({ widths: [ 1, 1, 1, 3 ], background: BOX_COLOURS.error.background });
  });

  it('leaves the same classes outside of an entry alone', () => {
    const messages = render(SEVERITIES.map((severity) => (
      `<div class="bio-properties-panel-popup"><p class="bio-properties-panel-${severity}">Synthetic text.</p></div>`
    )).join(''));

    expect(messages).toHaveLength(3);

    for (const message of messages) {
      expect(boxOf(message)).toMatchObject(NO_BOX);
    }
  });

  // An entry that lays its content out as a column, as
  // bpmn-extension-medical-terminology does. Such a child shrinks to its content.
  it('fills an entry with a column layout', () => {
    const [ message ] = render(`
      <div class="bio-properties-panel-entry" style="display: flex; flex-direction: column; gap: 3px; margin: 0;">
        <input><div class="bio-properties-panel-error">${LONG_WORD}</div>
      </div>
    `);

    expect(boundsOf(message).width).toBeCloseTo(280, 1);
    expect(message.scrollWidth).toBeLessThanOrEqual(message.clientWidth);
  });
});

// The guide shows how a host takes a part away. The tests run its samples.
describe('samples of docs/properties-panel-adapter.md', () => {

  const samples = [ ...guide.matchAll(/```css\n([\s\S]*?)```/g) ].map(([ , css ]) => css);

  const sampleWith = (text) => {
    const found = samples.filter((css) => css.includes(text));

    expect(found).toHaveLength(1);

    return found[0];
  };

  async function show(css) {
    const panel = await bootstrapPanel('BPMN', { adapter: false });

    addStyles(css);

    await panel.send({ name: { severity: 'error', message: 'Synthetic message.' } });

    return panel.messageOf('name');
  }

  it('takes the box away and keeps the icon', async () => {
    const message = await show(sampleWith('border: 0;'));

    expect(boxOf(message)).toMatchObject({ widths: [ 0, 0, 0, 0 ], background: 'rgba(0, 0, 0, 0)' });
    expect(iconsOf(message)).toHaveLength(1);
    expect(iconBoxOf(message).left).toBeCloseTo(boundsOf(message).left, 1);
    expect(linesOf(message)[0].left).toBeCloseTo(boundsOf(message).left + 20, 1);
  });

  it('takes the icon away and keeps the box', async () => {
    const message = await show(sampleWith('display: none;'));

    expect(iconsOf(message)).toEqual([]);
    expect(boxOf(message)).toMatchObject({ widths: [ 1, 1, 1, 3 ], background: BOX_COLOURS.error.background });
    expect(linesOf(message)[0].left).toBeCloseTo(innerEdgeOf(message).left + 8, 1);
  });
});
