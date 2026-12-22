// The import toast (sketch number 9) in plain DOM.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  IMPORT_SUMMARY_EVENT,
  createImportSummary,
  default as BpmPlusDiagnosticsImportModule
} from '../../../src/import/index.js';

import { HOST_TEXTS, createImportToast } from '../../../src/host/index.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../../helpers/index.js';

import syntheticExtension from '../../fixtures/import/synthetic-extension.json';
import unparsableExtensionBpmn from '../../fixtures/import/unparsable-extension.bpmn?raw';

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  vi.useRealTimers();

  while (cleanups.length) {
    cleanups.pop()();
  }
});

function host() {
  const container = document.createElement('div');

  document.body.appendChild(container);
  cleanups.push(() => container.remove());

  return container;
}

function toast(options = {}) {
  const created = createImportToast({ container: host(), ...options });

  cleanups.push(() => created.destroy());

  return created;
}

function summaryOf(count, extra = {}) {
  const warnings = Array.from({ length: count }, (_, index) => ({
    message: `Synthetic warning ${index + 1}\n\tline: ${index + 10}`
  }));

  return createImportSummary({ warnings, ...extra });
}

const notices = (created) => created.element.querySelectorAll('.bpd-notice');
const textOf = (created) => created.element.querySelector('.bpd-notice__text').textContent;
const detailOf = (created) => created.element.querySelector('.bpd-notice__detail').textContent;
const actionsOf = (created) => created.element.querySelectorAll('.bpd-notice__action');
const closeButton = (created) => created.element.querySelector('.bpd-notice__close');
const listOf = (created) => created.element.querySelector('.bpd-notice__list');

// Loading bpmn-js takes seconds on a busy machine. The first test must not pay
// for it inside its own timeout.
beforeAll(async () => {
  await import('bpmn-js/lib/Modeler');
}, 60000);

