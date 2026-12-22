// The way from a finding to its view, against the real model and the real
// views of dmn-js.
import { beforeAll, describe, expect, it } from 'vitest';

import { findNavigationTarget, sameView } from '../../../src/dmn/index.js';
import { indexDmnElements } from '../../../src/dmnlint/index.js';

import { bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';

let views;
let index;

// Loading dmn-js takes seconds on a busy machine.
beforeAll(async () => {
  const { modeler, destroy } = await bootstrapDmnModeler({ xml: simpleDmn });

  views = modeler.getViews();
  index = indexDmnElements(modeler.getDefinitions());

  destroy();
}, 60000);

function finding(scope, report) {
  return { key: 'k', source: 's', severity: 'error', scope, message: 'm', ...(report ? { report } : {}) };
}

describe('findNavigationTarget', () => {

  const typeOf = (target) => target && [ target.view.type, target.view.id, target.elementId ];

  it('opens the DRD for an element that the DRD draws', () => {
    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'Decision_Table' }), index, views)))
      .toEqual([ 'drd', 'Definitions_Synthetic', 'Decision_Table' ]);

    expect(typeOf(findNavigationTarget(
      finding({ type: 'entry', elementId: 'InputData_1', entryId: 'name' }), index, views
    ))).toEqual([ 'drd', 'Definitions_Synthetic', 'InputData_1' ]);

    expect(typeOf(findNavigationTarget(
      finding({ type: 'element', elementId: 'InformationRequirement_1' }), index, views
    ))).toEqual([ 'drd', 'Definitions_Synthetic', 'InformationRequirement_1' ]);
  });

  it('opens the view of the decision for a part of it', () => {
    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'Rule_1' }), index, views)))
      .toEqual([ 'decisionTable', 'Decision_Table', null ]);

    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'LiteralExpression_1' }), index, views)))
      .toEqual([ 'literalExpression', 'Decision_Literal', null ]);
  });

  it('prefers the element that a lint rule reported', () => {
    const lintFinding = finding({ type: 'element', elementId: 'Decision_Table' }, { id: 'InputEntry_2' });

    expect(typeOf(findNavigationTarget(lintFinding, index, views))).toEqual([ 'decisionTable', 'Decision_Table', null ]);

    // An unknown report id falls back to the scope.
    const stale = finding({ type: 'element', elementId: 'Decision_Table' }, { id: 'Gone_1' });

    expect(typeOf(findNavigationTarget(stale, index, views))).toEqual([ 'drd', 'Definitions_Synthetic', 'Decision_Table' ]);
  });

  it('opens the DRD for the diagram and for the definitions', () => {
    expect(typeOf(findNavigationTarget(finding({ type: 'diagram' }), index, views)))
      .toEqual([ 'drd', 'Definitions_Synthetic', null ]);

    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'Definitions_Synthetic' }), index, views)))
      .toEqual([ 'drd', 'Definitions_Synthetic', null ]);
  });

  it('selects the DRG element in the DRD if it has no view of its own', () => {
    const withoutTable = views.filter((view) => view.type !== 'decisionTable');

    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'Rule_1' }), index, withoutTable)))
      .toEqual([ 'drd', 'Definitions_Synthetic', 'Decision_Table' ]);
  });

  it('has no target for the application, for unknown elements and without views', () => {
    expect(findNavigationTarget(finding({ type: 'application' }), index, views)).toBeNull();
    expect(findNavigationTarget(finding({ type: 'element', elementId: 'Unknown_1' }), index, views)).toBeNull();
    expect(findNavigationTarget(finding({ type: 'diagram' }), index, [])).toBeNull();
    expect(findNavigationTarget(finding({ type: 'element', elementId: 'Decision_Table' }), index, null)).toBeNull();
    expect(findNavigationTarget(null, index, views)).toBeNull();
  });
});

describe('sameView', () => {

  it('compares the type and the element', () => {
    const [ drd, table ] = [ views.find((view) => view.type === 'drd'), views.find((view) => view.type === 'decisionTable') ];

    expect(sameView(table, { ...table })).toBe(true);
    expect(sameView(table, drd)).toBe(false);
    expect(sameView(table, null)).toBe(false);
    expect(sameView(undefined, undefined)).toBe(false);
  });
});
