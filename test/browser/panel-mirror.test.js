// The sketch numbers 4 to 7 in the real bpmn-js-properties-panel (issue #15).
//
// 4  the badge of a group shows the highest severity of its entries
// 5  an error shows at the entry that the resolution yields
// 6  a warning carries exactly one action and shows the check time
// 7  an application finding shows as a hint at the configured entry
//
// The panel renders all of this itself. The tests prove that the map of the
// adapter makes it do so. The panel of the `lowest` peer set has no
// `propertiesPanel.setDiagnostics`. It shows errors only. The tests that need
// a warning, a hint or an action run on a panel with `setDiagnostics` only.
import { describe, expect, inject, it, vi } from 'vitest';
import { page } from 'vitest/browser';

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import PanelAdapterModule from '../../src/properties-panel/index.js';

import { bootstrapBpmnModeler, simpleBpmn } from '../helpers/index.js';

// Library code never reads a version. The test does, to know what the panel
// can render.
const [ major, minor ] = inject('peers')['@bpmn-io/properties-panel'].split('.').map(Number);

const hasDiagnostics = major > 3 || (major === 3 && minor >= 56);

const checkedAt = new Date(2026, 11, 21, 14, 5).getTime();

async function waitFor(check, timeout = 2000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

// Long enough for the panel to render an event that it received.
function settle() {
  return new Promise((resolve) => setTimeout(resolve, 150));
}

/**
 * @param {Object} [panel]   the adapter options
 */
async function bootstrap(panel) {
  const app = document.createElement('div');
  const canvas = document.createElement('div');
  const parent = document.createElement('div');

  app.style.cssText = 'display: flex; width: 900px; height: 520px; border: 1px solid #b9bcc6;';
  canvas.style.cssText = 'flex: 1; min-width: 0;';
  parent.style.cssText = 'width: 320px; border-left: 1px solid #b9bcc6; overflow: auto;';

  app.append(canvas, parent);
  document.body.appendChild(app);

  const { get, modeler, destroy } = await bootstrapBpmnModeler({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, PanelAdapterModule ],
    xml: simpleBpmn,
    config: {
      container: canvas,
      propertiesPanel: { parent },
      bpmPlusDiagnostics: panel ? { propertiesPanel: panel } : {}
    }
  });

  const label = () => parent.querySelector('.bio-properties-panel-header-label');

  const entry = (entryId) => parent.querySelector(`[data-entry-id="${entryId}"]`);

  const group = (groupId) => parent.querySelector(`[data-group-id="group-${groupId}"]`);

  return {
    app,
    get,
    modeler,
    parent,
    entry,
    group,
    diagnostics: get('bpmPlusDiagnostics'),

    message(entryId, severity = 'error') {
      const node = entry(entryId) && entry(entryId).querySelector(`.bio-properties-panel-${severity}`);

      return node ? node.textContent : null;
    },

    // The severity that the badge in the header of a group shows.
    badge(groupId) {
      const header = group(groupId) && group(groupId).querySelector('.bio-properties-panel-group-header');

      if (!header) {
        return undefined;
      }

      if (header.querySelector('.bio-properties-panel-dot--error')) {
        return 'error';
      }

      if (header.querySelector('.bio-properties-panel-dot--warning')) {
        return 'warning';
      }

      return null;
    },

    // Open a group. A closed group hides its entries.
    async open(groupId) {
      const entries = () => group(groupId).querySelector('.bio-properties-panel-group-entries');

      if (!entries().classList.contains('open')) {
        group(groupId).querySelector('.bio-properties-panel-group-header').click();
      }

      await waitFor(() => entries().classList.contains('open'));
    },

    // Every entry of the panel that shows a message of the severity.
    entriesWith(severity) {
      return [ ...parent.querySelectorAll(`.bio-properties-panel-${severity}`) ].map(
        (node) => node.closest('[data-entry-id]').getAttribute('data-entry-id')
      );
    },

    // The panels of the lowest set register their `selection.changed`
    // listener after the first render. Select again until the panel follows.
    async select(elementId, name) {
      const selection = get('selection');
      const element = get('elementRegistry').get(elementId);

      await waitFor(() => {
        if (label() && label().textContent === name) {
          return true;
        }

        selection.select(null);
        selection.select(element);

        return false;
      });
    },

    cleanup() {
      destroy();
      app.remove();
    }
  };
}

function entryFinding(entryId, severity, extra = {}) {
  return {
    key: `synthetic:Task_1:${entryId}:${severity}`,
    severity,
    scope: { type: 'entry', elementId: 'Task_1', entryId },
    message: `Synthetic ${severity} at ${entryId}.`,
    ...extra
  };
}

function applicationFinding(extra = {}) {
  return {
    key: 'network:terminology.example.test',
    severity: 'warning',
    scope: { type: 'application' },
    message: 'Synthetic server terminology.example.test is not reachable.',
    ...extra
  };
}

