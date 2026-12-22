// The action of an application finding in the list (issue #64), without an
// editor. test/browser/findings-list-action.test.js uses real keys and layout.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createDiagnosticsStore } from '../../../src/core/index.js';
import { createFindingsList } from '../../../src/findings-list/index.js';
import { createBanner } from '../../../src/host/index.js';

import {
  INVALID_ACTIONS,
  actionOf,
  applicationFinding,
  cellsOf,
  finding,
  press,
  rowsOf,
  sketchFindings
} from './support.js';

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }

  document.body.replaceChildren();
});

/**
 * A list on a store with one source. Without other options every row can be
 * activated, also the row of an application finding.
 */
function create(findings, options = {}) {
  const store = createDiagnosticsStore();

  const report = (...items) => store.set('synthetic', items);

  report(...findings);

  const onActivate = vi.fn();

  const list = createFindingsList({ container: document.body, diagnostics: store, onActivate, ...options });

  cleanups.push(() => list.destroy());

  return { list, store, report, onActivate, root: list.element };
}

const retry = (onClick = () => {}) => ({ label: 'Retry', onClick });

// The findings of the sketch in the one source of these tests.
const others = () => sketchFindings().map((item) => ({ ...item, source: 'synthetic' }));

const plainText = { canActivate: (item) => item.scope.type !== 'application' };

const buttonOf = (root, key) => root.querySelector(`[data-finding-key="${key}"] .bpd-list__finding`);

