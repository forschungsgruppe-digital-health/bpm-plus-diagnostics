// Theming and translation in a real editor (issue #16).
//
// These tests need computed styles and the real `translate` service. The
// rules of the stylesheets are covered in test/styles.test.mjs. The texts are
// covered in test/unit/i18n.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '../../src/canvas/canvas.css';
import '../../src/findings-list/findings-list.css';
import '../../src/host/host.css';

import CanvasModule from '../../src/canvas/index.js';
import { createFindingsList } from '../../src/findings-list/index.js';
import { createBanner, createImportToast } from '../../src/host/index.js';
import BpmPlusDiagnosticsImportModule, { createImportSummary } from '../../src/import/index.js';

import de from '../../examples/i18n/de.js';
import { createTranslateModule } from '../../examples/i18n/translate.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../helpers/index.js';

beforeAll(async () => {
  await page.viewport(1280, 800);
});

beforeEach(() => {
  window.scrollTo(0, 0);
});

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

// A synthetic dark theme. It follows the selector contract of @bpmn-io/theme:
// the tokens are declared on elements with the class `bio-theme-parent`.
const THEME_CLASS = 'synthetic-dark-theme';

const THEME = {
  '--bio-surface': 'rgb(24, 26, 32)',
  '--bio-surface-overlay': 'rgb(34, 37, 45)',
  '--bio-surface-subtle': 'rgb(30, 33, 40)',
  '--bio-surface-medium': 'rgb(40, 44, 54)',
  '--bio-surface-strong': 'rgb(52, 57, 70)',
  '--bio-primary-surface': 'rgb(20, 50, 80)',
  '--bio-primary': 'rgb(110, 180, 255)',
  '--bio-text': 'rgb(236, 238, 244)',
  '--bio-text-subtle': 'rgb(184, 189, 204)',
  '--bio-text-on-primary': 'rgb(16, 18, 24)',
  '--bio-border': 'rgb(90, 96, 112)',
  '--bio-border-subtle': 'rgb(62, 67, 80)',
  '--bio-border-input': 'rgb(90, 96, 112)',
  '--bio-focus': 'rgb(110, 180, 255)',
  '--bio-danger': 'rgb(255, 120, 120)',
  '--bio-danger-marker': 'rgb(255, 120, 120)',
  '--bio-danger-surface-subtle': 'rgb(64, 24, 28)',
  '--bio-warning': 'rgb(255, 180, 80)',
  '--bio-warning-marker': 'rgb(255, 180, 80)',
  '--bio-warning-surface': 'rgb(60, 44, 16)',
  '--bio-info': 'rgb(110, 180, 255)',
  '--bio-info-marker': 'rgb(110, 180, 255)',
  '--bio-info-surface': 'rgb(20, 44, 70)',
  '--bio-shadow': 'rgba(0, 0, 0, 0.6)'
};

function applyTheme(root) {
  const style = document.createElement('style');

  const declarations = Object.entries(THEME).map(([ token, value ]) => `${token}: ${value};`).join(' ');

  style.textContent = `.${THEME_CLASS} .bio-theme-parent, .${THEME_CLASS}.bio-theme-parent { ${declarations} }`;

  document.head.appendChild(style);
  root.classList.add(THEME_CLASS);

  cleanups.push(() => {
    style.remove();
    root.classList.remove(THEME_CLASS);
  });
}

const elementFinding = (key, elementId, severity, extra = {}) => ({
  key,
  severity,
  scope: { type: 'element', elementId },
  message: `Synthetic finding ${key}.`,
  ...extra
});

function createApp({ width = 900, height = 420 } = {}) {
  const app = document.createElement('div');

  app.style.cssText = `width: ${width}px; font-family: Arial, sans-serif;`;

  const bannerSlot = app.appendChild(document.createElement('div'));
  const canvas = app.appendChild(document.createElement('div'));
  const listSlot = app.appendChild(document.createElement('div'));

  canvas.style.cssText = `position: relative; height: ${height}px; overflow: hidden;`;
  listSlot.style.cssText = 'height: 190px;';

  // The host marks its own containers for the theme. The library never sets
  // this class. See docs/theming.md.
  for (const slot of [ bannerSlot, canvas, listSlot ]) {
    slot.classList.add('bio-theme-parent');
  }

  document.body.appendChild(app);
  cleanups.push(() => app.remove());

  return { app, bannerSlot, canvas, listSlot };
}