describe('number 4, the badge of a group', () => {

  it('shows an error at the group of the entry and at no other group', async () => {
    const editor = await bootstrap();

    try {
      await editor.select('Task_1', 'Synthetic task');

      expect(editor.badge('general')).not.toBe('error');

      editor.diagnostics.set('sample', [ entryFinding('id', 'error') ]);

      await waitFor(() => editor.badge('general') === 'error');

      expect(editor.badge('documentation')).not.toBe('error');

      editor.diagnostics.clear('sample');

      await waitFor(() => editor.badge('general') !== 'error');
    } finally {
      editor.cleanup();
    }
  });

  it.runIf(hasDiagnostics)('shows the highest severity of the entries of the group', async () => {
    const editor = await bootstrap();

    try {
      await editor.select('Task_1', 'Synthetic task');

      // `name` and `id` belong to the group `general`.
      editor.diagnostics.set('sample', [
        entryFinding('name', 'info'),
        entryFinding('id', 'warning'),
        entryFinding('documentation', 'warning')
      ]);

      await waitFor(() => editor.badge('general') === 'warning');

      expect(editor.badge('documentation')).toBe('warning');

      editor.diagnostics.set('other', [ entryFinding('name', 'error') ]);

      await waitFor(() => editor.badge('general') === 'error');

      // The other group keeps its own highest severity.
      expect(editor.badge('documentation')).toBe('warning');

      const dot = editor.group('general').querySelector('.bio-properties-panel-dot--error');

      // The badge is not colour alone. It has a text alternative.
      expect(dot.getAttribute('title')).toBe('Section contains an error');

      editor.diagnostics.clear('other');

      await waitFor(() => editor.badge('general') === 'warning');

      // A hint alone marks no group.
      editor.diagnostics.set('sample', [ entryFinding('name', 'info') ]);

      await waitFor(() => editor.badge('general') === null);

      expect(editor.message('name', 'info')).toBe('Synthetic info at name.');
    } finally {
      editor.cleanup();
    }
  });
});

describe('number 5, the error at a field', () => {

  it('shows the error at the entry that the lint report names', async () => {
    const editor = await bootstrap();

    try {
      editor.diagnostics.set('sample', [
        {
          key: 'synthetic:Task_1:report',
          severity: 'error',
          scope: { type: 'element', elementId: 'Task_1' },
          message: 'Synthetic error at the id.',
          report: { propertiesPanel: { entryIds: [ 'id' ] } }
        }
      ]);

      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.message('id') === 'Synthetic error at the id.');

      expect(editor.entry('id').classList.contains('has-error')).toBe(true);
      expect(editor.entriesWith('error')).toEqual([ 'id' ]);
      expect(editor.entry('name').classList.contains('has-error')).toBe(false);

      // The element of the finding only.
      await editor.select('StartEvent_1', 'Synthetic start');
      await waitFor(() => editor.message('id') === null);
    } finally {
      editor.cleanup();
    }
  });

  it('shows the error at the entry that the scope names', async () => {
    const editor = await bootstrap({ fallbackEntryId: 'id' });

    try {
      editor.diagnostics.set('sample', [ entryFinding('name', 'error') ]);

      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.message('name') === 'Synthetic error at name.');

      expect(editor.entriesWith('error')).toEqual([ 'name' ]);
    } finally {
      editor.cleanup();
    }
  });
});

describe.runIf(hasDiagnostics)('number 6, the warning with an action', () => {

  it('renders exactly one action and the check time', async () => {
    const editor = await bootstrap({ formatCheckedAt: () => '14:05' });

    const onClick = vi.fn();

    try {
      editor.diagnostics.set('sample', [
        entryFinding('name', 'warning', {
          message: 'Synthetic code could not be checked.',
          action: { label: 'Check again', onClick },
          checkedAt
        })
      ]);

      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.message('name', 'warning') !== null);

      const entry = editor.entry('name');

      expect(entry.classList.contains('has-warning')).toBe(true);

      expect(entry.querySelector('.bio-properties-panel-diagnostic-message').textContent).toBe(
        'Synthetic code could not be checked. (checked at 14:05)'
      );

      const buttons = entry.querySelectorAll('.bio-properties-panel-warning button');

      expect(buttons).toHaveLength(1);
      expect(buttons[0].textContent).toBe('Check again');
      expect(buttons[0].getAttribute('type')).toBe('button');

      // No other action anywhere in the panel.
      expect(editor.parent.querySelectorAll('.bio-properties-panel-diagnostic-action')).toHaveLength(1);

      // The action is reachable with the keyboard once its group is open.
      await editor.open('general');

      buttons[0].focus();

      expect(document.activeElement).toBe(buttons[0]);

      buttons[0].click();

      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      editor.cleanup();
    }
  });

  it('formats the check time with the locale of the browser by default', async () => {
    const editor = await bootstrap();

    try {
      const now = Date.now();

      editor.diagnostics.set('sample', [ entryFinding('name', 'warning', { checkedAt: now }) ]);

      await editor.select('Task_1', 'Synthetic task');

      const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(now));

      await waitFor(() => editor.message('name', 'warning') === `Synthetic warning at name. (checked at ${time})`);
    } finally {
      editor.cleanup();
    }
  });

  it('shows no check time without checkedAt and no action without one', async () => {
    const editor = await bootstrap();

    try {
      editor.diagnostics.set('sample', [ entryFinding('name', 'warning') ]);

      await editor.select('Task_1', 'Synthetic task');
      await waitFor(() => editor.message('name', 'warning') === 'Synthetic warning at name.');

      expect(editor.parent.querySelectorAll('.bio-properties-panel-diagnostic-action')).toHaveLength(0);
    } finally {
      editor.cleanup();
    }
  });
});

