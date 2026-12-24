// The dmnlint source at the manager of dmn-js.
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { Linter } from 'dmnlint';

import BpmPlusDiagnosticsModule, { createDiagnosticsStore } from '../../../src/core/index.js';

import {
  DEFAULT_DEBOUNCE,
  DMNLINT_FAILED_KEY,
  DMNLINT_SOURCE,
  bindDmnlint,
  createLinter
} from '../../../src/dmnlint/index.js';

import { DMN_VIEWS, bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';

import {
  BROKEN_MESSAGE,
  DEFINITIONS_MESSAGE,
  UNCHECKED_MESSAGE,
  dmnlintConfig,
  dmnlintFullConfig,
  dmnlintResolver
} from '../../fixtures/dmnlint.js';

const BROKEN_XML = '<definitions';

const modules = Object.fromEntries(DMN_VIEWS.map((view) => [ view, [ BpmPlusDiagnosticsModule ] ]));

const linterOptions = { Linter, config: dmnlintConfig, resolver: dmnlintResolver };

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

// dmn-js announces a changed view after a short delay.
function nextViewsChanged(modeler) {
  return new Promise((resolve) => {
    modeler.once('views.changed', () => {
      resolve();
    });
  });
}

function sharedConfig(store) {
  return Object.fromEntries(DMN_VIEWS.map((view) => [ view, { bpmPlusDiagnostics: { store } } ]));
}

// Loading dmn-js takes seconds on a busy machine. The first test must not pay
// for it inside its own timeout.
beforeAll(async () => {
  await import('dmn-js/lib/Modeler');
}, 60000);

describe('bindDmnlint', () => {

  it('has a default debounce', () => {
    expect(DEFAULT_DEBOUNCE).toBe(300);
  });

  it('lints after the import and writes to a shared store', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    const binding = bindDmnlint(modeler, { ...linterOptions, store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length);

    const findings = store.getBySource(DMNLINT_SOURCE);

    expect(findings).toHaveLength(4);
    expect(findings.every((finding) => finding.source === 'dmnlint')).toBe(true);
    expect(binding.getFindings()).toEqual(findings);

    expect(findings.find((finding) => finding.report.id === 'InputEntry_2')).toMatchObject({
      key: 'bpd-empty-entry:InputEntry_2:Synthetic rule: the input entry is empty',
      severity: 'warning',
      scope: { type: 'element', elementId: 'Decision_Table' }
    });
  });

  it('writes to the service of the active view without a store', async () => {
    const { modeler, get, openView } = await bootstrapDmnModeler({ modules });

    bindDmnlint(modeler, linterOptions);

    await modeler.importXML(simpleDmn);
    await waitFor(() => get('bpmPlusDiagnostics').getBySource(DMNLINT_SOURCE).length);

    // Each view has a store of its own here. The findings follow.
    const changed = nextViewsChanged(modeler);
    const table = await openView('decisionTable');

    await changed;

    expect(table.get('bpmPlusDiagnostics').getBySource(DMNLINT_SOURCE)).toHaveLength(4);
  });

  it('maps a report on the definitions and a failed rule', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      bindDmnlint(modeler, { Linter, config: dmnlintFullConfig, resolver: dmnlintResolver, store });

      await modeler.importXML(simpleDmn);
      await waitFor(() => store.getBySource(DMNLINT_SOURCE).length);
    } finally {
      consoleError.mockRestore();
    }

    const findings = store.getBySource(DMNLINT_SOURCE);

    expect(findings.find((finding) => finding.message === DEFINITIONS_MESSAGE)).toMatchObject({
      severity: 'warning',
      scope: { type: 'element', elementId: 'Definitions_Synthetic' }
    });

    // A failed rule has no element. dmnlint 2 reports the category
    // `rule-error`. Older versions report a plain error.
    const failed = findings.find((finding) => finding.report.rule === 'bpd-broken');

    expect(failed).toMatchObject({ severity: 'error', scope: { type: 'diagram' } });
    expect(`${failed.message} ${failed.detail || ''}`).toContain(BROKEN_MESSAGE);
  });

  it('lints again after a change, debounced', async () => {
    const store = createDiagnosticsStore();

    const { modeler, get } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    const linter = await createLinter(linterOptions);

    const lint = vi.fn((definitions) => linter.lint(definitions));

    bindDmnlint(modeler, { linter: { lint }, store, debounce: 30 });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    expect(lint).toHaveBeenCalledTimes(1);

    const modeling = get('modeling');
    const decision = get('elementRegistry').get('Decision_Table');

    modeling.updateProperties(decision, { name: 'Checked one' });
    modeling.updateProperties(decision, { name: 'Checked two' });

    // Nothing happens before the delay is over.
    expect(lint).toHaveBeenCalledTimes(1);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 3);

    expect(lint).toHaveBeenCalledTimes(2);

    await pause(60);

    expect(lint).toHaveBeenCalledTimes(2);
  });

  it('lints on demand', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    const binding = bindDmnlint(modeler, { ...linterOptions, store });

    // Without a diagram there is nothing to lint.
    await expect(binding.lint()).resolves.toEqual([]);

    await modeler.importXML(simpleDmn);

    const findings = await binding.lint();

    expect(findings).toHaveLength(4);
    expect(findings.map((finding) => finding.message)).toContain(UNCHECKED_MESSAGE);
  });

  it('reports a linter that fails and recovers with the next run', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store), xml: simpleDmn });

    let fail = true;

    const binding = bindDmnlint(modeler, {
      linter: {
        async lint() {
          if (fail) {
            throw new Error('Synthetic linter failure');
          }

          return {};
        }
      },
      store
    });

    await expect(binding.lint()).rejects.toThrow('Synthetic linter failure');

    expect(store.getBySource(DMNLINT_SOURCE)).toMatchObject([
      {
        key: DMNLINT_FAILED_KEY,
        source: 'dmnlint',
        severity: 'error',
        scope: { type: 'diagram' },
        message: 'The diagram could not be linted.',
        detail: 'Synthetic linter failure'
      }
    ]);

    fail = false;

    await binding.lint();

    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
  });

  it('drops the findings when an import fails', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    bindDmnlint(modeler, { ...linterOptions, store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length);

    await expect(modeler.importXML(BROKEN_XML)).rejects.toThrow();

    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
  });

  it('drops the result of a run that a newer run overtook', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    const pending = [];

    const linter = {
      lint: () => new Promise((resolve, reject) => pending.push({ resolve, reject }))
    };

    const binding = bindDmnlint(modeler, { linter, store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => pending.length === 1);

    const second = binding.lint();
    const third = binding.lint();

    await waitFor(() => pending.length === 3);

    pending[2].resolve({ 'rule-new': [ { id: 'Decision_Table', message: 'new', category: 'warn' } ] });

    expect((await third).map((finding) => finding.key)).toEqual([ 'rule-new:Decision_Table:new' ]);

    // An older run ends later. Neither its result nor its failure counts. The
    // caller still learns that the linter failed.
    pending[0].resolve({ 'rule-old': [ { id: 'Decision_Table', message: 'old', category: 'error' } ] });
    pending[1].reject(new Error('Synthetic linter failure'));

    await expect(second).rejects.toThrow('Synthetic linter failure');
    await pause(20);

    expect(store.getBySource(DMNLINT_SOURCE).map((finding) => finding.key)).toEqual([ 'rule-new:Decision_Table:new' ]);
    expect(binding.getFindings()).toEqual(await third);
  });

  it('causes no change when a run yields the same findings', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    const binding = bindDmnlint(modeler, { ...linterOptions, store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    const listener = vi.fn();

    store.subscribe(listener);

    await expect(binding.lint()).resolves.toHaveLength(4);

    expect(listener).not.toHaveBeenCalled();
  });

  it('creates a linter for every run, also after a failed creation', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store), xml: simpleDmn });

    let created = 0;

    class SyntheticLinter {
      constructor() {
        if (++created === 1) {
          throw new Error('Synthetic constructor failure');
        }
      }

      async lint() {
        return {};
      }
    }

    const binding = bindDmnlint(modeler, { ...linterOptions, Linter: SyntheticLinter, store });

    await expect(binding.lint()).rejects.toThrow('Synthetic constructor failure');

    expect(store.getBySource(DMNLINT_SOURCE)).toMatchObject([ { key: DMNLINT_FAILED_KEY } ]);

    await expect(binding.lint()).resolves.toEqual([]);
    await expect(binding.lint()).resolves.toEqual([]);

    expect(created).toBe(3);
    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
  });

  it('gives a rule that keeps a state a fresh start with every run', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store), xml: simpleDmn });

    // Reports a decision that it saw before. A `Linter` keeps its rules.
    const rememberingRule = () => {
      const seen = new Set();

      return {
        check(node, reporter) {
          if (node.$type !== 'dmn:Decision') {
            return;
          }

          if (seen.has(node.id)) {
            reporter.report(node.id, 'Synthetic rule: seen before');
          }

          seen.add(node.id);
        }
      };
    };

    const binding = bindDmnlint(modeler, {
      Linter,
      config: { rules: { 'bpd-remembering': 'error' } },
      resolver: { resolveRule: () => rememberingRule },
      store
    });

    for (let run = 1; run <= 3; run++) {
      await expect(binding.lint(), `run ${run}`).resolves.toEqual([]);
    }
  });

  it('passes the messages through translate', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store), xml: simpleDmn });

    const translate = vi.fn((template) => `[${template}]`);

    const binding = bindDmnlint(modeler, { ...linterOptions, store, translate });

    const findings = await binding.lint();

    expect(findings.map((finding) => finding.message)).toContain(`[${UNCHECKED_MESSAGE}]`);

    // The key stays stable. It holds the text of the rule.
    expect(findings.every((finding) => !finding.key.includes('['))).toBe(true);
  });

  it('reports a failed linter in English if translate returns no text', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store), xml: simpleDmn });

    const binding = bindDmnlint(modeler, {
      linter: {
        async lint() {
          throw new Error('Synthetic linter failure');
        }
      },
      store,
      translate: () => undefined
    });

    await expect(binding.lint()).rejects.toThrow('Synthetic linter failure');

    expect(store.getBySource(DMNLINT_SOURCE)).toMatchObject([
      { key: DMNLINT_FAILED_KEY, message: 'The diagram could not be linted.' }
    ]);
  });

  it('stops after unbind and keeps the findings', async () => {
    const store = createDiagnosticsStore();

    const { modeler, get } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    const binding = bindDmnlint(modeler, { ...linterOptions, store, debounce: 10 });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    binding.unbind();
    binding.unbind();

    get('modeling').updateProperties(get('elementRegistry').get('Decision_Table'), { name: 'Checked' });

    await pause(60);

    expect(store.getBySource(DMNLINT_SOURCE)).toHaveLength(4);

    await modeler.importXML(simpleDmn);
    await pause(30);

    expect(store.getBySource(DMNLINT_SOURCE)).toHaveLength(4);

    // A lint run on demand writes nothing either.
    store.clear(DMNLINT_SOURCE);

    await expect(binding.lint()).resolves.toHaveLength(4);

    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
  });

  it('writes nothing after unbind, also without a model', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    const binding = bindDmnlint(modeler, { ...linterOptions, store });

    binding.unbind();

    // Another producer took the source over.
    const other = { key: 'other', severity: 'info', scope: { type: 'diagram' }, message: 'Synthetic other finding.' };

    store.set(DMNLINT_SOURCE, [ other ]);

    // Nothing was imported. There is no model to lint.
    await expect(binding.lint()).resolves.toEqual([]);

    expect(store.getBySource(DMNLINT_SOURCE)).toMatchObject([ { key: 'other' } ]);
  });

  it('stops when dmn-js is destroyed', async () => {
    const store = createDiagnosticsStore();

    const { modeler, destroy } = await bootstrapDmnModeler({ modules, config: sharedConfig(store) });

    let finish;

    const lint = vi.fn(() => new Promise((resolve) => {
      finish = resolve;
    }));

    bindDmnlint(modeler, { linter: { lint }, store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => lint.mock.calls.length === 1);

    destroy();

    // The run ends after the editors are gone. Its result is dropped.
    finish({ 'bpd-late': [ { id: 'Decision_Table', message: 'Late.', category: 'error' } ] });

    await pause(20);

    expect(store.getAll()).toEqual([]);
  });

  it('rejects invalid arguments', async () => {
    const { modeler } = await bootstrapDmnModeler({ modules });

    expect(() => bindDmnlint(null, linterOptions)).toThrow(/needs a dmn-js instance/);
    expect(() => bindDmnlint({ on() {} }, linterOptions)).toThrow(/needs a dmn-js instance/);
    expect(() => bindDmnlint(modeler, { mode: 'standalone' })).toThrow(/needs "linter" or both "config" and "resolver"/);
    expect(() => bindDmnlint(modeler, { config: dmnlintConfig })).toThrow(/needs "linter" or both "config" and "resolver"/);
    expect(() => bindDmnlint(modeler, { ...linterOptions, mode: 'takeover' }))
      .toThrow(/"options.mode" must be one of: auto, adopt, standalone\./);
    expect(() => bindDmnlint(modeler, { linter: {} })).toThrow(/must be a dmnlint Linter/);
    expect(() => bindDmnlint(modeler, { ...linterOptions, Linter: 'no class' })).toThrow(/Linter class of dmnlint/);
    expect(() => bindDmnlint(modeler, { ...linterOptions, store: {} })).toThrow(/must be a findings store/);
    expect(() => bindDmnlint(modeler, { ...linterOptions, debounce: -1 })).toThrow(/"options.debounce"/);
  });
});
