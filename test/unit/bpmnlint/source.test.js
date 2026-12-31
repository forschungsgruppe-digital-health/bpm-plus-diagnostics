// The bpmnlint source inside bpmn-js, in jsdom. The same suite runs in a real
// browser, see test/browser/bpmnlint-source.test.js.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Linter } from 'bpmnlint';
import noDuplicateSequenceFlows from 'bpmnlint/rules/no-duplicate-sequence-flows';

import { createDiagnosticsStore } from '../../../src/core/index.js';

import BpmnlintSourceModule, { BpmnlintSource, createLinter } from '../../../src/bpmnlint/index.js';

import { describeBpmnlintSource } from '../../helpers/bpmnlint-suite.js';
import { bootstrapBpmnModeler, simpleBpmn } from '../../helpers/index.js';

import { lintConfig, lintResolver } from '../../fixtures/bpmnlint.js';

describeBpmnlintSource();

function createSource({ bpmnlint, services = {} } = {}) {
  const listeners = {};

  const eventBus = {
    on(events, callback) {
      for (const event of [].concat(events)) {
        (listeners[event] = listeners[event] || []).push(callback);
      }
    },
    fire(event, payload) {
      for (const callback of listeners[event] || []) {
        callback(payload);
      }
    }
  };

  const injector = {
    get(name, strict) {
      if (name in services) {
        return services[name];
      }

      if (strict === false) {
        return null;
      }

      throw new Error(`No provider for "${name}"!`);
    }
  };

  const diagnostics = createDiagnosticsStore();

  const source = new BpmnlintSource(injector, eventBus, diagnostics, { bpmPlusDiagnostics: { bpmnlint } });

  return { source, eventBus, diagnostics, listeners };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('bpmnlint source, configuration', () => {

  it('rejects an unknown mode', () => {
    expect(() => createSource({ bpmnlint: { mode: 'sample' } })).toThrow(/must be one of: auto, adopt, standalone/);
  });

  it('rejects the mode adopt without the service linting', () => {
    expect(() => createSource({ bpmnlint: { mode: 'adopt' } })).toThrow(/needs the service "linting"/);
  });

  it('rejects the mode standalone without a linter', () => {
    expect(() => createSource({ bpmnlint: { mode: 'standalone' } })).toThrow(/needs "linter" or both "config" and "resolver"/);
    expect(() => createSource({ bpmnlint: { mode: 'standalone', config: lintConfig } })).toThrow(TypeError);
  });

  it('rejects a linter without a lint method', () => {
    expect(() => createSource({ bpmnlint: { mode: 'standalone', linter: {} } })).toThrow(/needs a lint\(\) method/);
    expect(() => createSource({ bpmnlint: { linter: {} } })).toThrow(/needs a lint\(\) method/);
  });

  it('rejects half a linter in the mode auto', () => {
    const half = /needs "linter" or both "config" and "resolver"/;

    expect(() => createSource({ bpmnlint: { config: lintConfig } })).toThrow(TypeError);
    expect(() => createSource({ bpmnlint: { config: lintConfig } })).toThrow(half);
    expect(() => createSource({ bpmnlint: { resolver: lintResolver } })).toThrow(half);
    expect(() => createSource({ bpmnlint: { Linter } })).toThrow(half);
    expect(() => createSource({ bpmnlint: { Linter, config: lintConfig } })).toThrow(half);
  });

  it('ignores half a linter in the mode auto with bpmn-js-bpmnlint', () => {
    const linting = { lint: async () => ({}) };

    expect(createSource({ services: { linting }, bpmnlint: { config: lintConfig } }).source.getMode()).toBe('adopt');
  });

  it('rejects a negative debounce', () => {
    expect(() => createSource({ bpmnlint: { debounce: -1 } })).toThrow(/debounce/);
    expect(() => createSource({ bpmnlint: { debounce: 'soon' } })).toThrow(/debounce/);
  });

  it('is idle without options and registers no listener', () => {
    const { source, listeners } = createSource();

    expect(source.getMode()).toBeNull();
    expect(listeners).toEqual({});
  });

  it('does not adopt a linting service that is not bpmn-js-bpmnlint in the mode auto', () => {

    // `@camunda/linting` has this shape. It fires no `linting.completed`.
    const linting = { setErrors() {}, activate() {}, deactivate() {}, isActive: () => true };

    expect(createSource({ services: { linting } }).source.getMode()).toBeNull();

    const linter = { lint: async () => ({}) };

    expect(createSource({ services: { linting }, bpmnlint: { linter } }).source.getMode()).toBe('standalone');
  });

  it('adopts any linting service on request', () => {
    const { source, eventBus, diagnostics } = createSource({
      services: { linting: {} },
      bpmnlint: { mode: 'adopt' }
    });

    expect(source.getMode()).toBe('adopt');

    eventBus.fire('linting.completed', {
      issues: { Task_1: [ { id: 'Task_1', rule: 'rule-a', message: 'A1', category: 'warn' } ] }
    });

    expect(diagnostics.getBySource('bpmnlint').map((finding) => finding.key)).toEqual([ 'rule-a:Task_1:A1' ]);

    eventBus.fire('linting.completed', { issues: {} });

    expect(diagnostics.getBySource('bpmnlint')).toEqual([]);
  });

  // docs/bpmnlint-source.md: a report without a shape and without a participant.
  it('shows a report on an element without a shape at the root element of the canvas', async () => {
    const linter = { lint: async () => ({ 'rule-a': [ { id: 'Error_1', message: 'A1', category: 'warn' } ] }) };

    const { source, diagnostics } = createSource({
      services: {
        bpmnjs: { getDefinitions: () => ({}) },
        elementRegistry: { get: () => undefined, filter: () => [] },
        canvas: { getRootElement: () => ({ id: 'Process_1' }) }
      },
      bpmnlint: { mode: 'standalone', linter }
    });

    await source.lint();

    const [ finding ] = diagnostics.getBySource('bpmnlint');

    expect(finding.scope).toEqual({ type: 'element', elementId: 'Process_1' });

    // The report keeps the element that the rule named.
    expect(finding.report.id).toBe('Error_1');
  });

  it('drops a result of bpmn-js-bpmnlint that arrives after the diagram was cleared', () => {
    const { eventBus, diagnostics } = createSource({
      services: { linting: {} },
      bpmnlint: { mode: 'adopt' }
    });

    const completed = {
      issues: { Task_1: [ { id: 'Task_1', rule: 'rule-a', message: 'A1', category: 'warn' } ] }
    };

    eventBus.fire('linting.completed', completed);

    expect(diagnostics.getBySource('bpmnlint')).toHaveLength(1);

    eventBus.fire('diagram.clear');

    // The plugin started this run before the diagram was cleared.
    eventBus.fire('linting.completed', completed);

    expect(diagnostics.getBySource('bpmnlint')).toEqual([]);

    eventBus.fire('import.done', { error: null, warnings: [] });
    eventBus.fire('linting.completed', completed);

    expect(diagnostics.getBySource('bpmnlint')).toHaveLength(1);
  });

  it('clears the findings in the mode standalone when the diagram is cleared', async () => {
    const linter = { lint: async () => ({ 'rule-a': [ { id: 'Task_1', message: 'A1', category: 'warn' } ] }) };

    const { source, eventBus, diagnostics } = createSource({
      services: { bpmnjs: { getDefinitions: () => ({}) } },
      bpmnlint: { mode: 'standalone', linter }
    });

    await source.lint();

    expect(diagnostics.getBySource('bpmnlint')).toHaveLength(1);

    eventBus.fire('diagram.clear');

    expect(diagnostics.getBySource('bpmnlint')).toEqual([]);
  });

  it('passes every message through the translate service', async () => {
    const translate = (text) => `<${text}>`;
    const report = { id: 'Task_1', message: 'A1', category: 'warn' };
    const services = { translate, linting: {}, bpmnjs: { getDefinitions: () => ({}) } };
    const run = (bpmnlint) => createSource({ services, bpmnlint });
    const messages = ({ diagnostics }) => diagnostics.getBySource('bpmnlint').map(({ message }) => message);

    const linted = run({ mode: 'standalone', linter: { lint: async () => ({ 'rule-a': [ report ] }) } });

    await linted.source.lint();

    expect(messages(linted)).toEqual([ '<A1>' ]);

    const failed = run({ mode: 'standalone', linter: { lint: async () => { throw new Error('synthetic'); } } });

    await expect(failed.source.lint()).rejects.toThrow('synthetic');

    expect(messages(failed)).toEqual([ '<The diagram could not be linted.>' ]);

    const adopted = run({ mode: 'adopt' });

    adopted.eventBus.fire('linting.completed', { issues: { Task_1: [ { ...report, rule: 'rule-a' } ] } });

    expect(messages(adopted)).toEqual([ '<A1>' ]);
  });

  it('clears the findings in the mode standalone when the import fails without a shown diagram', async () => {
    const linter = { lint: async () => ({ 'rule-a': [ { id: 'Task_1', message: 'A1', category: 'warn' } ] }) };

    const { source, eventBus, diagnostics } = createSource({
      services: { bpmnjs: { getDefinitions: () => ({}) } },
      bpmnlint: { mode: 'standalone', linter }
    });

    await source.lint();

    expect(diagnostics.getBySource('bpmnlint')).toHaveLength(1);

    eventBus.fire('import.done', { error: new Error('synthetic import error'), warnings: [] });

    expect(diagnostics.getBySource('bpmnlint')).toEqual([]);
  });

  it('drops the running and the scheduled run when the diagram is destroyed', async () => {
    vi.useFakeTimers();

    const pending = [];
    const linter = { lint: vi.fn(() => new Promise((resolve) => pending.push(resolve))) };

    // The findings go to a bare store. No core service stops a late write.
    const { source, eventBus, diagnostics } = createSource({
      services: { bpmnjs: { getDefinitions: () => ({}) } },
      bpmnlint: { mode: 'standalone', linter, debounce: 50 }
    });

    const running = source.lint();

    await vi.advanceTimersByTimeAsync(0);

    eventBus.fire('commandStack.changed');
    eventBus.fire('diagram.destroy');

    pending[0]({ 'rule-a': [ { id: 'Task_1', message: 'A1', category: 'warn' } ] });

    await expect(running).resolves.toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);

    expect(linter.lint).toHaveBeenCalledTimes(1);
    expect(diagnostics.getAll()).toEqual([]);
  });

  it('reports nothing while no diagram is loaded', async () => {
    const linter = { lint: async () => ({ 'rule-a': [ { id: 'Task_1', message: 'A1', category: 'warn' } ] }) };

    const { source } = createSource({
      services: { bpmnjs: { getDefinitions: () => undefined } },
      bpmnlint: { mode: 'standalone', linter }
    });

    await expect(source.lint()).resolves.toEqual([]);
  });
});

