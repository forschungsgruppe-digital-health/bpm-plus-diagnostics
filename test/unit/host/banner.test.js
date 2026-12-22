// The system status banner (sketch number 1) in plain DOM.
import { afterEach, describe, expect, it, vi } from 'vitest';

import Diagram from 'diagram-js';

import BpmPlusDiagnosticsModule, {
  CHANGED_EVENT,
  createDiagnosticsStore
} from '../../../src/core/index.js';

import { HOST_TEXTS, createBanner } from '../../../src/host/index.js';

import { createContainer } from '../../helpers/index.js';

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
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

function createDiagram(config = {}) {
  const container = createContainer();

  const diagram = new Diagram({
    canvas: { container },
    modules: [ BpmPlusDiagnosticsModule ],
    ...config
  });

  cleanups.push(() => {
    diagram.destroy();
    container.remove();
  });

  return diagram;
}

function banner(options = {}) {
  const created = createBanner({ container: host(), ...options });

  cleanups.push(() => created.destroy());

  return created;
}

function finding(key, severity = 'warning', extra = {}) {
  return {
    key,
    severity,
    scope: { type: 'application' },
    message: `Synthetic ${severity} ${key}`,
    ...extra
  };
}

const notices = (created) => created.element.querySelectorAll('.bpd-notice');
const textOf = (created) => created.element.querySelector('.bpd-notice__text').textContent;
const closeButton = (created) => created.element.querySelector('.bpd-notice__close');

