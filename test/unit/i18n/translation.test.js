// Every user-facing text passes through `translate` (issue #16).
//
// The displays render with a `translate` that marks its output. A text in the
// DOM that carries no mark and is no data of a finding bypassed `translate`.
import { afterEach, describe, expect, it } from 'vitest';

import { createCounter, createMarker, describeSeverityCounts } from '../../../src/canvas/index.js';
import { createFindingsList, describeSeverityCount, describeStatus } from '../../../src/findings-list/index.js';
import { createBanner, createImportToast } from '../../../src/host/index.js';
import { createImportFindings, createImportSummary } from '../../../src/import/index.js';
import { findingFromReport, lintFailedFinding } from '../../../src/bpmnlint/findings.js';
import { describeWithCheckedAt } from '../../../src/properties-panel/checkedAt.js';

import de from '../../../examples/i18n/de.js';
import { createTranslate, createTranslateModule } from '../../../examples/i18n/translate.js';

import { KEYS, PLURAL_PAIRS } from '../../../tools/i18n-catalogue.mjs';

const OPEN = '\u27e6';
const CLOSE = '\u27e7';

// Every text that a finding brings along starts with this word.
const DATA = 'DATA';

const TEXT_ATTRIBUTES = [ 'aria-label', 'aria-description', 'title', 'placeholder', 'alt', 'label' ];

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

function interpolate(template, replacements = {}) {
  return String(template).replace(/{([^}]+)}/g, (match, name) => (
    Object.hasOwn(replacements, name) ? String(replacements[name]) : match
  ));
}

/**
 * A `translate` that marks its output and records its calls.
 *
 * @param {(template: string, replacements?: Object) => string} [inner]
 */
function marking(inner = interpolate) {
  const calls = [];

  const translate = (template, replacements) => {
    calls.push({ template, replacements });

    return `${OPEN}${inner(template, replacements)}${CLOSE}`;
  };

  return { calls, translate, keys: () => calls.map((call) => call.template) };
}

function host() {
  const container = document.createElement('div');

  document.body.appendChild(container);
  cleanups.push(() => container.remove());

  return container;
}

/**
 * The texts below a node that reach the user: text nodes and text attributes.
 */
function textsOf(root) {
  const texts = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

  while (walker.nextNode()) {
    texts.push(walker.currentNode.nodeValue);
  }

  for (const node of [ root, ...root.querySelectorAll('*') ]) {
    for (const attribute of TEXT_ATTRIBUTES) {
      if (node.hasAttribute(attribute)) {
        texts.push(node.getAttribute(attribute));
      }
    }
  }

  return texts.filter((text) => /\p{L}/u.test(text));
}

/**
 * The texts that neither `translate` returned nor a finding brought along.
 */
function untranslated(root) {
  const marked = new RegExp(`${OPEN}[^${CLOSE}]*${CLOSE}`, 'g');

  return textsOf(root).filter((text) => {
    if (text.trim().startsWith(DATA)) {
      return false;
    }

    return /\p{L}/u.test(text.replace(marked, ''));
  });
}

function findings() {
  return [
    {
      key: 'a',
      source: `${DATA}-lint`,
      severity: 'error',
      scope: { type: 'element', elementId: `${DATA}_Task_1` },
      message: `${DATA} message a`,
      detail: `${DATA} detail a`,
      checkedAt: Date.UTC(2026, 0, 15, 10, 42)
    },
    {
      key: 'b',
      source: `${DATA}-import`,
      severity: 'warning',
      scope: { type: 'diagram' },
      message: `${DATA} message b`
    },
    {
      key: 'c',
      source: `${DATA}-host`,
      severity: 'info',
      scope: { type: 'application' },
      message: `${DATA} message c`,
      action: { label: `${DATA} action`, onClick() {} }
    }
  ];
}

function warnings(count) {
  return Array.from({ length: count }, (_, index) => ({ message: `${DATA} warning ${index + 1}` }));
}

/**
 * Render every display of the library with one `translate`.
 *
 * @return {HTMLElement[]} the roots
 */
