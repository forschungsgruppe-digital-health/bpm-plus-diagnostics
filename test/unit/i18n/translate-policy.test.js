// Every building block treats the `translate` of a host in the same way
// (issue #49). A `translate` that throws or returns no text yields English.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { findingFromReport, lintFailedFinding } from '../../../src/bpmnlint/index.js';
import * as canvas from '../../../src/canvas/index.js';
import { createDiagnosticsStore } from '../../../src/core/index.js';
import * as findingsList from '../../../src/findings-list/index.js';
import { createBanner, createImportToast } from '../../../src/host/index.js';
import { createImportFindings, createImportSummary } from '../../../src/import/index.js';
import { describeWithCheckedAt } from '../../../src/properties-panel/checkedAt.js';
import { joinDiagnostics } from '../../../src/properties-panel/index.js';

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

const BROKEN = [
  [ 'throws', () => { throw new Error('synthetic'); } ],
  [ 'returns undefined', () => undefined ],
  [ 'returns a number', () => 42 ],
  [ 'returns an empty text', () => '' ],
  [ 'returns blanks only', () => '  ' ]
];

function container() {
  const element = document.createElement('div');

  document.body.append(element);
  cleanups.push(() => element.remove());

  return element;
}

function finding(extra = {}) {
  return {
    key: 'a',
    source: 'sample',
    severity: 'warning',
    scope: { type: 'application' },
    message: 'Synthetic message.',
    ...extra
  };
}

const lintReport = { rule: 'rule-a', id: 'Task_1', message: 'Synthetic lint.', category: 'warn' };

/**
 * One text per building block and per entry of a host `translate`.
 *
 * @type {Array<[ string, (translate: Function) => unknown, unknown ]>}
 */
const TEXTS = [
  [ 'canvas counter', (translate) => {
    const { button, text } = canvas.createCounter({ document, translate });

    return [ button.title, text.textContent ];
  }, [ 'Show or hide the markers', 'No findings' ] ],

  [ 'canvas marker', (translate) => {
    const marker = canvas.createMarker({ document, translate });

    cleanups.push(() => marker.destroy());
    marker.update([ finding() ]);

    return [
      marker.root.querySelector('button').getAttribute('aria-label'),
      marker.root.querySelector('.bpd-visually-hidden').textContent
    ];
  }, [ '1 warning', 'Warning: ' ] ],

  [ 'findings list', (translate) => {
    const list = findingsList.createFindingsList({ findings: [ finding() ], translate });

    cleanups.push(() => list.destroy());

    return [
      list.element.querySelector('.bpd-list__title').textContent,
      list.element.querySelector('select').getAttribute('aria-label')
    ];
  }, [ 'Findings', 'Filter by source' ] ],

  [ 'findings list, scope of a finding', (translate) => (
    findingsList.describeScope(finding(), { translate })
  ), 'Application' ],

  // The functions that build a text are public. A host passes its own translate.
  [ 'canvas text functions', (translate) => [
    canvas.severityName('error', translate),
    canvas.describeSeverityCounts({ error: 1, info: 2 }, translate),
    canvas.describeCounts([ finding() ], translate)
  ], [ 'Error', '1 error, 2 infos', '1 warning' ] ],

  [ 'findings list text functions', (translate) => [
    findingsList.severityName('error', translate),
    findingsList.describeSeverityCount('info', 0, translate),
    findingsList.describeStatus(0, 0, translate),
    findingsList.describeStatus(2, 2, translate),
    findingsList.describeStatus(1, 2, translate)
  ], [ 'Error', '0 infos', 'No findings', '2 findings', '1 of 2 findings' ] ],

  [ 'host banner', (translate) => {
    const banner = createBanner({ container: container(), translate });

    cleanups.push(() => banner.destroy());
    banner.set([ finding() ]);

    return banner.element.querySelector('.bpd-notice__close').getAttribute('aria-label');
  }, 'Close' ],

  [ 'host toast', (translate) => {
    const toast = createImportToast({ container: container(), translate });

    cleanups.push(() => toast.destroy());
    toast.show(createImportSummary({ warnings: [ { message: 'first' }, { message: 'second' } ] }));

    return toast.element.querySelector('.bpd-notice__action').textContent;
  }, 'Show details' ],

  [ 'import findings', (translate) => (
    createImportFindings({ error: new Error('broken'), warnings: [ {} ] }, { translate })
      .map(({ message }) => message)
  ), [ 'Import failed: broken', 'Unknown import warning' ] ],

  [ 'import summary', (translate) => (
    createImportSummary({ warnings: [ { message: 'first' }, { message: 'second' } ] }, { translate }).message
  ), 'Import finished with 2 warnings' ],

  [ 'lint finding', (translate) => findingFromReport(lintReport, { translate }).message, 'Synthetic lint.' ],

  [ 'lint finding without a message', (translate) => (
    findingFromReport({ ...lintReport, message: '' }, { translate }).message
  ), 'The lint rule "rule-a" reported a problem.' ],

  [ 'failed lint rule', (translate) => (
    findingFromReport({ ...lintReport, category: 'rule-error' }, { translate }).message
  ), 'The lint rule "rule-a" failed.' ],

  [ 'failed linter', (translate) => (
    lintFailedFinding(new Error('synthetic'), { translate }).message
  ), 'The diagram could not be linted.' ],

  [ 'panel check time', (translate) => (
    describeWithCheckedAt(finding({ checkedAt: 1 }), { translate, formatCheckedAt: () => '14:05' })
  ), 'Synthetic message. (checked at 14:05)' ],

  [ 'panel merge', (translate) => (
    joinDiagnostics([
      { severity: 'error', message: 'One.' },
      { severity: 'error', message: 'Two.' }
    ], { translate }).message
  ), 'One. · Two.' ]
];

describe('one policy for the translate of a host', () => {

  describe.each(BROKEN)('a translate that %s', (label, translate) => {

    it.each(TEXTS)('yields English: %s', (name, read, expected) => {
      expect(read(translate)).toEqual(expected);
    });
  });

  it.each(TEXTS)('receives strings as replacements: %s', (name, read) => {
    const translate = vi.fn((template) => template);

    read(translate);

    expect(translate).toHaveBeenCalled();

    for (const [ , replacements = {} ] of translate.mock.calls) {
      for (const value of Object.values(replacements)) {
        expect(typeof value).toBe('string');
      }
    }
  });

  it('keeps a producer unharmed by the translate of a banner', () => {
    const store = createDiagnosticsStore();

    const banner = createBanner({
      container: container(),
      diagnostics: store,
      translate: () => { throw new Error('synthetic'); }
    });

    cleanups.push(() => banner.destroy());

    expect(() => store.set('sample', [ finding() ])).not.toThrow();
    expect(banner.element.querySelectorAll('.bpd-notice')).toHaveLength(1);
  });

  it('is the same function in both displays that export it', () => {
    expect(canvas.safeTranslate).toBe(findingsList.safeTranslate);
    expect(canvas.fallbackTranslate).toBe(findingsList.fallbackTranslate);
  });
});