describe('bpmnlint source, a rule that keeps a state', () => {

  // The real rule remembers every sequence flow that it saw. A `Linter` keeps
  // its rules. With one linter for all runs the second run reports each flow as
  // a duplicate of itself.
  it('reports no sequence flow of a valid diagram, however often it lints', async () => {
    const { modeler, get } = await bootstrapBpmnModeler({
      modules: [ BpmnlintSourceModule ],
      config: {
        bpmPlusDiagnostics: {
          bpmnlint: {
            mode: 'standalone',
            Linter,
            config: { rules: { 'no-duplicate-sequence-flows': 'error' } },
            resolver: { resolveRule: () => noDuplicateSequenceFlows }
          }
        }
      }
    });

    await modeler.importXML(simpleBpmn);

    const source = get('bpmPlusDiagnosticsBpmnlintSource');

    for (let run = 1; run <= 3; run++) {
      await expect(source.lint(), `run ${run}`).resolves.toEqual([]);
    }
  });
});

describe('createLinter', () => {

  it('returns the linter of the host', async () => {
    const linter = { lint: async () => ({}) };

    await expect(createLinter({ linter })).resolves.toBe(linter);
  });

  it('builds a linter from the Linter class of the host', async () => {
    const linter = await createLinter({ Linter, config: lintConfig, resolver: lintResolver });

    expect(linter).toBeInstanceOf(Linter);
  });

  it('loads the optional peer bpmnlint when the host passes config and resolver only', async () => {
    const linter = await createLinter({ config: lintConfig, resolver: lintResolver });

    const results = await linter.lint({ $type: 'bpmn:Definitions', id: 'Definitions_Synthetic', rootElements: [] });

    // The synthetic rule `bpd-broken` throws for the definitions.
    expect(results['bpd-broken'][0].category).toBe('rule-error');
  });

  it('rejects options that describe no linter', async () => {
    await expect(createLinter({})).rejects.toThrow(TypeError);
    await expect(createLinter({ Linter: 'bpmnlint', config: lintConfig, resolver: lintResolver })).rejects.toThrow(TypeError);
  });
});