function renderAll(translate) {
  const marker = createMarker({ document, translate });

  host().appendChild(marker.root);
  marker.update(findings());

  const counter = createCounter({ document, translate });

  host().appendChild(counter.root);
  counter.update({ counts: { error: 1, warning: 2, info: 5 }, pressed: true });

  const emptyCounter = createCounter({ document, translate });

  host().appendChild(emptyCounter.root);

  const list = createFindingsList({
    container: host(),
    findings: findings(),
    translate,
    formatTime: () => `${DATA} time`,
    onActivate() {}
  });

  const filteredList = createFindingsList({
    container: host(),
    findings: findings(),
    filter: { severities: [ 'error' ] },
    translate
  });

  const emptyList = createFindingsList({ container: host(), findings: [], translate });

  const collapsedList = createFindingsList({
    container: host(),
    findings: findings(),
    collapsible: true,
    collapsed: true,
    translate
  });

  const banner = createBanner({ container: host(), translate });

  banner.set(findings().filter((finding) => finding.scope.type === 'application'));

  const toast = createImportToast({ container: host(), translate, maxDetails: 2 });

  toast.show(createImportSummary({ warnings: warnings(4) }, { translate }));
  toast.element.querySelector('.bpd-notice__action').click();

  cleanups.push(
    () => marker.destroy(),
    () => counter.destroy(),
    () => emptyCounter.destroy(),
    () => list.destroy(),
    () => filteredList.destroy(),
    () => emptyList.destroy(),
    () => collapsedList.destroy(),
    () => banner.destroy(),
    () => toast.destroy()
  );

  return [
    marker.root,
    counter.root,
    emptyCounter.root,
    list.element,
    filteredList.element,
    emptyList.element,
    banner.element,
    toast.element,
    collapsedList.element
  ];
}

