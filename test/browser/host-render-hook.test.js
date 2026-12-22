// The render hook of the host renderers in a real browser (issue #46).
//
// These tests need layout, real keyboard input, the accessibility tree and
// the import of a real editor. The logic is covered in
// test/unit/host/render-hook.test.js.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '../../src/host/host.css';

import BpmPlusDiagnosticsModule, { createDiagnosticsStore } from '../../src/core/index.js';
import BpmPlusDiagnosticsImportModule, { bindDmnImport } from '../../src/import/index.js';
import { createBanner, createImportToast } from '../../src/host/index.js';

import { createHostNotices } from '../../examples/host/render-hook.js';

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
  vi.restoreAllMocks();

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

// A notice of the host, without any class of the library.
function hostNotice(text, close) {
  const notice = document.createElement('div');

  notice.style.cssText = 'display: flex; gap: 8px; padding: 8px 16px; background: #ffffff; color: #1a1a1a;';

  const message = notice.appendChild(document.createElement('span'));

  message.textContent = text;

  const button = notice.appendChild(document.createElement('button'));

  button.type = 'button';
  button.textContent = 'Dismiss';
  button.style.cssText = 'min-width: 24px; min-height: 24px;';
  button.addEventListener('click', close);

  return notice;
}

function throwingHook() {
  throw new Error('Synthetic hook failure');
}