describe('createImportToast', () => {

  describe('mounting', () => {

    it('mounts an empty live region with role="status" and nothing else', () => {
      const container = host();
      const before = document.body.childElementCount;

      const created = createImportToast({ container });

      cleanups.push(() => created.destroy());

      expect(container.children).toHaveLength(1);
      expect(created.element.className).toBe('bpd-toast');
      expect(created.element.getAttribute('role')).toBe('status');
      expect(created.element.childElementCount).toBe(0);
      expect(created.getSummary()).toBeNull();
      expect(document.body.childElementCount).toBe(before);
    });

    it('rejects invalid options', () => {
      const container = host();

      expect(() => createImportToast()).toThrow(/needs "container"/);
      expect(() => createImportToast({ container: '#host' })).toThrow(/needs "container"/);
      expect(() => createImportToast({ container, eventBus: {} })).toThrow(/"eventBus" must be/);
      expect(() => createImportToast({ container, action: { label: 'x' } })).toThrow(/"action" must be/);
      expect(() => createImportToast({ container, action: [ {}, {} ] })).toThrow(/"action" must be/);
      expect(() => createImportToast({ container, hideAfter: -1 })).toThrow(/"hideAfter" must be/);
      expect(() => createImportToast({ container, maxDetails: 0 })).toThrow(/"maxDetails" must be/);
      expect(() => createImportToast({ container, onClose: 1 })).toThrow(/"onClose" must be/);
      expect(container.childElementCount).toBe(0);
    });

    it('show() rejects what is no summary', () => {
      const created = toast();

      expect(() => created.show(null)).toThrow(/needs an import summary/);
      expect(() => created.show({ warningCount: 1 })).toThrow(/needs an import summary/);
    });

    it('destroy removes the region and the listeners', () => {
      const listeners = new Map();
      const eventBus = {
        on: (name, listener) => listeners.set(name, listener),
        off: (name, listener) => listeners.get(name) === listener && listeners.delete(name)
      };

      const container = host();
      const created = createImportToast({ container, eventBus });

      created.show(summaryOf(1));
      created.destroy();
      created.destroy();

      expect(listeners.size).toBe(0);
      expect(container.childElementCount).toBe(0);
      expect(created.getSummary()).toBeNull();

      created.show(summaryOf(1));

      expect(created.element.childElementCount).toBe(0);
    });
  });

  describe('content', () => {

    it('shows "Import finished with N warnings" and the first warning', () => {
      const created = toast();

      created.show(summaryOf(3));

      expect(notices(created)).toHaveLength(1);
      expect(created.element.firstElementChild.className).toBe('bpd-notice bpd-notice--toast bpd-notice--warning');
      expect(textOf(created)).toBe('Import finished with 3 warnings');
      expect(detailOf(created)).toBe('Synthetic warning 1');
      expect(created.element.querySelector('.bpd-notice__severity').textContent).toBe('Warning: ');
      expect(created.element.querySelector('svg.bpd-notice__icon--warning')).not.toBeNull();
      expect(created.getSummary().warningCount).toBe(3);
    });

    it('uses the singular for one warning', () => {
      const created = toast();

      created.show(summaryOf(1));

      expect(textOf(created)).toBe('Import finished with 1 warning');
    });

    it('shows nothing for an import without warnings', () => {
      const created = toast();

      created.show(summaryOf(0));

      expect(notices(created)).toHaveLength(0);
      expect(created.getSummary()).toBeNull();
    });

    it('writes texts as text, never as markup', () => {
      const created = toast();

      created.show(createImportSummary({ warnings: [ { message: '<img src=x onerror=alert(1)>' } ] }));
      actionsOf(created)[0].click();

      expect(created.element.querySelector('img')).toBeNull();
      expect(detailOf(created)).toBe('<img src=x onerror=alert(1)>');
    });

    it('translates its own texts', () => {
      const texts = { 'Close': 'Schließen', 'Show details': 'Details anzeigen', 'and {count} more': 'und {count} weitere' };
      const translate = (template, replacements = {}) => (texts[template] || template)
        .replace(/{([^}]+)}/g, (_, key) => replacements[key]);

      const created = toast({ translate, maxDetails: 1 });

      created.show(summaryOf(3));

      expect(closeButton(created).getAttribute('aria-label')).toBe('Schließen');
      expect(actionsOf(created)[0].textContent).toBe('Details anzeigen');
      expect(listOf(created).lastElementChild.textContent).toBe('und 2 weitere');
    });
  });

  describe('roles', () => {

    it('the toast of an import with warnings has role="status"', () => {
      const created = toast();

      created.show(summaryOf(2));

      expect(created.element.getAttribute('role')).toBe('status');
      expect(created.element.querySelectorAll('[role]')).toHaveLength(0);
      expect(created.element.hasAttribute('aria-live')).toBe(false);
    });

    it('the toast of a failed import has role="alert" and the next toast has role="status" again', () => {
      const created = toast({ showFailed: true });

      created.show(summaryOf(0, { error: new Error('Synthetic failure') }));

      expect(created.element.getAttribute('role')).toBe('alert');

      created.show(summaryOf(1));

      expect(created.element.getAttribute('role')).toBe('status');
    });

    it('never moves the focus', () => {
      const input = document.body.appendChild(document.createElement('input'));

      cleanups.push(() => input.remove());
      input.focus();

      const created = toast();

      created.show(summaryOf(2));
      created.show(summaryOf(1));
      created.show(summaryOf(0));

      expect(document.activeElement).toBe(input);
    });
  });

  describe('exactly one action', () => {

    it('has the action "Show details" and a close button', () => {
      const created = toast();

      created.show(summaryOf(2));

      expect(actionsOf(created)).toHaveLength(1);
      expect(actionsOf(created)[0].textContent).toBe(HOST_TEXTS.SHOW_DETAILS);
      expect(created.element.querySelectorAll('button')).toHaveLength(2);
      expect(closeButton(created).getAttribute('aria-label')).toBe('Close');
    });

    it('"Show details" opens and closes the list of all warnings', () => {
      const created = toast();

      created.show(summaryOf(2));

      const [ action ] = actionsOf(created);
      const list = listOf(created);

      expect(list.hidden).toBe(true);
      expect(action.getAttribute('aria-expanded')).toBe('false');
      expect(action.getAttribute('aria-controls')).toBe(list.id);
      expect(list.id).toMatch(/^bpd-toast-details-\d+$/);

      action.click();

      expect(list.hidden).toBe(false);
      expect(action.getAttribute('aria-expanded')).toBe('true');
      expect([ ...list.querySelectorAll('.bpd-notice__list-message') ].map((node) => node.textContent)).toEqual([
        'Synthetic warning 1',
        'Synthetic warning 2'
      ]);
      expect(list.querySelector('.bpd-notice__list-detail').textContent).toBe('line: 10');

      action.click();

      expect(list.hidden).toBe(true);
      expect(action.getAttribute('aria-expanded')).toBe('false');
      expect(notices(created)).toHaveLength(1);
    });

    it('lists at most "maxDetails" warnings and counts the rest', () => {
      const created = toast();

      created.show(summaryOf(8));

      const items = [ ...listOf(created).children ];

      expect(items).toHaveLength(6);
      expect(items[5].textContent).toBe('and 3 more');
    });

    it('two toasts get two list ids', () => {
      const first = toast();
      const second = toast();

      first.show(summaryOf(1));
      second.show(summaryOf(1));

      expect(listOf(first).id).not.toBe(listOf(second).id);
    });

    it('a host action replaces "Show details"', () => {
      const onClick = vi.fn();
      const created = toast({ action: { label: 'Show in findings list', onClick } });
      const summary = summaryOf(2);

      created.show(summary);

      expect(actionsOf(created)).toHaveLength(1);
      expect(actionsOf(created)[0].textContent).toBe('Show in findings list');
      expect(actionsOf(created)[0].hasAttribute('aria-expanded')).toBe(false);
      expect(listOf(created)).toBeNull();

      actionsOf(created)[0].click();

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledWith(summary);
      expect(notices(created)).toHaveLength(1);
    });

    it('"action: false" shows no action', () => {
      const created = toast({ action: false });

      created.show(summaryOf(2));

      expect(actionsOf(created)).toHaveLength(0);
      expect(created.element.querySelectorAll('button')).toHaveLength(1);
    });
  });

  describe('hiding', () => {

    it('never hides by itself by default', () => {
      vi.useFakeTimers();

      const created = toast({ action: false });

      created.show(summaryOf(1));
      vi.advanceTimersByTime(24 * 60 * 60 * 1000);

      expect(notices(created)).toHaveLength(1);
    });

    it('does not hide by itself when an action is present', () => {
      vi.useFakeTimers();

      const created = toast({ hideAfter: 1000 });

      created.show(summaryOf(1));
      vi.advanceTimersByTime(60 * 60 * 1000);

      expect(actionsOf(created)).toHaveLength(1);
      expect(notices(created)).toHaveLength(1);

      const custom = toast({ hideAfter: 1000, action: { label: 'Show in findings list', onClick() {} } });

      custom.show(summaryOf(1));
      vi.advanceTimersByTime(60 * 60 * 1000);

      expect(notices(custom)).toHaveLength(1);
    });

    it('hides after "hideAfter" without an action', () => {
      vi.useFakeTimers();

      const created = toast({ action: false, hideAfter: 1000 });

      created.show(summaryOf(1));
      vi.advanceTimersByTime(999);

      expect(notices(created)).toHaveLength(1);

      vi.advanceTimersByTime(1);

      expect(notices(created)).toHaveLength(0);
      expect(created.getSummary()).toBeNull();
    });

    it('waits while the pointer or the focus is on the toast', () => {
      vi.useFakeTimers();

      const created = toast({ action: false, hideAfter: 1000 });

      created.show(summaryOf(1));

      const [ notice ] = notices(created);

      notice.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(5000);

      expect(notices(created)).toHaveLength(1);

      notice.dispatchEvent(new MouseEvent('mouseleave'));
      closeButton(created).dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      vi.advanceTimersByTime(5000);

      expect(notices(created)).toHaveLength(1);

      closeButton(created).dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      vi.advanceTimersByTime(1000);

      expect(notices(created)).toHaveLength(0);
    });

    it('waits for the focus after the pointer left, and for the pointer after the focus left', () => {
      vi.useFakeTimers();

      const created = toast({ action: false, hideAfter: 1000 });

      created.show(summaryOf(1));

      const [ notice ] = notices(created);

      closeButton(created).dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      notice.dispatchEvent(new MouseEvent('mouseenter'));
      notice.dispatchEvent(new MouseEvent('mouseleave'));
      vi.advanceTimersByTime(5000);

      // The focus is still on the close button.
      expect(notices(created)).toHaveLength(1);

      notice.dispatchEvent(new MouseEvent('mouseenter'));
      closeButton(created).dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      vi.advanceTimersByTime(5000);

      // The pointer is still on the toast.
      expect(notices(created)).toHaveLength(1);

      notice.dispatchEvent(new MouseEvent('mouseleave'));
      vi.advanceTimersByTime(1000);

      expect(notices(created)).toHaveLength(0);
    });

    it('a late event of a replaced toast does not stop the timer of its successor', () => {
      vi.useFakeTimers();

      const created = toast({ action: false, hideAfter: 1000 });

      created.show(summaryOf(1));

      const [ replaced ] = notices(created);
      const replacedClose = closeButton(created);

      replaced.dispatchEvent(new MouseEvent('mouseenter'));
      created.show(summaryOf(2));

      // A browser may report the lost focus or pointer of a removed node.
      replaced.dispatchEvent(new MouseEvent('mouseenter'));
      replacedClose.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      vi.advanceTimersByTime(1000);

      expect(notices(created)).toHaveLength(0);
    });

    it('the toast of a failed import never hides by itself', () => {
      vi.useFakeTimers();

      const created = toast({ action: false, hideAfter: 1000, showFailed: true });

      created.show(summaryOf(0, { error: new Error('Synthetic failure') }));
      vi.advanceTimersByTime(60 * 60 * 1000);

      expect(notices(created)).toHaveLength(1);
    });

    it('the close button removes the toast and keeps the region', () => {
      const onClose = vi.fn();
      const created = toast({ onClose });
      const summary = summaryOf(1);

      created.show(summary);
      closeButton(created).click();

      expect(notices(created)).toHaveLength(0);
      expect(created.element.isConnected).toBe(true);
      expect(created.getSummary()).toBeNull();
      expect(onClose).toHaveBeenCalledWith(summary);

      created.close();

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('the next import replaces the toast', () => {

    it('show() replaces the toast and closes its details', () => {
      const created = toast();

      created.show(summaryOf(3));
      actionsOf(created)[0].click();

      const first = created.element.firstElementChild;

      created.show(summaryOf(1));

      expect(notices(created)).toHaveLength(1);
      expect(created.element.firstElementChild).not.toBe(first);
      expect(textOf(created)).toBe('Import finished with 1 warning');
      expect(listOf(created).hidden).toBe(true);
      expect(listOf(created).children).toHaveLength(1);
    });

    it('an import without warnings removes the toast', () => {
      const created = toast();

      created.show(summaryOf(3));
      created.show(summaryOf(0));

      expect(notices(created)).toHaveLength(0);
    });

    it('a closed toast comes back with the next import', () => {
      const created = toast();

      created.show(summaryOf(3));
      created.close();
      created.show(summaryOf(3));

      expect(notices(created)).toHaveLength(1);
    });

    it('a replaced toast does not hide its successor', () => {
      vi.useFakeTimers();

      const created = toast({ action: false, hideAfter: 1000 });

      created.show(summaryOf(1));
      vi.advanceTimersByTime(900);
      created.show(summaryOf(2));
      vi.advanceTimersByTime(900);

      expect(textOf(created)).toBe('Import finished with 2 warnings');

      vi.advanceTimersByTime(100);

      expect(notices(created)).toHaveLength(0);
    });

    it('a failed import removes the toast unless "showFailed" is set', () => {
      const failed = summaryOf(1, { error: new Error('Synthetic failure\n\tline: 3') });

      const created = toast();

      created.show(summaryOf(2));
      created.show(failed);

      expect(notices(created)).toHaveLength(0);

      const loud = toast({ showFailed: true });

      loud.show(failed);

      expect(loud.element.firstElementChild.className).toBe('bpd-notice bpd-notice--toast bpd-notice--error');
      expect(textOf(loud)).toBe('Import failed');
      expect(detailOf(loud)).toBe('Synthetic failure');
      expect(loud.element.querySelector('.bpd-notice__severity').textContent).toBe('Error: ');
      expect(actionsOf(loud)).toHaveLength(1);
    });
  });

  describe('with the import source of bpmn-js', () => {

    it('follows the event bus from import to import', async () => {
      const { modeler, get } = await bootstrapBpmnModeler({
        modules: [ BpmPlusDiagnosticsImportModule ],
        config: { moddleExtensions: { syn: syntheticExtension } }
      });

      const created = toast({ eventBus: get('eventBus'), translate: get('translate') });

      expect(notices(created)).toHaveLength(0);

      await modeler.importXML(unparsableExtensionBpmn);

      expect(notices(created)).toHaveLength(1);
      expect(textOf(created)).toBe('Import finished with 2 warnings');
      expect(detailOf(created)).toBe(get('bpmPlusDiagnostics').getBySource('import')[0].message);
      expect(listOf(created).children).toHaveLength(2);

      const first = created.element.firstElementChild;

      await modeler.importXML(unparsableExtensionBpmn);

      expect(notices(created)).toHaveLength(1);
      expect(created.element.firstElementChild).not.toBe(first);

      await modeler.importXML(simpleBpmn);

      expect(notices(created)).toHaveLength(0);
    });

    it('ignores an event without a summary', () => {
      const listeners = new Map();
      const created = toast({
        eventBus: { on: (name, listener) => listeners.set(name, listener), off() {} }
      });

      listeners.get(IMPORT_SUMMARY_EVENT)({});
      listeners.get(IMPORT_SUMMARY_EVENT)(undefined);

      expect(notices(created)).toHaveLength(0);
    });
  });
});