/**
 * An editor with every display of the library.
 *
 * @param {Object[]} [modules]   additional diagram-js modules
 */
async function bootstrap(modules = []) {
  const { app, bannerSlot, canvas, listSlot } = createApp();

  const result = await bootstrapBpmnModeler({
    modules: [ CanvasModule, BpmPlusDiagnosticsImportModule, ...modules ],
    xml: simpleBpmn,

    // The counter is off by default (issue #72).
    config: { container: canvas, bpmPlusDiagnostics: { displays: { counter: true } } }
  });

  const diagnostics = result.get('bpmPlusDiagnostics');
  const translate = result.get('translate');

  const banner = createBanner({ container: bannerSlot, diagnostics, translate });
  const toast = createImportToast({ container: canvas, translate });
  const list = createFindingsList({ container: listSlot, diagnostics, translate, onActivate() {} });

  cleanups.push(() => {
    banner.destroy();
    toast.destroy();
    list.destroy();
  });

  result.get('canvas').zoom('fit-viewport');

  diagnostics.set('synthetic', [
    elementFinding('a', 'Task_1', 'error'),
    elementFinding('b', 'Task_1', 'warning'),
    elementFinding('c', 'StartEvent_1', 'warning'),
    elementFinding('d', 'EndEvent_1', 'info'),
    {
      key: 'e',
      severity: 'warning',
      scope: { type: 'application' },
      message: 'Synthetic server tx.example.test is unreachable.',

      // The banner and the list show a button for it.
      action: { label: 'Synthetic action', onClick() {} }
    }
  ]);

  toast.show(createImportSummary({
    warnings: [ { message: 'Synthetic warning 1' }, { message: 'Synthetic warning 2' } ]
  }, { translate }));

  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  return { ...result, app, canvas, banner, toast, list, diagnostics };
}

const styleOf = (node) => getComputedStyle(node);