describe('render hook of the banner in a real browser', () => {

  function bannerWith(render, options = {}) {
    const app = createApp();
    const banner = createBanner({ container: app.bannerSlot, render, ...options });

    cleanups.push(() => banner.destroy());

    return { ...app, banner };
  }

  it('adjust: an added control is inside the live region and in the tab order', async () => {
    const { before, banner } = bannerWith(({ createDefault }) => {
      const notice = createDefault();
      const link = document.createElement('a');

      link.href = 'https://status.example.test/';
      link.textContent = 'Status page';

      notice.querySelector('.bpd-notice__body').appendChild(link);

      return notice;
    });

    before.focus();

    banner.set([ finding('network:tx.example.test', 'error') ]);

    // The renderer never moves the focus. The role follows the severity.
    expect(document.activeElement).toBe(before);
    await expect.element(page.getByRole('alert')).toHaveTextContent(
      'Error: Synthetic error network:tx.example.test.Status page'
    );

    const notice = banner.element.firstElementChild;
    const link = notice.querySelector('a');

    const box = link.getBoundingClientRect();
    const frame = notice.getBoundingClientRect();

    expect(box.height).toBeGreaterThan(0);
    expect(box.top).toBeGreaterThanOrEqual(frame.top);
    expect(box.bottom).toBeLessThanOrEqual(frame.bottom);

    await userEvent.keyboard('{Tab}');

    expect(document.activeElement).toBe(link);

    await userEvent.keyboard('{Tab}');

    const close = notice.querySelector('.bpd-notice__close');

    expect(document.activeElement).toBe(close);

    await userEvent.keyboard('{Enter}');

    expect(banner.getFinding()).toBeNull();
    expect(banner.element.getBoundingClientRect().height).toBe(0);
  });

  it('replace: the notice of the host is announced by the live region of the renderer', async () => {
    const onClose = vi.fn();

    const { before, bannerSlot, banner } = bannerWith(
      ({ finding: shown, close }) => hostNotice(shown.message, close),
      { onClose }
    );

    before.focus();

    banner.set([ finding('network:tx.example.test', 'warning') ]);

    expect(document.activeElement).toBe(before);
    expect(page.getByRole('status').query()).toBe(banner.element);
    expect(page.getByRole('alert').query()).toBeNull();
    await expect.element(page.getByRole('status')).toHaveTextContent('Synthetic warning network:tx.example.test.Dismiss');

    // The replacement is the only child. It spans the slot of the host.
    expect(banner.element.childElementCount).toBe(1);
    expect(banner.element.querySelector('.bpd-notice')).toBeNull();
    expect(banner.element.getBoundingClientRect().width).toBe(bannerSlot.getBoundingClientRect().width);
    expect(banner.element.getBoundingClientRect().height).toBeGreaterThan(24);

    banner.set([ finding('authorization:tx.example.test', 'error') ]);

    expect(page.getByRole('alert').query()).toBe(banner.element);
    expect(page.getByRole('status').query()).toBeNull();

    // The close control of the host is a button. The keyboard reaches it.
    await userEvent.keyboard('{Tab}');

    const button = banner.element.querySelector('button');

    expect(document.activeElement).toBe(button);
    await expect.element(page.elementLocator(button)).toHaveAccessibleName('Dismiss');

    await userEvent.keyboard('{Enter}');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose.mock.calls[0][0].key).toBe('authorization:tx.example.test');
    expect(banner.element.getBoundingClientRect().height).toBe(0);
  });

  it('suppress: a suppressed finding takes no space and the next one shows', async () => {
    const { banner } = bannerWith(({ finding: shown }) => (shown.key.startsWith('network:') ? false : undefined));

    banner.set([ finding('network:tx.example.test', 'error') ]);

    expect(banner.element.getBoundingClientRect().height).toBe(0);
    expect(page.getByRole('alert').query()).toBeNull();

    banner.set([ finding('network:tx.example.test', 'error'), finding('timeout:tx.example.test', 'warning') ]);

    await expect.element(page.getByRole('status')).toHaveTextContent('Warning: Synthetic warning timeout:tx.example.test.');
    expect(page.getByRole('alert').query()).toBeNull();
    expect(banner.element.getBoundingClientRect().height).toBeGreaterThan(30);
    expect(document.querySelectorAll('.bpd-notice--banner')).toHaveLength(1);
  });

  it('a hook that throws leaves bpmn-js and its producers alone', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { bannerSlot, canvas } = createApp();

    const { get } = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsModule ],
      xml: simpleBpmn,
      config: { container: canvas }
    });

    const diagnostics = get('bpmPlusDiagnostics');

    const banner = createBanner({
      container: bannerSlot,
      diagnostics,
      translate: get('translate'),
      render: throwingHook
    });

    cleanups.push(() => banner.destroy());

    expect(() => diagnostics.set('synthetic', [ finding('network:tx.example.test', 'error') ])).not.toThrow();

    await expect.element(page.getByRole('alert')).toHaveTextContent('Error: Synthetic error network:tx.example.test.');
    expect(banner.element.getBoundingClientRect().height).toBeGreaterThan(30);
    expect(log).toHaveBeenCalledTimes(1);

    // The editor still works.
    expect(get('elementRegistry').get('Task_1')).toBeDefined();
    expect(() => diagnostics.clear('synthetic')).not.toThrow();
    expect(banner.element.getBoundingClientRect().height).toBe(0);
  });
});

