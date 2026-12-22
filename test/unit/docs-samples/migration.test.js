// Runs the samples of docs/migration-guide.md that need no properties panel.
// test/browser/docs-samples/migration.test.js runs the entries and the lint
// rule inside the real panel.
import { afterEach, describe, expect, it } from 'vitest';

import Diagram from 'diagram-js';

import BpmPlusDiagnosticsModule, { createDiagnosticsStore }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

import { SOURCE, reportEntryError } from '../../../examples/migration/after/findings.js';
import { EXPORT_SOURCE, reportExportWarnings } from '../../../examples/migration/export-warnings.js';

import { createContainer } from '../../helpers/index.js';

const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

function createDiagram(modules = [ BpmPlusDiagnosticsModule ]) {
  const container = createContainer();
  const diagram = new Diagram({ canvas: { container }, modules });

  cleanups.push(() => {
    diagram.destroy();
    container.remove();
  });

  return diagram;
}

const TASK = { id: 'Task_1' };
const OTHER = { id: 'Task_2' };

describe('docs samples: migration guide (jsdom)', () => {

  describe('after/findings.js', () => {

    it('reports an entry error as a finding with the scope entry', () => {
      const diagnostics = createDiagram().get('bpmPlusDiagnostics');

      expect(reportEntryError(diagnostics, TASK, 'sample-code', 'The code could not be checked.')).toBe(true);

      expect(diagnostics.getAll()).toEqual([ {
        key: 'sample-extension:Task_1:sample-code',
        source: SOURCE,
        severity: 'error',
        scope: { type: 'entry', elementId: 'Task_1', entryId: 'sample-code' },
        message: 'The code could not be checked.'
      } ]);

      expect(diagnostics.getByElement('Task_1')).toHaveLength(1);
    });

    it('replaces one key and keeps the other findings of the source', () => {
      const diagnostics = createDiagram().get('bpmPlusDiagnostics');

      reportEntryError(diagnostics, TASK, 'sample-code', 'First.');
      reportEntryError(diagnostics, TASK, 'sample-search', 'Second.');
      reportEntryError(diagnostics, OTHER, 'sample-code', 'Third.');

      expect(diagnostics.getBySource(SOURCE)).toHaveLength(3);

      reportEntryError(diagnostics, TASK, 'sample-code', 'Changed.');

      expect(diagnostics.getBySource(SOURCE).map(({ message }) => message).sort())
        .toEqual([ 'Changed.', 'Second.', 'Third.' ]);

      // The same error again changes nothing.
      expect(reportEntryError(diagnostics, TASK, 'sample-code', 'Changed.')).toBe(false);
    });

    it('withdraws the finding of one entry and leaves other sources alone', () => {
      const diagnostics = createDiagram().get('bpmPlusDiagnostics');

      diagnostics.set('other-source', [ {
        key: 'other:Task_1',
        severity: 'warning',
        scope: { type: 'element', elementId: 'Task_1' },
        message: 'Synthetic warning of another source.'
      } ]);

      reportEntryError(diagnostics, TASK, 'sample-code', 'First.');
      reportEntryError(diagnostics, OTHER, 'sample-code', 'Third.');

      expect(reportEntryError(diagnostics, TASK, 'sample-code', null)).toBe(true);

      expect(diagnostics.getBySource(SOURCE).map(({ scope }) => scope.elementId)).toEqual([ 'Task_2' ]);
      expect(diagnostics.getBySource('other-source')).toHaveLength(1);

      reportEntryError(diagnostics, OTHER, 'sample-code', '');

      expect(diagnostics.getSources()).toEqual([ 'other-source' ]);
    });

    it('works with a shared findings store', () => {
      const store = createDiagnosticsStore();

      reportEntryError(store, TASK, 'sample-code', 'First.');

      expect(store.getBySource(SOURCE)).toHaveLength(1);
    });
  });

  describe('export-warnings.js', () => {

    const warnings = [
      { code: 'unmapped-element', message: 'Synthetic: the task has no mapping.', elementId: 'Task_1' },
      { code: 'no-profile', message: 'Synthetic: the export used no profile.' }
    ];

    it('reports the warnings of a run as a source of their own', () => {
      const diagram = createDiagram();
      const diagnostics = diagram.get('bpmPlusDiagnostics');

      expect(reportExportWarnings(diagram.get('injector'), warnings)).toBe(true);

      expect(diagnostics.getBySource(EXPORT_SOURCE)).toEqual([
        {
          key: 'export:unmapped-element:Task_1',
          source: EXPORT_SOURCE,
          severity: 'warning',
          scope: { type: 'element', elementId: 'Task_1' },
          message: 'Synthetic: the task has no mapping.'
        },
        {
          key: 'export:no-profile:',
          source: EXPORT_SOURCE,
          severity: 'warning',
          scope: { type: 'diagram' },
          message: 'Synthetic: the export used no profile.'
        }
      ]);
    });

    it('removes the source with the next clean run', () => {
      const diagram = createDiagram();

      reportExportWarnings(diagram.get('injector'), warnings);
      reportExportWarnings(diagram.get('injector'), []);

      expect(diagram.get('bpmPlusDiagnostics').getSources()).toEqual([]);
    });

    it('stays functional in a host without the diagnostics service', () => {
      const diagram = createDiagram([]);

      expect(diagram.get('bpmPlusDiagnostics', false)).toBeFalsy();
      expect(reportExportWarnings(diagram.get('injector'), warnings)).toBe(false);
    });
  });
});
