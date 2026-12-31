// The tests of the bpmnlint source inside bpmn-js.
//
// The same suite runs in jsdom (`test/unit`) and in a real browser
// (`test/browser`). It asserts no geometry.
import { describe, expect, it } from 'vitest';

import { Linter } from 'bpmnlint';
import LintModule from 'bpmn-js-bpmnlint';

import { CHANGED_EVENT, severityFromLintCategory } from '../../src/core/index.js';

import BpmnlintSourceModule, { LINT_FAILED_KEY, lintKey } from '../../src/bpmnlint/index.js';

import { bootstrapBpmnModeler, simpleBpmn } from './index.js';

import {
  BROKEN_MESSAGE,
  PROCESS_MESSAGE,
  UNCHECKED_MESSAGE,
  collaborationBpmn,
  lintConfig,
  lintResolver
} from '../fixtures/bpmnlint.js';

const SOURCE_SERVICE = 'bpmPlusDiagnosticsBpmnlintSource';

const UNCHECKED_KEY = `bpd-unchecked:Task_1:${UNCHECKED_MESSAGE}`;

// The same process without its diagram. bpmn-js reads it and shows an empty canvas.
const noDiagramBpmn = simpleBpmn.replace(/<bpmndi:BPMNDiagram[^]*<\/bpmndi:BPMNDiagram>/, '');

