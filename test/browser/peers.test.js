// Smoke tests for the optional peers. They prove that every peer of the
// installed set starts together with the others. Feature tests follow in
// later issues.
import { describe, expect, it } from 'vitest';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule } from 'dmn-js-properties-panel';
import LintModule from 'bpmn-js-bpmnlint';

import {
  bootstrapBpmnModeler,
  bootstrapDmnModeler,
  simpleBpmn,
  simpleDmn
} from '../helpers/index.js';

function createPanelParent() {
  const parent = document.createElement('div');

  parent.className = 'bpd-test-panel';
  document.body.appendChild(parent);

  return parent;
}

async function waitFor(check, timeout = 2000) {
  const start = Date.now();

  while (!check()) {
    if (Date.now() - start > timeout) {
      throw new Error('condition not met in time');
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

// The panels of the lowest set register their `selection.changed` listener in
// an effect after the first render. A selection change before that is missed.
// Select again until the panel shows the element.
function selectUntil(get, elementId, check) {
  const selection = get('selection');
  const element = get('elementRegistry').get(elementId);

  return waitFor(() => {
    if (check()) {
      return true;
    }

    selection.select(null);
    selection.select(element);

    return false;
  });
}

describe('optional peers of the installed set', () => {

  it('bpmn-js-properties-panel renders the selected element', async () => {
    const parent = createPanelParent();

    try {
      const { get } = await bootstrapBpmnModeler({
        modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule ],
        xml: simpleBpmn,
        config: { propertiesPanel: { parent } }
      });

      const label = () => parent.querySelector('.bio-properties-panel-header-label');

      await selectUntil(get, 'Task_1', () => label() && label().textContent === 'Synthetic task');

      expect(label().textContent).toBe('Synthetic task');
      expect(parent.querySelector('[data-group-id="group-general"]')).not.toBeNull();
    } finally {
      parent.remove();
    }
  });

  it('dmn-js-properties-panel renders in the DRD', async () => {
    const parent = createPanelParent();

    try {
      const { get } = await bootstrapDmnModeler({
        modules: [ DmnPropertiesPanelModule, DmnPropertiesProviderModule ],
        xml: simpleDmn,
        config: { drd: { propertiesPanel: { parent } } }
      });

      const label = () => parent.querySelector('.bio-properties-panel-header-label');

      await selectUntil(get, 'Decision_Table', () => label() && label().textContent === 'Synthetic table decision');

      expect(label().textContent).toBe('Synthetic table decision');
    } finally {
      parent.remove();
    }
  });

  it('bpmn-js-bpmnlint lints and fires linting.completed', async () => {
    const rule = () => ({
      check(node, reporter) {
        if (node.$type === 'bpmn:Task') {
          reporter.report(node.id, 'Synthetic finding');
        }
      }
    });

    const { get } = await bootstrapBpmnModeler({
      modules: [ LintModule ],
      xml: simpleBpmn,
      config: {
        linting: {
          active: false,
          bpmnlint: {
            config: { rules: { 'bpd-synthetic': 'warn' } },
            resolver: {
              resolveRule: () => rule,
              resolveConfig: () => {
                throw new Error('no config to resolve');
              }
            }
          }
        }
      }
    });

    const completed = [];
    get('eventBus').on('linting.completed', (event) => completed.push(event.issues));

    // The linter reports per rule.
    const report = await get('linting').lint();

    expect(report['bpd-synthetic']).toHaveLength(1);
    expect(report['bpd-synthetic'][0]).toMatchObject({
      id: 'Task_1',
      message: 'Synthetic finding',
      category: 'warn'
    });

    get('linting').toggle(true);

    await waitFor(() => completed.length > 0);

    // The event reports per element.
    const issues = completed.at(-1);

    expect(Object.keys(issues)).toEqual([ 'Task_1' ]);
    expect(issues.Task_1[0]).toMatchObject({
      id: 'Task_1',
      message: 'Synthetic finding',
      category: 'warn',
      rule: 'bpd-synthetic'
    });
  });
});
