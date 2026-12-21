// The import source in bpmn-js. bpmn-js fires `import.done` on its event bus.
import { beforeAll, describe, expect, it } from 'vitest';

import Diagram from 'diagram-js';

import { CHANGED_EVENT } from '../../../src/core/index.js';

import BpmPlusDiagnosticsImportModule, {
  IMPORT_ERROR_KEY,
  IMPORT_SOURCE,
  IMPORT_SOURCE_SERVICE,
  IMPORT_SUMMARY_EVENT,
  ImportSource
} from '../../../src/import/index.js';

import {
  bootstrapBpmnModeler,
  createContainer,
  importWarningBpmn,
  simpleBpmn
} from '../../helpers/index.js';

import syntheticExtension from '../../fixtures/import/synthetic-extension.json';
import unparsableExtensionBpmn from '../../fixtures/import/unparsable-extension.bpmn?raw';

const BROKEN_XML = '<bpmn:definitions';

function bootstrap(options = {}) {
  return bootstrapBpmnModeler({
    modules: [ BpmPlusDiagnosticsImportModule ],
    ...options,
    config: { moddleExtensions: { syn: syntheticExtension }, ...options.config }
  });
}

function recordSummaries(modeler) {
  const summaries = [];

  modeler.on(IMPORT_SUMMARY_EVENT, (event) => {
    summaries.push(event.summary);
  });

  return summaries;
}

// Loading bpmn-js takes seconds on a busy machine. The first test must not pay
// for it inside its own timeout.
beforeAll(async () => {
  await import('bpmn-js/lib/Modeler');
}, 60000);

