// The dmnlint source next to the editor plugin dmn-js-dmnlint (issue #45).
//
// The plugin is not installed. `test/helpers/dmn-js-dmnlint-double.js` is a
// labelled test double. It rebuilds the services and the events of the
// plugin. test/browser/dmn-lint-plugin.test.js runs the DRD with its overlays
// and, if it is installed, the real plugin.
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { Linter } from 'dmnlint';

import BpmPlusDiagnosticsModule, { createDiagnosticsStore } from '../../../src/core/index.js';

import { createDmnDiagnostics, withDmnDiagnostics } from '../../../src/dmn/index.js';

import {
  DMNLINT_SOURCE,
  DMNLINT_SOURCE_MODES,
  bindDmnlint,
  reportsFromDmnLintingIssues
} from '../../../src/dmnlint/index.js';

import {
  LINTING_COMPLETED_EVENT,
  LINTING_SERVICE,
  LINTING_TOGGLE_EVENT,
  hasLintPlugin
} from '../../../src/dmnlint/adopt.js';

import { DMN_VIEWS, bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';
import { createDrdLintingDouble } from '../../helpers/dmn-js-dmnlint-double.js';

import {
  BROKEN_MESSAGE,
  UNCHECKED_MESSAGE,
  dmnlintConfig,
  dmnlintFullConfig,
  dmnlintResolver
} from '../../fixtures/dmnlint.js';

const DrdLinting = createDrdLintingDouble(Linter);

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

/**
 * dmn-js with a shared store. The DRD runs the double of the plugin.
 *
 * @param {Object} [options]
 * @param {boolean} [options.plugin]   add the plugin to the DRD
 * @param {Object} [options.linting]   the configuration of the plugin. `active` switches it on.
 */
async function bootstrap({ plugin = true, linting = { config: dmnlintConfig, resolver: dmnlintResolver, active: true } } = {}) {
  const store = createDiagnosticsStore();

  const modules = Object.fromEntries(DMN_VIEWS.map((view) => [ view, [ BpmPlusDiagnosticsModule ] ]));

  if (plugin) {
    modules.drd = [ ...modules.drd, DrdLinting ];
  }

  const config = Object.fromEntries(DMN_VIEWS.map((view) => [ view, { bpmPlusDiagnostics: { store } } ]));

  // The plugin reads the state `active` from the linter configuration that
  // exists when it is created. `linting.setConfig` sets it before.
  const setConfig = {
    __init__: [ 'bpdTestLintingConfig' ],
    bpdTestLintingConfig: [ 'type', function(injector) {
      injector.get('linting').setConfig(linting);
    } ]
  };

  setConfig.bpdTestLintingConfig[1].$inject = [ 'injector' ];

  if (plugin && linting) {
    modules.drd = [ setConfig, ...modules.drd ];
  }

  const editor = await bootstrapDmnModeler({ modules, config });

  return { ...editor, store };
}

// Loading dmn-js takes seconds on a busy machine.
beforeAll(async () => {
  await import('dmn-js/lib/Modeler');
}, 60000);

describe('names of dmn-js-dmnlint', () => {

  it('uses the service and the event of the plugin', () => {
    expect(LINTING_SERVICE).toBe('linting');
    expect(LINTING_COMPLETED_EVENT).toBe('linting.completed');
    expect(LINTING_TOGGLE_EVENT).toBe('linting.toggle');
    expect(DMNLINT_SOURCE_MODES).toEqual([ 'auto', 'adopt', 'standalone' ]);
  });

  it('finds the plugin by a service `linting` with a `lint` method', () => {
    const viewer = (linting) => ({ get: (name) => (name === 'linting' ? linting : undefined) });

    expect(hasLintPlugin(viewer({ lint() {} }))).toBe(true);

    // `@camunda/linting` registers a service `linting` without `lint`.
    expect(hasLintPlugin(viewer({ setErrors() {} }))).toBe(false);
    expect(hasLintPlugin(viewer(undefined))).toBe(false);
    expect(hasLintPlugin(null)).toBe(false);
    expect(hasLintPlugin({})).toBe(false);
  });
});

describe('reportsFromDmnLintingIssues', () => {

  it('flattens the issues and keeps the reported element', () => {
    const issues = {
      Decision_1: [
        { id: 'Decision_1', message: 'One.', category: 'error', rule: 'rule-a' },
        { id: 'Decision_1', message: 'Two.', category: 'warn', rule: 'rule-b', path: [ 'name' ] }
      ],
      InputEntry_1: [ { id: 'InputEntry_1', message: 'Three.', category: 'info', rule: 'rule-c' } ]
    };

    const reports = reportsFromDmnLintingIssues(issues);

    expect(reports).toEqual([ ...issues.Decision_1, ...issues.InputEntry_1 ]);

    // Copies. The issues of the plugin are not changed.
    expect(reports[0]).not.toBe(issues.Decision_1[0]);
  });

  it('removes the root element that the plugin gives a failed rule', () => {
    expect(reportsFromDmnLintingIssues({
      Definitions_1: [ { id: 'Definitions_1', message: 'boom', category: 'rule-error', rule: 'rule-a' } ]
    })).toEqual([ { message: 'boom', category: 'rule-error', rule: 'rule-a' } ]);
  });

  it('reads a report without an element, as dmnlint before 2.0.0 files a failed rule', () => {
    expect(reportsFromDmnLintingIssues({
      undefined: [ { message: 'Rule error: boom', category: 'error', rule: 'rule-a' } ]
    })).toEqual([ { message: 'Rule error: boom', category: 'error', rule: 'rule-a' } ]);
  });

  it.each([ undefined, null, {}, { Decision_1: 'no list' }, { Decision_1: [ null, 'text' ] } ])(
    'reads nothing from %j',
    (issues) => {
      expect(reportsFromDmnLintingIssues(issues)).toEqual([]);
    }
  );
});

describe('bindDmnlint, mode auto', () => {

  it('adopts the results of the plugin and never lints itself', async () => {
    const { modeler, store } = await bootstrap();

    const lint = vi.fn(async () => ({}));

    // A configured linter is not used next to the plugin.
    const binding = bindDmnlint(modeler, { linter: { lint }, store, debounce: 5 });

    expect(binding.getMode()).toBe('standalone');

    await modeler.importXML(simpleDmn);

    expect(binding.getMode()).toBe('adopt');

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    expect(lint).not.toHaveBeenCalled();
    expect(binding.getFindings()).toEqual(store.getBySource(DMNLINT_SOURCE));

    // `lint()` changes nothing in this mode.
    await expect(binding.lint()).resolves.toHaveLength(4);
    expect(lint).not.toHaveBeenCalled();
  });

  it('yields the findings of the mode standalone', async () => {
    const adopted = await bootstrap({ linting: { config: dmnlintFullConfig, resolver: dmnlintResolver, active: true } });

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      bindDmnlint(adopted.modeler, { store: adopted.store });

      await adopted.modeler.importXML(simpleDmn);
      await waitFor(() => adopted.store.getBySource(DMNLINT_SOURCE).length === 6);

      const standalone = await bootstrap({ plugin: false });

      const binding = bindDmnlint(standalone.modeler, {
        Linter,
        config: dmnlintFullConfig,
        resolver: dmnlintResolver,
        store: standalone.store
      });

      await standalone.modeler.importXML(simpleDmn);
      await waitFor(() => standalone.store.getBySource(DMNLINT_SOURCE).length === 6);

      expect(binding.getMode()).toBe('standalone');

      const byKey = (a, b) => (a.key < b.key ? -1 : 1);

      // The plugin files a failed rule under the root element and groups the
      // reports by element. The findings are the same.
      expect([ ...adopted.store.getBySource(DMNLINT_SOURCE) ].sort(byKey))
        .toEqual([ ...standalone.store.getBySource(DMNLINT_SOURCE) ].sort(byKey));
    } finally {
      consoleError.mockRestore();
    }

    const findings = adopted.store.getBySource(DMNLINT_SOURCE);

    // A part of a decision shows at the decision. The report keeps the part.
    expect(findings.find((finding) => finding.report.id === 'InputEntry_2')).toMatchObject({
      key: 'bpd-empty-entry:InputEntry_2:Synthetic rule: the input entry is empty',
      source: 'dmnlint',
      severity: 'warning',
      scope: { type: 'element', elementId: 'Decision_Table' }
    });

    const failed = findings.find((finding) => finding.report.rule === 'bpd-broken');

    expect(failed).toMatchObject({ severity: 'error', scope: { type: 'diagram' } });
    expect(failed.report.id).toBeUndefined();
    expect(`${failed.message} ${failed.detail || ''}`).toContain(BROKEN_MESSAGE);
  });

  it('reports nothing while the plugin is switched off', async () => {
    const { modeler, store, get } = await bootstrap({ linting: { config: dmnlintConfig, resolver: dmnlintResolver } });

    const binding = bindDmnlint(modeler, { store });

    await modeler.importXML(simpleDmn);
    await pause(50);

    expect(binding.getMode()).toBe('adopt');
    expect(get('drdLinting').isActive()).toBe(false);
    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);

    // The user switches the overlays on. The plugin lints then.
    get('drdLinting').toggle(true);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);
  });

  it('drops the findings when the plugin is switched off', async () => {
    const { modeler, store, get } = await bootstrap();

    bindDmnlint(modeler, { store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    // The plugin stops linting and announces nothing. Findings that stay
    // would be stale after the next change.
    get('drdLinting').toggle(false);

    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);

    get('modeling').updateProperties(get('elementRegistry').get('Decision_Table'), { name: 'Checked table' });

    await pause(50);

    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);

    get('drdLinting').toggle(true);

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 3);
  });

  it('follows the plugin after a change in the DRD', async () => {
    const { modeler, store, get } = await bootstrap();

    bindDmnlint(modeler, { store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    get('modeling').updateProperties(get('elementRegistry').get('Decision_Table'), { name: 'Checked table' });

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 3);

    expect(store.getBySource(DMNLINT_SOURCE).map((finding) => finding.message)).toContain(UNCHECKED_MESSAGE);
  });

  it('keeps the findings when another view opens', async () => {
    const { modeler, store, openView } = await bootstrap();

    bindDmnlint(modeler, { store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    // dmn-js clears the DRD here. The plugin drops its issues. The model and
    // its findings stay.
    await openView('decisionTable');

    expect(store.getBySource(DMNLINT_SOURCE)).toHaveLength(4);
  });

  it('drops the findings with the next import and a result that arrives too late', async () => {
    const { modeler, store, get } = await bootstrap();

    bindDmnlint(modeler, { store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    const eventBus = get('eventBus');

    const changes = [];

    modeler.on('import.parse.start', () => {

      // A lint run of the model before ends now.
      eventBus.fire(LINTING_COMPLETED_EVENT, {
        issues: { Decision_Table: [ { id: 'Decision_Table', message: 'Late.', category: 'error', rule: 'late' } ] }
      });

      changes.push(store.getBySource(DMNLINT_SOURCE).map((finding) => finding.message));
    });

    await modeler.importXML(simpleDmn);

    expect(changes).toEqual([ [] ]);

    // The DRD imported the new model. Its results count again.
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    expect(store.getBySource(DMNLINT_SOURCE).map((finding) => finding.message)).not.toContain('Late.');
  });

  it('ignores an event without issues', async () => {
    const { modeler, store, get } = await bootstrap();

    bindDmnlint(modeler, { store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    get('eventBus').fire(LINTING_COMPLETED_EVENT, {});
    get('eventBus').fire(LINTING_COMPLETED_EVENT, { issues: null });

    expect(store.getBySource(DMNLINT_SOURCE)).toHaveLength(4);
  });

  it('lints itself without the plugin and is idle without a linter', async () => {
    const withLinter = await bootstrap({ plugin: false });

    const binding = bindDmnlint(withLinter.modeler, { ...linterOptions, store: withLinter.store });

    await withLinter.modeler.importXML(simpleDmn);
    await waitFor(() => withLinter.store.getBySource(DMNLINT_SOURCE).length === 4);

    expect(binding.getMode()).toBe('standalone');

    const idle = await bootstrap({ plugin: false });

    const set = vi.spyOn(idle.store, 'set');

    const idleBinding = bindDmnlint(idle.modeler, { store: idle.store });

    await idle.modeler.importXML(simpleDmn);
    await pause(30);

    expect(idleBinding.getMode()).toBeNull();
    expect(idleBinding.getFindings()).toEqual([]);
    await expect(idleBinding.lint()).resolves.toEqual([]);

    // An idle source writes nothing to its source name.
    expect(set.mock.calls.filter(([ source ]) => source === DMNLINT_SOURCE)).toEqual([]);
  });

  it('does not adopt a service `linting` without a `lint` method', async () => {
    const store = createDiagnosticsStore();

    const foreignLinting = { linting: [ 'value', { setErrors() {} } ] };

    const { modeler, get } = await bootstrapDmnModeler({
      modules: { drd: [ BpmPlusDiagnosticsModule, foreignLinting ] },
      config: { drd: { bpmPlusDiagnostics: { store } } }
    });

    const binding = bindDmnlint(modeler, { store });

    await modeler.importXML(simpleDmn);

    get('eventBus').fire(LINTING_COMPLETED_EVENT, {
      issues: { Decision_Table: [ { id: 'Decision_Table', message: 'Foreign.', category: 'error', rule: 'x' } ] }
    });

    expect(binding.getMode()).toBeNull();
    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
  });

  it('stops after unbind and keeps the findings', async () => {
    const { modeler, store, get } = await bootstrap();

    const binding = bindDmnlint(modeler, { store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    binding.unbind();

    get('eventBus').fire(LINTING_COMPLETED_EVENT, { issues: {} });

    expect(store.getBySource(DMNLINT_SOURCE)).toHaveLength(4);
  });
});

describe('bindDmnlint, explicit modes', () => {

  it('adopt needs no linter and accepts every `linting.completed` event', async () => {
    const store = createDiagnosticsStore();

    const { modeler, get } = await bootstrapDmnModeler({
      modules: [ BpmPlusDiagnosticsModule ],
      config: { drd: { bpmPlusDiagnostics: { store } } }
    });

    const lint = vi.fn(async () => ({}));

    const binding = bindDmnlint(modeler, { mode: 'adopt', linter: { lint }, store });

    expect(binding.getMode()).toBe('adopt');

    await modeler.importXML(simpleDmn);

    get('eventBus').fire(LINTING_COMPLETED_EVENT, {
      issues: { Decision_Table: [ { id: 'Decision_Table', message: 'Host run.', category: 'warn', rule: 'host' } ] }
    });

    expect(store.getBySource(DMNLINT_SOURCE)).toMatchObject([
      {
        key: 'host:Decision_Table:Host run.',
        severity: 'warning',
        scope: { type: 'element', elementId: 'Decision_Table' },
        message: 'Host run.'
      }
    ]);
    expect(lint).not.toHaveBeenCalled();
  });

  it('standalone lints itself and ignores the plugin', async () => {
    const { modeler, store } = await bootstrap();

    const lint = vi.fn(async () => ({
      'bpd-own': [ { id: 'Decision_Table', message: 'Own linter.', category: 'error' } ]
    }));

    const binding = bindDmnlint(modeler, { mode: 'standalone', linter: { lint }, store });

    await modeler.importXML(simpleDmn);
    await waitFor(() => lint.mock.calls.length === 1);

    // The plugin completes its run as well. Its results are not taken.
    await pause(50);

    expect(binding.getMode()).toBe('standalone');
    expect(store.getBySource(DMNLINT_SOURCE).map((finding) => finding.message)).toEqual([ 'Own linter.' ]);
  });

  it('passes the adopted messages through translate', async () => {
    const { modeler, store } = await bootstrap();

    bindDmnlint(modeler, { store, translate: (template) => `[${template}]` });

    await modeler.importXML(simpleDmn);
    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    const findings = store.getBySource(DMNLINT_SOURCE);

    expect(findings.map((finding) => finding.message)).toContain(`[${UNCHECKED_MESSAGE}]`);
    expect(findings.every((finding) => !finding.key.includes('['))).toBe(true);
  });
});

describe('createDmnDiagnostics next to the plugin', () => {

  async function bootstrapCoordinator(options) {
    const store = createDiagnosticsStore();

    const setConfig = {
      __init__: [ 'bpdTestLintingConfig' ],
      bpdTestLintingConfig: [ 'type', function(injector) {
        injector.get('linting').setConfig({ config: dmnlintConfig, resolver: dmnlintResolver, active: true });
      } ]
    };

    setConfig.bpdTestLintingConfig[1].$inject = [ 'injector' ];

    const editor = await bootstrapDmnModeler({
      config: withDmnDiagnostics({ drd: { additionalModules: [ setConfig, DrdLinting ] } }, { store })
    });

    const diagnostics = createDmnDiagnostics(editor.modeler, { store, ...options });

    await editor.modeler.importXML(simpleDmn);

    return { ...editor, store, diagnostics };
  }

  it('adopts the results without the option dmnlint', async () => {
    const { store, diagnostics } = await bootstrapCoordinator();

    await waitFor(() => store.getBySource(DMNLINT_SOURCE).length === 4);

    expect(diagnostics.dmnlint.getMode()).toBe('adopt');
  });

  it('takes the mode from the option dmnlint', async () => {
    const lint = vi.fn(async () => ({}));

    const { store, diagnostics } = await bootstrapCoordinator({ dmnlint: { mode: 'standalone', linter: { lint } } });

    await waitFor(() => lint.mock.calls.length === 1);
    await pause(50);

    expect(diagnostics.dmnlint.getMode()).toBe('standalone');
    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
  });

  it('binds no dmnlint source with `dmnlint: false`', async () => {
    const { store, diagnostics } = await bootstrapCoordinator({ dmnlint: false });

    await pause(50);

    expect(diagnostics.dmnlint).toBeNull();
    expect(store.getBySource(DMNLINT_SOURCE)).toEqual([]);
  });
});
