// The data behind the findings list: filters, order, labels and texts.
import { describe, expect, it } from 'vitest';

import translate from 'diagram-js/lib/i18n/translate/translate.js';

import { createDiagnosticsStore } from '../../../src/core/index.js';

import {
  TEXTS,
  applyFilter,
  describeScope,
  describeSeverityCount,
  describeStatus,
  fallbackTranslate,
  matchesFilter,
  normalizeFilter,
  safeTranslate,
  severityName,
  sortFindings
} from '../../../src/findings-list/index.js';

import { applicationFinding, finding, sketchFindings } from './support.js';

describe('findings list model', () => {

  describe('normalizeFilter', () => {

    it('shows everything by default', () => {
      expect(normalizeFilter()).toEqual({ severities: [], source: null });
      expect(normalizeFilter(null)).toEqual({ severities: [], source: null });
    });

    it('orders severities, drops duplicates and unknown values', () => {
      expect(normalizeFilter({ severities: [ 'info', 'warn', 'error', 'info', 'constructor' ] }).severities)
        .toEqual([ 'error', 'info' ]);
    });

    it('treats all three severities as no severity filter', () => {
      expect(normalizeFilter({ severities: [ 'info', 'warning', 'error' ] }).severities).toEqual([]);
    });

    it('keeps the fields that a change leaves out', () => {
      const base = { severities: [ 'error' ], source: 'bpmnlint' };

      expect(normalizeFilter({ source: 'import' }, base)).toEqual({ severities: [ 'error' ], source: 'import' });
      expect(normalizeFilter({ severities: [ 'info' ] }, base)).toEqual({ severities: [ 'info' ], source: 'bpmnlint' });
      expect(normalizeFilter({ source: null }, base).source).toBeNull();
      expect(normalizeFilter({ source: '' }, base).source).toBeNull();
    });
  });

  // Issue #76. By default the list is the only display that shows an
  // application finding with its action.
  describe('sortFindings', () => {

    const keysOf = (findings) => sortFindings(findings).map(({ key }) => key);

    const application = (key, overrides) => applicationFinding(key, undefined, overrides);

    // One finding per severity and scope, from the source `synthetic`.
    const others = () => [ 'info', 'warning', 'error' ].flatMap((severity) => [
      finding(`${severity}:element`, { severity }),
      finding(`${severity}:entry`, { severity, scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' } }),
      finding(`${severity}:diagram`, { severity, scope: { type: 'diagram' } })
    ]);

    const ORDER = [ 'error', 'warning', 'info' ].flatMap((severity) => (
      [ 'element', 'entry', 'diagram' ].map((scope) => `${severity}:${scope}`)
    ));

    // The service orders the sources by name.
    describe.each([
      [ 'sorts before every other one', 'a-source' ],
      [ 'sorts after every other one', 'z-source' ]
    ])('a source whose name %s', (name, source) => {

      it.each([ 'error', 'warning', 'info' ])('puts an application %s before the others of its severity', (severity) => {
        const store = createDiagnosticsStore();

        store.set('synthetic', others());
        store.set(source, [ application('application', { severity, source }) ]);

        const expected = [ ...ORDER ];

        expected.splice(ORDER.indexOf(`${severity}:element`), 0, 'application');

        expect(keysOf(store.getAll())).toEqual(expected);
      });
    });

    it('keeps the order of several application findings and of all others', () => {
      expect(keysOf([
        finding('c', { severity: 'warning' }),
        application('z'),
        application('error', { severity: 'error' }),
        finding('a', { severity: 'warning', scope: { type: 'diagram' } }),
        application('y'),
        finding('b', { severity: 'warning' }),
        application('x')
      ])).toEqual([ 'error', 'z', 'y', 'x', 'c', 'a', 'b' ]);
    });

    it('takes a finding without a scope as one of the others', () => {
      expect(keysOf([
        { key: 'none', severity: 'warning' },
        { key: 'null', severity: 'warning', scope: null },
        application('server'),
        { key: 'error', severity: 'error' }
      ])).toEqual([ 'error', 'server', 'none', 'null' ]);
    });
  });

  describe('applyFilter', () => {

    const keys = (filter) => applyFilter(sketchFindings(), normalizeFilter(filter)).visible.map(({ key }) => key);

    it('sorts by severity, then the application findings, then the order of the input', () => {
      expect(keys()).toEqual([ 'error:lint', 'warning:import', 'warning:code', 'info:server', 'info:histology' ]);
    });

    it('filters by severity', () => {
      expect(keys({ severities: [ 'warning' ] })).toEqual([ 'warning:import', 'warning:code' ]);
      expect(keys({ severities: [ 'error', 'info' ] })).toEqual([ 'error:lint', 'info:server', 'info:histology' ]);
    });

    it('puts the application findings first with a filter by source too', () => {
      const visible = (filter) => applyFilter([
        finding('element', { severity: 'warning' }),
        applicationFinding('other', undefined, { source: 'other' }),
        applicationFinding('server'),
        finding('error')
      ], normalizeFilter(filter)).visible.map(({ key }) => key);

      expect(visible({ source: 'synthetic' })).toEqual([ 'error', 'server', 'element' ]);
      expect(visible({ source: 'synthetic', severities: [ 'warning' ] })).toEqual([ 'server', 'element' ]);
    });

    it('filters by source', () => {
      expect(keys({ source: 'terminology-check' })).toEqual([ 'warning:code', 'info:histology' ]);
    });

    it('combines both filters with AND', () => {
      expect(keys({ severities: [ 'warning' ], source: 'terminology-check' })).toEqual([ 'warning:code' ]);
      expect(keys({ severities: [ 'error' ], source: 'terminology-check' })).toEqual([]);
    });

    it('counts the severities of the selected source', () => {
      expect(applyFilter(sketchFindings(), normalizeFilter()).counts).toEqual({ error: 1, warning: 2, info: 2 });

      // The severity filter does not change the counts. They label its buttons.
      expect(
        applyFilter(sketchFindings(), normalizeFilter({ severities: [ 'error' ], source: 'terminology-check' })).counts
      ).toEqual({ error: 0, warning: 1, info: 1 });
    });

    it('lists the sources by name and reports the total', () => {
      const result = applyFilter(sketchFindings(), normalizeFilter({ severities: [ 'error' ] }));

      expect(result.sources).toEqual([ 'bpmnlint', 'import', 'terminology-check', 'terminology-request' ]);
      expect(result.total).toBe(5);
    });

    it('keeps a selected source without findings in the source list', () => {
      const result = applyFilter(sketchFindings(), normalizeFilter({ source: 'gone' }));

      expect(result.sources).toContain('gone');
      expect(result.visible).toEqual([]);
      expect(result.total).toBe(5);
    });

    it('does not change its input', () => {
      const findings = sketchFindings();
      const order = findings.map(({ key }) => key);

      applyFilter(findings, normalizeFilter());
      sortFindings(findings);

      expect(findings.map(({ key }) => key)).toEqual(order);
    });

    it('matchesFilter agrees with applyFilter', () => {
      const filter = normalizeFilter({ severities: [ 'info' ], source: 'terminology-request' });

      expect(sketchFindings().filter((item) => matchesFilter(item, filter)).map(({ key }) => key))
        .toEqual([ 'info:server' ]);
    });
  });

  describe('describeScope', () => {

    const describeElement = (elementId) => ({ Task_1: ' Synthetic task ' })[elementId];

    it('labels the scope diagram', () => {
      expect(describeScope(finding('a', { scope: { type: 'diagram' } }))).toBe('Diagram');
    });

    it('labels the scope application', () => {
      expect(describeScope(finding('a', { scope: { type: 'application' } }))).toBe('Application');
    });

    it('labels an element by its name', () => {
      expect(describeScope(finding('a'), { describeElement })).toBe('Synthetic task');
      expect(describeScope(finding('a', { scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' } }), { describeElement }))
        .toBe('Synthetic task');
    });

    it('falls back to the id of the element', () => {
      expect(describeScope(finding('a'))).toBe('Task_1');
      expect(describeScope(finding('a', { scope: { type: 'element', elementId: 'Unknown' } }), { describeElement }))
        .toBe('Unknown');
      expect(describeScope(finding('a'), { describeElement: () => '  ' })).toBe('Task_1');
    });

    it('translates the scope labels', () => {
      const german = (template) => ({ Diagram: 'Diagramm', Application: 'Anwendung' })[template] || template;

      expect(describeScope(finding('a', { scope: { type: 'diagram' } }), { translate: german })).toBe('Diagramm');
      expect(describeScope(finding('a', { scope: { type: 'application' } }), { translate: german })).toBe('Anwendung');
    });
  });

  describe('texts', () => {

    it('describes the status', () => {
      expect(describeStatus(0, 0)).toBe('No findings');
      expect(describeStatus(1, 1)).toBe('1 finding');
      expect(describeStatus(5, 5)).toBe('5 findings');
      expect(describeStatus(2, 5)).toBe('2 of 5 findings');
      expect(describeStatus(0, 5)).toBe('0 of 5 findings');
      expect(describeStatus(0, 1)).toBe('0 of 1 finding');
    });

    it('counts per severity with singular and plural', () => {
      expect(describeSeverityCount('error', 1)).toBe('1 error');
      expect(describeSeverityCount('warning', 2)).toBe('2 warnings');
      expect(describeSeverityCount('info', 0)).toBe('0 infos');
    });

    it('names the severities', () => {
      expect([ 'error', 'warning', 'info' ].map((severity) => severityName(severity)))
        .toEqual([ 'Error', 'Warning', 'Info' ]);
    });

    it('keeps the count 0 with the translate service of diagram-js', () => {

      // The service skips a replacement that is falsy.
      expect(translate('{count} infos', { count: 0 })).toBe('{count} infos');

      const safe = safeTranslate(translate);

      expect(describeSeverityCount('info', 0, safe)).toBe('0 infos');
      expect(describeStatus(0, 3, safe)).toBe('0 of 3 findings');
    });

    it('survives a translate function that throws or returns no string', () => {
      expect(safeTranslate(() => { throw new Error('synthetic'); })('{count} error', { count: 1 })).toBe('1 error');
      expect(safeTranslate(() => undefined)(TEXTS.TITLE)).toBe('Findings');
      expect(safeTranslate(undefined)).toBe(fallbackTranslate);
    });

    it('passes every template to the translate function', () => {
      const seen = new Set();

      const record = (template, replacements) => {
        seen.add(template);

        return fallbackTranslate(template, replacements);
      };

      describeStatus(0, 0, record);
      describeStatus(1, 1, record);
      describeStatus(2, 2, record);
      describeStatus(0, 1, record);
      describeStatus(1, 2, record);

      expect([ ...seen ].sort()).toEqual([
        TEXTS.COUNT_FILTERED_MANY,
        TEXTS.COUNT_FILTERED_ONE,
        TEXTS.COUNT_MANY,
        TEXTS.COUNT_NONE,
        TEXTS.COUNT_ONE
      ].sort());
    });
  });
});
