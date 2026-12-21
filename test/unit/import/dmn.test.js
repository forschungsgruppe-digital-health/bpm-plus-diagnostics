// The import source in dmn-js. The manager fires `import.done`, not a view.
import { beforeAll, describe, expect, it } from 'vitest';

import BpmPlusDiagnosticsModule, { createDiagnosticsStore } from '../../../src/core/index.js';

import {
  IMPORT_ERROR_KEY,
  IMPORT_SOURCE,
  IMPORT_SUMMARY_EVENT,
  bindDmnImport
} from '../../../src/import/index.js';

import { DMN_VIEWS, bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';

import importWarningDmn from '../../fixtures/import/import-warning.dmn?raw';

const BROKEN_XML = '<definitions';

const modules = Object.fromEntries(DMN_VIEWS.map((view) => [ view, [ BpmPlusDiagnosticsModule ] ]));

// dmn-js announces a changed view after a short delay.
function nextViewsChanged(modeler) {
  return new Promise((resolve) => {
    modeler.once('views.changed', () => {
      resolve();
    });
  });
}

// Loading dmn-js takes seconds on a busy machine. The first test must not pay
// for it inside its own timeout.
beforeAll(async () => {
  await import('dmn-js/lib/Modeler');
}, 60000);

describe('bindDmnImport with the manager of dmn-js', () => {

  it('reports the warnings of the manager to the active view', async () => {
    const { modeler, get } = await bootstrapDmnModeler({ modules });

    const binding = bindDmnImport(modeler);

    const { warnings } = await modeler.importXML(importWarningDmn);

    // The fixture is only useful if dmn-js itself reports the warnings.
    expect(warnings).toHaveLength(2);
    expect(modeler.getActiveView().type).toBe('drd');

    const findings = get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE);

    expect(findings).toHaveLength(2);
    expect(findings[0]).toMatchObject({
      severity: 'warning',
      scope: { type: 'diagram' },
      message: 'unparsable content <syntheticUnknown> detected'
    });
    expect(findings[1]).toMatchObject({
      severity: 'warning',
      scope: { type: 'element', elementId: 'Decision_Warning' },
      message: 'multiple DI elements defined for element'
    });
    expect(binding.getFindings()).toEqual(findings);
  });

  it('replaces the findings with the next import', async () => {
    const { modeler, get } = await bootstrapDmnModeler({ modules });

    bindDmnImport(modeler);

    await modeler.importXML(importWarningDmn);

    expect(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toHaveLength(2);

    await modeler.importXML(simpleDmn);

    expect(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toEqual([]);
  });

  it('forwards the findings to a view that opens later', async () => {
    const { modeler, openView } = await bootstrapDmnModeler({ modules });

    bindDmnImport(modeler);

    await modeler.importXML(importWarningDmn);

    const changed = nextViewsChanged(modeler);
    const table = await openView('decisionTable');

    await changed;

    expect(table.get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toHaveLength(2);
  });

  it('writes to a shared store', async () => {
    const store = createDiagnosticsStore();

    const config = Object.fromEntries(DMN_VIEWS.map((view) => [ view, { bpmPlusDiagnostics: { store } } ]));

    const { modeler, openView } = await bootstrapDmnModeler({ modules, config });

    bindDmnImport(modeler, { store });

    await modeler.importXML(importWarningDmn);

    expect(store.getBySource(IMPORT_SOURCE)).toHaveLength(2);

    const table = await openView('decisionTable');

    expect(table.get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toHaveLength(2);
  });

  it('reports a failed import as an error with the scope diagram', async () => {
    const store = createDiagnosticsStore();

    const { modeler } = await bootstrapDmnModeler({ modules, xml: importWarningDmn });

    const summaries = [];

    const binding = bindDmnImport(modeler, {
      store,
      onSummary: (summary) => {
        summaries.push(summary);
      }
    });

    await expect(modeler.importXML(BROKEN_XML)).rejects.toThrow(/unparsable content/);

    const findings = store.getBySource(IMPORT_SOURCE);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      key: IMPORT_ERROR_KEY,
      severity: 'error',
      scope: { type: 'diagram' }
    });
    expect(findings[0].message).toMatch(/^Import failed: unparsable content <definitions detected/);

    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({ severity: 'error', failed: true, message: 'Import failed' });
    expect(binding.getSummary()).toBe(summaries[0]);
  });

  it('keeps the error of a failed import without a view and without a store', async () => {
    const { modeler } = await bootstrapDmnModeler({ modules });

    const binding = bindDmnImport(modeler);

    await expect(modeler.importXML(BROKEN_XML)).rejects.toThrow();

    // No view is open after a failed import. The binding still holds the result.
    expect(modeler.getActiveViewer()).toBeFalsy();
    expect(binding.getFindings().map((finding) => finding.severity)).toEqual([ 'error' ]);
    expect(binding.getSummary().failed).toBe(true);
  });

  it('delivers the summary through the callback, the accessor and the event of the view', async () => {
    const { modeler } = await bootstrapDmnModeler({ modules, xml: simpleDmn });

    const fromCallback = [];
    const fromEvent = [];

    // The DRD viewer exists after the first import and is reused.
    modeler.getActiveViewer().get('eventBus').on(IMPORT_SUMMARY_EVENT, (event) => {
      fromEvent.push(event.summary);
    });

    const binding = bindDmnImport(modeler, {
      onSummary: (summary) => {
        fromCallback.push(summary);
      }
    });

    expect(binding.getSummary()).toBeNull();

    await modeler.importXML(importWarningDmn);

    expect(fromCallback).toHaveLength(1);
    expect(fromCallback[0]).toMatchObject({
      severity: 'warning',
      message: 'Import finished with 2 warnings',
      warningCount: 2,
      firstWarning: 'unparsable content <syntheticUnknown> detected'
    });
    expect(fromEvent).toEqual(fromCallback);
    expect(binding.getSummary()).toBe(fromCallback[0]);
  });

  it('works if the views do not load the core module', async () => {
    const { modeler } = await bootstrapDmnModeler();

    const binding = bindDmnImport(modeler);

    await modeler.importXML(importWarningDmn);

    expect(binding.getFindings()).toHaveLength(2);
    expect(binding.getSummary().warningCount).toBe(2);
  });

  it('uses the given translate', async () => {
    const { modeler } = await bootstrapDmnModeler({ modules });

    const binding = bindDmnImport(modeler, { translate: (template) => `de:${template}` });

    await modeler.importXML(importWarningDmn);

    expect(binding.getSummary().message).toBe('de:Import finished with {count} warnings');
  });

  it('finishes the import if translate returns no text', async () => {
    const { modeler, get } = await bootstrapDmnModeler({ modules });

    bindDmnImport(modeler, { translate: () => '' });

    // A listener that throws would leave this promise pending for ever.
    const { warnings } = await modeler.importXML(importWarningDmn);

    expect(warnings).toHaveLength(2);
    expect(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)[0].message)
      .toBe('unparsable content <syntheticUnknown> detected');
  });

  it('stops after unbind and keeps the findings', async () => {
    const { modeler, get } = await bootstrapDmnModeler({ modules });

    const binding = bindDmnImport(modeler);

    await modeler.importXML(importWarningDmn);

    binding.unbind();

    await modeler.importXML(simpleDmn);

    expect(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toHaveLength(2);
    expect(binding.getSummary().warningCount).toBe(2);
  });

  it('does not replace the XML of the import', async () => {
    const { modeler } = await bootstrapDmnModeler({ modules });

    bindDmnImport(modeler);

    await modeler.importXML(simpleDmn);

    expect(modeler.getDefinitions().id).toBe('Definitions_Synthetic');
  });

  it('rejects wrong arguments', () => {
    const fake = { on() {}, off() {}, getActiveViewer() {} };

    expect(() => bindDmnImport(null)).toThrow(TypeError);
    expect(() => bindDmnImport({ on() {} })).toThrow(/dmn-js instance/);
    expect(() => bindDmnImport(fake, { store: {} })).toThrow(/findings store/);
    expect(() => bindDmnImport(fake, { onSummary: 'x' })).toThrow(/onSummary/);
  });
});