describe('render hook of the import toast in bpmn-js', () => {

  const config = { moddleExtensions: { syn: syntheticExtension } };

  async function bootstrap(options) {
    const { before, canvas } = createApp();

    const result = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsImportModule ],
      xml: simpleBpmn,
      config: { ...config, container: canvas }
    });

    const toast = createImportToast({
      container: canvas,
      eventBus: result.get('eventBus'),
      translate: result.get('translate'),
      ...options
    });

    cleanups.push(() => toast.destroy());

    return { ...result, before, canvas, toast };
  }

  function expectLowerRightCorner(node, canvas) {
    const box = node.getBoundingClientRect();
    const frame = canvas.getBoundingClientRect();

    expect(box.width).toBeGreaterThan(200);
    expect(box.height).toBeGreaterThan(0);
    expect(box.right).toBeLessThanOrEqual(frame.right);
    expect(box.left).toBeGreaterThan(frame.left + frame.width / 2);
    expect(box.bottom).toBeLessThanOrEqual(frame.bottom);
    expect(box.top).toBeGreaterThan(frame.top + frame.height / 2);
  }

  it('adjust: the default toast keeps its place and its details list', async () => {
    const { modeler, canvas, toast } = await bootstrap({
      render({ summary, createDefault }) {
        const notice = createDefault();

        notice.dataset.warnings = String(summary.warningCount);

        return notice;
      }
    });

    await modeler.importXML(unparsableExtensionBpmn);

    const notice = toast.element.firstElementChild;

    expect(notice.dataset.warnings).toBe('2');
    expect(page.getByRole('status').query()).toBe(toast.element);
    expectLowerRightCorner(notice, canvas);

    const action = notice.querySelector('.bpd-notice__action');
    const list = notice.querySelector('.bpd-notice__list');

    action.focus();

    await userEvent.keyboard('{Enter}');

    expect(action.getAttribute('aria-expanded')).toBe('true');
    expect(list.getBoundingClientRect().height).toBeGreaterThan(0);
  });

  it('replace: the notice of the host sits where the toast sits and closes by keyboard', async () => {
    const onClose = vi.fn();

    const { modeler, before, canvas, toast } = await bootstrap({
      onClose,
      render: ({ summary, close }) => hostNotice(summary.message, close)
    });

    before.focus();

    await modeler.importXML(unparsableExtensionBpmn);

    expect(document.activeElement).toBe(before);
    expect(page.getByRole('status').query()).toBe(toast.element);
    await expect.element(page.getByRole('status')).toHaveTextContent('Import finished with 2 warningsDismiss');

    expect(toast.element.childElementCount).toBe(1);
    expect(document.querySelector('.bpd-notice--toast')).toBeNull();
    expectLowerRightCorner(toast.element.firstElementChild, canvas);

    const button = toast.element.querySelector('button');

    button.focus();

    await userEvent.keyboard('{Enter}');

    expect(toast.element.childElementCount).toBe(0);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose.mock.calls[0][0].warningCount).toBe(2);

    // The next import shows the next replacement. A clean import shows none.
    await modeler.importXML(unparsableExtensionBpmn);

    expect(toast.element.childElementCount).toBe(1);

    await modeler.importXML(simpleBpmn);

    expect(toast.element.childElementCount).toBe(0);
  });

  it('suppress: an import with warnings shows no toast', async () => {
    const render = vi.fn(() => false);
    const { modeler, toast } = await bootstrap({ render });

    const { warnings } = await modeler.importXML(unparsableExtensionBpmn);

    expect(warnings).toHaveLength(2);
    expect(render).toHaveBeenCalledTimes(1);
    expect(render.mock.calls[0][0].summary.warningCount).toBe(2);

    expect(toast.getSummary()).toBeNull();
    expect(toast.element.childElementCount).toBe(0);
    expect(toast.element.getBoundingClientRect().height).toBe(0);
    expect(document.querySelector('.bpd-notice')).toBeNull();
  });

  it('a hook that throws does not break the import', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { modeler, get, canvas, toast } = await bootstrap({ render: throwingHook });

    const { warnings } = await modeler.importXML(unparsableExtensionBpmn);

    expect(warnings).toHaveLength(2);
    expect(get('elementRegistry').filter((element) => element.type === 'bpmn:Task').length).toBeGreaterThan(0);

    const notice = toast.element.firstElementChild;

    expect(notice.classList.contains('bpd-notice--toast')).toBe(true);
    expect(toast.element.textContent).toMatch(/^Warning: Import finished with 2 warnings/);
    expectLowerRightCorner(notice, canvas);

    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toMatch(/render hook of the toast failed/);
  });
});

