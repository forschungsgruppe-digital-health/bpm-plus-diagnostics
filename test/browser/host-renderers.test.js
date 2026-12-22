// The host renderers in a real browser (issue #14, sketch numbers 1 and 9).
//
// These tests need layout, computed styles, real keyboard input and media
// emulation. The logic is covered in test/unit/host.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '../../src/host/host.css';

import BpmPlusDiagnosticsModule, { createDiagnosticsStore } from '../../src/core/index.js';
import BpmPlusDiagnosticsImportModule, { bindDmnImport } from '../../src/import/index.js';
import { createBanner, createImportToast } from '../../src/host/index.js';

import {
  DMN_VIEWS,
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

import syntheticExtension from '../fixtures/import/synthetic-extension.json';
import importWarningDmn from '../fixtures/import/import-warning.dmn?raw';
import unparsableExtensionBpmn from '../fixtures/import/unparsable-extension.bpmn?raw';

/** @type {Array<() => void | Promise<void>>} */
const cleanups = [];

beforeAll(async () => {
  await page.viewport(1280, 800);
});

beforeEach(() => {
  window.scrollTo(0, 0);
});

afterEach(async () => {
  while (cleanups.length) {
    await cleanups.pop()();
  }
});

// A host page after the editor mockup: a banner slot above the canvas.
function createApp({ width = 900, height = 420 } = {}) {
  const app = document.createElement('div');

  app.style.cssText = `width: ${width}px; font-family: Arial, sans-serif; background: #ffffff;`;

  const before = app.appendChild(document.createElement('button'));

  before.textContent = 'Synthetic host toolbar';

  const bannerSlot = app.appendChild(document.createElement('div'));
  const canvas = app.appendChild(document.createElement('div'));

  canvas.style.cssText = `position: relative; height: ${height}px; overflow: hidden;`;

  document.body.appendChild(app);
  cleanups.push(() => app.remove());

  return { app, before, bannerSlot, canvas };
}

const finding = (key, severity = 'warning', extra = {}) => ({
  key,
  severity,
  scope: { type: 'application' },
  message: `Synthetic ${severity} ${key}.`,
  ...extra
});

// Relative luminance and contrast ratio after WCAG 2.2.
function channelsOf(color) {
  const canvas = document.createElement('canvas');

  canvas.width = canvas.height = 1;

  const context = canvas.getContext('2d', { willReadFrequently: true });

  // The canvas turns every CSS colour notation into sRGB bytes.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, 1, 1);
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);

  return [ ...context.getImageData(0, 0, 1, 1).data ].slice(0, 3);
}