describe.runIf(hasDiagnostics)('number 7, the mirrored hint', () => {

  const mirror = [ { source: 'synthetic-terminology', key: /^network:/, entryIds: [ 'documentation' ] } ];

  it('shows an application finding as a hint at the configured entry only', async () => {
    const editor = await bootstrap({ mirror });

    try {
      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('synthetic-terminology', [
        applicationFinding({ action: { label: 'Retry', onClick() {} } })
      ]);

      await waitFor(() => editor.message('documentation', 'info') !== null);

      expect(editor.message('documentation', 'info')).toBe(
        'Synthetic server terminology.example.test is not reachable.'
      );

      expect(editor.entriesWith('info')).toEqual([ 'documentation' ]);
      expect(editor.entriesWith('warning')).toEqual([]);
      expect(editor.entriesWith('error')).toEqual([]);

      // A hint. It marks neither the entry nor the group. The action stays at the banner.
      const entry = editor.entry('documentation');

      expect(entry.classList.contains('has-warning')).toBe(false);
      expect(entry.classList.contains('has-error')).toBe(false);
      expect(entry.querySelectorAll('.bio-properties-panel-diagnostic-action')).toHaveLength(0);
      expect(entry.querySelector('.bio-properties-panel-diagnostic-icon')).not.toBeNull();
      expect(editor.badge('documentation')).toBeNull();

      // The hint is no second finding. The banner still gets one finding per key.
      expect(editor.diagnostics.getAll()).toHaveLength(1);
      expect(editor.diagnostics.getAll()[0].severity).toBe('warning');

      // The cause is application wide. The entry of another element shows it too.
      await editor.select('StartEvent_1', 'Synthetic start');
      await waitFor(() => editor.message('documentation', 'info') !== null);

      expect(editor.entriesWith('info')).toEqual([ 'documentation' ]);

      editor.diagnostics.clear('synthetic-terminology');

      await waitFor(() => editor.message('documentation', 'info') === null);
    } finally {
      editor.cleanup();
    }
  });

  it('mirrors no finding that matches no rule', async () => {
    const editor = await bootstrap({ mirror });

    try {
      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('synthetic-terminology', [ applicationFinding({ key: 'timeout:terminology.example.test' }) ]);
      editor.diagnostics.set('other', [ applicationFinding() ]);

      await settle();

      expect(editor.entriesWith('info')).toEqual([]);
    } finally {
      editor.cleanup();
    }
  });

  it('lets a finding of the entry itself cover the hint', async () => {
    const editor = await bootstrap({ mirror });

    try {
      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('synthetic-terminology', [ applicationFinding() ]);
      editor.diagnostics.set('sample', [ entryFinding('documentation', 'error') ]);

      await waitFor(() => editor.message('documentation') === 'Synthetic error at documentation.');

      expect(editor.entriesWith('info')).toEqual([]);

      editor.diagnostics.clear('sample');

      await waitFor(() => editor.message('documentation', 'info') !== null);
    } finally {
      editor.cleanup();
    }
  });
});

// The screenshot for the comparison with the sketch numbers 4 to 7.
//
//   VITE_BPD_SCREENSHOTS=1 npm run test:browser -- panel-mirror
//
// It writes docs/screenshots/panel-states-4-to-7.png. A normal run skips it,
// so the working tree stays clean.
describe('screenshots', () => {

  it.runIf(import.meta.env.VITE_BPD_SCREENSHOTS && hasDiagnostics)('shows the sketch numbers 4 to 7', async () => {
    const editor = await bootstrap({
      formatCheckedAt: () => '14:05',
      mirror: [ { source: 'synthetic-terminology', entryIds: [ 'documentation' ] } ]
    });

    try {
      editor.get('canvas').zoom('fit-viewport');

      await editor.select('Task_1', 'Synthetic task');

      editor.diagnostics.set('sample', [
        entryFinding('id', 'error', { message: 'Synthetic demo data. The id is used twice.' }),
        entryFinding('name', 'warning', {
          message: 'Synthetic demo data. The code could not be checked.',
          action: { label: 'Check again', onClick() {} },
          checkedAt
        })
      ]);

      editor.diagnostics.set('synthetic-terminology', [
        applicationFinding({ message: 'Synthetic demo data. Server terminology.example.test is not reachable.' })
      ]);

      await waitFor(() => editor.message('documentation', 'info') !== null);

      await editor.open('general');
      await editor.open('documentation');

      await settle();

      await page.screenshot({ element: editor.parent, path: '../../docs/screenshots/panel-states-4-to-7.png' });
    } finally {
      editor.cleanup();
    }
  });
});