describe('render hook of the import toast in dmn-js', () => {

  async function bootstrap(options) {
    const { canvas } = createApp();
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({
      modules: Object.fromEntries(DMN_VIEWS.map((view) => [ view, [ BpmPlusDiagnosticsModule ] ])),
      config: {
        container: canvas,
        ...Object.fromEntries(DMN_VIEWS.map((view) => [ view, { bpmPlusDiagnostics: { store } } ]))
      }
    });

    const toast = createImportToast({ container: canvas, ...options });
    const binding = bindDmnImport(modeler, { store, onSummary: toast.show });

    cleanups.push(() => {
      binding.unbind();
      toast.destroy();
    });

    return { modeler, toast };
  }

  it('replace and suppress: the hook decides per import', async () => {
    let suppress = false;

    const { modeler, toast } = await bootstrap({
      render: ({ summary, close }) => (suppress ? false : hostNotice(summary.message, close))
    });

    await modeler.importXML(importWarningDmn);

    expect(toast.element.childElementCount).toBe(1);
    expect(toast.element.getAttribute('role')).toBe('status');
    expect(toast.element.firstElementChild.textContent).toBe('Import finished with 2 warningsDismiss');
    expect(document.querySelector('.bpd-notice--toast')).toBeNull();

    suppress = true;

    await modeler.importXML(importWarningDmn);

    expect(toast.element.childElementCount).toBe(0);
    expect(toast.getSummary()).toBeNull();
  });

  it('a hook that throws does not leave the import pending', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { modeler, toast } = await bootstrap({ render: throwingHook });

    const { warnings } = await modeler.importXML(importWarningDmn);

    expect(warnings).toHaveLength(2);
    expect(modeler.getActiveView()).toBeDefined();
    expect(document.querySelectorAll('.bpd-notice--toast')).toHaveLength(1);
    expect(toast.element.querySelector('.bpd-notice__text').textContent).toBe('Import finished with 2 warnings');
    expect(log).toHaveBeenCalledTimes(1);

    await modeler.importXML(simpleDmn);

    expect(document.querySelectorAll('.bpd-notice--toast')).toHaveLength(0);
  });
});

// The sample of docs/host-renderers.md, wired to a real editor.
describe('render hook sample in bpmn-js', () => {

  it('adjusts, replaces and suppresses for the banner and the toast', async () => {
    const log = vi.spyOn(console, 'error');
    const { bannerSlot, canvas } = createApp();

    const { modeler, get } = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsModule, BpmPlusDiagnosticsImportModule ],
      xml: simpleBpmn,
      config: { moddleExtensions: { syn: syntheticExtension }, container: canvas }
    });

    const diagnostics = get('bpmPlusDiagnostics');

    const { banner, toast } = createHostNotices({
      bannerSlot,
      canvas,
      diagnostics,
      eventBus: get('eventBus'),
      translate: get('translate'),
      statusUrl: 'https://status.example.test/'
    });

    cleanups.push(() => {
      banner.destroy();
      toast.destroy();
    });

    // Suppress.
    diagnostics.set('synthetic', [ finding('session:expired', 'error') ]);

    expect(banner.element.getBoundingClientRect().height).toBe(0);

    // Replace.
    diagnostics.set('synthetic', [ finding('session:expired', 'error'), finding('release:notes', 'info') ]);

    // The empty live region of the toast has the role `status` as well.
    await expect.element(page.getByRole('status').filter({ hasText: 'release:notes' })).toHaveTextContent(
      'Information: Synthetic info release:notes.Close'
    );
    expect(page.getByRole('status').filter({ hasText: 'release:notes' }).query()).toBe(banner.element);
    await expect.element(page.elementLocator(banner.element.querySelector('button'))).toHaveAccessibleName('Close');

    // Adjust.
    diagnostics.set('synthetic', [ finding('network:tx.example.test', 'error') ]);

    await expect.element(page.getByRole('alert')).toHaveTextContent(
      'Error: Synthetic error network:tx.example.test.Status page'
    );
    await expect.element(page.getByRole('link', { name: 'Status page' })).toBeVisible();

    diagnostics.clear('synthetic');

    // The toast of an import with two warnings is the adjusted default notice.
    await modeler.importXML(unparsableExtensionBpmn);

    expect(toast.element.firstElementChild.dataset.warnings).toBe('2');
    expect(toast.element.firstElementChild.classList.contains('bpd-notice--toast')).toBe(true);

    expect(log).not.toHaveBeenCalled();
  });
});