function luminance(color) {
  const [ r, g, b ] = channelsOf(color).map((value) => {
    const channel = value / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [ light, dark ] = [ luminance(a), luminance(b) ].sort((x, y) => y - x);

  return (light + 0.05) / (dark + 0.05);
}

const styleOf = (node) => getComputedStyle(node);

function intersects(a, b) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

async function emulateReducedMotion(value) {
  await cdp().send('Emulation.setEmulatedMedia', {
    features: [ { name: 'prefers-reduced-motion', value } ]
  });
}

describe('banner in a real browser', () => {

  it('takes no space while it is empty and spans the host when it shows', () => {
    const { bannerSlot } = createApp();
    const banner = createBanner({ container: bannerSlot });

    cleanups.push(() => banner.destroy());

    expect(banner.element.getBoundingClientRect().height).toBe(0);

    banner.set([ finding('network:tx.example.test') ]);

    const box = banner.element.getBoundingClientRect();

    expect(box.height).toBeGreaterThan(30);
    expect(box.width).toBe(900);

    banner.close();

    expect(banner.element.getBoundingClientRect().height).toBe(0);
  });

  it('exposes role="status" for a warning and role="alert" for an error', async () => {
    const { bannerSlot } = createApp();
    const banner = createBanner({ container: bannerSlot });

    cleanups.push(() => banner.destroy());

    banner.set([ finding('network:tx.example.test', 'warning') ]);

    await expect.element(page.getByRole('status')).toHaveTextContent('Warning: Synthetic warning network:tx.example.test.');
    expect(page.getByRole('alert').query()).toBeNull();

    banner.set([ finding('authorization:tx.example.test', 'error') ]);

    await expect.element(page.getByRole('alert')).toHaveTextContent('Error: Synthetic error authorization:tx.example.test.');
    expect(page.getByRole('status').query()).toBeNull();
  });

  it('hides the severity text visually and keeps it for a screen reader', () => {
    const { bannerSlot } = createApp();
    const banner = createBanner({ container: bannerSlot });

    cleanups.push(() => banner.destroy());

    banner.set([ finding('a') ]);

    const prefix = banner.element.querySelector('.bpd-notice__severity');
    const box = prefix.getBoundingClientRect();

    expect(box.width).toBeLessThanOrEqual(1);
    expect(box.height).toBeLessThanOrEqual(1);
    expect(styleOf(prefix).display).not.toBe('none');
    expect(styleOf(prefix).visibility).toBe('visible');
  });

  it('is operable by keyboard and never takes the focus', async () => {
    const { before, bannerSlot } = createApp();

    let actions = 0;

    const banner = createBanner({ container: bannerSlot });

    cleanups.push(() => banner.destroy());

    before.focus();

    banner.set([ finding('a', 'warning', { action: { label: 'Open settings', onClick: () => actions++ } }) ]);

    expect(document.activeElement).toBe(before);

    await userEvent.keyboard('{Tab}');

    const action = banner.element.querySelector('.bpd-notice__action');

    expect(document.activeElement).toBe(action);
    expect(styleOf(action).outlineStyle).toBe('solid');
    expect(parseFloat(styleOf(action).outlineWidth)).toBeGreaterThanOrEqual(2);

    await userEvent.keyboard('{Enter}');

    expect(actions).toBe(1);

    await userEvent.keyboard('{Tab}');

    const close = banner.element.querySelector('.bpd-notice__close');

    expect(document.activeElement).toBe(close);
    expect(styleOf(close).outlineStyle).toBe('solid');
    await expect.element(page.elementLocator(close)).toHaveAccessibleName('Close');

    await userEvent.keyboard('{Enter}');

    expect(banner.getFinding()).toBeNull();
    expect(banner.element.childElementCount).toBe(0);
  });

  it.each([ 'error', 'warning', 'info' ])('has enough contrast for the severity %s', (severity) => {
    const { bannerSlot } = createApp();
    const banner = createBanner({ container: bannerSlot });

    cleanups.push(() => banner.destroy());

    banner.set([ finding('a', severity, { detail: 'Synthetic detail', action: { label: 'Open settings', onClick() {} } }) ]);

    const notice = banner.element.firstElementChild;
    const background = styleOf(notice).backgroundColor;

    const action = notice.querySelector('.bpd-notice__action');
    const close = notice.querySelector('.bpd-notice__close');

    // Text: 4.5 to 1 (WCAG 1.4.3).
    expect(contrast(styleOf(notice.querySelector('.bpd-notice__text')).color, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(styleOf(notice.querySelector('.bpd-notice__detail')).color, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(styleOf(action).color, styleOf(action).backgroundColor)).toBeGreaterThanOrEqual(4.5);

    // Icons and control borders: 3 to 1 (WCAG 1.4.11).
    expect(contrast(styleOf(notice.querySelector('.bpd-notice__icon-shape')).fill, background)).toBeGreaterThanOrEqual(3);
    expect(contrast(
      styleOf(notice.querySelector('.bpd-notice__icon-glyph')).fill,
      styleOf(notice.querySelector('.bpd-notice__icon-shape')).fill
    )).toBeGreaterThanOrEqual(3);
    expect(contrast(styleOf(action).borderTopColor, background)).toBeGreaterThanOrEqual(3);
    expect(contrast(styleOf(close).color, background)).toBeGreaterThanOrEqual(3);

    // Pointer targets: 24 by 24 CSS pixels (WCAG 2.5.8).
    for (const control of [ action, close ]) {
      const box = control.getBoundingClientRect();

      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
  });

  it('reads the --bio-* tokens of a host theme', () => {
    const { app, bannerSlot } = createApp();

    app.style.setProperty('--bio-warning-surface', 'rgb(1, 2, 3)');
    app.style.setProperty('--bio-text', 'rgb(250, 250, 250)');

    const banner = createBanner({ container: bannerSlot });

    cleanups.push(() => banner.destroy());

    banner.set([ finding('a') ]);

    const notice = banner.element.firstElementChild;

    expect(styleOf(notice).backgroundColor).toBe('rgb(1, 2, 3)');
    expect(styleOf(notice).color).toBe('rgb(250, 250, 250)');
  });

  it('shows one banner for the same key from two producers in bpmn-js', async () => {
    const { bannerSlot, canvas } = createApp();

    const { get } = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsModule ],
      xml: simpleBpmn,
      config: { container: canvas }
    });

    const diagnostics = get('bpmPlusDiagnostics');
    const banner = createBanner({ container: bannerSlot, diagnostics, translate: get('translate') });

    cleanups.push(() => banner.destroy());

    diagnostics.set('synthetic-a', [ finding('network:tx.example.test') ]);
    diagnostics.set('synthetic-b', [ finding('network:tx.example.test') ]);

    expect(document.querySelectorAll('.bpd-notice--banner')).toHaveLength(1);

    banner.element.querySelector('.bpd-notice__close').click();
    diagnostics.set('synthetic-b', [ finding('network:tx.example.test', 'warning', { checkedAt: 5 }) ]);

    expect(document.querySelectorAll('.bpd-notice--banner')).toHaveLength(0);

    diagnostics.set('synthetic-b', [ finding('timeout:tx.example.test') ]);

    expect(document.querySelectorAll('.bpd-notice--banner')).toHaveLength(1);
  });
});

describe('import toast in a real browser', () => {

  const config = { moddleExtensions: { syn: syntheticExtension } };

  async function bootstrap() {
    const { bannerSlot, canvas } = createApp();

    const result = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsImportModule ],
      xml: simpleBpmn,
      config: { ...config, container: canvas }
    });

    const toast = createImportToast({
      container: canvas,
      eventBus: result.get('eventBus'),
      translate: result.get('translate')
    });

    cleanups.push(() => toast.destroy());

    return { ...result, bannerSlot, canvas, toast };
  }

  it('sits in the lower right corner of the canvas and leaves the bpmn.io logo free', async () => {
    const { modeler, canvas, toast } = await bootstrap();

    await modeler.importXML(unparsableExtensionBpmn);

    const box = toast.element.firstElementChild.getBoundingClientRect();
    const frame = canvas.getBoundingClientRect();
    const logo = canvas.querySelector('.bjs-powered-by').getBoundingClientRect();

    expect(box.width).toBeGreaterThan(200);
    expect(box.right).toBeLessThanOrEqual(frame.right);
    expect(box.left).toBeGreaterThan(frame.left + frame.width / 2);
    expect(box.bottom).toBeLessThanOrEqual(frame.bottom);
    expect(box.top).toBeGreaterThan(frame.top + frame.height / 2);

    expect(logo.width).toBeGreaterThan(0);
    expect(intersects(box, logo)).toBe(false);

    // Open details make the toast grow upwards. The logo stays free.
    toast.element.querySelector('.bpd-notice__action').click();

    const open = toast.element.firstElementChild.getBoundingClientRect();

    expect(open.height).toBeGreaterThan(box.height);
    expect(open.bottom).toBe(box.bottom);
    expect(intersects(open, logo)).toBe(false);
  });

  it('stays inside a narrow canvas', async () => {
    const { canvas } = createApp({ width: 300 });
    const toast = createImportToast({ container: canvas });

    cleanups.push(() => toast.destroy());

    toast.show({
      message: 'Import finished with 1 warning',
      detail: 'unparsable content <syn:averyveryveryveryveryveryveryveryverylongname> detected',
      warningCount: 1,
      findings: []
    });

    const box = toast.element.firstElementChild.getBoundingClientRect();
    const frame = canvas.getBoundingClientRect();

    expect(box.left).toBeGreaterThanOrEqual(frame.left);
    expect(box.right).toBeLessThanOrEqual(frame.right);
  });

  it('is replaced by the next import', async () => {
    const { modeler, toast } = await bootstrap();

    expect(document.querySelectorAll('.bpd-notice--toast')).toHaveLength(0);

    await modeler.importXML(unparsableExtensionBpmn);

    const first = toast.element.firstElementChild;

    expect(page.getByRole('status').query()).toBe(toast.element);
    expect(toast.element.textContent).toMatch(/^Warning: Import finished with 2 warnings/);

    await modeler.importXML(unparsableExtensionBpmn);

    expect(document.querySelectorAll('.bpd-notice--toast')).toHaveLength(1);
    expect(toast.element.firstElementChild).not.toBe(first);
    expect(first.isConnected).toBe(false);

    await modeler.importXML(simpleBpmn);

    expect(document.querySelectorAll('.bpd-notice--toast')).toHaveLength(0);
  });

  it('opens its details by keyboard and never takes the focus', async () => {
    const { modeler, toast, canvas } = await bootstrap();

    const before = canvas.parentNode.querySelector('button');

    before.focus();

    await modeler.importXML(unparsableExtensionBpmn);

    expect(document.activeElement).toBe(before);

    const action = toast.element.querySelector('.bpd-notice__action');
    const list = toast.element.querySelector('.bpd-notice__list');

    action.focus();

    await expect.element(page.elementLocator(action)).toHaveAccessibleName('Show details');
    expect(styleOf(list).display).toBe('none');

    await userEvent.keyboard('{Enter}');

    expect(action.getAttribute('aria-expanded')).toBe('true');
    expect(styleOf(list).display).not.toBe('none');
    expect(list.getBoundingClientRect().height).toBeGreaterThan(0);

    await userEvent.keyboard(' ');

    expect(action.getAttribute('aria-expanded')).toBe('false');
    expect(styleOf(list).display).toBe('none');

    await userEvent.keyboard('{Tab}');

    expect(document.activeElement).toBe(toast.element.querySelector('.bpd-notice__close'));

    await userEvent.keyboard('{Enter}');

    expect(toast.element.childElementCount).toBe(0);
  });

  it('has enough contrast', async () => {
    const { modeler, toast } = await bootstrap();

    await modeler.importXML(unparsableExtensionBpmn);

    const notice = toast.element.firstElementChild;
    const background = styleOf(notice).backgroundColor;
    const action = notice.querySelector('.bpd-notice__action');

    action.click();

    expect(contrast(styleOf(notice.querySelector('.bpd-notice__text')).color, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(styleOf(notice.querySelector('.bpd-notice__detail')).color, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(styleOf(notice.querySelector('.bpd-notice__list-message')).color, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(styleOf(notice.querySelector('.bpd-notice__list-detail')).color, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(styleOf(action).color, styleOf(action).backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(styleOf(notice.querySelector('.bpd-notice__icon-shape')).fill, background)).toBeGreaterThanOrEqual(3);
    expect(contrast(styleOf(action).borderTopColor, background)).toBeGreaterThanOrEqual(3);
  });

  describe('prefers-reduced-motion', () => {

    afterEach(async () => {
      await cdp().send('Emulation.setEmulatedMedia', { features: [] });
    });

    it('does not move with "reduce"', async () => {
      await emulateReducedMotion('reduce');

      expect(matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true);

      const { modeler, toast, bannerSlot } = await bootstrap();
      const banner = createBanner({ container: bannerSlot });

      cleanups.push(() => banner.destroy());

      banner.set([ finding('a', 'error', { action: { label: 'Open settings', onClick() {} } }) ]);

      await modeler.importXML(unparsableExtensionBpmn);

      toast.element.querySelector('.bpd-notice__action').click();

      const nodes = [
        ...bannerSlot.querySelectorAll('*'),
        toast.element,
        ...toast.element.querySelectorAll('*')
      ];

      expect(nodes.length).toBeGreaterThan(20);

      for (const node of nodes) {
        expect(styleOf(node).animationName).toBe('none');
        expect(parseFloat(styleOf(node).transitionDuration)).toBe(0);
      }

      expect(toast.element.firstElementChild.getAnimations()).toHaveLength(0);
    });

    it('fades the toast in with "no-preference"', async () => {
      await emulateReducedMotion('no-preference');

      expect(matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false);

      const { modeler, toast } = await bootstrap();

      await modeler.importXML(unparsableExtensionBpmn);

      expect(styleOf(toast.element.firstElementChild).animationName).toBe('bpd-toast-in');
    });
  });
});

describe('import toast in dmn-js', () => {

  it('takes the summary of the manager and is replaced by the next import', async () => {
    const { canvas } = createApp();
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({
      modules: Object.fromEntries(DMN_VIEWS.map((view) => [ view, [ BpmPlusDiagnosticsModule ] ])),
      config: {
        container: canvas,
        ...Object.fromEntries(DMN_VIEWS.map((view) => [ view, { bpmPlusDiagnostics: { store } } ]))
      }
    });

    const toast = createImportToast({ container: canvas });
    const binding = bindDmnImport(modeler, { store, onSummary: toast.show });

    cleanups.push(() => {
      binding.unbind();
      toast.destroy();
    });

    await modeler.importXML(importWarningDmn);

    expect(document.querySelectorAll('.bpd-notice--toast')).toHaveLength(1);
    expect(toast.element.querySelector('.bpd-notice__text').textContent).toBe('Import finished with 2 warnings');
    expect(toast.element.getAttribute('role')).toBe('status');

    const first = toast.element.firstElementChild;

    await modeler.importXML(importWarningDmn);

    expect(document.querySelectorAll('.bpd-notice--toast')).toHaveLength(1);
    expect(toast.element.firstElementChild).not.toBe(first);

    await modeler.importXML(simpleDmn);

    expect(document.querySelectorAll('.bpd-notice--toast')).toHaveLength(0);
  });
});

// The screenshots for the comparison with the sketch numbers 1 and 9.
//
//   VITE_BPD_SCREENSHOTS=1 npm run test:browser -- host-renderers
//
// It writes docs/screenshots/host-*.png. A normal run skips it, so the
// working tree stays clean.
describe('screenshots', () => {

  async function bootstrap() {
    const { app, before, bannerSlot, canvas } = createApp({ width: 900, height: 320 });

    before.remove();
    app.style.border = '1px solid #b9bcc6';

    const result = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsImportModule ],
      config: { moddleExtensions: { syn: syntheticExtension }, container: canvas }
    });

    const banner = createBanner({ container: bannerSlot, diagnostics: result.get('bpmPlusDiagnostics') });
    const toast = createImportToast({ container: canvas, eventBus: result.get('eventBus') });

    cleanups.push(() => {
      banner.destroy();
      toast.destroy();
    });

    await result.modeler.importXML(unparsableExtensionBpmn);

    result.get('canvas').zoom('fit-viewport');

    return { ...result, app, banner, toast };
  }

  it.runIf(import.meta.env.VITE_BPD_SCREENSHOTS)('shows the sketch numbers 1 and 9', async () => {
    await emulateReducedMotion('reduce');

    cleanups.push(() => cdp().send('Emulation.setEmulatedMedia', { features: [] }));

    const { app, get, toast } = await bootstrap();
    const diagnostics = get('bpmPlusDiagnostics');

    diagnostics.set('synthetic-terminology', [
      finding('network:tx.example.test', 'warning', {
        message: 'Terminology server tx.example.test is unreachable. Search is limited to bundled code systems.',
        detail: 'Synthetic demo data. GET https://tx.example.test/fhir/metadata failed.'
      })
    ]);

    await page.screenshot({ element: app, path: '../../docs/screenshots/host-banner-warning-toast.png' });

    toast.element.querySelector('.bpd-notice__action').click();

    diagnostics.set('synthetic-terminology', [
      finding('authorization:tx.example.test', 'error', {
        message: 'Terminology server tx.example.test rejected the credentials. Check the connection settings.',
        detail: 'Synthetic demo data. HTTP 401.',
        action: { label: 'Open settings', onClick() {} }
      })
    ]);

    await page.screenshot({ element: app, path: '../../docs/screenshots/host-banner-error-toast-details.png' });
  });
});
