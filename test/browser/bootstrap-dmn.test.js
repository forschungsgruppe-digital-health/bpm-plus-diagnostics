// Sample browser test for dmn-js. It covers the DRD and a table view.
import { describe, expect, it } from 'vitest';

import { bootstrapDmnModeler, simpleDmn } from '../helpers/index.js';

describe('dmn-js in a real browser', () => {

  it('renders the DRD with real geometry', async () => {
    const { get, modeler, warnings } = await bootstrapDmnModeler({ xml: simpleDmn });

    expect(warnings).toEqual([]);
    expect(modeler.getActiveView().type).toBe('drd');

    const gfx = get('elementRegistry').getGraphics('Decision_Table');

    expect(gfx.getBBox().width).toBeGreaterThanOrEqual(180);
    expect(gfx.getBoundingClientRect().width).toBeGreaterThan(0);
  });

  it('loads DRD modules', async () => {
    const { get } = await bootstrapDmnModeler({
      modules: [ { bpdProbe: [ 'value', 'drd' ] } ],
      xml: simpleDmn
    });

    expect(get('bpdProbe')).toBe('drd');
    expect(get('overlays')).toBeDefined();
  });

  it('opens the decision table view with its own modules', async () => {
    const { openView, container } = await bootstrapDmnModeler({
      modules: { decisionTable: [ { bpdProbe: [ 'value', 'decisionTable' ] } ] },
      xml: simpleDmn
    });

    const table = await openView('decisionTable');

    expect(table.get('bpdProbe')).toBe('decisionTable');
    expect(container.querySelector('.dmn-decision-table-container')).not.toBeNull();
  });

  it('opens the literal expression view', async () => {
    const { openView, container, modeler } = await bootstrapDmnModeler({ xml: simpleDmn });

    await openView('Decision_Literal');

    expect(modeler.getActiveView().type).toBe('literalExpression');
    expect(container.querySelector('.dmn-literal-expression-container')).not.toBeNull();
  });
});