describe('the action of a finding in the list', () => {

  describe('which rows have one', () => {

    it('shows the action of an application finding as a native button', () => {
      const { root } = create([ applicationFinding('server', retry()) ]);

      const buttons = root.querySelectorAll('.bpd-list__action');

      expect(buttons).toHaveLength(1);
      expect(buttons[0].tagName).toBe('BUTTON');
      expect(buttons[0].type).toBe('button');
      expect(buttons[0].tabIndex).toBe(0);
      expect(buttons[0].textContent).toBe('Retry');
    });

    it.each([
      [ 'entry', { type: 'entry', elementId: 'Task_1', entryId: 'name' } ],
      [ 'element', { type: 'element', elementId: 'Task_1' } ],
      [ 'diagram', { type: 'diagram' } ]
    ])('leaves the row of a finding with the scope %s as it is', (type, scope) => {
      const markup = (extra) => {
        const list = createFindingsList({ findings: [ finding('a', { scope, ...extra }) ], onActivate() {} });

        cleanups.push(() => list.destroy());

        return list.element.querySelector('tbody').innerHTML;
      };

      expect(markup({ action: retry() })).toBe(markup({}));
      expect(markup({ action: retry() })).not.toContain('Retry');
    });

    // The rows, the header and the filters of a host without such an action.
    it('changes nothing in a list without an action of the application', () => {
      const { root } = create(others());

      expect(root.querySelector('.bpd-list__action, [aria-describedby], tbody [id]')).toBeNull();
    });

    it('changes nothing in the other rows and adds only the button and its description', () => {
      const markup = (action) => {
        const { root } = create([ ...others(), applicationFinding('server', action) ]);

        return rowsOf(root).map((row) => [ row.getAttribute('data-finding-key'), row.outerHTML ]);
      };

      const before = markup(undefined);
      const after = markup(retry());

      expect(after.filter(([ key ]) => key !== 'server')).toEqual(before.filter(([ key ]) => key !== 'server'));

      const reduced = new Map(after).get('server')
        .replace(/<button class="bpd-list__action"[^>]*>Retry<\/button>/, '')
        .replace(/ id="bpd-list-\d+-finding-\d+"/, '');

      expect(reduced).toBe(new Map(before).get('server'));
    });

    // The list and the banner show the same finding. They must agree.
    it.each([ [ 'a valid action', retry() ], ...INVALID_ACTIONS ])('agrees with the banner about %s', (name, action) => {
      const item = applicationFinding('server', action);

      const banner = createBanner({ container: document.body });
      const list = createFindingsList({ findings: [ item ], onActivate() {} });

      cleanups.push(() => banner.destroy(), () => list.destroy());

      banner.set([ item ]);

      const shown = banner.element.querySelectorAll('.bpd-notice__action').length;

      expect(shown).toBe(name === 'a valid action' ? 1 : 0);
      expect(list.element.querySelectorAll('.bpd-list__action')).toHaveLength(shown);
    });
  });

  describe('markup', () => {

    it('stands next to the button of the row, never inside of it', () => {
      const { root } = create([ applicationFinding('server', retry(), { detail: 'HTTP 503', checkedAt: 0 }) ], {
        formatTime: () => '10:42'
      });

      const [ row ] = rowsOf(root);

      expect(row.querySelectorAll('button')).toHaveLength(2);
      expect(root.querySelector('button button, button a, a button, button [tabindex]')).toBeNull();

      // The row header is the message. The action would be read with every cell.
      expect(cellsOf(row)).toEqual([
        'Warning: Synthetic finding serverHTTP 503',
        'Application',
        'syntheticchecked at 10:42Retry'
      ]);

      // The Tab key reaches the row first.
      expect([ ...row.querySelectorAll('button') ].map((button) => button.className))
        .toEqual([ 'bpd-list__finding', 'bpd-list__action' ]);

      // No ARIA role and no tab stop turns the row into a control of its own.
      for (const node of [ row, ...row.children ]) {
        expect(node.hasAttribute('role')).toBe(false);
        expect(node.hasAttribute('tabindex')).toBe(false);
      }
    });

    it.each([
      [ 'a row that can be activated', {}, 'BUTTON' ],
      [ 'a row of plain text', plainText, 'SPAN' ]
    ])('is described by the message of %s', (name, options, tagName) => {
      const { root } = create([
        applicationFinding('one', retry(), { message: 'Synthetic server is unreachable.' }),
        applicationFinding('two', retry(), { message: 'Synthetic registry is unreachable.', severity: 'error' })
      ], options);

      const describe = (key) => document.getElementById(actionOf(root, key).getAttribute('aria-describedby'));

      expect(describe('one').tagName).toBe(tagName);
      expect(describe('one').textContent).toBe('Warning: Synthetic server is unreachable.');
      expect(describe('two').textContent).toBe('Error: Synthetic registry is unreachable.');

      // The label of the producer stays the whole name.
      expect(actionOf(root, 'one').hasAttribute('aria-label')).toBe(false);
    });

    it('keeps the ids unique, also in two lists and after a change', () => {
      const first = create([ applicationFinding('one', retry()), applicationFinding('two', retry()) ]);

      create([ applicationFinding('one', retry()) ]);

      first.report(applicationFinding('one', retry(), { message: 'Changed' }), applicationFinding('two', retry()));

      const ids = [ ...document.querySelectorAll('[id]') ].map((node) => node.id);

      expect(document.querySelectorAll('.bpd-list__action')).toHaveLength(3);
      expect(new Set(ids).size).toBe(ids.length);

      for (const action of document.querySelectorAll('.bpd-list__action')) {
        expect(action.closest('tr').contains(document.getElementById(action.getAttribute('aria-describedby')))).toBe(true);
      }
    });

    it('takes the label from the producer, as text and without translate', () => {
      const translate = vi.fn((template) => `«${template}»`);

      const { root } = create([ applicationFinding('server', { label: '<b>Erneut versuchen</b>', onClick() {} }) ], {
        translate
      });

      expect(actionOf(root, 'server').textContent).toBe('<b>Erneut versuchen</b>');
      expect(actionOf(root, 'server').children).toHaveLength(0);
      expect(translate.mock.calls.map(([ template ]) => template)).not.toContain('<b>Erneut versuchen</b>');
    });

    it('uses the prefix bpd-list for every class', () => {
      const { root } = create([ applicationFinding('server', retry()) ]);

      for (const node of [ root, ...root.querySelectorAll('[class]') ]) {
        for (const name of node.classList) {
          expect(name).toMatch(/^bpd-list(__|$)/);
        }
      }
    });
  });

  describe('activation', () => {

    it('runs the handler once and does not activate the row', () => {
      const onClick = vi.fn();

      const { root, onActivate } = create([ applicationFinding('server', retry(onClick)) ]);

      actionOf(root, 'server').click();

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick.mock.calls[0]).toEqual([]);
      expect(onActivate).not.toHaveBeenCalled();
    });

    it('leaves the activation of the row to its button and to its other cells', () => {
      const onClick = vi.fn();

      const { root, onActivate } = create([ applicationFinding('server', retry(onClick)) ]);

      buttonOf(root, 'server').click();
      rowsOf(root)[0].children[1].click();

      // The cell around the action, not the action.
      actionOf(root, 'server').parentElement.click();

      expect(onActivate).toHaveBeenCalledTimes(3);
      expect(onClick).not.toHaveBeenCalled();
    });

    it('works in a row that cannot be activated and in a list without onActivate', () => {
      for (const options of [ plainText, { onActivate: undefined } ]) {
        const onClick = vi.fn();

        const { root } = create([ applicationFinding('server', retry(onClick)) ], options);

        expect(buttonOf(root, 'server').tagName).toBe('SPAN');

        actionOf(root, 'server').click();

        expect(onClick).toHaveBeenCalledTimes(1);
      }
    });

    it('runs the action of its own row', () => {
      const calls = [];

      const { root } = create([ 'one', 'two', 'three' ].map((key) => (
        applicationFinding(key, retry(() => calls.push(key)))
      )));

      actionOf(root, 'two').click();
      actionOf(root, 'three').click();

      expect(calls).toEqual([ 'two', 'three' ]);
    });

    it('runs the current handler after the producer replaced it', () => {
      const before = vi.fn();
      const after = vi.fn();

      const { root, report } = create([ applicationFinding('server', retry(before)) ]);

      const button = actionOf(root, 'server');

      report(applicationFinding('server', retry(after)));

      // Nothing that the user sees has changed. The row stays, and its focus.
      expect(actionOf(root, 'server')).toBe(button);

      button.click();

      expect(before).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledTimes(1);
    });

    // The same as at the banner. The host sees the error of its own handler.
    it('does not hide an error of the handler and keeps working', () => {
      const failure = new Error('synthetic');
      const onError = vi.fn((event) => event.preventDefault());

      window.addEventListener('error', onError);
      cleanups.push(() => window.removeEventListener('error', onError));

      const onClick = vi.fn(() => {
        throw failure;
      });

      const { root, report, onActivate } = create([ applicationFinding('server', retry(onClick)) ]);

      const action = actionOf(root, 'server');

      action.focus();
      action.click();
      action.click();

      expect(onClick).toHaveBeenCalledTimes(2);
      expect(onError.mock.calls.map(([ event ]) => event.error)).toEqual([ failure, failure ]);
      expect(onActivate).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(action);

      report(finding('a'));

      expect(rowsOf(root).map((row) => row.getAttribute('data-finding-key'))).toEqual([ 'a' ]);
    });

    it('does not wait for a promise of the handler and leaves the button enabled', async () => {
      // A thenable shows whether the list looks at the result.
      const then = vi.fn();
      const onClick = vi.fn(() => ({ then }));

      const { root } = create([ applicationFinding('server', retry(onClick)) ]);

      const action = actionOf(root, 'server');

      action.focus();
      action.click();

      await Promise.resolve();

      expect(then).not.toHaveBeenCalled();
      expect(actionOf(root, 'server')).toBe(action);
      expect(action.disabled).toBe(false);
      expect(document.activeElement).toBe(action);

      action.click();

      expect(onClick).toHaveBeenCalledTimes(2);
    });

    it('follows a new label, a removed action and a new one', () => {
      const { root, report } = create([ applicationFinding('server', retry()) ]);

      report(applicationFinding('server', { label: 'Sign in', onClick() {} }));
      expect(actionOf(root, 'server').textContent).toBe('Sign in');

      report(finding('server', { severity: 'warning', scope: { type: 'application' } }));
      expect(actionOf(root, 'server')).toBeNull();
      expect(rowsOf(root)).toHaveLength(1);

      report(applicationFinding('server', retry()));
      expect(actionOf(root, 'server').textContent).toBe('Retry');
    });
  });

  describe('keyboard', () => {

    it('leaves every key on the action to the browser', () => {
      const { root } = create([ finding('a'), applicationFinding('server', retry()), finding('b') ]);

      const action = actionOf(root, 'server');

      action.focus();

      for (const key of [ 'Enter', ' ', 'Tab', 'ArrowDown', 'ArrowUp', 'Home', 'End' ]) {
        expect(press(action, key).defaultPrevented, key).toBe(false);
        expect(document.activeElement).toBe(action);
      }
    });

    it('is skipped by the arrow keys between the row buttons', () => {
      const { root } = create([
        finding('a'),
        applicationFinding('server', retry()),
        finding('b', { severity: 'info' })
      ]);

      buttonOf(root, 'a').focus();

      press(document.activeElement, 'ArrowDown');
      expect(document.activeElement).toBe(buttonOf(root, 'server'));

      press(document.activeElement, 'ArrowDown');
      expect(document.activeElement).toBe(buttonOf(root, 'b'));
    });
  });

  describe('focus', () => {

    // The action resolves its cause. The producer clears the finding at once.
    function resolvable(options) {
      const created = create([], options);

      const rest = [
        finding('before'),
        applicationFinding('other', { label: 'Sign in', onClick: vi.fn() }),
        finding('after', { severity: 'info' })
      ];

      created.report(...rest, applicationFinding('server', retry(() => created.report(...rest))));

      return { ...created, rest, action: actionOf(created.root, 'server') };
    }

    it.each([
      [ 'rows that can be activated', {} ],
      [ 'application rows of plain text', plainText ]
    ])('moves to the list when the action removes its own finding, with %s', (name, options) => {
      const { root, action, onActivate, rest } = resolvable(options);

      action.focus();
      action.click();

      expect(actionOf(root, 'server')).toBeNull();
      expect(rowsOf(root)).toHaveLength(3);

      // The list itself, not a neighbour. A second key press starts nothing.
      expect(document.activeElement).toBe(root);
      expect(root.tabIndex).toBe(-1);

      press(document.activeElement, 'Enter');
      document.activeElement.click();

      expect(onActivate).not.toHaveBeenCalled();
      expect(rest[1].action.onClick).not.toHaveBeenCalled();
    });

    it('moves to the list when the action removes the last finding', () => {
      const created = create([]);

      created.report(applicationFinding('server', retry(() => created.store.clearAll())));

      const action = actionOf(created.root, 'server');

      action.focus();
      action.click();

      expect(rowsOf(created.root)).toHaveLength(0);
      expect(document.activeElement).toBe(created.root);
    });

    it('moves to the list when the finding goes away later', () => {
      const { root, action, report, rest } = resolvable();

      // The request of an action answers after a while.
      action.focus();
      report(...rest);

      expect(document.activeElement).toBe(root);
    });

    it('stays on the action when its finding changes', () => {
      const { root, report } = create([ applicationFinding('server', retry()), finding('a') ]);

      const before = actionOf(root, 'server');

      before.focus();

      // The text of the second failure is another one. The row is a new node.
      report(applicationFinding('server', retry(), { message: 'Changed' }), finding('a'));

      expect(actionOf(root, 'server')).not.toBe(before);
      expect(document.activeElement).toBe(actionOf(root, 'server'));

      // A higher severity moves the row to another place.
      report(finding('b'), applicationFinding('server', retry(), { severity: 'error' }));

      expect(document.activeElement).toBe(actionOf(root, 'server'));
    });

    it('stays on the button of the row when a finding with an action changes', () => {
      const { root, report } = create([ applicationFinding('server', retry()) ]);

      buttonOf(root, 'server').focus();

      report(applicationFinding('server', retry(), { message: 'Changed' }));

      expect(document.activeElement).toBe(buttonOf(root, 'server'));
    });

    it('moves to the button of the row when the finding loses its action', () => {
      const { root, report } = create([ finding('a'), applicationFinding('server', retry()) ]);

      actionOf(root, 'server').focus();

      report(finding('a'), finding('server', { severity: 'warning', scope: { type: 'application' } }));

      expect(document.activeElement).toBe(buttonOf(root, 'server'));
    });

    it('moves to the list when a row of plain text loses its action', () => {
      const { root, report } = create([ finding('a'), applicationFinding('server', retry()) ], plainText);

      actionOf(root, 'server').focus();

      report(finding('a'), finding('server', { severity: 'warning', scope: { type: 'application' } }));

      expect(document.activeElement).toBe(root);
    });

    it('never moves from a row button to the action of another finding', () => {
      const { root, report } = create([ finding('a'), applicationFinding('server', retry()) ], plainText);

      buttonOf(root, 'a').focus();

      report(applicationFinding('server', retry()));

      expect(document.activeElement).toBe(root);
    });

    it('leaves a focus outside of the list alone', () => {
      const { store } = create([ applicationFinding('server', retry()) ]);

      const outside = document.createElement('button');

      document.body.append(outside);
      outside.focus();

      store.clearAll();

      expect(document.activeElement).toBe(outside);
    });

    it('moves to the title button when code collapses the list', () => {
      const { root, list } = create([ applicationFinding('server', retry()) ], { collapsible: true });

      actionOf(root, 'server').focus();

      list.setCollapsed(true);

      expect(document.activeElement).toBe(root.querySelector('.bpd-list__toggle'));

      // The hidden action comes back with the content.
      list.setCollapsed(false);

      expect(actionOf(root, 'server').closest('[hidden]')).toBeNull();
    });
  });

  // The reason for the action in the list. The matrix cases a and e check the
  // same in bpmn-js and in dmn-js.
  describe('next to the banner', () => {

    const buttons = (label) => [ ...document.querySelectorAll('button') ].filter((node) => node.textContent === label);

    it('is the only one after the banner was closed, and brings the banner back with a new failure', () => {
      const { root, store, report } = create([]);

      const banner = createBanner({ container: document.body, diagnostics: store });

      cleanups.push(() => banner.destroy());

      let attempts = 0;

      const failure = () => applicationFinding('server', retry(() => {
        attempts++;
        store.clearAll();
      }));

      report(failure());

      expect(buttons('Retry')).toHaveLength(2);

      banner.element.querySelector('.bpd-notice__close').click();

      expect(buttons('Retry')).toEqual([ actionOf(root, 'server') ]);

      buttons('Retry')[0].click();

      expect(attempts).toBe(1);
      expect(buttons('Retry')).toEqual([]);

      // The key was gone. The next failure is a new one for the banner.
      report(failure());

      expect(buttons('Retry')).toHaveLength(2);
    });
  });

  describe('lifetime', () => {

    it('lets the action destroy the list', () => {
      const created = create([]);

      created.report(applicationFinding('server', retry(() => {
        created.list.destroy();
        created.store.clearAll();
      })));

      expect(() => actionOf(created.root, 'server').click()).not.toThrow();
      expect(created.root.isConnected).toBe(false);
      expect(created.onActivate).not.toHaveBeenCalled();
    });
  });
});