describe('i18n', () => {

  describe('every text passes through translate', () => {

    it('renders no text of its own in any display', () => {
      const { translate } = marking();

      const roots = renderAll(translate);

      for (const root of roots) {
        expect(textsOf(root).length, root.className).toBeGreaterThan(0);
        expect(untranslated(root), root.className).toEqual([]);
      }
    });

    it('detects a text that bypasses translate', () => {
      const { translate } = marking();

      const [ marker ] = renderAll(translate);

      marker.querySelector('button').setAttribute('aria-label', '2 errors');
      marker.querySelector('.bpd-marker__source').textContent = 'Source: lint';

      expect(untranslated(marker)).toEqual([ 'Source: lint', '2 errors' ]);
    });

    it('only uses templates of the catalogue', () => {
      const { translate, keys } = marking();

      renderAll(translate);

      const used = new Set(keys().filter((key) => !key.startsWith(DATA)));

      expect(used.size).toBeGreaterThan(20);

      for (const key of used) {
        expect(KEYS, key).toContain(key);
      }
    });

    it('translates the messages and the details of import findings', () => {
      const { translate } = marking();

      const element = { id: `${DATA}_Nested`, $parent: { id: `${DATA}_Task_1` } };

      const created = createImportFindings({
        error: new Error(`${DATA} failure`),
        warnings: [ { message: `${DATA} warning`, element }, { message: '' } ]
      }, { translate, isKnownElement: (id) => id === `${DATA}_Task_1` });

      const ok = createImportFindings({
        warnings: [ { message: `${DATA} warning`, element } ]
      }, { translate, isKnownElement: (id) => id === `${DATA}_Task_1` });

      const lines = [ ...created, ...ok ].flatMap((finding) => [
        finding.message,
        ...(finding.detail ? finding.detail.split('\n') : [])
      ]);

      expect(lines.length).toBeGreaterThan(4);
      expect(lines).toContain(`${OPEN}element: ${DATA}_Nested${CLOSE}`);

      for (const line of lines) {
        expect(line.startsWith(OPEN) && line.endsWith(CLOSE), line).toBe(true);
      }
    });

    it('translates the summaries of an import', () => {
      const { translate } = marking();

      for (const result of [ {}, { warnings: warnings(1) }, { warnings: warnings(3) }, { error: new Error('') } ]) {
        const summary = createImportSummary(result, { translate });

        expect(summary.message.startsWith(OPEN) && summary.message.endsWith(CLOSE), summary.message).toBe(true);
      }
    });

    it('translates the messages of the bpmnlint source', () => {
      const { translate, keys } = marking();

      const messages = [
        findingFromReport({ id: 'Task_1', rule: 'synthetic', category: 'rule-error', message: `${DATA} boom` }, { translate }),
        findingFromReport({ id: 'Task_1', rule: 'synthetic', category: 'error', message: '' }, { translate }),
        findingFromReport({ id: 'Task_1', rule: 'synthetic', category: 'warn', message: `${DATA} reported` }, { translate }),
        lintFailedFinding(new Error('boom'), { translate })
      ].map((finding) => finding.message);

      for (const message of messages) {
        expect(message.startsWith(OPEN) && message.endsWith(CLOSE), message).toBe(true);
      }

      for (const key of keys().filter((used) => used && !used.startsWith(DATA))) {
        expect(KEYS, key).toContain(key);
      }
    });

    it('translates the check time in the properties panel', () => {
      const { translate, keys } = marking();

      const message = describeWithCheckedAt(findings()[0], { translate, formatCheckedAt: () => `${DATA} time` });

      expect(message).toBe(`${OPEN}${DATA} message a (checked at ${DATA} time)${CLOSE}`);
      expect(KEYS).toContain(keys()[0]);
    });
  });

  describe('German example', () => {

    it('has a text for every template that a display uses', () => {
      const { translate, calls } = marking(createTranslate(de, { locale: 'de' }));

      renderAll(translate);

      for (const { template } of calls.filter((call) => !call.template.startsWith(DATA))) {
        expect(Object.hasOwn(de, template), template).toBe(true);
      }
    });

    it('renders the displays in German', () => {
      const translate = createTranslate(de, { locale: 'de' });

      const [ marker, counter, emptyCounter, list, filteredList, emptyList, banner, toast, collapsedList ] = renderAll(translate);

      expect(collapsedList.querySelector('.bpd-list__toggle').textContent).toBe('Befunde');
      expect(collapsedList.querySelector('[role="status"]').textContent).toBe('3 Befunde');
      expect(collapsedList.querySelector('.bpd-list__counts').textContent).toBe('1 Fehler, 1 Warnung, 1 Hinweis');

      expect(marker.querySelector('button').getAttribute('aria-label')).toBe('1 Fehler, 1 Warnung, 1 Hinweis');
      expect(marker.querySelector('.bpd-visually-hidden').textContent).toBe('Fehler: ');

      expect(counter.textContent).toBe('1 Fehler, 2 Warnungen, 5 Hinweise');
      expect(counter.querySelector('button').title).toBe('Markierungen ein- oder ausblenden');
      expect(emptyCounter.textContent).toBe('Keine Befunde');

      expect(list.querySelector('.bpd-list__title').textContent).toBe('Befunde');
      expect(list.querySelector('.bpd-list__status').textContent).toBe('3 Befunde');
      expect([ ...list.querySelectorAll('thead th') ].map((cell) => cell.textContent))
        .toEqual([ 'Meldung', 'Element', 'Quelle' ]);
      expect(list.querySelector('.bpd-list__time').textContent).toBe(`geprüft um ${DATA} time`);
      expect(filteredList.querySelector('.bpd-list__status').textContent).toBe('1 von 3 Befunden');
      expect(emptyList.querySelector('.bpd-list__empty').textContent).toBe('Es gibt keine Befunde.');

      expect(banner.querySelector('.bpd-notice__severity').textContent).toBe('Hinweis: ');
      expect(banner.querySelector('.bpd-notice__close').getAttribute('aria-label')).toBe('Schließen');

      expect(toast.textContent).toContain('Import mit 4 Warnungen abgeschlossen');
      expect(toast.querySelector('.bpd-notice__action').textContent).toBe('Details anzeigen');
      expect(toast.querySelector('.bpd-notice__list-more').textContent).toBe('und 2 weitere');
    });

    it('leaves a text without a translation in English', () => {
      const translate = createTranslate(de, { locale: 'de' });

      expect(translate('Append {type}', { type: 'Task' })).toBe('Append Task');
    });

    it('provides the translate service as a diagram-js module', () => {
      const module = createTranslateModule(de, { locale: 'de' });

      expect(module.translate[0]).toBe('value');
      expect(module.translate[1]('{count} findings', { count: 0 })).toBe('0 Befunde');
    });
  });

  describe('plural forms', () => {

    it('lists every pair with the placeholder {count} or {total}', () => {
      expect(PLURAL_PAIRS.length).toBeGreaterThanOrEqual(6);

      for (const [ one, other ] of PLURAL_PAIRS) {
        expect(one).not.toBe(other);
        expect(KEYS).toContain(one);
        expect(KEYS).toContain(other);
      }
    });

    it('takes the form for one only for exactly one', () => {
      expect(describeSeverityCounts({ error: 1, warning: 1, info: 1 })).toBe('1 error, 1 warning, 1 info');
      expect(describeSeverityCounts({ error: 2, warning: 3, info: 4 })).toBe('2 errors, 3 warnings, 4 infos');

      expect(describeSeverityCount('error', 0)).toBe('0 errors');
      expect(describeSeverityCount('warning', 1)).toBe('1 warning');
      expect(describeSeverityCount('info', 2)).toBe('2 infos');

      expect(describeStatus(1, 1)).toBe('1 finding');
      expect(describeStatus(2, 2)).toBe('2 findings');
      expect(describeStatus(0, 1)).toBe('0 of 1 finding');
      expect(describeStatus(1, 5)).toBe('1 of 5 findings');

      expect(createImportSummary({ warnings: warnings(1) }).message).toBe('Import finished with 1 warning');
      expect(createImportSummary({ warnings: warnings(2) }).message).toBe('Import finished with 2 warnings');
    });

    it('passes the count with every template that counts', () => {
      const { translate, calls } = marking();

      describeSeverityCounts({ error: 1, warning: 1, info: 1 }, translate);
      describeSeverityCounts({ error: 2, warning: 2, info: 3 }, translate);
      describeSeverityCount('error', 0, translate);
      describeStatus(1, 1, translate);
      describeStatus(3, 3, translate);
      describeStatus(0, 1, translate);
      describeStatus(2, 5, translate);
      createImportSummary({ warnings: warnings(1) }, { translate });
      createImportSummary({ warnings: warnings(2) }, { translate });

      const counting = PLURAL_PAIRS.flat();
      const seen = new Set();

      for (const { template, replacements } of calls.filter((call) => counting.includes(call.template))) {
        seen.add(template);

        expect(Number.isFinite(Number(replacements.count)), template).toBe(true);
      }

      expect([ ...seen ].sort()).toEqual([ ...counting ].sort());
    });

    it('lets a language with more than two forms choose by the count', () => {

      // Synthetic excerpt. Polish has the categories one, few, many and other.
      const translate = createTranslate({
        '{count} error': '{count} błąd',
        '{count} errors': { few: '{count} błędy', many: '{count} błędów', other: '{count} błędu' },
        '{shown} of {total} findings': { few: '{shown} z {total} wyników', many: '{shown} z {total} wyników', other: '{shown} z {total} wyniku' }
      }, { locale: 'pl' });

      expect(describeSeverityCounts({ error: 1 }, translate)).toBe('1 błąd');
      expect(describeSeverityCounts({ error: 2 }, translate)).toBe('2 błędy');
      expect(describeSeverityCounts({ error: 5 }, translate)).toBe('5 błędów');
      expect(describeSeverityCounts({ error: 22 }, translate)).toBe('22 błędy');
      expect(describeSeverityCount('error', 0, translate)).toBe('0 błędów');
      expect(describeStatus(1, 5, translate)).toBe('1 z 5 wyników');
    });

    it('uses the category "other" without a locale', () => {
      const translate = createTranslate({ '{count} errors': { one: 'one', other: '{count} many' } });

      expect(translate('{count} errors', { count: 1 })).toBe('1 many');
    });
  });
});