describe('createBanner', () => {

  describe('mounting', () => {

    it('mounts an empty live region and nothing else', () => {
      const container = host();
      const before = document.body.childElementCount;

      const created = createBanner({ container });

      cleanups.push(() => created.destroy());

      expect(container.children).toHaveLength(1);
      expect(container.firstElementChild).toBe(created.element);
      expect(created.element.className).toBe('bpd-banner');
      expect(created.element.getAttribute('role')).toBe('status');
      expect(created.element.childElementCount).toBe(0);
      expect(created.getFinding()).toBeNull();
      expect(document.body.childElementCount).toBe(before);
    });

    it('mounts into the document of the container', () => {
      const other = document.implementation.createHTMLDocument('other');
      const container = other.body.appendChild(other.createElement('div'));

      const created = createBanner({ container });

      created.set([ finding('a') ]);

      expect(created.element.ownerDocument).toBe(other);
      expect(container.querySelectorAll('.bpd-notice')).toHaveLength(1);
      expect(document.querySelector('.bpd-banner')).toBeNull();
    });

    it.each([
      [ 'no options', undefined ],
      [ 'no container', {} ],
      [ 'a selector', { container: '#host' } ],
      [ 'a text node', { container: document.createTextNode('x') } ]
    ])('rejects %s', (_, options) => {
      expect(() => createBanner(options)).toThrow(/needs "container"/);
    });

    it('rejects an invalid data source', () => {
      const container = host();

      expect(() => createBanner({ container, diagnostics: {} })).toThrow(/"diagnostics" must be/);
      expect(() => createBanner({ container, eventBus: { on() {} } })).toThrow(/"eventBus" must be/);
      expect(() => createBanner({ container, onClose: 'x' })).toThrow(/"onClose" must be/);
      expect(container.childElementCount).toBe(0);
    });

    it('destroy removes the region and the listeners', () => {
      const store = createDiagnosticsStore();
      const container = host();
      const created = createBanner({ container, diagnostics: store });

      store.set('a', [ finding('a') ]);
      created.destroy();
      created.destroy();

      expect(container.childElementCount).toBe(0);
      expect(created.getFinding()).toBeNull();

      store.set('b', [ finding('b') ]);
      created.set([ finding('c') ]);

      expect(created.getFinding()).toBeNull();
      expect(created.element.childElementCount).toBe(0);
    });
  });

  describe('content', () => {

    it('shows icon, severity, message, detail and a close button', () => {
      const created = banner();

      created.set([ finding('network:tx.example.test', 'warning', {
        message: 'Terminology server tx.example.test is unreachable.',
        detail: 'GET https://tx.example.test/fhir failed'
      }) ]);

      const notice = created.element.firstElementChild;

      expect(notice.className).toBe('bpd-notice bpd-notice--banner bpd-notice--warning');
      expect(notice.querySelector('svg.bpd-notice__icon--warning').getAttribute('aria-hidden')).toBe('true');
      expect(notice.querySelector('.bpd-notice__severity').textContent).toBe('Warning: ');
      expect(textOf(created)).toBe('Terminology server tx.example.test is unreachable.');
      expect(notice.querySelector('.bpd-notice__detail').textContent).toBe('GET https://tx.example.test/fhir failed');
      expect(closeButton(created).getAttribute('aria-label')).toBe('Close');
      expect(closeButton(created).type).toBe('button');
    });

    it('names the severity as text, never by colour alone', () => {
      const created = banner();

      for (const [ severity, prefix ] of [ [ 'error', 'Error: ' ], [ 'warning', 'Warning: ' ], [ 'info', 'Information: ' ] ]) {
        created.set([ finding(severity, severity) ]);

        expect(created.element.querySelector('.bpd-notice__severity').textContent).toBe(prefix);
        expect(created.element.querySelector(`.bpd-notice__icon--${severity}`)).not.toBeNull();
      }
    });

    it('writes texts as text, never as markup', () => {
      const created = banner();

      created.set([ finding('a', 'error', {
        message: '<img src=x onerror=alert(1)>',
        detail: '<b>bold</b>',
        action: { label: '<i>go</i>', onClick() {} }
      }) ]);

      expect(created.element.querySelector('img, b, i')).toBeNull();
      expect(textOf(created)).toBe('<img src=x onerror=alert(1)>');
      expect(created.element.querySelector('.bpd-notice__action').textContent).toBe('<i>go</i>');
    });

    it('offers no retry and no other action unless the source provides one', () => {
      const created = banner();

      created.set([ finding('a') ]);

      expect(created.element.querySelectorAll('button')).toHaveLength(1);
      expect(created.element.querySelector('.bpd-notice__action')).toBeNull();
    });

    it('shows the one action of the source and calls it', () => {
      const onClick = vi.fn();
      const created = banner();

      created.set([ finding('a', 'warning', { action: { label: 'Retry', onClick } }) ]);

      const actions = created.element.querySelectorAll('.bpd-notice__action');

      expect(actions).toHaveLength(1);
      expect(actions[0].textContent).toBe('Retry');
      expect(actions[0].type).toBe('button');

      actions[0].click();

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(notices(created)).toHaveLength(1);
    });

    it('translates its own texts and leaves the message alone', () => {
      const translate = vi.fn((template) => ({ 'Close': 'Schließen', 'Warning:': 'Warnung:' })[template] || template);
      const created = banner({ translate });

      created.set([ finding('a', 'warning', { message: 'Bereits übersetzt' }) ]);

      expect(closeButton(created).getAttribute('aria-label')).toBe('Schließen');
      expect(created.element.querySelector('.bpd-notice__severity').textContent).toBe('Warnung: ');
      expect(translate.mock.calls.map(([ template ]) => template).sort()).toEqual(
        [ HOST_TEXTS.CLOSE, HOST_TEXTS.WARNING_PREFIX ]
      );
    });

    it('keeps the English text if a translation returns nothing', () => {
      const created = banner({ translate: () => '' });

      created.set([ finding('a') ]);

      expect(closeButton(created).getAttribute('aria-label')).toBe('Close');
    });
  });

  describe('roles', () => {

    it.each([
      [ 'error', 'alert' ],
      [ 'warning', 'status' ],
      [ 'info', 'status' ]
    ])('a banner of the severity %s has role="%s"', (severity, role) => {
      const created = banner();

      created.set([ finding('a', severity) ]);

      expect(created.element.getAttribute('role')).toBe(role);
      expect(created.element.querySelectorAll('[role]')).toHaveLength(0);
      expect(created.element.hasAttribute('aria-live')).toBe(false);
    });

    it('switches the role with the severity', () => {
      const created = banner();

      created.set([ finding('a', 'warning') ]);
      expect(created.element.getAttribute('role')).toBe('status');

      created.set([ finding('a', 'warning'), finding('b', 'error') ]);
      expect(created.element.getAttribute('role')).toBe('alert');

      created.set([ finding('a', 'warning') ]);
      expect(created.element.getAttribute('role')).toBe('status');
    });

    it('never moves the focus', () => {
      const input = document.body.appendChild(document.createElement('input'));

      cleanups.push(() => input.remove());
      input.focus();

      const created = banner();

      created.set([ finding('a', 'error', { action: { label: 'Open settings', onClick() {} } }) ]);
      created.set([ finding('b', 'error') ]);
      created.set([]);

      expect(document.activeElement).toBe(input);
    });
  });

  describe('at most one banner', () => {

    it('shows the most severe finding', () => {
      const created = banner();

      created.set([ finding('w', 'warning'), finding('e', 'error'), finding('i', 'info') ]);

      expect(notices(created)).toHaveLength(1);
      expect(created.getFinding().key).toBe('e');
    });

    it('a less severe finding does not replace the banner', () => {
      const created = banner();

      created.set([ finding('e', 'error') ]);

      const node = created.element.firstElementChild;

      created.set([ finding('e', 'error'), finding('w', 'warning') ]);

      expect(created.getFinding().key).toBe('e');
      expect(created.element.firstElementChild).toBe(node);
    });

    it('the newest finding wins at the same severity', () => {
      const created = banner();

      created.set([ finding('a') ]);
      created.set([ finding('a'), finding('b') ]);

      expect(created.getFinding().key).toBe('b');

      // The order of the list does not matter. The arrival does.
      created.set([ finding('b'), finding('a'), finding('c') ]);

      expect(created.getFinding().key).toBe('c');
    });

    it('falls back to the next finding when the shown one is resolved', () => {
      const created = banner();

      created.set([ finding('w', 'warning'), finding('e', 'error') ]);
      created.set([ finding('w', 'warning') ]);

      expect(created.getFinding().key).toBe('w');

      created.set([]);

      expect(notices(created)).toHaveLength(0);
      expect(created.getFinding()).toBeNull();
    });
  });

  describe('de-duplication by key', () => {

    it('two application findings with the same key show one banner', () => {
      const store = createDiagnosticsStore();
      const created = banner({ diagnostics: store });

      store.set('source-a', [ finding('network:tx.example.test') ]);

      const node = created.element.firstElementChild;

      store.set('source-b', [ finding('network:tx.example.test') ]);

      expect(store.getBySource('source-a')).toHaveLength(1);
      expect(store.getBySource('source-b')).toHaveLength(1);
      expect(notices(created)).toHaveLength(1);
      expect(document.querySelectorAll('.bpd-notice--banner')).toHaveLength(1);

      // The banner was not rendered again, so nothing is announced twice.
      expect(created.element.firstElementChild).toBe(node);
    });

    it('findings with the same key that the host passes in show one banner', () => {
      const created = banner();

      created.set([ finding('a', 'warning'), finding('a', 'error'), finding('a', 'warning') ]);

      expect(notices(created)).toHaveLength(1);
      expect(created.getFinding().severity).toBe('error');
    });

    it('does not render an unchanged finding again', () => {
      const created = banner();

      created.set([ finding('a') ]);

      const node = created.element.firstElementChild;

      created.set([ finding('a') ]);

      expect(created.element.firstElementChild).toBe(node);

      created.set([ finding('a', 'warning', { message: 'Changed' }) ]);

      expect(created.element.firstElementChild).not.toBe(node);
      expect(textOf(created)).toBe('Changed');
    });
  });

  describe('closing', () => {

    it('the close button removes the banner and keeps the region', () => {
      const onClose = vi.fn();
      const created = banner({ onClose });

      created.set([ finding('a') ]);
      closeButton(created).click();

      expect(notices(created)).toHaveLength(0);
      expect(created.getFinding()).toBeNull();
      expect(created.element.isConnected).toBe(true);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onClose.mock.calls[0][0].key).toBe('a');
    });

    it('a closed banner stays closed until a finding with a new key arrives', () => {
      const store = createDiagnosticsStore();
      const created = banner({ diagnostics: store });

      store.set('source-a', [ finding('network:tx.example.test') ]);
      closeButton(created).click();

      // The same key again: from the same source, changed, and from another source.
      store.set('source-a', [ finding('network:tx.example.test') ]);
      store.set('source-a', [ finding('network:tx.example.test', 'warning', { checkedAt: 2 }) ]);
      store.set('source-b', [ finding('network:tx.example.test', 'error') ]);
      store.set('source-c', [ { ...finding('other'), scope: { type: 'diagram' } } ]);

      expect(notices(created)).toHaveLength(0);

      store.set('source-b', [ finding('authorization:tx.example.test', 'error') ]);

      expect(notices(created)).toHaveLength(1);
      expect(created.getFinding().key).toBe('authorization:tx.example.test');
    });

    it('closing hides the whole banner, not only the most severe finding', () => {
      const created = banner();

      created.set([ finding('e', 'error'), finding('w', 'warning') ]);
      created.close();

      expect(notices(created)).toHaveLength(0);

      created.set([ finding('w', 'warning') ]);

      expect(notices(created)).toHaveLength(0);
    });

    it('a closed key shows again after it was resolved and came back', () => {
      const created = banner();

      created.set([ finding('a') ]);
      created.close();
      created.set([]);
      created.set([ finding('a') ]);

      expect(notices(created)).toHaveLength(1);
    });

    it('close without a banner does nothing', () => {
      const onClose = vi.fn();
      const created = banner({ onClose });

      created.close();

      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('data sources', () => {

    it('follows the service and shows what it already holds', () => {
      const diagram = createDiagram();
      const diagnostics = diagram.get('bpmPlusDiagnostics');

      diagnostics.set('source-a', [ finding('a') ]);

      const created = banner({ diagnostics });

      expect(created.getFinding().key).toBe('a');

      diagnostics.set('source-a', [ finding('b', 'error') ]);

      expect(created.getFinding().key).toBe('b');

      diagnostics.clear('source-a');

      expect(created.getFinding()).toBeNull();
    });

    it('follows a store that several diagrams share', () => {
      const store = createDiagnosticsStore();
      const diagram = createDiagram({ bpmPlusDiagnostics: { store } });
      const created = banner({ diagnostics: store });

      diagram.get('bpmPlusDiagnostics').set('source-a', [ finding('a') ]);

      expect(created.getFinding().key).toBe('a');
    });

    it('follows the event bus', () => {
      const diagram = createDiagram();
      const eventBus = diagram.get('eventBus');
      const created = banner({ eventBus });

      diagram.get('bpmPlusDiagnostics').set('source-a', [ finding('a') ]);

      expect(created.getFinding().key).toBe('a');

      created.destroy();

      diagram.get('bpmPlusDiagnostics').set('source-a', [ finding('b') ]);

      expect(created.getFinding()).toBeNull();
    });

    it('accepts the payload of the change event from any emitter', () => {
      const listeners = new Map();
      const eventBus = {
        on: (name, listener) => listeners.set(name, listener),
        off: (name) => listeners.delete(name)
      };

      const created = banner({ eventBus });

      listeners.get(CHANGED_EVENT)({ findings: [ finding('a') ] });

      expect(created.getFinding().key).toBe('a');

      listeners.get(CHANGED_EVENT)({});

      expect(created.getFinding()).toBeNull();
    });

    it('ignores findings with another scope', () => {
      const store = createDiagnosticsStore();
      const created = banner({ diagnostics: store });

      store.set('source-a', [
        { ...finding('d', 'error'), scope: { type: 'diagram' } },
        { ...finding('e', 'error'), scope: { type: 'element', elementId: 'Task_1' } },
        { ...finding('n', 'error'), scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' } }
      ]);

      expect(notices(created)).toHaveLength(0);
    });

    it('set() rejects a finding without key, message or severity', () => {
      const created = banner();

      created.set([ finding('a') ]);

      expect(() => created.set([ { severity: 'error', message: 'x' } ])).toThrow(TypeError);
      expect(() => created.set([ { key: 'a', severity: 'error' } ])).toThrow(TypeError);
      expect(() => created.set([ { key: 'a', severity: 'fatal', message: 'x' } ])).toThrow(TypeError);
      expect(() => created.set([ null ])).toThrow(TypeError);

      // A rejected call changes nothing.
      expect(created.getFinding().key).toBe('a');
    });

    it('set() takes a finding without a scope', () => {
      const created = banner();

      created.set([ { key: 'a', severity: 'info', message: 'Synthetic' } ]);

      expect(created.getFinding().key).toBe('a');
    });
  });
});
