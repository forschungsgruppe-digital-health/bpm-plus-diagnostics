// The render hook of the banner and the import toast (issue #46).
//
// A hook can adjust the default notice, replace it or suppress it. Without a
// hook the output is the one from before the hook existed. A hook that fails
// never breaks the caller.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createDiagnosticsStore } from '../../../src/core/index.js';

import { IMPORT_SUMMARY_EVENT, createImportSummary } from '../../../src/import/index.js';

import { createBanner, createImportToast } from '../../../src/host/index.js';

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();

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

function banner(options = {}) {
  const created = createBanner({ container: host(), ...options });

  cleanups.push(() => created.destroy());

  return created;
}

function toast(options = {}) {
  const created = createImportToast({ container: host(), ...options });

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

function summaryOf(count, extra = {}) {
  const warnings = Array.from({ length: count }, (_, index) => ({
    message: `Synthetic warning ${index + 1}\n\tline: ${index + 10}`
  }));

  return createImportSummary({ warnings, ...extra });
}

// The id of the details list counts up across the toasts of a page.
const markupOf = (created) => created.element.outerHTML.replace(/bpd-toast-details-\d+/g, 'bpd-toast-details-N');

describe('render hook', () => {

  describe('without a hook', () => {

    it('renders the banner as before the hook existed', () => {
      const created = banner();

      created.set([ finding('a', 'error', { detail: 'Synthetic detail', action: { label: 'Retry', onClick() {} } }) ]);

      expect(markupOf(created)).toMatchInlineSnapshot(`"<div class="bpd-banner" role="alert"><div class="bpd-notice bpd-notice--banner bpd-notice--error"><svg viewBox="0 0 24 24" focusable="false" class="bpd-notice__icon bpd-notice__icon--error" aria-hidden="true"><circle cx="12" cy="12" r="10" class="bpd-notice__icon-shape"></circle><path d="M12 10 15 7A1.42 1.42 0 0 1 17 9L14 12 17 15A1.42 1.42 0 0 1 15 17L12 14 9 17A1.42 1.42 0 0 1 7 15L10 12 7 9A1.42 1.42 0 0 1 9 7z" class="bpd-notice__icon-glyph"></path></svg><div class="bpd-notice__body"><p class="bpd-notice__message"><span class="bpd-notice__severity">Error: </span><span class="bpd-notice__text">Synthetic error a</span></p><p class="bpd-notice__detail">Synthetic detail</p></div><button class="bpd-notice__action" type="button">Retry</button><button class="bpd-notice__close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" focusable="false" class="bpd-notice__close-icon" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"></path></svg></button></div></div>"`);
    });

    it('renders the toast as before the hook existed', () => {
      const created = toast({ maxDetails: 1 });

      created.show(summaryOf(2));

      expect(markupOf(created)).toMatchInlineSnapshot(`"<div class="bpd-toast" role="status"><div class="bpd-notice bpd-notice--toast bpd-notice--warning"><svg viewBox="0 0 24 24" focusable="false" class="bpd-notice__icon bpd-notice__icon--warning" aria-hidden="true"><path d="M12 2.5 22.5 21h-21z" class="bpd-notice__icon-shape"></path><rect x="10.9" y="9" width="2.2" height="6" rx="1" class="bpd-notice__icon-glyph"></rect><circle cx="12" cy="17.6" r="1.3" class="bpd-notice__icon-glyph"></circle></svg><div class="bpd-notice__body"><p class="bpd-notice__message"><span class="bpd-notice__severity">Warning: </span><span class="bpd-notice__text">Import finished with 2 warnings</span></p><p class="bpd-notice__detail">Synthetic warning 1</p></div><button class="bpd-notice__action" type="button" aria-expanded="false" aria-controls="bpd-toast-details-N">Show details</button><button class="bpd-notice__close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" focusable="false" class="bpd-notice__close-icon" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"></path></svg></button><ul class="bpd-notice__list" id="bpd-toast-details-N" hidden=""><li class="bpd-notice__list-item"><span class="bpd-notice__list-message">Synthetic warning 1</span><span class="bpd-notice__list-detail">line: 10</span></li><li class="bpd-notice__list-item bpd-notice__list-more">and 1 more</li></ul></div></div>"`);
    });

    it('renders the toast of a failed import as before the hook existed', () => {
      const created = toast({ showFailed: true, action: false });

      created.show(createImportSummary({ error: new Error('Synthetic failure') }));

      expect(markupOf(created)).toMatchInlineSnapshot(`"<div class="bpd-toast" role="alert"><div class="bpd-notice bpd-notice--toast bpd-notice--error"><svg viewBox="0 0 24 24" focusable="false" class="bpd-notice__icon bpd-notice__icon--error" aria-hidden="true"><circle cx="12" cy="12" r="10" class="bpd-notice__icon-shape"></circle><path d="M12 10 15 7A1.42 1.42 0 0 1 17 9L14 12 17 15A1.42 1.42 0 0 1 15 17L12 14 9 17A1.42 1.42 0 0 1 7 15L10 12 7 9A1.42 1.42 0 0 1 9 7z" class="bpd-notice__icon-glyph"></path></svg><div class="bpd-notice__body"><p class="bpd-notice__message"><span class="bpd-notice__severity">Error: </span><span class="bpd-notice__text">Import failed</span></p><p class="bpd-notice__detail">Synthetic failure</p></div><button class="bpd-notice__close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" focusable="false" class="bpd-notice__close-icon" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"></path></svg></button></div></div>"`);
    });
  });

  describe('option', () => {

    it.each([ 'yes', 1, {}, true ])('rejects %j as "render"', (render) => {
      const container = host();

      expect(() => createBanner({ container, render })).toThrow('"render" must be a function.');
      expect(() => createImportToast({ container, render })).toThrow('"render" must be a function.');

      expect(container.childElementCount).toBe(0);
    });

    it.each([ undefined, null ])('takes %s as no hook', (render) => {
      const withoutHook = banner();
      const withHook = banner({ render });

      withoutHook.set([ finding('a') ]);
      withHook.set([ finding('a') ]);

      expect(markupOf(withHook)).toBe(markupOf(withoutHook));

      const toastWithout = toast();
      const toastWith = toast({ render });

      toastWithout.show(summaryOf(2));
      toastWith.show(summaryOf(2));

      expect(markupOf(toastWith)).toBe(markupOf(toastWithout));
    });
  });

  describe('banner', () => {

    describe('context', () => {

      it('hands over the finding, its severity, the default factory, translate and close', () => {
        const render = vi.fn();
        const translate = (template) => `<${template}>`;
        const created = banner({ render, translate });

        const shown = finding('a', 'error');

        created.set([ shown ]);

        expect(render).toHaveBeenCalledTimes(1);

        const [ context ] = render.mock.calls[0];

        expect(Object.keys(context).sort()).toEqual([ 'close', 'createDefault', 'finding', 'severity', 'translate' ]);
        expect(context.finding).toBe(shown);
        expect(context.severity).toBe('error');
        expect(context.translate('Close')).toBe('<Close>');
        expect(Object.isFrozen(context)).toBe(true);
      });

      it('hands over a translate that falls back to English', () => {
        const render = vi.fn();
        const created = banner({ render, translate: () => '' });

        created.set([ finding('a') ]);

        expect(render.mock.calls[0][0].translate('and {count} more', { count: '2' })).toBe('and 2 more');
      });

      it('builds the default notice on the first call and returns the same element later', () => {
        let first, second;

        const created = banner({
          render({ createDefault }) {
            first = createDefault();
            second = createDefault();
          }
        });

        created.set([ finding('a') ]);

        expect(first).toBe(second);
        expect(created.element.firstElementChild).toBe(first);
      });

      it('runs before the notice is in the document', () => {
        let connected;

        const created = banner({
          render({ createDefault }) {
            connected = createDefault().isConnected;
          }
        });

        created.set([ finding('a') ]);

        expect(connected).toBe(false);
      });
    });

    describe('no value', () => {

      it('shows the default notice, as without a hook', () => {
        const withoutHook = banner();
        const withHook = banner({ render() {} });

        const findings = [ finding('a', 'error', { detail: 'Synthetic detail', action: { label: 'Retry', onClick() {} } }) ];

        withoutHook.set(findings);
        withHook.set(findings);

        expect(markupOf(withHook)).toBe(markupOf(withoutHook));
        expect(withHook.getFinding()).toBe(findings[0]);
      });

      it('shows the default notice for null as well', () => {
        const created = banner({ render: () => null });

        created.set([ finding('a') ]);

        expect(created.element.querySelectorAll('.bpd-notice--banner')).toHaveLength(1);
      });
    });

    describe('adjust', () => {

      it('shows the default notice with the change of the hook', () => {
        const onClose = vi.fn();
        const onClick = vi.fn();

        const created = banner({
          onClose,
          render({ finding: shown, createDefault }) {
            const notice = createDefault();

            notice.classList.add('host-notice');
            notice.dataset.key = shown.key;

            return notice;
          }
        });

        created.set([ finding('network:a', 'error', { action: { label: 'Retry', onClick } }) ]);

        const notice = created.element.firstElementChild;

        expect(created.element.childElementCount).toBe(1);
        expect(notice.className).toBe('bpd-notice bpd-notice--banner bpd-notice--error host-notice');
        expect(notice.dataset.key).toBe('network:a');
        expect(notice.querySelector('.bpd-notice__text').textContent).toBe('Synthetic error network:a');
        expect(created.element.getAttribute('role')).toBe('alert');

        // The action and the close button of the default notice still work.
        notice.querySelector('.bpd-notice__action').click();

        expect(onClick).toHaveBeenCalledTimes(1);

        notice.querySelector('.bpd-notice__close').click();

        expect(created.element.childElementCount).toBe(0);
        expect(onClose).toHaveBeenCalledTimes(1);
      });

      it('shows a change that the hook made without returning the element', () => {
        const created = banner({
          render({ createDefault }) {
            createDefault().classList.add('host-notice');
          }
        });

        created.set([ finding('a') ]);

        expect(created.element.firstElementChild.classList.contains('host-notice')).toBe(true);
      });

      it('accepts a wrapper around the default notice', () => {
        const created = banner({
          render({ createDefault }) {
            const wrapper = document.createElement('div');

            wrapper.className = 'host-wrapper';
            wrapper.appendChild(createDefault());

            return wrapper;
          }
        });

        created.set([ finding('a') ]);

        expect(created.element.childElementCount).toBe(1);
        expect(created.element.firstElementChild.className).toBe('host-wrapper');
        expect(created.element.querySelectorAll('.host-wrapper > .bpd-notice')).toHaveLength(1);
      });
    });

    describe('replace', () => {

      function replacement({ finding: shown, close }) {
        const notice = document.createElement('p');

        notice.className = 'host-notice';
        notice.textContent = shown.message;

        const button = notice.appendChild(document.createElement('button'));

        button.type = 'button';
        button.addEventListener('click', close);

        return notice;
      }

      it('shows the element of the hook and no default notice', () => {
        const created = banner({ render: replacement });
        const shown = finding('a');

        created.set([ shown ]);

        expect(created.element.childElementCount).toBe(1);
        expect(created.element.firstElementChild.className).toBe('host-notice');
        expect(created.element.querySelector('.bpd-notice')).toBeNull();
        expect(created.getFinding()).toBe(shown);
      });

      it.each([
        [ 'error', 'alert' ],
        [ 'warning', 'status' ],
        [ 'info', 'status' ]
      ])('keeps the live region and gives it the role of the severity %s', (severity, role) => {
        const created = banner({ render: replacement });
        const region = created.element;

        created.set([ finding('a', severity) ]);

        expect(created.element).toBe(region);
        expect(region.className).toBe('bpd-banner');
        expect(region.getAttribute('role')).toBe(role);
        expect(region.firstElementChild.hasAttribute('role')).toBe(false);
      });

      it('closes through the close of the context and calls onClose', () => {
        const onClose = vi.fn();
        const created = banner({ render: replacement, onClose });
        const shown = finding('a');

        created.set([ shown, finding('b', 'info') ]);
        created.element.querySelector('button').click();

        expect(created.element.childElementCount).toBe(0);
        expect(created.getFinding()).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith(shown);
      });

      it('ignores the close of a notice that was replaced', () => {
        const closes = [];
        const onClose = vi.fn();

        const created = banner({
          onClose,
          render(context) {
            closes.push(context.close);

            return replacement(context);
          }
        });

        created.set([ finding('a') ]);
        created.set([ finding('b', 'error') ]);

        // The close of the first notice. The banner shows the second one.
        closes[0]();

        expect(created.getFinding().key).toBe('b');
        expect(onClose).not.toHaveBeenCalled();

        closes[1]();

        expect(created.getFinding()).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
      });

      it('ignores a close inside the hook', () => {
        const onClose = vi.fn();

        const created = banner({
          onClose,
          render(context) {
            context.close();

            return replacement(context);
          }
        });

        created.set([ finding('a') ]);
        created.set([ finding('a', 'error') ]);

        expect(created.getFinding().severity).toBe('error');
        expect(created.element.childElementCount).toBe(1);
        expect(onClose).not.toHaveBeenCalled();
      });

      it('does not run the hook again for a finding that looks the same', () => {
        const render = vi.fn(replacement);
        const created = banner({ render });

        created.set([ finding('a') ]);

        const notice = created.element.firstElementChild;

        created.set([ finding('a') ]);
        created.set([ finding('a', 'warning', { checkedAt: 5 }) ]);

        expect(render).toHaveBeenCalledTimes(1);
        expect(created.element.firstElementChild).toBe(notice);

        created.set([ finding('a', 'warning', { message: 'Synthetic change' }) ]);

        expect(render).toHaveBeenCalledTimes(2);
        expect(created.element.firstElementChild).not.toBe(notice);
        expect(created.element.childElementCount).toBe(1);
      });
    });

    describe('suppress', () => {

      const withoutNetwork = ({ finding: shown }) => (shown.key.startsWith('network:') ? false : undefined);

      it('shows nothing for a suppressed finding', () => {
        const created = banner({ render: withoutNetwork });

        created.set([ finding('network:a', 'error') ]);

        expect(created.element.childElementCount).toBe(0);
        expect(created.getFinding()).toBeNull();
      });

      it('lets the next finding move up', () => {
        const created = banner({ render: withoutNetwork });

        created.set([ finding('network:a', 'error'), finding('b', 'warning'), finding('c', 'info') ]);

        expect(created.getFinding().key).toBe('b');
        expect(created.element.querySelector('.bpd-notice__text').textContent).toBe('Synthetic warning b');
        expect(created.element.getAttribute('role')).toBe('status');
        expect(created.element.childElementCount).toBe(1);
      });

      it('skips every suppressed finding', () => {
        const render = vi.fn(withoutNetwork);
        const created = banner({ render });

        created.set([ finding('network:a', 'error'), finding('network:b', 'error'), finding('c', 'info') ]);

        expect(created.getFinding().key).toBe('c');
        expect(render).toHaveBeenCalledTimes(3);
      });

      it('asks the hook once per finding and look', () => {
        const render = vi.fn(withoutNetwork);
        const created = banner({ render });

        created.set([ finding('network:a', 'error'), finding('b') ]);

        const notice = created.element.firstElementChild;

        expect(render).toHaveBeenCalledTimes(2);

        // The same findings again. Nothing is asked and nothing is rendered.
        created.set([ finding('network:a', 'error'), finding('b') ]);

        expect(render).toHaveBeenCalledTimes(2);
        expect(created.element.firstElementChild).toBe(notice);

        // The suppressed finding looks different. Only it is asked again.
        created.set([ finding('network:a', 'error', { detail: 'HTTP 503' }), finding('b') ]);

        expect(render).toHaveBeenCalledTimes(3);
        expect(render.mock.calls[2][0].finding.detail).toBe('HTTP 503');
        expect(created.element.firstElementChild).toBe(notice);
      });

      it('asks again for a key that went away and came back', () => {
        const render = vi.fn(withoutNetwork);
        const created = banner({ render });

        created.set([ finding('network:a') ]);
        created.set([]);
        created.set([ finding('network:a') ]);

        expect(render).toHaveBeenCalledTimes(2);
        expect(created.element.childElementCount).toBe(0);
      });

      it('shows a finding again once the hook no longer suppresses its new look', () => {
        const created = banner({
          render: ({ finding: shown }) => (shown.severity === 'info' ? false : undefined)
        });

        created.set([ finding('a', 'info') ]);

        expect(created.getFinding()).toBeNull();

        created.set([ finding('a', 'error') ]);

        expect(created.getFinding().severity).toBe('error');
        expect(created.element.getAttribute('role')).toBe('alert');
      });

      it('removes the notice of a finding that the hook suppresses after a change', () => {
        const created = banner({
          render: ({ finding: shown }) => (shown.detail === 'handled' ? false : undefined)
        });

        created.set([ finding('a') ]);

        expect(created.element.childElementCount).toBe(1);

        created.set([ finding('a', 'warning', { detail: 'handled' }) ]);

        expect(created.element.childElementCount).toBe(0);
        expect(created.getFinding()).toBeNull();
      });

      it('does not call onClose for a suppressed finding', () => {
        const onClose = vi.fn();
        const created = banner({ render: () => false, onClose });

        created.set([ finding('a') ]);
        created.close();

        expect(onClose).not.toHaveBeenCalled();
      });

      it('follows a store and suppresses there as well', () => {
        const store = createDiagnosticsStore();
        const created = banner({ diagnostics: store, render: withoutNetwork });

        store.set('synthetic', [ finding('network:a', 'error'), finding('b') ]);

        expect(created.getFinding().key).toBe('b');

        store.set('synthetic', [ finding('network:a', 'error') ]);

        expect(created.getFinding()).toBeNull();
        expect(created.element.childElementCount).toBe(0);
      });
    });

    describe('a hook that fails', () => {

      it('shows the default notice and reports the error', () => {
        const error = new Error('Synthetic hook failure');
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});

        const withoutHook = banner();

        const created = banner({
          render() {
            throw error;
          }
        });

        const findings = [ finding('a', 'error', { detail: 'Synthetic detail' }) ];

        withoutHook.set(findings);

        expect(() => created.set(findings)).not.toThrow();

        expect(markupOf(created)).toBe(markupOf(withoutHook));
        expect(created.getFinding()).toBe(findings[0]);

        expect(log).toHaveBeenCalledTimes(1);
        expect(log.mock.calls[0][0]).toMatch(/render hook of the banner failed/);
        expect(log.mock.calls[0][1]).toBe(error);
      });

      it('starts from a new default notice if the hook failed half way', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const withoutHook = banner();

        const created = banner({
          render({ createDefault }) {
            createDefault().replaceChildren();

            throw new Error('Synthetic hook failure');
          }
        });

        withoutHook.set([ finding('a') ]);
        created.set([ finding('a') ]);

        expect(markupOf(created)).toBe(markupOf(withoutHook));
      });

      it('does not reach the producer that changed the store', () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const store = createDiagnosticsStore();
        const other = vi.fn();

        const created = banner({
          diagnostics: store,
          render() {
            throw new Error('Synthetic hook failure');
          }
        });

        store.subscribe(other);

        expect(() => store.set('synthetic', [ finding('a') ])).not.toThrow();

        expect(other).toHaveBeenCalledTimes(1);
        expect(created.element.querySelectorAll('.bpd-notice--banner')).toHaveLength(1);
        expect(log).toHaveBeenCalledTimes(1);
      });

      it('keeps its close button working', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const onClose = vi.fn();

        const created = banner({
          onClose,
          render() {
            throw new Error('Synthetic hook failure');
          }
        });

        created.set([ finding('a') ]);
        created.element.querySelector('.bpd-notice__close').click();

        expect(created.element.childElementCount).toBe(0);
        expect(onClose).toHaveBeenCalledTimes(1);
      });

      it.each([
        [ 'a string', () => '<b>Synthetic</b>' ],
        [ 'true', () => true ],
        [ 'a number', () => 0 ],
        [ 'a text node', () => document.createTextNode('Synthetic') ],
        [ 'a plain object', () => ({ element: document.createElement('div') }) ],
        [ 'an object that looks like an element', () => ({ nodeType: 1, contains: () => false }) ]
      ])('treats %s as a failure', (name, render) => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});

        const withoutHook = banner();
        const created = banner({ render });

        withoutHook.set([ finding('a') ]);
        created.set([ finding('a') ]);

        expect(markupOf(created)).toBe(markupOf(withoutHook));
        expect(log).toHaveBeenCalledTimes(1);
        expect(log.mock.calls[0][1]).toBeInstanceOf(TypeError);
        expect(log.mock.calls[0][1].message).toMatch(/"render" must return an element, false/);
      });

      it('treats the live region and its ancestors as a failure', () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});

        let region = null;

        const created = banner({ render: () => region });

        region = created.element;
        created.set([ finding('a') ]);

        region = created.element.parentNode;
        created.set([ finding('b', 'error') ]);

        expect(created.element.querySelectorAll('.bpd-notice--banner')).toHaveLength(1);
        expect(created.element.isConnected).toBe(true);
        expect(log).toHaveBeenCalledTimes(2);
      });
    });

    describe('a hook that calls the banner', () => {

      it('renders the findings that the hook set, after the running pass', () => {
        let created = null;

        const render = vi.fn(({ finding: shown }) => {
          if (shown.key === 'a') {
            created.set([ finding('b', 'error') ]);
          }
        });

        created = banner({ render });
        created.set([ finding('a') ]);

        expect(created.getFinding().key).toBe('b');
        expect(created.element.childElementCount).toBe(1);
        expect(created.element.querySelector('.bpd-notice__text').textContent).toBe('Synthetic error b');
        expect(created.element.getAttribute('role')).toBe('alert');
      });

      it('settles if the hook sets the same findings again', () => {
        let created = null;

        const render = vi.fn(() => {
          created.set([ finding('a') ]);
        });

        created = banner({ render });
        created.set([ finding('a') ]);

        expect(render).toHaveBeenCalledTimes(1);
        expect(created.element.childElementCount).toBe(1);
      });

      it('settles if the hook suppresses and sets the same findings again', () => {
        let created = null;

        const render = vi.fn(() => {
          created.set([ finding('a'), finding('b', 'info') ]);

          return false;
        });

        created = banner({ render });
        created.set([ finding('a'), finding('b', 'info') ]);

        expect(render).toHaveBeenCalledTimes(2);
        expect(created.element.childElementCount).toBe(0);
      });

      it('shows nothing after the hook destroyed the banner', () => {
        const container = host();

        let created = null;

        created = createBanner({
          container,
          render({ createDefault }) {
            created.destroy();

            return createDefault();
          }
        });

        created.set([ finding('a') ]);

        expect(container.childElementCount).toBe(0);
        expect(created.element.childElementCount).toBe(0);
        expect(created.getFinding()).toBeNull();
      });
    });
  });

  describe('toast', () => {

    const textOf = (created) => created.element.querySelector('.bpd-notice__text').textContent;

    function replacement({ summary, close }) {
      const notice = document.createElement('p');

      notice.className = 'host-notice';
      notice.textContent = summary.message;

      const button = notice.appendChild(document.createElement('button'));

      button.type = 'button';
      button.addEventListener('click', close);

      return notice;
    }

    describe('context', () => {

      it('hands over the summary, the severity, the default factory, translate and close', () => {
        const render = vi.fn();
        const translate = (template) => `<${template}>`;
        const created = toast({ render, translate });
        const summary = summaryOf(2);

        created.show(summary);

        expect(render).toHaveBeenCalledTimes(1);

        const [ context ] = render.mock.calls[0];

        expect(Object.keys(context).sort()).toEqual([ 'close', 'createDefault', 'severity', 'summary', 'translate' ]);
        expect(context.summary).toBe(summary);
        expect(context.severity).toBe('warning');
        expect(context.translate('Close')).toBe('<Close>');
        expect(Object.isFrozen(context)).toBe(true);
      });

      it('names the severity error for a failed import', () => {
        const render = vi.fn();
        const created = toast({ render, showFailed: true });

        created.show(createImportSummary({ error: new Error('Synthetic failure') }));

        expect(render.mock.calls[0][0].severity).toBe('error');
      });

      it('does not run for a summary that shows no toast', () => {
        const render = vi.fn();
        const created = toast({ render });

        created.show(summaryOf(0));
        created.show(createImportSummary({ error: new Error('Synthetic failure') }));

        expect(render).not.toHaveBeenCalled();
      });

      it('builds the default notice once', () => {
        let first, second;

        const created = toast({
          render({ createDefault }) {
            first = createDefault();
            second = createDefault();
          }
        });

        created.show(summaryOf(2));

        expect(first).toBe(second);
        expect(created.element.firstElementChild).toBe(first);
        expect(created.element.querySelectorAll('.bpd-notice__list')).toHaveLength(1);
      });
    });

    describe('no value', () => {

      it('shows the default notice, as without a hook', () => {
        const withoutHook = toast({ maxDetails: 1 });
        const withHook = toast({ maxDetails: 1, render() {} });

        withoutHook.show(summaryOf(3));
        withHook.show(summaryOf(3));

        expect(markupOf(withHook)).toBe(markupOf(withoutHook));
      });
    });

    describe('adjust', () => {

      it('shows the default notice with the change of the hook', () => {
        const created = toast({
          render({ summary, createDefault }) {
            const notice = createDefault();

            notice.dataset.warnings = String(summary.warningCount);

            return notice;
          }
        });

        const summary = summaryOf(2);

        created.show(summary);

        const notice = created.element.firstElementChild;

        expect(created.element.childElementCount).toBe(1);
        expect(notice.classList.contains('bpd-notice--toast')).toBe(true);
        expect(notice.dataset.warnings).toBe('2');
        expect(textOf(created)).toBe('Import finished with 2 warnings');
        expect(created.element.getAttribute('role')).toBe('status');
        expect(created.getSummary()).toBe(summary);
      });

      it('keeps the details list and the close button of the default notice working', () => {
        const onClose = vi.fn();

        const created = toast({
          onClose,
          render: ({ createDefault }) => createDefault()
        });

        created.show(summaryOf(2));

        const action = created.element.querySelector('.bpd-notice__action');
        const list = created.element.querySelector('.bpd-notice__list');

        expect(action.getAttribute('aria-controls')).toBe(list.id);
        expect(list.hidden).toBe(true);

        action.click();

        expect(list.hidden).toBe(false);
        expect(action.getAttribute('aria-expanded')).toBe('true');

        created.element.querySelector('.bpd-notice__close').click();

        expect(created.element.childElementCount).toBe(0);
        expect(onClose).toHaveBeenCalledTimes(1);
      });

      it('keeps the action of the host working', () => {
        const onClick = vi.fn();
        const summary = summaryOf(2);

        const created = toast({
          action: { label: 'Show in findings list', onClick },
          render: ({ createDefault }) => createDefault()
        });

        created.show(summary);
        created.element.querySelector('.bpd-notice__action').click();

        expect(onClick).toHaveBeenCalledWith(summary);
      });
    });

    describe('replace', () => {

      it('shows the element of the hook and no default notice', () => {
        const created = toast({ render: replacement });
        const summary = summaryOf(2);

        created.show(summary);

        expect(created.element.childElementCount).toBe(1);
        expect(created.element.firstElementChild.className).toBe('host-notice');
        expect(created.element.querySelector('.bpd-notice')).toBeNull();
        expect(created.getSummary()).toBe(summary);
      });

      it('keeps the live region with role="status" for warnings', () => {
        const created = toast({ render: replacement });
        const region = created.element;

        created.show(summaryOf(1));

        expect(created.element).toBe(region);
        expect(region.className).toBe('bpd-toast');
        expect(region.getAttribute('role')).toBe('status');
        expect(region.firstElementChild.hasAttribute('role')).toBe(false);
      });

      it('gives the live region role="alert" for a failed import', () => {
        const created = toast({ render: replacement, showFailed: true });

        created.show(createImportSummary({ error: new Error('Synthetic failure') }));

        expect(created.element.getAttribute('role')).toBe('alert');
        expect(created.element.firstElementChild.textContent).toBe('Import failed');

        created.show(summaryOf(1));

        expect(created.element.getAttribute('role')).toBe('status');
      });

      it('closes through the close of the context and calls onClose', () => {
        const onClose = vi.fn();
        const created = toast({ render: replacement, onClose });
        const summary = summaryOf(2);

        created.show(summary);
        created.element.querySelector('button').click();

        expect(created.element.childElementCount).toBe(0);
        expect(created.getSummary()).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith(summary);
      });

      it('ignores the close of a notice that the next import replaced', () => {
        const closes = [];
        const onClose = vi.fn();

        const created = toast({
          onClose,
          render(context) {
            closes.push(context.close);

            return replacement(context);
          }
        });

        created.show(summaryOf(1));
        created.show(summaryOf(2));

        closes[0]();

        expect(created.element.childElementCount).toBe(1);
        expect(onClose).not.toHaveBeenCalled();

        closes[1]();

        expect(created.element.childElementCount).toBe(0);
        expect(onClose).toHaveBeenCalledTimes(1);
      });

      it('ignores the close of an older notice of the same summary', () => {
        const closes = [];
        const onClose = vi.fn();
        const summary = summaryOf(1);

        const created = toast({
          onClose,
          render(context) {
            closes.push(context.close);

            return replacement(context);
          }
        });

        created.show(summary);
        created.show(summary);

        closes[0]();

        expect(created.element.childElementCount).toBe(1);
        expect(onClose).not.toHaveBeenCalled();
      });

      it('ignores a close inside the hook', () => {
        const onClose = vi.fn();

        const created = toast({
          onClose,
          render(context) {
            context.close();

            return replacement(context);
          }
        });

        created.show(summaryOf(1));

        expect(created.element.childElementCount).toBe(1);
        expect(onClose).not.toHaveBeenCalled();
      });

      it('is replaced by the next import', () => {
        const created = toast({ render: replacement });

        created.show(summaryOf(1));

        const first = created.element.firstElementChild;

        created.show(summaryOf(2));

        expect(created.element.childElementCount).toBe(1);
        expect(created.element.firstElementChild).not.toBe(first);
        expect(first.isConnected).toBe(false);

        created.show(summaryOf(0));

        expect(created.element.childElementCount).toBe(0);
      });

      it('hides a replacement after hideAfter, by the same rule as the default notice', () => {
        vi.useFakeTimers();

        const created = toast({ render: replacement, action: false, hideAfter: 1000 });

        created.show(summaryOf(1));

        const notice = created.element.firstElementChild;

        // The timer waits while the pointer is on the replacement.
        notice.dispatchEvent(new MouseEvent('mouseenter'));
        vi.advanceTimersByTime(5000);

        expect(created.element.childElementCount).toBe(1);

        notice.dispatchEvent(new MouseEvent('mouseleave'));
        vi.advanceTimersByTime(999);

        expect(created.element.childElementCount).toBe(1);

        vi.advanceTimersByTime(1);

        expect(created.element.childElementCount).toBe(0);
        expect(created.getSummary()).toBeNull();
      });

      it('leaves no listener of the timer on an element that the hook returns again', () => {
        vi.useFakeTimers();

        const notice = document.createElement('p');
        const add = vi.spyOn(notice, 'addEventListener');
        const remove = vi.spyOn(notice, 'removeEventListener');

        const created = toast({ render: () => notice, action: false, hideAfter: 1000 });

        created.show(summaryOf(1));
        created.show(summaryOf(2));
        created.show(summaryOf(3));

        expect(created.element.firstElementChild).toBe(notice);
        expect(add).toHaveBeenCalledTimes(12);
        expect(remove).toHaveBeenCalledTimes(8);

        // The timer of the last summary still works.
        vi.advanceTimersByTime(1000);

        expect(created.element.childElementCount).toBe(0);
        expect(remove).toHaveBeenCalledTimes(12);
      });

      it('never hides a replacement while the options give the toast an action', () => {
        vi.useFakeTimers();

        const created = toast({ render: replacement, hideAfter: 1000 });

        created.show(summaryOf(1));
        vi.advanceTimersByTime(60000);

        expect(created.element.childElementCount).toBe(1);
      });
    });

    describe('suppress', () => {

      it('shows nothing and reports no summary', () => {
        const onClose = vi.fn();
        const created = toast({ render: () => false, onClose });

        created.show(summaryOf(2));

        expect(created.element.childElementCount).toBe(0);
        expect(created.getSummary()).toBeNull();

        created.close();

        expect(onClose).not.toHaveBeenCalled();
      });

      it('still removes the toast of the import before', () => {
        const created = toast({
          render: ({ summary }) => (summary.warningCount > 1 ? false : undefined)
        });

        created.show(summaryOf(1));

        expect(created.element.childElementCount).toBe(1);

        created.show(summaryOf(2));

        expect(created.element.childElementCount).toBe(0);
        expect(created.getSummary()).toBeNull();

        created.show(summaryOf(1));

        expect(created.element.childElementCount).toBe(1);
      });

      it('starts no timer for a suppressed summary', () => {
        vi.useFakeTimers();

        const created = toast({ render: () => false, action: false, hideAfter: 1000 });

        created.show(summaryOf(1));

        expect(vi.getTimerCount()).toBe(0);
      });

      it('suppresses the toast of a failed import only', () => {
        const created = toast({
          showFailed: true,
          render: ({ summary }) => (summary.failed ? false : undefined)
        });

        created.show(createImportSummary({ error: new Error('Synthetic failure') }));

        expect(created.element.childElementCount).toBe(0);

        created.show(summaryOf(1));

        expect(created.element.childElementCount).toBe(1);
      });
    });

    describe('a hook that fails', () => {

      it('shows the default notice and reports the error', () => {
        const error = new Error('Synthetic hook failure');
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});

        const withoutHook = toast();

        const created = toast({
          render() {
            throw error;
          }
        });

        const summary = summaryOf(2);

        withoutHook.show(summary);

        expect(() => created.show(summary)).not.toThrow();

        expect(markupOf(created)).toBe(markupOf(withoutHook));
        expect(created.getSummary()).toBe(summary);

        expect(log).toHaveBeenCalledTimes(1);
        expect(log.mock.calls[0][0]).toMatch(/render hook of the toast failed/);
        expect(log.mock.calls[0][1]).toBe(error);
      });

      it('starts from a new default notice if the hook failed half way', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const withoutHook = toast();

        const created = toast({
          render({ createDefault }) {
            createDefault().replaceChildren();

            throw new Error('Synthetic hook failure');
          }
        });

        withoutHook.show(summaryOf(2));
        created.show(summaryOf(2));

        expect(markupOf(created)).toBe(markupOf(withoutHook));

        // The details list of the new notice works.
        created.element.querySelector('.bpd-notice__action').click();

        expect(created.element.querySelector('.bpd-notice__list').hidden).toBe(false);
      });

      it('does not reach the event bus that fired the summary', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const listeners = [];

        const eventBus = {
          on: (event, listener) => listeners.push({ event, listener }),
          off() {}
        };

        const created = toast({
          eventBus,
          render() {
            throw new Error('Synthetic hook failure');
          }
        });

        expect(listeners.map(({ event }) => event)).toEqual([ IMPORT_SUMMARY_EVENT ]);
        expect(() => listeners[0].listener({ summary: summaryOf(1) })).not.toThrow();

        expect(created.element.querySelectorAll('.bpd-notice--toast')).toHaveLength(1);
      });

      it.each([
        [ 'a string', () => 'Synthetic' ],
        [ 'true', () => true ],
        [ 'a document fragment', () => document.createDocumentFragment() ],
        [ 'an object that looks like an element', () => ({ nodeType: 1, contains: () => false }) ]
      ])('treats %s as a failure', (name, render) => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});

        const withoutHook = toast();
        const created = toast({ render });

        withoutHook.show(summaryOf(2));
        created.show(summaryOf(2));

        expect(markupOf(created)).toBe(markupOf(withoutHook));
        expect(log).toHaveBeenCalledTimes(1);
        expect(log.mock.calls[0][1]).toBeInstanceOf(TypeError);
      });
    });

    describe('a hook that calls the toast', () => {

      it('keeps the summary that the hook showed', () => {
        let created = null;

        const inner = summaryOf(3);

        created = toast({
          render({ summary, createDefault }) {
            if (summary !== inner) {
              created.show(inner);
            }

            return createDefault();
          }
        });

        created.show(summaryOf(1));

        expect(created.element.childElementCount).toBe(1);
        expect(created.getSummary()).toBe(inner);
        expect(textOf(created)).toBe('Import finished with 3 warnings');
      });

      it('has nothing to close and reports no summary while the hook runs', () => {
        const onClose = vi.fn();

        let created = null;
        let inside;

        created = toast({
          onClose,
          render({ createDefault }) {
            inside = created.getSummary();

            created.close();

            return createDefault();
          }
        });

        const summary = summaryOf(2);

        created.show(summary);

        // The summary was not shown yet. `onClose` is for a toast that the user saw.
        expect(inside).toBeNull();
        expect(onClose).not.toHaveBeenCalled();
        expect(created.element.childElementCount).toBe(1);
        expect(created.getSummary()).toBe(summary);

        created.close();

        expect(created.element.childElementCount).toBe(0);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith(summary);
      });

      it('shows nothing after the hook destroyed the toast', () => {
        const container = host();

        let created = null;

        created = createImportToast({
          container,
          render({ createDefault }) {
            created.destroy();

            return createDefault();
          }
        });

        created.show(summaryOf(1));

        expect(container.childElementCount).toBe(0);
        expect(created.element.childElementCount).toBe(0);
        expect(created.getSummary()).toBeNull();
      });
    });
  });
});