async function waitFor(check, timeout = 3000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function pause(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function keysOf(findings) {
  return findings.map((finding) => finding.key).sort();
}

/**
 * Bootstrap an empty modeler with the source and the given source options.
 */
async function bootstrapSource({ bpmnlint, modules = [], config = {} } = {}) {
  const result = await bootstrapBpmnModeler({
    modules: [ ...modules, BpmnlintSourceModule ],
    config: { ...config, bpmPlusDiagnostics: { bpmnlint } }
  });

  return {
    ...result,
    diagnostics: result.get('bpmPlusDiagnostics'),
    source: result.get(SOURCE_SERVICE)
  };
}

/**
 * A linter that counts its runs.
 */
function countingLinter() {
  const linter = new Linter({ config: lintConfig, resolver: lintResolver });

  const counting = {
    runs: 0,
    lint(definitions) {
      counting.runs++;

      return linter.lint(definitions);
    }
  };

  return counting;
}

export function describeBpmnlintSource() {

  describe('bpmnlint source, mode standalone (without bpmn-js-bpmnlint)', () => {

    const standalone = { mode: 'standalone', Linter, config: lintConfig, resolver: lintResolver, debounce: 10 };

    it('reports findings after the import', async () => {
      const { modeler, diagnostics, source, get } = await bootstrapSource({ bpmnlint: standalone });

      expect(get('linting', false)).toBeFalsy();
      expect(source.getMode()).toBe('standalone');
      expect(diagnostics.getAll()).toEqual([]);

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      const findings = diagnostics.getBySource('bpmnlint');

      expect(keysOf(findings)).toEqual([
        `bpd-broken::${BROKEN_MESSAGE}`,
        'bpd-hint:EndEvent_1:Synthetic rule: a hint for the end event',
        `bpd-process:Process_Synthetic:${PROCESS_MESSAGE}`,
        UNCHECKED_KEY
      ]);

      const byKey = Object.fromEntries(findings.map((finding) => [ finding.key, finding ]));

      expect(byKey[UNCHECKED_KEY]).toMatchObject({
        source: 'bpmnlint',
        severity: 'error',
        scope: { type: 'element', elementId: 'Task_1' },
        message: UNCHECKED_MESSAGE
      });

      expect(byKey[`bpd-process:Process_Synthetic:${PROCESS_MESSAGE}`]).toMatchObject({
        severity: 'warning',
        scope: { type: 'element', elementId: 'Process_Synthetic' }
      });

      expect(byKey['bpd-hint:EndEvent_1:Synthetic rule: a hint for the end event'].severity).toBe('info');

      expect(diagnostics.getByElement('Task_1')).toHaveLength(1);
      expect(source.getFindings()).toEqual(findings);
    });

    it('names no element for a file without a diagram', async () => {
      const { modeler, diagnostics, source } = await bootstrapSource({ bpmnlint: standalone });

      await expect(modeler.importXML(noDiagramBpmn)).rejects.toThrow(/no diagram to display/);

      expect(diagnostics.getBySource('bpmnlint')).toEqual([]);

      // Also if the host lints on its own. Only the rule that throws is left.
      expect(keysOf(await source.lint())).toEqual([ `bpd-broken::${BROKEN_MESSAGE}` ]);
    });

    it('turns a rule-error into a finding with the severity error', async () => {
      const { modeler, diagnostics } = await bootstrapSource({ bpmnlint: standalone });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      const finding = diagnostics.getBySource('bpmnlint').find((candidate) => candidate.report.category === 'rule-error');

      expect(finding).toMatchObject({
        key: `bpd-broken::${BROKEN_MESSAGE}`,
        severity: 'error',
        scope: { type: 'diagram' },
        message: 'The lint rule "bpd-broken" failed.',
        detail: BROKEN_MESSAGE
      });

      expect(finding.report.rule).toBe('bpd-broken');
    });

    it('keeps path and entry ids of the report', async () => {
      const { modeler, diagnostics } = await bootstrapSource({ bpmnlint: standalone });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      const finding = diagnostics.getBySource('bpmnlint').find((candidate) => candidate.key === UNCHECKED_KEY);

      expect(finding.report).toMatchObject({
        rule: 'bpd-unchecked',
        id: 'Task_1',
        category: 'error',
        message: UNCHECKED_MESSAGE,
        path: [ 'name' ],
        propertiesPanel: { entryIds: [ 'name' ] }
      });
    });

    it('updates the findings after changes', async () => {
      const { modeler, diagnostics, get } = await bootstrapSource({ bpmnlint: standalone });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      const task = get('elementRegistry').get('Task_1');
      const has = (key) => diagnostics.getBySource('bpmnlint').some((finding) => finding.key === key);

      expect(has(UNCHECKED_KEY)).toBe(true);

      get('modeling').updateProperties(task, { name: 'Checked task' });

      // The run is debounced. Nothing changes in the same tick.
      expect(has(UNCHECKED_KEY)).toBe(true);

      await waitFor(() => !has(UNCHECKED_KEY));

      get('modeling').updateProperties(task, { name: 'Synthetic task' });

      await waitFor(() => has(UNCHECKED_KEY));

      get('commandStack').undo();

      await waitFor(() => !has(UNCHECKED_KEY));

      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(3);
    });

    it('lints once for a burst of changes', async () => {
      const linter = countingLinter();

      const { modeler, diagnostics, get } = await bootstrapSource({
        bpmnlint: { mode: 'standalone', linter, debounce: 40 }
      });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      expect(linter.runs).toBe(1);

      const task = get('elementRegistry').get('Task_1');

      for (const name of [ 'A', 'B', 'C', 'Checked task' ]) {
        get('modeling').updateProperties(task, { name });
      }

      await waitFor(() => linter.runs > 1);
      await pause(120);

      expect(linter.runs).toBe(2);
      expect(diagnostics.getBySource('bpmnlint').some((finding) => finding.key === UNCHECKED_KEY)).toBe(false);
    });

    it('fires no change event when a run yields the same findings', async () => {
      const linter = countingLinter();

      const { modeler, diagnostics, get } = await bootstrapSource({
        bpmnlint: { mode: 'standalone', linter, debounce: 0 }
      });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      const events = [];

      get('eventBus').on(CHANGED_EVENT, (event) => events.push(event));

      get('modeling').updateProperties(get('elementRegistry').get('StartEvent_1'), { name: 'Renamed start' });

      await waitFor(() => linter.runs === 2);
      await pause(20);

      expect(events).toEqual([]);
    });

    it('lints on demand and drops the pending run', async () => {
      const linter = countingLinter();

      const { modeler, diagnostics, source, get } = await bootstrapSource({
        bpmnlint: { mode: 'standalone', linter, debounce: 60 }
      });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      get('modeling').updateProperties(get('elementRegistry').get('Task_1'), { name: 'Checked task' });

      const findings = await source.lint();

      expect(findings.some((finding) => finding.key === UNCHECKED_KEY)).toBe(false);
      expect(findings).toEqual(diagnostics.getBySource('bpmnlint'));

      await pause(150);

      expect(linter.runs).toBe(2);
    });

    it('shows a report on a process without a shape at its participant', async () => {
      const { modeler, diagnostics } = await bootstrapSource({ bpmnlint: standalone });

      await modeler.importXML(collaborationBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      const finding = diagnostics.getBySource('bpmnlint').find((candidate) => candidate.report.rule === 'bpd-process');

      expect(finding.key).toBe(`bpd-process:Process_Pool:${PROCESS_MESSAGE}`);
      expect(finding.scope).toEqual({ type: 'element', elementId: 'Participant_1' });
      expect(finding.report.id).toBe('Process_Pool');
    });

    it('replaces the findings with the next import and keeps other sources', async () => {
      const { modeler, diagnostics } = await bootstrapSource({ bpmnlint: standalone });

      diagnostics.set('sample-source', [ {
        key: 'network:tx.example.org',
        severity: 'warning',
        scope: { type: 'application' },
        message: 'The sample server is not reachable.'
      } ]);

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      await modeler.importXML(collaborationBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').some((finding) => finding.report.id === 'Task_Pool'));

      expect(diagnostics.getBySource('bpmnlint').some((finding) => finding.key === UNCHECKED_KEY)).toBe(false);
      expect(diagnostics.getBySource('sample-source')).toHaveLength(1);
    });

    it('keeps the findings of the shown diagram when a file cannot be parsed', async () => {
      const { modeler, diagnostics, get } = await bootstrapSource({ bpmnlint: standalone });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      const before = keysOf(diagnostics.getBySource('bpmnlint'));

      // bpmn-js parses before it clears the canvas. The diagram stays.
      await expect(modeler.importXML('<bpmn:definitions')).rejects.toThrow();

      expect(get('elementRegistry').get('Task_1')).toBeTruthy();
      expect(keysOf(diagnostics.getBySource('bpmnlint'))).toEqual(before);
      expect(before).toContain(UNCHECKED_KEY);

      // A file without a diagram clears the canvas. Its findings go.
      await expect(modeler.importXML(noDiagramBpmn)).rejects.toThrow(/no diagram to display/);

      expect(get('elementRegistry').get('Task_1')).toBeFalsy();
      expect(diagnostics.getBySource('bpmnlint')).toEqual([]);
    });

    it('keeps the findings when a file cannot be parsed after open()', async () => {
      const { modeler, diagnostics, get, source } = await bootstrapSource({ bpmnlint: standalone });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      // open() clears the canvas and renders again. It fires no `import.done`.
      await modeler.open();
      await source.lint();

      const before = keysOf(diagnostics.getBySource('bpmnlint'));

      expect(before).toContain(UNCHECKED_KEY);

      await expect(modeler.importXML('<bpmn:definitions')).rejects.toThrow();

      expect(get('elementRegistry').get('Task_1')).toBeTruthy();
      expect(keysOf(diagnostics.getBySource('bpmnlint'))).toEqual(before);
    });

    it('reports a linter that fails as a finding', async () => {
      const { modeler, diagnostics, source } = await bootstrapSource({
        bpmnlint: {
          mode: 'standalone',
          Linter,
          config: { rules: { 'bpd-unknown': 'error' } },
          resolver: lintResolver
        }
      });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(1);
      expect(diagnostics.getBySource('bpmnlint')[0]).toMatchObject({
        key: LINT_FAILED_KEY,
        severity: 'error',
        scope: { type: 'diagram' },
        message: 'The diagram could not be linted.'
      });

      expect(diagnostics.getBySource('bpmnlint')[0].detail).toContain('bpd-unknown');

      await expect(source.lint()).rejects.toThrow(/bpd-unknown/);
    });

    it('drops the result of a run that a newer run overtook', async () => {
      const pending = [];

      const linter = {
        lint() {
          return new Promise((resolve) => pending.push(resolve));
        }
      };

      const { modeler, diagnostics, source } = await bootstrapSource({ bpmnlint: { mode: 'standalone', linter } });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => pending.length === 1);

      const second = source.lint();

      await waitFor(() => pending.length === 2);

      pending[1]({ 'rule-new': [ { id: 'Task_1', message: 'new', category: 'warn' } ] });

      await second;

      pending[0]({ 'rule-old': [ { id: 'Task_1', message: 'old', category: 'error' } ] });

      await pause(20);

      expect(keysOf(diagnostics.getBySource('bpmnlint'))).toEqual([ 'rule-new:Task_1:new' ]);
    });

    it('stops reporting after destroy', async () => {
      const pending = [];

      const linter = {
        lint() {
          return new Promise((resolve) => pending.push(resolve));
        }
      };

      const { modeler, diagnostics, destroy } = await bootstrapSource({ bpmnlint: { mode: 'standalone', linter } });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => pending.length === 1);

      destroy();

      pending[0]({ 'rule-old': [ { id: 'Task_1', message: 'old', category: 'error' } ] });

      await pause(20);

      expect(diagnostics.getAll()).toEqual([]);
    });
  });

  describe('bpmnlint source, mode auto', () => {

    it('stays idle without bpmn-js-bpmnlint and without a linter', async () => {
      const { modeler, diagnostics, source } = await bootstrapSource();

      await modeler.importXML(simpleBpmn);
      await pause(30);

      expect(source.getMode()).toBeNull();
      expect(diagnostics.getAll()).toEqual([]);
      await expect(source.lint()).resolves.toEqual([]);
    });

    it('runs the linter of the host without bpmn-js-bpmnlint', async () => {
      const { modeler, diagnostics, source } = await bootstrapSource({
        bpmnlint: { Linter, config: lintConfig, resolver: lintResolver }
      });

      expect(source.getMode()).toBe('standalone');

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(4);
    });

    it('adopts bpmn-js-bpmnlint and never runs the linter of the host', async () => {
      const linter = countingLinter();

      const { modeler, diagnostics, source, get } = await bootstrapSource({
        modules: [ LintModule ],
        bpmnlint: { linter },
        config: { linting: { bpmnlint: { config: lintConfig, resolver: lintResolver } } }
      });

      expect(source.getMode()).toBe('adopt');

      const completed = [];

      get('eventBus').on('linting.completed', (event) => completed.push(event));

      await modeler.importXML(simpleBpmn);
      await waitFor(() => completed.length);

      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(4);
      expect(linter.runs).toBe(0);
    });
  });

  describe('bpmnlint source, mode adopt (with bpmn-js-bpmnlint)', () => {

    async function bootstrapAdopt(options = {}) {
      const result = await bootstrapSource({
        modules: [ LintModule ],
        bpmnlint: { mode: 'adopt' },
        config: { linting: { active: options.active || false, bpmnlint: { config: lintConfig, resolver: lintResolver } } }
      });

      const completed = [];

      // The source registered first. It has converted the issues by now.
      result.get('eventBus').on('linting.completed', (event) => completed.push(event.issues));

      return { ...result, completed };
    }

    it('reports findings that equal the results of linting.completed', async () => {
      const { modeler, diagnostics, completed, source } = await bootstrapAdopt();

      expect(source.getMode()).toBe('adopt');

      await modeler.importXML(simpleBpmn);
      await waitFor(() => completed.length);

      const issues = completed.at(-1);
      const findings = diagnostics.getBySource('bpmnlint');

      const expected = Object.entries(issues).flatMap(([ shownAt, reports ]) => reports.map((report) => {
        const reported = report.isChildIssue ? report.actualElementId : report.id;

        return {
          key: lintKey(report.rule, reported, report.message),
          source: 'bpmnlint',
          severity: severityFromLintCategory(report.category),
          scope: reported ? { type: 'element', elementId: shownAt } : { type: 'diagram' },
          rule: report.rule,
          category: report.category,
          path: report.path,
          propertiesPanel: report.propertiesPanel
        };
      }));

      expect(expected).toHaveLength(4);

      expect(findings.map((finding) => ({
        key: finding.key,
        source: finding.source,
        severity: finding.severity,
        scope: finding.scope,
        rule: finding.report.rule,
        category: finding.report.category,
        path: finding.report.path,
        propertiesPanel: finding.report.propertiesPanel
      }))).toEqual(expected);

      // Every message of a rule arrives unchanged.
      for (const report of Object.values(issues).flat().filter((candidate) => candidate.category !== 'rule-error')) {
        expect(findings.some((finding) => finding.message === report.message)).toBe(true);
      }

      expect(keysOf(findings)).toEqual([
        `bpd-broken::${BROKEN_MESSAGE}`,
        'bpd-hint:EndEvent_1:Synthetic rule: a hint for the end event',
        `bpd-process:Process_Synthetic:${PROCESS_MESSAGE}`,
        UNCHECKED_KEY
      ]);
    });

    it('reports nothing for a file without a diagram', async () => {
      const { modeler, diagnostics, completed } = await bootstrapAdopt();

      await expect(modeler.importXML(noDiagramBpmn)).rejects.toThrow(/no diagram to display/);
      await waitFor(() => completed.length);

      // The plugin files every report under the root that diagram-js makes up.
      expect(Object.keys(completed.at(-1))).toEqual([ expect.stringMatching(/^__implicitroot/) ]);
      expect(diagnostics.getBySource('bpmnlint')).toEqual([]);

      await modeler.importXML(simpleBpmn);
      await waitFor(() => completed.length > 1);

      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(4);
    });

    it('turns a rule-error into a finding with the severity error', async () => {
      const { modeler, diagnostics, completed } = await bootstrapAdopt();

      await modeler.importXML(simpleBpmn);
      await waitFor(() => completed.length);

      const finding = diagnostics.getBySource('bpmnlint').find((candidate) => candidate.report.category === 'rule-error');

      expect(finding).toMatchObject({
        key: `bpd-broken::${BROKEN_MESSAGE}`,
        severity: 'error',
        scope: { type: 'diagram' },
        detail: BROKEN_MESSAGE
      });
    });

    it('yields the same findings as the mode standalone', async () => {
      const adopted = await bootstrapAdopt();

      await adopted.modeler.importXML(collaborationBpmn);
      await waitFor(() => adopted.completed.length);

      const standalone = await bootstrapSource({
        bpmnlint: { mode: 'standalone', Linter, config: lintConfig, resolver: lintResolver }
      });

      await standalone.modeler.importXML(collaborationBpmn);
      await waitFor(() => standalone.diagnostics.getBySource('bpmnlint').length);

      const byKey = (a, b) => (a.key < b.key ? -1 : 1);

      const adoptedFindings = adopted.diagnostics.getBySource('bpmnlint').sort(byKey);

      expect(adoptedFindings).toHaveLength(3);
      expect(adoptedFindings).toEqual(standalone.diagnostics.getBySource('bpmnlint').sort(byKey));

      expect(adoptedFindings.find((finding) => finding.report.rule === 'bpd-process')).toMatchObject({
        key: `bpd-process:Process_Pool:${PROCESS_MESSAGE}`,
        scope: { type: 'element', elementId: 'Participant_1' }
      });
    });

    it('follows changes of the diagram', async () => {
      const { modeler, diagnostics, completed, get } = await bootstrapAdopt();

      await modeler.importXML(simpleBpmn);
      await waitFor(() => completed.length);

      const has = (key) => diagnostics.getBySource('bpmnlint').some((finding) => finding.key === key);

      expect(has(UNCHECKED_KEY)).toBe(true);

      get('modeling').updateProperties(get('elementRegistry').get('Task_1'), { name: 'Checked task' });

      await waitFor(() => !has(UNCHECKED_KEY));

      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(3);
    });

    it('adopts the results while the overlays of bpmn-js-bpmnlint are on', async () => {
      const { modeler, diagnostics, completed, get } = await bootstrapAdopt({ active: true });

      await modeler.importXML(simpleBpmn);
      await waitFor(() => completed.length);

      expect(get('linting').isActive()).toBe(true);
      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(4);
    });

    it('drops the findings when the diagram is cleared', async () => {
      const { modeler, diagnostics, completed } = await bootstrapAdopt();

      await modeler.importXML(simpleBpmn);
      await waitFor(() => completed.length);

      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(4);

      modeler.clear();

      expect(diagnostics.getBySource('bpmnlint')).toEqual([]);
    });

    it('drops a lint run that ends after the diagram was cleared', async () => {
      const { modeler, diagnostics, completed, get } = await bootstrapAdopt();

      await modeler.importXML(simpleBpmn);
      await waitFor(() => completed.length);

      const before = completed.length;

      // The change starts a lint run of the plugin. It ends after the clear.
      get('modeling').updateProperties(get('elementRegistry').get('Task_1'), { name: 'Checked task' });

      modeler.clear();

      await waitFor(() => completed.length > before);

      expect(diagnostics.getBySource('bpmnlint')).toEqual([]);

      await modeler.importXML(simpleBpmn);
      await waitFor(() => diagnostics.getBySource('bpmnlint').length);

      expect(diagnostics.getBySource('bpmnlint')).toHaveLength(4);
    });
  });
}