// Relative luminance and contrast ratio of WCAG 2.2.
function luminance(color) {
  const [ r, g, b ] = color.match(/[\d.]+/g).slice(0, 3).map((value) => {
    const channel = Number(value) / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [ lighter, darker ] = [ luminance(a), luminance(b) ].sort((x, y) => y - x);

  return (lighter + 0.05) / (darker + 0.05);
}

describe('theming', () => {

  it('only sets classes with the prefix bpd-', async () => {
    const { canvas, banner, toast, list } = await bootstrap();

    const roots = [
      ...canvas.querySelectorAll('.bpd-marker'),
      canvas.querySelector('.bpd-counter'),
      banner.element,
      toast.element,
      list.element
    ];

    const classes = roots.flatMap((root) => (
      [ root, ...root.querySelectorAll('*') ].flatMap((node) => [ ...node.classList ])
    ));

    expect(classes.length).toBeGreaterThan(100);
    expect(classes.filter((name) => !name.startsWith('bpd-'))).toEqual([]);
  });

  it('takes a token that the host sets on a plain ancestor', async () => {
    const { app, banner, list } = await bootstrap();

    // No element between the app and these displays declares the tokens.
    for (const slot of app.children) {
      slot.classList.remove('bio-theme-parent');
    }

    app.style.setProperty('--bio-text', 'rgb(1, 2, 3)');
    app.style.setProperty('--bio-warning-marker', 'rgb(4, 5, 6)');

    expect(styleOf(list.element).color).toBe('rgb(1, 2, 3)');
    expect(styleOf(banner.element.querySelector('.bpd-notice')).color).toBe('rgb(1, 2, 3)');
    expect(styleOf(list.element.querySelector('.bpd-list__icon--warning .bpd-list__icon-shape')).fill)
      .toBe('rgb(4, 5, 6)');
  });

  it('shows the values of @bpmn-io/theme 0.3.0 without a theme', async () => {
    const { canvas, banner, list } = await bootstrap();

    // hsl(225, 10%, 15%), hsl(38, 100%, 96%), hsl(360, 100%, 45%) and hsl(28, 100%, 45%)
    expect(styleOf(list.element).color).toBe('rgb(34, 36, 42)');
    expect(styleOf(banner.element.querySelector('.bpd-notice')).backgroundColor).toBe('rgb(255, 248, 235)');
    expect(styleOf(canvas.querySelector('.bpd-counter .bpd-icon__shape')).fill).toBe('rgb(230, 0, 0)');
    expect(styleOf(list.element.querySelector('.bpd-list__icon--warning .bpd-list__icon-shape')).fill)
      .toBe('rgb(230, 107, 0)');
  });

  it('lets a theme on .bio-theme-parent recolour every display in a marked container', async () => {
    const { app, canvas, banner, toast, list } = await bootstrap();

    applyTheme(app);

    const counterButton = canvas.querySelector('.bpd-counter__button');

    expect(styleOf(counterButton).color).toBe(THEME['--bio-text']);
    expect(styleOf(counterButton).backgroundColor).toBe(THEME['--bio-danger-surface-subtle']);
    expect(styleOf(counterButton).borderTopColor).toBe(THEME['--bio-danger-marker']);

    const marker = canvas.querySelector('.bpd-marker[data-severity="error"]');

    expect(styleOf(marker.querySelector('.bpd-icon__shape')).fill).toBe(THEME['--bio-danger-marker']);
    expect(styleOf(marker.querySelector('.bpd-icon__shape')).stroke).toBe(THEME['--bio-surface']);
    expect(styleOf(marker.querySelector('.bpd-icon__glyph')).fill).toBe(THEME['--bio-text-on-primary']);
    expect(styleOf(marker.querySelector('.bpd-marker__items')).backgroundColor).toBe(THEME['--bio-surface-overlay']);

    const bannerNotice = banner.element.querySelector('.bpd-notice');

    expect(styleOf(bannerNotice).color).toBe(THEME['--bio-text']);
    expect(styleOf(bannerNotice).backgroundColor).toBe(THEME['--bio-warning-surface']);
    expect(styleOf(bannerNotice).borderBottomColor).toBe(THEME['--bio-warning']);
    expect(styleOf(bannerNotice.querySelector('.bpd-notice__icon-shape')).fill).toBe(THEME['--bio-warning-marker']);

    const toastNotice = toast.element.querySelector('.bpd-notice');

    expect(styleOf(toastNotice).backgroundColor).toBe(THEME['--bio-surface-overlay']);
    expect(styleOf(toastNotice.querySelector('.bpd-notice__detail')).color).toBe(THEME['--bio-text-subtle']);
    expect(styleOf(toastNotice.querySelector('.bpd-notice__action')).backgroundColor).toBe(THEME['--bio-surface']);

    expect(styleOf(list.element).backgroundColor).toBe(THEME['--bio-surface']);
    expect(styleOf(list.element).color).toBe(THEME['--bio-text']);
    expect(styleOf(list.element.querySelector('.bpd-list__header')).backgroundColor).toBe(THEME['--bio-surface-subtle']);
    expect(styleOf(list.element.querySelector('.bpd-list__cell--source')).color).toBe(THEME['--bio-text-subtle']);
    expect(styleOf(list.element.querySelector('.bpd-list__icon--info .bpd-list__icon-shape')).fill)
      .toBe(THEME['--bio-info-marker']);

    const action = list.element.querySelector('.bpd-list__action');

    expect(styleOf(action).color).toBe(THEME['--bio-text']);
    expect(styleOf(action).backgroundColor).toBe(THEME['--bio-surface']);
    expect(styleOf(action).borderTopColor).toBe(THEME['--bio-text-subtle']);
  });

  it('leaves no light default colour under a theme that sets every token', async () => {
    const { app, canvas, banner, toast, list } = await bootstrap();

    applyTheme(app);

    const themed = new Set(Object.values(THEME));
    const allowed = (color) => themed.has(color) || /^rgba\(.*, 0\)$/.test(color) || color === 'none';

    const roots = [
      canvas.querySelector('.bpd-counter'),
      ...canvas.querySelectorAll('.bpd-marker'),

      // The live regions have no box and no colour of their own.
      banner.element.querySelector('.bpd-notice'),
      toast.element.querySelector('.bpd-notice'),
      list.element
    ];

    let checked = 0;

    for (const root of roots) {
      for (const node of [ root, ...root.querySelectorAll('*') ]) {
        // An svg root paints nothing itself.
        if (node.localName === 'svg') {
          continue;
        }

        const style = styleOf(node);

        const colours = node instanceof SVGElement
          ? [ style.fill, style.stroke ]
          : [ style.color, style.backgroundColor, style.borderTopColor, style.borderBottomColor ];

        for (const colour of colours) {
          checked++;

          expect(allowed(colour), `${node.getAttribute('class')} has ${colour}`).toBe(true);
        }
      }
    }

    expect(checked).toBeGreaterThan(200);
  });

  it('outlines the icons of the findings list in the surface colour', async () => {
    const { list, get } = await bootstrap();

    // The row of the selected element and a pressed filter have a tinted background.
    get('selection').select(get('elementRegistry').get('Task_1'));
    list.element.querySelector('.bpd-list__filter[data-severity="warning"]').click();

    const shapes = [ ...list.element.querySelectorAll('.bpd-list__icon-shape') ];

    expect(shapes.length).toBeGreaterThan(4);

    for (const shape of shapes) {
      const style = styleOf(shape);

      expect(style.stroke).toBe('rgb(255, 255, 255)');
      expect(parseFloat(style.strokeWidth)).toBeGreaterThanOrEqual(3);
      expect(style.paintOrder).toContain('stroke');
      expect(contrast(style.fill, style.stroke)).toBeGreaterThanOrEqual(3);
    }

    const pressed = list.element.querySelector('.bpd-list__filter[aria-pressed="true"] .bpd-list__icon-shape');
    const pressedBackground = styleOf(pressed.closest('.bpd-list__filter')).backgroundColor;

    // The warning colour alone misses 3:1 on the pressed filter. The outline carries it.
    expect(contrast(styleOf(pressed).fill, pressedBackground)).toBeLessThan(3);
    expect(contrast(styleOf(pressed).fill, styleOf(pressed).stroke)).toBeGreaterThanOrEqual(3);
  });
});

describe('German translation in an editor', () => {

  it('translates every display through the translate service', async () => {
    const { canvas, banner, toast, list } = await bootstrap([ createTranslateModule(de, { locale: 'de' }) ]);

    expect(canvas.querySelector('.bpd-counter__text').textContent).toBe('1 Fehler, 3 Warnungen, 1 Hinweis');
    expect(canvas.querySelector('.bpd-counter__button').title).toBe('Markierungen ein- oder ausblenden');

    expect(canvas.querySelector('.bpd-marker[data-severity="error"] button').getAttribute('aria-label'))
      .toBe('1 Fehler, 1 Warnung');

    expect(banner.element.querySelector('.bpd-notice__severity').textContent).toBe('Warnung: ');
    expect(banner.element.querySelector('.bpd-notice__close').getAttribute('aria-label')).toBe('Schließen');

    expect(toast.element.textContent).toContain('Import mit 2 Warnungen abgeschlossen');
    expect(toast.element.querySelector('.bpd-notice__action').textContent).toBe('Details anzeigen');

    expect(list.element.querySelector('.bpd-list__title').textContent).toBe('Befunde');
    expect(list.element.querySelector('.bpd-list__status').textContent).toBe('5 Befunde');
    expect(list.element.querySelector('.bpd-list__cell--scope-application').textContent).toBe('Anwendung');
  });

  it('keeps the texts of bpmn-js that the example does not cover', async () => {
    const { get } = await bootstrap([ createTranslateModule(de, { locale: 'de' }) ]);

    expect(get('translate')('Append {type}', { type: 'Task' })).toBe('Append Task');
  });
});

// The screenshot for the pull request of issue #16.
//
//   VITE_BPD_SCREENSHOTS=1 npm run test:browser -- theming
//
// It writes docs/screenshots/theming-*.png. A normal run skips it, so the
// working tree stays clean.
describe('screenshots', () => {

  it.runIf(import.meta.env.VITE_BPD_SCREENSHOTS)('shows the German texts with the default values', async () => {
    const { app } = await bootstrap([ createTranslateModule(de, { locale: 'de' }) ]);

    app.style.border = '1px solid #b9bcc6';

    await page.screenshot({ element: app, path: '../../docs/screenshots/theming-german-default.png' });
  });

  it.runIf(import.meta.env.VITE_BPD_SCREENSHOTS)('shows the German texts with a synthetic dark theme', async () => {
    const { app, canvas } = await bootstrap([ createTranslateModule(de, { locale: 'de' }) ]);

    applyTheme(app);

    // The theme of a host also colours the canvas. This stands in for it.
    app.style.background = THEME['--bio-surface'];
    canvas.style.background = 'rgb(18, 20, 25)';
    canvas.style.filter = 'none';

    await page.screenshot({ element: app, path: '../../docs/screenshots/theming-german-dark.png' });
  });
});