describe('import source in bpmn-js', () => {

  it('registers its service and brings the core module along', async () => {
    const { get } = await bootstrap();

    expect(get(IMPORT_SOURCE_SERVICE)).toBeInstanceOf(ImportSource);
    expect(get('bpmPlusDiagnostics').getAll()).toEqual([]);
    expect(get(IMPORT_SOURCE_SERVICE).getSummary()).toBeNull();
  });

  it('reports an unparsable extension element as a warning', async () => {
    const { get, warnings } = await bootstrap({ xml: unparsableExtensionBpmn });

    // The fixture is only useful if bpmn-js itself reports the warning.
    expect(warnings[0].message).toMatch(/^unparsable content <syn:unknown> detected/);

    const findings = get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE);

    expect(findings).toHaveLength(2);
    expect(findings[0]).toMatchObject({
      source: 'import',
      severity: 'warning',
      scope: { type: 'diagram' },
      message: 'unparsable content <syn:unknown> detected'
    });
    expect(findings[0].detail).toContain('nested error: unknown type <syn:Unknown>');
  });

  it('maps a warning with an element to that element', async () => {
    const { get } = await bootstrap({ xml: unparsableExtensionBpmn });

    const diagnostics = get('bpmPlusDiagnostics');

    expect(diagnostics.getByElement('Task_2')).toEqual([
      expect.objectContaining({
        severity: 'warning',
        scope: { type: 'element', elementId: 'Task_2' },
        message: 'unresolved reference <Flow_Missing>'
      })
    ]);
    expect(diagnostics.getByElement('Task_1')).toEqual([]);
  });

  it('replaces the findings with every import', async () => {
    const { get, modeler } = await bootstrap({ xml: unparsableExtensionBpmn });

    const diagnostics = get('bpmPlusDiagnostics');

    diagnostics.set('sample-source', [ {
      key: 'synthetic:Task_1',
      severity: 'info',
      scope: { type: 'element', elementId: 'Task_1' },
      message: 'Synthetic finding of another source.'
    } ]);

    expect(diagnostics.getBySource(IMPORT_SOURCE)).toHaveLength(2);

    await modeler.importXML(importWarningBpmn);

    expect(diagnostics.getBySource(IMPORT_SOURCE).map((finding) => finding.message)).toEqual([
      'unresolved reference <Flow_Missing>'
    ]);
    expect(diagnostics.getByElement('Task_2')).toEqual([]);

    await modeler.importXML(simpleBpmn);

    expect(diagnostics.getBySource(IMPORT_SOURCE)).toEqual([]);

    // The findings of other sources stay.
    expect(diagnostics.getBySource('sample-source')).toHaveLength(1);
  });

  it('fires one change per import and none for an identical import', async () => {
    const { get, modeler } = await bootstrap();

    const changes = [];

    get('eventBus').on(CHANGED_EVENT, (event) => {
      changes.push(event.sources);
    });

    await modeler.importXML(simpleBpmn);

    expect(changes).toEqual([]);

    await modeler.importXML(importWarningBpmn);
    await modeler.importXML(importWarningBpmn);

    expect(changes).toEqual([ [ 'import' ] ]);
  });

  it('reports a failed import as an error with the scope diagram', async () => {
    const { get, modeler } = await bootstrap({ xml: importWarningBpmn });

    await expect(modeler.importXML(BROKEN_XML)).rejects.toThrow(/unparsable content/);

    const findings = get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      key: IMPORT_ERROR_KEY,
      severity: 'error',
      scope: { type: 'diagram' }
    });
    expect(findings[0].message).toMatch(/^Import failed: unparsable content <bpmn:definitions detected/);
    expect(findings[0].detail).toContain('nested error: unclosed tag');

    const summary = get(IMPORT_SOURCE_SERVICE).getSummary();

    expect(summary).toMatchObject({ severity: 'error', failed: true, message: 'Import failed', warningCount: 0 });
  });

  it('delivers a summary with the number of warnings and the first warning', async () => {
    const { get, modeler } = await bootstrap();

    const summaries = recordSummaries(modeler);

    await modeler.importXML(unparsableExtensionBpmn);

    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      severity: 'warning',
      message: 'Import finished with 2 warnings',
      warningCount: 2,
      firstWarning: 'unparsable content <syn:unknown> detected',
      detail: 'unparsable content <syn:unknown> detected',
      failed: false
    });
    expect(summaries[0].findings).toEqual(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE));
    expect(get(IMPORT_SOURCE_SERVICE).getSummary()).toBe(summaries[0]);
  });

  it('delivers a summary for every import, also for a clean one', async () => {
    const { modeler } = await bootstrap();

    const summaries = recordSummaries(modeler);

    await modeler.importXML(importWarningBpmn);
    await modeler.importXML(simpleBpmn);

    expect(summaries.map((summary) => [ summary.severity, summary.warningCount ])).toEqual([
      [ 'warning', 1 ],
      [ 'info', 0 ]
    ]);
  });

  it('fires the summary after the findings were replaced', async () => {
    const { get, modeler } = await bootstrap();

    const seen = [];

    modeler.on(IMPORT_SUMMARY_EVENT, () => {
      seen.push(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE).length);
    });

    await modeler.importXML(importWarningBpmn);

    expect(seen).toEqual([ 1 ]);
  });

  it('translates its texts', async () => {
    const translate = (template, replacements = {}) => (
      `de:${template.replace(/{([^}]+)}/g, (match, key) => replacements[key] ?? match)}`
    );

    const { get } = await bootstrap({
      modules: [ BpmPlusDiagnosticsImportModule, { translate: [ 'value', translate ] } ],
      xml: importWarningBpmn
    });

    expect(get(IMPORT_SOURCE_SERVICE).getSummary().message).toBe('de:Import finished with 1 warning');
    expect(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)[0].message)
      .toBe('de:unresolved reference <Flow_Missing>');
  });

  it('does not fail the import if translate returns no text', async () => {
    const { modeler, get } = await bootstrap({
      modules: [ BpmPlusDiagnosticsImportModule, { translate: [ 'value', () => '' ] } ]
    });

    const { warnings } = await modeler.importXML(importWarningBpmn);

    expect(warnings).toHaveLength(1);
    expect(get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE)[0].message)
      .toBe('unresolved reference <Flow_Missing>');
  });

  it('does not stop import.done for other listeners', async () => {
    const { modeler } = await bootstrap();

    const calls = [];

    // A lower priority runs after the import source.
    modeler.on('import.done', 500, () => {
      calls.push('later');
    });

    await modeler.importXML(importWarningBpmn);

    expect(calls).toEqual([ 'later' ]);
  });

  it('adds no DOM node', async () => {
    await bootstrap({ xml: unparsableExtensionBpmn });

    expect(document.querySelectorAll('[class*="bpd-"]:not(.bpd-test-container)')).toHaveLength(0);
  });
});

describe('import source in a bare diagram-js diagram', () => {

  it('works without translate and without an element registry lookup', () => {
    const container = createContainer();

    const diagram = new Diagram({
      canvas: { container },
      modules: [ BpmPlusDiagnosticsImportModule ]
    });

    try {
      const task = { id: 'Task_1' };

      diagram.get('eventBus').fire('import.done', {
        error: null,
        warnings: [ { message: 'unresolved reference <Flow_Missing>', element: task } ]
      });

      const [ finding ] = diagram.get('bpmPlusDiagnostics').getBySource(IMPORT_SOURCE);

      // The registry of the bare diagram does not know the element.
      expect(finding.scope).toEqual({ type: 'diagram' });
      expect(finding.detail).toBe('element: Task_1');
      expect(diagram.get(IMPORT_SOURCE_SERVICE).getSummary().message).toBe('Import finished with 1 warning');
    } finally {
      diagram.destroy();
      container.remove();
    }
  });
});
