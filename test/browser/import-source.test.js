// The import source inside real editors in a real browser.
import { describe, expect, it } from 'vitest';

import BpmPlusDiagnosticsModule from '../../src/core/index.js';

import BpmPlusDiagnosticsImportModule, {
  IMPORT_SOURCE,
  IMPORT_SOURCE_SERVICE,
  IMPORT_SUMMARY_EVENT,
  bindDmnImport
} from '../../src/import/index.js';

import {
  DMN_VIEWS,
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

import syntheticExtension from '../fixtures/import/synthetic-extension.json';
import importWarningDmn from '../fixtures/import/import-warning.dmn?raw';
import unparsableExtensionBpmn from '../fixtures/import/unparsable-extension.bpmn?raw';

describe('import source in bpmn-js', () => {

  const config = { moddleExtensions: { syn: syntheticExtension } };

  it('turns import warnings into findings and replaces them with the next import', async () => {
    const { get, modeler } = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsImportModule ],
      config,
      xml: unparsableExtensionBpmn
    });

    const diagnostics = get('bpmPlusDiagnostics');

    expect(diagnostics.getBySource(IMPORT_SOURCE).map((finding) => [ finding.severity, finding.scope.type ])).toEqual([
      [ 'warning', 'diagram' ],
      [ 'warning', 'element' ]
    ]);
    expect(diagnostics.getByElement('Task_2')).toHaveLength(1);

    await modeler.importXML(simpleBpmn);

    expect(diagnostics.getBySource(IMPORT_SOURCE)).toEqual([]);
  });

  it('reports a failed import and a summary', async () => {
    const { get, modeler } = await bootstrapBpmnModeler({
      modules: [ BpmPlusDiagnosticsImportModule ],
      config
    });

    const summaries = [];

    modeler.on(IMPORT_SUMMARY_EVENT, (event) => {
      summaries.push(event.summary);
    });

    await modeler.importXML(unparsableExtensionBpmn);

    await expect(modeler.importXML('<bpmn:definitions')).rejects.toThrow();

    expect(summaries.map((summary) => [ summary.severity, summary.warningCount ])).toEqual([
      [ 'warning', 2 ],
      [ 'error', 0 ]
    ]);
    expect(summaries[0].firstWarning).toBe('unparsable content <syn:unknown> detected');
    expect(get(IMPORT_SOURCE_SERVICE).getSummary()).toBe(summaries[1]);

    expect(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toEqual([
      expect.objectContaining({ severity: 'error', scope: { type: 'diagram' } })
    ]);
  });
});

describe('import source in dmn-js', () => {

  const modules = Object.fromEntries(DMN_VIEWS.map((view) => [ view, [ BpmPlusDiagnosticsModule ] ]));

  it('binds to the manager and forwards to the views', async () => {
    const { modeler, get, openView } = await bootstrapDmnModeler({ modules });

    const summaries = [];

    bindDmnImport(modeler, {
      onSummary: (summary) => {
        summaries.push(summary);
      }
    });

    await modeler.importXML(importWarningDmn);

    expect(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toHaveLength(2);
    expect(get('bpmPlusDiagnostics').getByElement('Decision_Warning')).toHaveLength(1);
    expect(summaries[0]).toMatchObject({ warningCount: 2, message: 'Import finished with 2 warnings' });

    const changed = new Promise((resolve) => {
      modeler.once('views.changed', () => {
        resolve();
      });
    });

    const table = await openView('decisionTable');

    await changed;

    expect(table.get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toHaveLength(2);

    await modeler.importXML(simpleDmn);

    expect(modeler.getActiveViewer().get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)).toEqual([]);
    expect(summaries[1]).toMatchObject({ severity: 'info', warningCount: 0 });
  });
});
