// Runs the render hook sample of docs/host-renderers.md (issue #46).
//
// The sample imports the library by its package name, as a host does.
// test/browser/host-render-hook.test.js runs the same file with layout.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createDiagnosticsStore } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import { IMPORT_SUMMARY_EVENT, createImportSummary }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';

import {
  bannerHook,
  createHostNotices,
  plainNotice,
  toastHook
} from '../../../examples/host/render-hook.js';

const STATUS_URL = 'https://status.example.test/';

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  vi.restoreAllMocks();

  while (cleanups.length) {
    cleanups.pop()();
  }
});

function createEventBus() {
  const listeners = new Map();

  return {
    on: (event, listener) => listeners.set(event, listener),
    off: (event) => listeners.delete(event),
    fire: (event, payload) => listeners.get(event)?.(payload)
  };
}

function createHost(translate) {
  const bannerSlot = document.body.appendChild(document.createElement('div'));
  const canvas = document.body.appendChild(document.createElement('div'));

  const store = createDiagnosticsStore();
  const eventBus = createEventBus();

  const notices = createHostNotices({
    bannerSlot,
    canvas,
    diagnostics: store,
    eventBus,
    translate,
    statusUrl: STATUS_URL
  });

  cleanups.push(() => {
    notices.banner.destroy();
    notices.toast.destroy();
    bannerSlot.remove();
    canvas.remove();
  });

  return { ...notices, store, eventBus };
}

const finding = (key, severity = 'warning') => ({
  key,
  severity,
  scope: { type: 'application' },
  message: `Synthetic ${severity} ${key}`
});

const summaryOf = (count) => createImportSummary({
  warnings: Array.from({ length: count }, (_, index) => ({ message: `Synthetic warning ${index + 1}` }))
});

describe('docs samples: host renderers, render-hook.js', () => {

  describe('banner', () => {

    it('suppresses a session finding and lets the next finding move up', () => {
      const { banner, store } = createHost();

      store.set('synthetic', [ finding('session:expired', 'error'), finding('timeout:tx.example.test') ]);

      expect(banner.getFinding().key).toBe('timeout:tx.example.test');
      expect(banner.element.getAttribute('role')).toBe('status');

      store.set('synthetic', [ finding('session:expired', 'error') ]);

      expect(banner.getFinding()).toBeNull();
      expect(banner.element.childElementCount).toBe(0);
    });

    it('replaces the notice of an information and keeps the live region', () => {
      const { banner, store } = createHost();

      store.set('synthetic', [ finding('release:notes', 'info') ]);

      const notice = banner.element.firstElementChild;

      expect(banner.element.getAttribute('role')).toBe('status');
      expect(banner.element.querySelector('.bpd-notice')).toBeNull();
      expect(notice.className).toBe('host-notice host-notice--info');
      expect(notice.hasAttribute('role')).toBe(false);
      expect(notice.textContent).toBe('Information: Synthetic info release:notesClose');

      notice.querySelector('button').click();

      expect(banner.getFinding()).toBeNull();
    });

    it('adjusts the notice of a network finding with a link', () => {
      const { banner, store } = createHost();

      store.set('synthetic', [ finding('network:tx.example.test', 'error') ]);

      const notice = banner.element.firstElementChild;
      const link = notice.querySelector('.bpd-notice__body a');

      expect(banner.element.getAttribute('role')).toBe('alert');
      expect(notice.classList.contains('bpd-notice--banner')).toBe(true);
      expect(link.href).toBe(STATUS_URL);
      expect(link.textContent).toBe('Status page');
      expect(notice.querySelector('.bpd-notice__close')).not.toBeNull();
    });

    it('leaves every other finding to the default notice', () => {
      const { banner, store } = createHost();

      store.set('synthetic', [ finding('timeout:tx.example.test') ]);

      const notice = banner.element.firstElementChild;

      expect(notice.className).toBe('bpd-notice bpd-notice--banner bpd-notice--warning');
      expect(notice.querySelector('a')).toBeNull();
    });

    it('reports nothing to the console', () => {
      const log = vi.spyOn(console, 'error');
      const { store } = createHost();

      store.set('synthetic', [
        finding('session:expired', 'error'),
        finding('network:tx.example.test', 'error'),
        finding('release:notes', 'info')
      ]);
      store.set('synthetic', [ finding('release:notes', 'info') ]);

      expect(log).not.toHaveBeenCalled();
    });
  });

  describe('toast', () => {

    it('suppresses the toast of a failed import', () => {
      const { toast, eventBus } = createHost();

      eventBus.fire(IMPORT_SUMMARY_EVENT, { summary: createImportSummary({ error: new Error('Synthetic failure') }) });

      expect(toast.getSummary()).toBeNull();
      expect(toast.element.childElementCount).toBe(0);
    });

    it('replaces the notice of a single warning', () => {
      const { toast, eventBus } = createHost();

      eventBus.fire(IMPORT_SUMMARY_EVENT, { summary: summaryOf(1) });

      const notice = toast.element.firstElementChild;

      expect(toast.element.getAttribute('role')).toBe('status');
      expect(notice.className).toBe('host-notice host-notice--warning');
      expect(notice.textContent).toBe('Warning: Synthetic warning 1Close');

      notice.querySelector('button').click();

      expect(toast.getSummary()).toBeNull();
    });

    it('adjusts the default notice of several warnings', () => {
      const { toast, eventBus } = createHost();

      eventBus.fire(IMPORT_SUMMARY_EVENT, { summary: summaryOf(3) });

      const notice = toast.element.firstElementChild;

      expect(notice.classList.contains('bpd-notice--toast')).toBe(true);
      expect(notice.dataset.warnings).toBe('3');
      expect(notice.querySelector('.bpd-notice__action').getAttribute('aria-expanded')).toBe('false');
    });
  });

  describe('replacement', () => {

    it('translates its texts and names the severity as text', () => {
      const translate = (template) => ({ 'Error:': 'Fehler:', Close: 'Schließen' }[template] || template);

      const notice = plainNotice({ severity: 'error', translate, close() {} }, 'Synthetic');

      expect(notice.querySelector('strong').textContent).toBe('Fehler: ');
      expect(notice.querySelector('button').textContent).toBe('Schließen');
      expect(notice.querySelector('button').type).toBe('button');
    });

    it('writes the text as text, never as markup', () => {
      const notice = plainNotice({ severity: 'info', translate: (text) => text, close() {} }, '<img src=x>');

      expect(notice.querySelector('img')).toBeNull();
      expect(notice.querySelector('span').textContent).toBe('<img src=x>');
    });
  });

  it('exports the hooks that the guide shows', () => {
    expect(typeof bannerHook(STATUS_URL)).toBe('function');
    expect(typeof toastHook).toBe('function');
  });
});
