// One foreign message at several entries (issue #84). Pure functions.
// adapter-duplicates.test.js checks them in a diagram with every display.
import { afterEach, describe, expect, it } from 'vitest';

import { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../../src/properties-panel/index.js';

import { mergeDuplicates, orderByTarget, splitDuplicates } from '../../../src/properties-panel/duplicates.js';

const TEXT = 'Synthetic server is not reachable.';

/** What `interception.read` yields for one entry. */
function message(entryId, extra = {}) {
  const { panelIndex, elementId = 'Task_1', panelEvent = SET_ERRORS_EVENT, ...rest } = extra;

  const suffix = panelIndex ? `:${panelIndex}` : '';

  return {
    key: `external:${panelEvent}:${elementId}:${entryId}${suffix}`,
    source: 'external',
    severity: 'error',
    scope: { type: 'entry', elementId, entryId },
    message: TEXT,
    panelEvent,
    panelOwner: '',
    diagnostic: { severity: 'error', message: TEXT },
    ...(panelIndex ? { panelIndex } : {}),
    ...rest
  };
}

const key = (entryId) => `external:${SET_ERRORS_EVENT}:Task_1:${entryId}`;

const entriesOf = (finding) => (finding.panelEntries || [ finding ]).map((part) => part.scope.entryId);

describe('mergeDuplicates', () => {

  it('returns a message of one entry as it is', () => {
    const messages = [ message('id'), message('name', { message: 'Another text.' }) ];

    expect(mergeDuplicates(messages)).toEqual(messages);
    expect(mergeDuplicates([])).toEqual([]);
  });

  it('merges one text at two entries of an element, in every order', () => {
    const expected = [ { ...message('field'), panelEntries: [ message('field'), message('group') ] } ];

    expect(mergeDuplicates([ message('field'), message('group') ])).toEqual(expected);
    expect(mergeDuplicates([ message('group'), message('field') ])).toEqual(expected);
  });

  it.each([
    [ 'text', { message: 'Another text.' } ],
    [ 'severity', { severity: 'warning' } ],
    [ 'element', { elementId: 'Task_2' } ],
    [ 'event', { panelEvent: SET_DIAGNOSTICS_EVENT } ]
  ])('keeps two messages that differ in the %s', (name, extra) => {
    expect(mergeDuplicates([ message('field'), message('group', extra) ])).toHaveLength(2);
  });

  it('keeps an action that only one message has, in every order', () => {
    const action = { label: 'Retry', onClick() {} };
    const withAction = message('group', { action, diagnostic: { severity: 'error', message: TEXT, action } });

    for (const messages of [ [ message('field'), withAction ], [ withAction, message('field') ] ]) {
      const [ merged ] = mergeDuplicates(messages);

      expect(merged.action).toBe(action);

      // The finding is consistent. `toDiagnostic` yields the action too.
      expect(merged.diagnostic.action).toBe(action);
      expect(merged.scope.entryId).toBe('group');
      expect(entriesOf(merged)).toEqual([ 'field', 'group' ]);
    }
  });

  describe('keys', () => {

    const take = (previous, ...messages) => mergeDuplicates(messages, previous);

    it('stays when one of the two entries goes away, whichever it is', () => {
      const both = take([], message('group'), message('field'));

      expect(both.map((finding) => finding.key)).toEqual([ key('field') ]);

      for (const entryId of [ 'field', 'group' ]) {
        const one = take(both, message(entryId));

        expect(one).toEqual([ { ...message(entryId), key: key('field') } ]);

        // The same map again changes nothing.
        expect(take(one, message(entryId))).toEqual(one);

        // The other entry comes back.
        expect(take(one, message('group'), message('field'))).toEqual(both);
      }
    });

    it('stays when a second entry repeats the message later', () => {
      const one = take([], message('group'));

      expect(take(one, message('field'), message('group')).map((finding) => finding.key)).toEqual([ key('group') ]);
    });

    it('goes to another message that takes the entry of the key', () => {
      const both = take([], message('group'), message('field'));

      const next = take(both, message('group'), message('field', { message: 'Another text.' }));

      expect(next.map((finding) => [ finding.key, finding.message ])).toEqual([
        [ key('group'), TEXT ],
        [ key('field'), 'Another text.' ]
      ]);
    });

    // The group shows one of the problems of its fields. Its entry gets another
    // message as soon as another field reports one.
    it('stays when the entry of the key gets a message that has another entry too', () => {
      const other = { message: 'Another text.' };

      const first = take([], message('a-group'), message('id'));

      expect(first.map((finding) => finding.key)).toEqual([ key('a-group') ]);

      const second = take(first, message('a-group', other), message('id'), message('search', other));

      expect(second.map((finding) => [ finding.key, finding.message ])).toEqual([
        [ key('search'), 'Another text.' ],
        [ key('a-group'), TEXT ]
      ]);

      // The group shows the first problem again.
      const third = take(second, message('a-group'), message('id'), message('search', other));

      expect(third.map((finding) => [ finding.key, finding.message ])).toEqual([
        [ key('a-group'), TEXT ],
        [ key('search'), 'Another text.' ]
      ]);
    });

    it('is a new one when the message moves to an entry that did not carry it', () => {
      expect(take(take([], message('field')), message('id')).map((finding) => finding.key)).toEqual([ key('id') ]);
    });

    it('occurs once, whatever map follows another one', () => {
      const texts = [ null, 'One.', 'Two.' ];

      // Every combination of the three texts at three entries.
      const maps = texts.flatMap((a) => texts.flatMap((b) => texts.map((c) => ({ a, b, c }))));

      let previous = [];

      const check = (map) => {
        const messages = Object.entries(map)
          .filter(([ , text ]) => text)
          .map(([ entryId, text ]) => message(entryId, { message: text }));

        previous = mergeDuplicates(messages, previous);

        expect(new Set(previous.map((finding) => finding.key)).size).toBe(previous.length);
        expect(new Set(previous.map((finding) => finding.message)).size).toBe(previous.length);
        expect(previous.flatMap(entriesOf).sort()).toEqual(messages.map((part) => part.scope.entryId));

        // The same map again changes nothing.
        expect(mergeDuplicates(messages, previous)).toEqual(previous);
      };

      for (const first of maps) {
        for (const second of maps) {
          check(first);
          check(second);
        }
      }
    });
  });
});

describe('splitDuplicates', () => {

  it('yields the message of every entry', () => {
    const messages = [ message('field'), message('group'), message('id', { message: 'Another text.' }) ];

    expect(splitDuplicates(mergeDuplicates(messages))).toEqual(messages);
    expect(splitDuplicates([])).toEqual([]);
  });

  it('keeps the order of two messages of one entry', () => {
    const other = { message: 'Another text.' };

    // The first entry repeats the second message of the other entry.
    const messages = [ message('field'), message('group', other), message('group', { panelIndex: 1 }) ];

    const parts = splitDuplicates(mergeDuplicates(messages));

    expect(parts.filter((part) => part.scope.entryId === 'group').map((part) => part.message))
      .toEqual([ 'Another text.', TEXT ]);
  });

  it('keeps the order of two events', () => {
    const later = message('group', { panelEvent: SET_DIAGNOSTICS_EVENT, message: 'Later.' });

    const findings = [
      ...mergeDuplicates([ message('group', { message: 'First.' }), message('group', { panelIndex: 1 }), message('field') ]),
      ...mergeDuplicates([ later ])
    ];

    expect(splitDuplicates(findings).filter((part) => part.scope.entryId === 'group').map((part) => part.message))
      .toEqual([ 'First.', TEXT, 'Later.' ]);
  });
});

describe('orderByTarget', () => {

  /** @type {HTMLElement[]} */
  const panels = [];

  afterEach(() => {
    while (panels.length) {
      panels.pop().remove();
    }
  });

  function render(html) {
    const panel = document.createElement('div');

    panel.innerHTML = html;
    document.body.append(panel);
    panels.push(panel);

    return panel;
  }

  // jsdom has no layout. The box says that a node is on the screen.
  const show = (panel, entryId) => {
    panel.querySelector(`[data-entry-id="${entryId}"]`).getClientRects = () => [ {} ];
  };

  const IDS = [ 'group', 'field' ];

  it('puts the entry first that the panel renders', () => {
    render('<div data-group-id="group-group"><div data-entry-id="field"></div></div>');

    expect(orderByTarget(IDS, document)).toEqual([ 'field', 'group' ]);
    expect(orderByTarget([ 'field', 'group' ], document)).toEqual([ 'field', 'group' ]);
  });

  it('prefers the field to the entry around it', () => {
    const panel = render('<div data-entry-id="group"><p><span data-entry-id="field"></span></p></div>');

    // Only the outer one is on the screen. The inner one lies in a closed part.
    show(panel, 'group');

    expect(orderByTarget(IDS, document)).toEqual([ 'field', 'group' ]);
  });

  it('leads to the entry around the field while the field is not there', () => {
    render('<div data-entry-id="group"></div>');

    expect(orderByTarget([ 'field', 'group' ], document)).toEqual([ 'group', 'field' ]);
  });

  it('takes no entry that is hidden itself', () => {
    render('<div data-entry-id="group"><div data-entry-id="field" style="display: none"></div></div>');

    expect(orderByTarget([ 'field', 'group' ], document)).toEqual([ 'group', 'field' ]);
  });

  it('takes the first one of two fields, and one in an open group before one in a closed group', () => {
    const panel = render('<div data-entry-id="field"></div><div data-entry-id="group"></div>');

    expect(orderByTarget(IDS, document)[0]).toBe('field');

    show(panel, 'group');

    expect(orderByTarget(IDS, document)[0]).toBe('group');
  });

  it('is not misled by a second panel of the page', () => {
    render('<div data-entry-id="group"></div>');
    render('<div data-entry-id="group"><div data-entry-id="field"></div></div>');

    expect(orderByTarget(IDS, document)[0]).toBe('field');
  });

  it('keeps the order while nothing is known', () => {
    render('<div data-entry-id="other"></div>');

    expect(orderByTarget(IDS, document)).toEqual(IDS);
    expect(orderByTarget(IDS, null)).toEqual(IDS);
    expect(orderByTarget(IDS, undefined)).toEqual(IDS);
  });
});
